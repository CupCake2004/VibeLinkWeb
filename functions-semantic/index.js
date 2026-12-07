// Codebase "analytics-v1-semantic": isolated from the 24 live product functions.
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {defineSecret} from 'firebase-functions/params';
import {initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {createSemanticService,SemanticError} from './service.mjs';
import {makeSender} from './deepinfra.mjs';

initializeApp();
const DEEPINFRA_API_KEY=defineSecret('DEEPINFRA_API_KEY');
const wrap=fn=>async request=>{
 try{return await fn(request);}
 catch(e){
  if(e instanceof SemanticError)throw new HttpsError(e.code,'Semantic analysis unavailable.',{reason:e.reason});
  if(e?.message==='deepinfra-secret-not-configured')throw new HttpsError('failed-precondition','Semantic analysis unavailable.',{reason:'provider-not-configured'});
  throw new HttpsError('internal','Semantic analysis unavailable.',{reason:'semantic-analysis-failed'});
 }
};

export const analyzeProductConversationSemanticsV1=onCall({region:'us-central1',enforceAppCheck:true,secrets:[DEEPINFRA_API_KEY],
 timeoutSeconds:540,memory:'512MiB',maxInstances:10,concurrency:4},
 wrap(request=>{
  const send=request.data?.op==='submit'?makeSender({apiKey:DEEPINFRA_API_KEY.value()}):null;
  return createSemanticService({db:getFirestore(),send}).handle(request);
 }));

export const semanticAnalysisConsentV1=onCall({region:'us-central1',enforceAppCheck:true,timeoutSeconds:20,memory:'256MiB',maxInstances:10},
 wrap(request=>createSemanticService({db:getFirestore(),send:null}).consent(request)));
