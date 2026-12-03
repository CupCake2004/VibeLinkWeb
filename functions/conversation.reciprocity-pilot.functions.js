'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');
const { logger } = require('firebase-functions');
const { ConversationError } = require('./conversation.logic');
const { readReciprocityPilot } = require('./conversation.reciprocity-pilot');

exports.getConversationReciprocityPageV1 = onCall({
  region: 'us-central1', enforceAppCheck: true, timeoutSeconds: 15,
  memory: '256MiB', maxInstances: 2,
}, async ({auth,data}) => {
  try {
    return await readReciprocityPilot({db:getFirestore(),auth,data});
  } catch (error) {
    if (error instanceof ConversationError)
      throw new HttpsError(error.code,'Reciprocity pilot request rejected.',{reason:error.reason});
    logger.error('Reciprocity pilot read failed.',{code:error?.code || 'unknown'});
    throw new HttpsError('internal','Reciprocity pilot is temporarily unavailable.');
  }
});
