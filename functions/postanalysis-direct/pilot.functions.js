'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const {getFirestore}=require('firebase-admin/firestore');
const {requireActiveAuthenticatedRequest}=require('../account_state_guard');
const {requireParticipant,accountAllowed}=require('../conversation.logic');
const {pilotAllowed}=require('../conversation.pilot');
const {requireCurrentE2eeAuth}=require('../conversation.e2ee.authorization');
const secret=defineSecret('DEEPINFRA_API_KEY');
const postanalyseDirectQaPilot=onCall({region:'us-central1',enforceAppCheck:true,secrets:[secret],timeoutSeconds:1230,memory:'512MiB',maxInstances:1},async request=>{
 try{await requireActiveAuthenticatedRequest(request);const {createDirectPilotService}=await import('./pilot-service.mjs');return await createDirectPilotService({db:getFirestore(),getSecret:()=>secret.value(),requireParticipant,accountAllowed,pilotAllowed,requireCurrentE2eeAuth}).handle(request);}
 catch(e){throw new HttpsError('failed-precondition','QA analysis unavailable.',{reason:/^[a-z0-9-]+$/.test(e.message)?e.message:'direct-pilot-unavailable'});}
});
module.exports={postanalyseDirectQaPilot};
