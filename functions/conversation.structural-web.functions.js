'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');
const { logger } = require('firebase-functions');
const { ConversationError, requireUid, fail } = require('./conversation.logic');
const { createConversationService } = require('./conversation.service');
const { readStructuralWebScope } = require('./conversation.structural-web.policy');

const operations = Object.freeze({
  access: [], start: ['requestId','durationMinutes'], resume: [], cancel: ['requestId'], end: ['roomId'],
});

exports.conversationStructuralWebV1 = onCall({ region:'us-central1', enforceAppCheck:true,
  timeoutSeconds:25, memory:'256MiB', maxInstances:2 }, async request => {
  try {
    const uid = requireUid(request.auth?.uid);
    if (request.auth.token?.email_verified !== true || request.auth.token?.firebase?.sign_in_provider === 'anonymous')
      fail('permission-denied','structural-web-unavailable');
    const data = request.data;
    if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.hasOwn(operations,data.mode) ||
        Object.keys(data).some(key=>key!=='mode' && !operations[data.mode].includes(key)))
      fail('invalid-argument','invalid-structural-web-command');
    const db = getFirestore();
    if (data.mode === 'access') return db.runTransaction(async tx => {
      const { leaseMs, scopeId } = await readStructuralWebScope(db, tx, uid, Date.now());
      return { leaseMs, scopeId };
    });
    const service = createConversationService({db, authTimeSec:Number(request.auth.token?.auth_time)});
    const { mode, ...input } = data;
    if (data.mode === 'start') {
      if (data.durationMinutes !== 15) fail('invalid-argument','invalid-structural-web-duration');
      return await service.matchStructuralWeb(uid,input);
    }
    if (mode === 'resume') return await service.resumeStructuralWeb(uid);
    if (mode === 'cancel') return await service.cancelStructuralWeb(uid,input);
    return await service.endStructuralWeb(uid,input);
  } catch (error) {
    if (error instanceof ConversationError)
      throw new HttpsError(error.code,'Structural conversation rejected.',{reason:error.reason});
    logger.error('Structural conversation command failed.',{code:error?.code||'unknown'});
    throw new HttpsError('internal','Structural conversation is temporarily unavailable.');
  }
});
