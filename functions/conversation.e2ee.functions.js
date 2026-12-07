'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { logger } = require('firebase-functions');
const { ConversationError, requireUid } = require('./conversation.logic');
const { requireConversationAccess } = require('./conversation.pilot');
const { requireE2eePilotAccess } = require('./conversation.e2ee.pilot');
const { createE2eeKeyService } = require('./conversation.e2ee.keys');
const { createE2eeMailboxService } = require('./conversation.e2ee.service');
const { createE2eeRecoveryService } = require('./conversation.e2ee.recovery');
const { createConversationService } = require('./conversation.service');
const { productAdmission, productPeerEligible } = require('./conversation.product');

const options = { region: 'us-central1', enforceAppCheck: true,
  timeoutSeconds: 30, memory: '256MiB', maxInstances: 10 };

function callable(factory, action, peerUid) {
  return onCall(options, async request => {
    try {
      const uid = requireUid(request.auth?.uid);
      const db = getFirestore();
      // Product admission is independent of the legacy V2 and E2EE pilots.
      const peer = peerUid?.(request.data || {});
      const product = await productAdmission(db, request.auth);
      const eligiblePeer = who => productPeerEligible(getAuth(), who);
      // These reads are independent. Wait for every own check before checking
      // peer access or dispatching a service; no cached grant/no extra rights.
      const authorization = await Promise.allSettled([
        product ? null : requireConversationAccess(db, uid, false),
        product ? null : requireE2eePilotAccess(db, uid),
        db.doc(`conversation_e2ee_accounts/${uid}/devices/1`).get(),
      ]);
      for (const result of authorization) if (result.status === 'rejected') throw result.reason;
      if (peer && peer !== uid) {
        requireUid(peer);
        if (product) {
          if (!await eligiblePeer(peer)) throw new ConversationError('permission-denied','conversation-product-peer-unavailable');
        } else await requireE2eePilotAccess(db, peer);
      }
      const device = authorization[2].value.data();
      const authTimeSec = Number(request.auth?.token?.auth_time);
      if (Number.isSafeInteger(device?.minimumAuthTimeSec) &&
          (!Number.isSafeInteger(authTimeSec) || authTimeSec < device.minimumAuthTimeSec))
        throw new ConversationError('failed-precondition', 'e2ee-device-generation-revoked');
      return await factory(db, { authTimeSec, product, eligiblePeer })[action](uid, request.data || {});
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      if (error instanceof ConversationError)
        throw new HttpsError(error.code, 'Encrypted conversation request rejected.', { reason: error.reason });
      logger.error('Encrypted conversation command failed.', { action, code: error?.code || 'unknown' });
      throw new HttpsError('internal', 'Encrypted conversation request could not be completed.');
    }
  });
}

// Recovery is deliberately separate from the ordinary device cutoff: an old
// session needs to read its own generation to learn that reauthentication is
// required. Replacement still requires a fresh Firebase auth_time, App Check,
// the applicable product or pilot authorization, and an idle account.
function recoveryCallable(action) {
  return onCall(options, async request => {
    try {
      const uid = requireUid(request.auth?.uid);
      const db = getFirestore();
      const product = await productAdmission(db, request.auth);
      if (!product) {
        await requireConversationAccess(db, uid, false);
        await requireE2eePilotAccess(db, uid);
      }
      const authTimeSec = Number(request.auth?.token?.auth_time);
      const service = createE2eeRecoveryService({ db, product });
      return action === 'getState'
        ? { ...await service.getState(uid, authTimeSec), ...(product ? {product:true} : {}) }
        : await service.replaceLostDevice(uid, request.data || {}, authTimeSec);
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      if (error instanceof ConversationError)
        throw new HttpsError(error.code, 'Encrypted identity recovery rejected.',
          { reason: error.reason });
      logger.error('Encrypted identity recovery failed.', { action, code: error?.code || 'unknown' });
      throw new HttpsError('internal', 'Encrypted identity recovery could not be completed.');
    }
  });
}

const keys = (db, context) => createE2eeKeyService({ db, ...context });
const mailbox = (db, context) => createE2eeMailboxService({ db, ...context });
const matching = (db, context) => createConversationService({ db, ...context });
const target = data => data.targetUid;
const recipient = data => data.envelope?.targetUserId;

module.exports = {
  startConversationE2eePilot: callable(matching, 'matchE2ee'),
  registerConversationE2eeDevicePilot: callable(keys, 'registerPrimary'),
  uploadConversationE2eePreKeysPilot: callable(keys, 'uploadPreKeys'),
  getConversationE2eePreKeyInventoryPilot: callable(keys, 'getInventory'),
  getConversationE2eeDevicesPilot: callable(keys, 'getDevices', target),
  getConversationE2eeIdentityPilot: callable(keys, 'getIdentity', target),
  getConversationE2eeIdentityStatusPilot: callable(keys, 'getIdentityStatus', target),
  fetchConversationE2eePreKeyBundlePilot: callable(keys, 'fetchBundle', target),
  sendConversationE2eeEnvelopePilot: callable(mailbox, 'send', recipient),
  acknowledgeConversationE2eeEnvelopePilot: callable(mailbox, 'acknowledge'),
  getConversationE2eeRecoveryStatePilot: recoveryCallable('getState'),
  replaceConversationE2eeIdentityPilot: recoveryCallable('replaceLostDevice'),
};
