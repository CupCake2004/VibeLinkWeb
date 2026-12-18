'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');
const { ConversationError, requireUid } = require('./conversation.logic');
const { createConnectionsService } = require('./connections.logic');

// Profile connections: request, accept, decline, cancel, remove, state, inbox.
exports.connectionsV1 = onCall({ region: 'us-central1', enforceAppCheck: true,
  timeoutSeconds: 15, memory: '256MiB', maxInstances: 10 }, async request => {
  try {
    const uid = requireUid(request.auth?.uid), token = request.auth?.token;
    // Connections need a profile, so guest (anonymous) sessions cannot connect.
    if (typeof token?.firebase?.sign_in_provider !== 'string' || token.firebase.sign_in_provider === 'anonymous')
      throw new HttpsError('permission-denied', 'Account required.');
    return await createConnectionsService({ db: getFirestore() })(uid, request.data);
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error instanceof ConversationError) throw new HttpsError(error.code, 'Connection request rejected.', { reason: error.reason });
    throw new HttpsError('internal', 'Connections are unavailable.');
  }
});

// When a profile is deleted (account deletion), remove the person from everyone's
// connections and drop their pending requests, so no stale name or photo remains.
const { onDocumentDeleted } = require('firebase-functions/v2/firestore');
exports.cleanupConnectionsOnProfileDelete = onDocumentDeleted({ region: 'us-central1', document: 'users_profile/{uid}',
  timeoutSeconds: 60, memory: '256MiB', maxInstances: 5 }, async event => {
  const db = getFirestore(), uid = event.params.uid, time = Date.now();
  const own = (await db.doc(`connections/${uid}`).get()).data();
  for (const other of Object.keys(own?.connections ?? {})) {
    if (!/^[A-Za-z0-9_-]{1,128}$/u.test(other)) continue;
    await db.runTransaction(async tx => {
      const ref = db.doc(`connections/${other}`), data = (await tx.get(ref)).data();
      if (!data?.connections?.[uid]) return;
      const connections = { ...data.connections }; delete connections[uid];
      tx.set(ref, { ...data, connections, connectionsCount: Object.keys(connections).length, updatedAtMs: time });
    });
  }
  for (const field of ['from', 'to']) {
    const page = await db.collection('connection_requests').where(field, '==', uid).limit(500).get();
    if (page.empty) continue;
    const batch = db.batch(); page.docs.forEach(doc => batch.delete(doc.ref)); await batch.commit();
  }
  await db.doc(`connections/${uid}`).delete();
});

// A block, made from a profile (user_blocks) or inside an anonymous chat
// (conversation_blocks), removes any connection and pending request between the two
// people, so a blocked person no longer appears in the blocker's connections.
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { severConnection } = require('./connections.logic');
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/u.test(value);
const blockCleanup = document => onDocumentCreated({ region: 'us-central1', document,
  timeoutSeconds: 30, memory: '256MiB', maxInstances: 5 }, async event => {
  const data = event.data?.data(), blocker = data?.blockerId, blocked = data?.blockedId;
  if (!validId(blocker) || !validId(blocked) || blocker === blocked) return;
  await severConnection(getFirestore(), blocker, blocked, Date.now());
});
exports.cleanupConnectionsOnUserBlock = blockCleanup('user_blocks/{blockId}');
exports.cleanupConnectionsOnChatBlock = blockCleanup('conversation_blocks/{blockId}');
