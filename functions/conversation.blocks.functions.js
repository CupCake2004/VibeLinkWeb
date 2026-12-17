'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');
const { ConversationError, fail, requireUid } = require('./conversation.logic');

// Blocks made in an anonymous chat: the blocker can list and remove them, but
// never sees who the partner was (no account id, no profile).
function createChatBlocksService({ db }) {
  return async (uid, input) => {
    requireUid(uid);
    const action = input?.action;
    if (!input || typeof input !== 'object' || !['list', 'unblock'].includes(action) ||
        Object.keys(input).some(key => !['action', 'blockId'].includes(key))) fail('invalid-argument', 'invalid-block-command');
    if (action === 'list') {
      const page = await db.runTransaction(tx => tx.get(db.collection('conversation_blocks').where('blockerId', '==', uid).limit(200)));
      return { blocks: page.docs.map(snapshot => ({ blockId: snapshot.id,
        blockedAtMs: Number.isSafeInteger(snapshot.data().blockedAtMs) ? snapshot.data().blockedAtMs : null }))
        .sort((a, b) => (b.blockedAtMs ?? 0) - (a.blockedAtMs ?? 0)) };
    }
    if (typeof input.blockId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/u.test(input.blockId)) fail('invalid-argument', 'invalid-block-id');
    return db.runTransaction(async tx => {
      const ref = db.doc(`conversation_blocks/${input.blockId}`), row = (await tx.get(ref)).data();
      if (row && row.blockerId !== uid) fail('permission-denied', 'not-block-owner');
      if (row) tx.delete(ref);
      return { removed: Boolean(row) };
    });
  };
}

exports.chatBlocksV1 = onCall({ region: 'us-central1', enforceAppCheck: true, timeoutSeconds: 15, memory: '256MiB', maxInstances: 5 },
  async request => {
    try {
      return await createChatBlocksService({ db: getFirestore() })(requireUid(request.auth?.uid), request.data);
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      if (error instanceof ConversationError) throw new HttpsError(error.code, 'Block request rejected.', { reason: error.reason });
      throw new HttpsError('internal', 'Blocks are unavailable.');
    }
  });
exports.createChatBlocksService = createChatBlocksService;
