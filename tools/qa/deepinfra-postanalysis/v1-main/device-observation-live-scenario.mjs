import {DEVICE_OBSERVATIONS_QA_MODE,DEVICE_OBSERVATIONS_QA_TRIAL,DEVICE_OBSERVATIONS_QA_PAIR} from '../../../../frontend/app/structural-cloud-qa.mjs';
export const PROJECT='vibelink-structural-qa-7c92';
export const APP_ID='1:825874147388:web:8e188b7cae94b7fbf27b39';
export const ORIGIN='http://127.0.0.1:5542';
export const WINDOW_MS=30*60_000;
export const RULES_SHA='78cc2d9684852bfd6e7b6bdc6fd99df14e8657eb97baa638b1b94fc0224aece5';
export const OLD_CONTROL='conversation_verified_observations_qa/analysis-v1-verified-observations-firebase-qa-1';
export const PRIOR_CHAT_TRIAL='f45c5bfa-db13-469f-b574-461c434b8af5';
export const PRIOR_CHAT_EXPIRY=1795195931319;
export const MODE=DEVICE_OBSERVATIONS_QA_MODE, TRIAL=DEVICE_OBSERVATIONS_QA_TRIAL;
export const accounts=Object.freeze(DEVICE_OBSERVATIONS_QA_PAIR.map((uid,i)=>Object.freeze({uid,role:'P'+(i+1),
 email:'qa.structural.p'+(i+1)+'@vibelink-structural-qa.example'})));
export const lines=Object.freeze([
 {role:'P1',text:'Choose between the copper badge and the paper lantern.'},
 {role:'P2',text:'I choose the paper lantern.'},
].map(Object.freeze));
export const markers=Object.freeze(['copper badge','paper lantern']);
export const functions=Object.freeze([
 'getConversationE2eeRecoveryStatePilot','startConversationE2eePilot','resumeConversationV2','endConversationV2','cancelConversationV2',
 'getConversationAnalysisPageV2','getConversationE2eeDevicesPilot','getConversationE2eeIdentityPilot','registerConversationE2eeDevicePilot',
 'getConversationE2eePreKeyInventoryPilot','uploadConversationE2eePreKeysPilot','fetchConversationE2eePreKeyBundlePilot',
 'sendConversationE2eeEnvelopePilot','acknowledgeConversationE2eeEnvelopePilot',
]);
export const cloudOrigin='https://us-central1-'+PROJECT+'.cloudfunctions.net';
