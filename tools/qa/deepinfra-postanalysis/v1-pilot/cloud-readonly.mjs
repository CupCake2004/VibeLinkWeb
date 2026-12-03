// Bounded read-only Firebase preflight using the normally configured Firebase CLI identity.
// Never reads a secret version, transcript, user email or password into the report.
import {createRequire} from 'node:module';import {resolve} from 'node:path';import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {QA_UIDS} from '../../../../functions/postanalysis-direct/pilot-policy.mjs';
export const PROJECT='vibelink3-888ba',NUMBER='349281218255',APP='1:349281218255:web:66a74d8efb342ab8f411ba';
const require=createRequire(import.meta.url);
function firebaseLibrary(){try{return require.resolve('firebase-tools/lib/auth.js');}catch{return 'C:/Users/MIHAI/AppData/Roaming/npm/node_modules/firebase-tools/lib/auth.js';}}
export async function firebaseReadAccess(){const library=firebaseLibrary(),req=createRequire(library),auth=req('./auth.js'),{requireAuth}=req('./requireAuth.js'),api=req('./apiv2.js'),account=auth.getProjectDefaultAccount(resolve('.'));const options={project:PROJECT,projectRoot:resolve('.'),...(account||{})};await requireAuth(options);return api.getAccessToken();}
export async function cloudReadOnly(){
 const out={version:'direct-pilot-cloud-readonly-1',createdAt:new Date().toISOString(),project:PROJECT,mutations:0,paidCalls:0,checks:{},blockers:[],clientAuthSessionVerified:false,clientAppCheckAttestationVerified:false};
 let token;try{token=await firebaseReadAccess();}catch{out.blockers.push('firebase-cli-auth-unavailable');return out;}
 async function api(url,{body}={}){try{const r=await fetch(url,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)return{http:r.status,available:false};return{available:true,data:await r.json()};}catch{return{available:false,http:null};}}
 const decode=f=>Object.fromEntries(Object.entries(f||{}).map(([k,v])=>[k,'integerValue'in v?Number(v.integerValue):'booleanValue'in v?v.booleanValue:'stringValue'in v?v.stringValue:null]));
 const doc=path=>api('https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents/'+path);
 const a=await api('https://identitytoolkit.googleapis.com/v1/projects/'+PROJECT+'/accounts:lookup',{body:{localId:QA_UIDS}});
 out.checks.authAccounts=a.available?QA_UIDS.map(uid=>({uid,exists:a.data.users?.some(u=>u.localId===uid)||false,disabled:a.data.users?.find(u=>u.localId===uid)?.disabled===true})):{available:false,http:a.http};
 out.checks.grants=[];for(const uid of QA_UIDS)for(const collection of ['conversation_v2_pilots','conversation_e2ee_pilots']){const r=await doc(collection+'/'+uid),v=r.available?decode(r.data.fields):null;out.checks.grants.push({uid,collection,http:r.http||200,exists:r.available,enabled:v?.enabled===true,schemaVersion:v?.schemaVersion??null,uidMatches:v?.uid===uid,expiresAtMs:v?.expiresAtMs??null,validNow:r.available&&v.uid===uid&&v.schemaVersion===1&&v.enabled===true&&Number.isSafeInteger(v.expiresAtMs)&&v.expiresAtMs>Date.now()&&v.expiresAtMs<=Date.now()+30*86400000});}
 for(const [name,path]of Object.entries({commonBudget:'postanalysis_control/qa_budget',directControl:'postanalysis_direct_control/qa'})){const r=await doc(path);const v=r.available?decode(r.data.fields):null;out.checks[name]={available:r.available,http:r.http||200,...(v?Object.fromEntries(Object.entries(v).filter(([k])=>['enabled','capMicroUSD','reservedMicroUSD','cumulativeCapMicroUSD','historicalFloorMicroUSD','approvalId','approvalExpiresAtMs','roomId'].includes(k))):{})};}
 const appCheck=await api('https://firebaseappcheck.googleapis.com/v1/projects/'+NUMBER+'/apps/'+APP+'/recaptchaV3Config');out.checks.appCheckConfig={available:appCheck.available,http:appCheck.http||200,configured:appCheck.available,notClientAttestation:true};
 const secret=await api('https://secretmanager.googleapis.com/v1/projects/'+PROJECT+'/secrets/DEEPINFRA_API_KEY');out.checks.secretMetadata={available:secret.available,http:secret.http||200,valueAccessed:false};
 const endpoint=await api('https://cloudfunctions.googleapis.com/v2/projects/'+PROJECT+'/locations/us-central1/functions/postanalyseDirectQaPilot');out.checks.callable={available:endpoint.available,http:endpoint.http||200,state:endpoint.data?.state??null};
 if(!a.available)out.blockers.push('qa-auth-records-not-verified');if(out.checks.grants.some(g=>!g.validNow))out.blockers.push('qa-grants-not-current-or-unreadable');if(!appCheck.available)out.blockers.push('app-check-config-not-verified');if(!secret.available)out.blockers.push('server-secret-existence-not-verified');
 return out;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(!process.argv.includes('--cloud-readonly'))throw Error('explicit-readonly-flag-required');
 const r=await cloudReadOnly(),path=resolve('output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1');await mkdir(path,{recursive:true});await writeFile(resolve(path,'cloud-readonly.json'),JSON.stringify(r,null,2));console.log(JSON.stringify(r));
}
