'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineBoolean } = require('firebase-functions/params');
const { getFirestore } = require('firebase-admin/firestore');
const { logger } = require('firebase-functions');
const { ConversationError, requireUid } = require('./conversation.logic');
const { createConversationService } = require('./conversation.service');
const { requireConversationAccess } = require('./conversation.pilot');
const { productAdmission } = require('./conversation.product');

// Public cutover stays off until acceptance. Explicit, expiring server-only
// pilot grants permit the two-account test without opening V2 to everyone.
const CONVERSATION_V2_ENABLED = defineBoolean('CONVERSATION_V2_ENABLED', { default: false });
const options = { region: 'us-central1', enforceAppCheck: true, timeoutSeconds: 30,
  memory: '256MiB', maxInstances: 10 };

function callable(action) {
  return onCall(options, async request => {
    try {
      const uid = requireUid(request.auth?.uid);
      const db = getFirestore();
      const product = await productAdmission(db, request.auth, action);
      if (!product) await requireConversationAccess(db, uid, CONVERSATION_V2_ENABLED.value());
      const service = createConversationService({ db, product,
        authTimeSec: Number(request.auth?.token?.auth_time) });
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
  getConversationHistoryV2: callable('recentHistory'),
  getConversationDailyQuestV2: callable('getDailyQuest'),
  completeConversationDailyQuestV2: callable('completeDailyQuest'),
  getConversationAnalysisPageV2: callable('analysisPage'),
  setConversationAnalysisConsentV2: callable('setAnalysisConsent'),
  startConversationV2: callable('match'),
  resumeConversationV2: callable('resume'),
  cancelConversationV2: callable('cancel'),
  sendConversationMessageV2: callable('send'),
  editConversationMessageV2: callable('editMessage'),
  deleteConversationMessageV2: callable('deleteMessage'),
  endConversationV2: callable('end'),
  extendConversationV2: callable('extend'),
  moderateConversationV2: callable('moderate'),
  getConversationPulseV2: callable('pulseState'),
  advanceConversationPulseV2: callable('pulse'),
  sendConversationPromptV2: callable('sendPrompt'),
  getConversationGuessV2: callable('guessState'),
  advanceConversationGuessV2: callable('guess'),
};
