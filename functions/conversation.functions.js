'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineBoolean } = require('firebase-functions/params');
const { getFirestore } = require('firebase-admin/firestore');
const { logger } = require('firebase-functions');
const { ConversationError, requireUid } = require('./conversation.logic');
const { createConversationService } = require('./conversation.service');

// Not a production cutover: enable only after emulator + two-account acceptance tests.
const CONVERSATION_V2_ENABLED = defineBoolean('CONVERSATION_V2_ENABLED', { default: false });
const options = { region: 'us-central1', enforceAppCheck: true, timeoutSeconds: 30,
  memory: '256MiB', maxInstances: 10 };

function callable(action) {
  return onCall(options, async request => {
    try {
      const uid = requireUid(request.auth?.uid);
      if (!CONVERSATION_V2_ENABLED.value()) {
        throw new HttpsError('failed-precondition', 'Conversation v2 is not enabled.', { reason: 'conversation-v2-disabled' });
      }
      const service = createConversationService({ db: getFirestore() });
      // Never accept a user/author id or a clock from the client.
      return await service[action](uid, request.data || {});
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      if (error instanceof ConversationError) throw new HttpsError(error.code, 'Conversation request rejected.', { reason: error.reason });
      logger.error('Conversation v2 command failed.', { action, code: error?.code || 'unknown' });
      throw new HttpsError('internal', 'Conversation request could not be completed. Retry with the same operation id.');
    }
  });
}

module.exports = {
  getConversationOverviewV2: callable('overview'),
  startConversationV2: callable('match'),
  resumeConversationV2: callable('resume'),
  cancelConversationV2: callable('cancel'),
  sendConversationMessageV2: callable('send'),
  endConversationV2: callable('end'),
  moderateConversationV2: callable('moderate'),
};
