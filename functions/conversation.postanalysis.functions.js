'use strict';
// Prepared exports only. Deliberately NOT registered in index.js in this offline batch.
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const {getFirestore}=require('firebase-admin/firestore');
const {ConversationError}=require('./conversation.logic');
const {requireActiveAuthenticatedRequest}=require('./account_state_guard');
const {createPostanalysisService}=require('./conversation.postanalysis.service');
const {LIMITS}=require('./conversation.postanalysis.transport-v2');
const DEEPINFRA_API_KEY=defineSecret('DEEPINFRA_API_KEY');
const postanalyseConversationPrepared=onCall({region:'us-central1',enforceAppCheck:true,secrets:[DEEPINFRA_API_KEY],timeoutSeconds:LIMITS.backendSeconds,memory:'512MiB',maxInstances:2},async request=>{
 const startedAtMs=Date.now();
 try{await requireActiveAuthenticatedRequest(request);return await createPostanalysisService({db:getFirestore(),getSecret:()=>DEEPINFRA_API_KEY.value(),startedAtMs}).handle(request);}
 catch(e){if(e instanceof HttpsError)throw e;if(e instanceof ConversationError)throw new HttpsError(e.code,'Postanalysis unavailable.',{reason:e.reason});
  const allowed=new Set(['provider-incomplete','provider-result-invalid','provider-unavailable-cost-unknown','provider-model-mismatch','provider-usage-unavailable','provider-usage-outside-reserve','provider-cost-outside-reserve','provider-invalid-envelope','provider-response-too-large','analysis-cancelled','analysis-cancelled-or-timeout-cost-unknown','analysis-input-too-large-no-truncation','analysis-input-invalid-or-too-large','deepinfra-secret-not-configured',...[400,401,402,403,413,429,500,502,503,504].map(n=>'provider-http-'+n)]);
  throw new HttpsError('failed-precondition','Postanalysis unavailable.',{reason:allowed.has(e?.code)?e.code:'postanalysis-unavailable'});}
});
module.exports={postanalyseConversationPrepared};
