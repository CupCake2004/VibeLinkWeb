'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { ConversationError, requireUid } = require('./conversation.logic');
const { createConversationActivityService } = require('./conversation.activities');
const { productPeerEligible } = require('./conversation.product');

exports.conversationActivityV1 = onCall({ region: 'us-central1', enforceAppCheck: true,
  timeoutSeconds: 15, memory: '256MiB', maxInstances: 10 }, async request => {
  try {
    const uid = requireUid(request.auth?.uid), token = request.auth?.token;
    if (!request.app) throw new HttpsError('unauthenticated', 'App Check required.');
    if (token?.email_verified !== true || typeof token.firebase?.sign_in_provider !== 'string' ||
        token.firebase.sign_in_provider === 'anonymous') throw new HttpsError('permission-denied', 'Verified account required.');
    const eligiblePeer = peer => productPeerEligible(getAuth(), peer);
    return await createConversationActivityService({ db: getFirestore(), eligiblePeer })(uid, request.data, Number(token.auth_time));
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error instanceof ConversationError)
      throw new HttpsError(error.code, 'Activity request rejected.', { reason: error.reason });
    throw new HttpsError('internal', 'Activity is unavailable.');
  }
});
