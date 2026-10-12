'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');
const { logger } = require('firebase-functions');
const { ConversationError, requireUid } = require('./conversation.logic');
const { requireConversationAccess } = require('./conversation.pilot');
const { requireE2eePilotAccess } = require('./conversation.e2ee.pilot');
const { createE2eeKeyService } = require('./conversation.e2ee.keys');
const { createE2eeMailboxService } = require('./conversation.e2ee.service');
const { createConversationService } = require('./conversation.service');

const options = { region: 'us-central1', enforceAppCheck: true,
  timeoutSeconds: 30, memory: '256MiB', maxInstances: 10 };

function callable(factory, action, peerUid) {
  return onCall(options, async request => {
    try {
      const uid = requireUid(request.auth?.uid);
      const db = getFirestore();
      // E2EE remains pilot-only even if plaintext V2 is later made public.
      await requireConversationAccess(db, uid, false);
      await requireE2eePilotAccess(db, uid);
      const peer = peerUid?.(request.data || {});
      if (peer && peer !== uid) {
        requireUid(peer);
        await requireE2eePilotAccess(db, peer);
      }
      return await factory(db)[action](uid, request.data || {});
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      if (error instanceof ConversationError)
        throw new HttpsError(error.code, 'Encrypted conversation request rejected.', { reason: error.reason });
      logger.error('Encrypted conversation command failed.', { action, code: error?.code || 'unknown' });
      throw new HttpsError('internal', 'Encrypted conversation request could not be completed.');
    }
  });
}

const keys = db => createE2eeKeyService({ db });
const mailbox = db => createE2eeMailboxService({ db });
const matching = db => createConversationService({ db });
const target = data => data.targetUid;
const recipient = data => data.envelope?.targetUserId;

module.exports = {
  startConversationE2eePilot: callable(matching, 'matchE2ee'),
  registerConversationE2eeDevicePilot: callable(keys, 'registerPrimary'),
  uploadConversationE2eePreKeysPilot: callable(keys, 'uploadPreKeys'),
  getConversationE2eePreKeyInventoryPilot: callable(keys, 'getInventory'),
  getConversationE2eeDevicesPilot: callable(keys, 'getDevices', target),
  getConversationE2eeIdentityPilot: callable(keys, 'getIdentity', target),
  fetchConversationE2eePreKeyBundlePilot: callable(keys, 'fetchBundle', target),
  sendConversationE2eeEnvelopePilot: callable(mailbox, 'send', recipient),
  acknowledgeConversationE2eeEnvelopePilot: callable(mailbox, 'acknowledge'),
};
