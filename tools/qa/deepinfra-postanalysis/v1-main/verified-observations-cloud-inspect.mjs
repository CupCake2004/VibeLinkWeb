import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {getToken} from './structural-cloud-ops.mjs';

// Administrative inventory only. No writes, callable invocations, tokens,
// keys, user emails, room IDs, message bodies, or envelope payloads in output.
const project='vibelink-structural-qa-7c92';
const region='us-central1';
const legacy=['qa-structural-p1-7c92','qa-structural-p2-7c92'];
const proposed=['qa-observation-p1-7c92','qa-observation-p2-7c92'];
const trial='analysis-v1-verified-observations-firebase-qa-1';
const {firebase}=JSON.parse(await readFile(new URL('./structural-cloud-config.example.json',import.meta.url),'utf8'));
assert.equal(firebase.projectId,project);
const db=`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)`;
const doc=db+'/documents/';
const auth=`https://identitytoolkit.googleapis.com/v1/projects/${project}`;
const functions=`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/${region}/functions/`;
const rules=`https://firebaserules.googleapis.com/v1/projects/${project}`;
const sha256=text=>createHash('sha256').update(text).digest('hex');
const fs=body=>Object.fromEntries(Object.entries(body?.fields??{}).map(([key,value])=>[key,Object.values(value)[0]]));

async function inspect() {
 const tokenFor=await getToken();
 const token=await tokenFor();
 assert(typeof token==='string'&&token.length>0,'firebase-cli-token-unavailable');
 async function get(url,projectResult) {
  try {
   const response=await fetch(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(15_000),headers:{Authorization:'Bearer '+token}});
   if(!response.ok)return {http:response.status};
   return {http:response.status,...projectResult(await response.json())};
  } catch(error) {return {error:error.cause?.code??error.code??error.name};}
 }
 const roles=Object.fromEntries([...legacy,...proposed].map((uid,i)=>[uid,['legacyP1','legacyP2','proposedP1','proposedP2'][i]]));
 const functionNames=['getConversationAnalysisPageV2','resumeConversationV2','endConversationV2',
  'startConversationE2eePilot','sendConversationE2eeEnvelopePilot','acknowledgeConversationE2eeEnvelopePilot',
  'getConversationReciprocityPageV1','cleanupConversationE2eeExpiredPilot','getVerifiedConversationObservationsQaV1'];
 const rows=await Promise.all([
  ['project',get(`https://firebase.googleapis.com/v1beta1/projects/${project}?fields=projectId,state`,x=>({id:x.projectId,state:x.state}))],
  ['database',get(db+'?fields=locationId,type,databaseEdition',x=>({location:x.locationId,type:x.type,edition:x.databaseEdition}))],
  ['billing',get(`https://cloudbilling.googleapis.com/v1/projects/${project}/billingInfo?fields=billingEnabled`,x=>({enabled:x.billingEnabled===true}))],
  ['auth',get(`https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`,x=>({subtype:x.subtype,publicSignupDisabled:x.client?.permissions?.disabledUserSignup===true,emailPassword:x.signIn?.email?.enabled===true&&x.signIn.email.passwordRequired===true}))],
  ['web',get(`https://firebase.googleapis.com/v1beta1/projects/${project}/webApps/${firebase.appId}/config`,x=>({matches:x.projectId===project&&x.appId===firebase.appId&&x.authDomain===`${project}.firebaseapp.com`}))],
  ['appCheck',get(`https://firebaseappcheck.googleapis.com/v1/projects/${firebase.messagingSenderId}/apps/${firebase.appId}/recaptchaEnterpriseConfig`,x=>({registered:typeof x.siteKey==='string'&&x.siteKey.length>0,tokenTtl:x.tokenTtl??null}))],
  ['users',get(auth+'/accounts:batchGet?maxResults=5&fields=users(localId%2Cdisabled%2CemailVerified)%2CnextPageToken',x=>({returned:x.users?.length??0,hasMore:Boolean(x.nextPageToken),known:Object.fromEntries((x.users??[]).filter(u=>Object.hasOwn(roles,u.localId)).map(u=>[roles[u.localId],{disabled:u.disabled===true,verified:u.emailVerified===true}]))}))],
  ['rules',(async()=>{
   const release=await get(rules+'/releases/cloud.firestore',x=>({ruleset:x.rulesetName}));
   const expected=new RegExp(`^projects/(?:${project}|${firebase.messagingSenderId})/rulesets/[a-zA-Z0-9-]+$`);
   if(!expected.test(release.ruleset??''))return {...release,ruleset:null,error:release.error??'unrecognized-ruleset'};
   const current=await get(rules+'/rulesets/'+release.ruleset.split('/').at(-1),x=>({
    files:x.source?.files?.map(f=>({name:f.name,sha256:sha256(f.content)})),
   }));
   const expectedSource=await readFile(new URL('./structural-cloud.firestore.rules',import.meta.url),'utf8');
   return {...release,compiled:current,localMatches:current.files?.length===1&&current.files[0].sha256===sha256(expectedSource.replace(/\r\n/g,'\n'))};
  })()],
  ...functionNames.map(name=>[name,get(functions+name+'?fields=state,buildConfig.runtime,serviceConfig.maxInstanceCount',x=>({state:x.state,runtime:x.buildConfig?.runtime,maxInstances:x.serviceConfig?.maxInstanceCount}))]),
  ...[...legacy,...proposed].flatMap(uid=>[
   ...['v2','e2ee'].map(kind=>[`${roles[uid]}-${kind}-grant`,get(doc+`conversation_${kind}_pilots/${uid}?mask.fieldPaths=enabled&mask.fieldPaths=expiresAtMs`,x=>({enabled:fs(x).enabled===true,expiresAtMs:Number(fs(x).expiresAtMs)||null}))]),
   [`${roles[uid]}-receipts`, get(doc+`conversation_memberships/${uid}/analysis_sources?pageSize=20&mask.fieldPaths=status&mask.fieldPaths=messageCount`,x=>({documents:x.documents?.length??0,eligible:(x.documents??[]).map(fs).filter(y=>y.status==='ended'&&Number(y.messageCount)>0).length,hasMore:Boolean(x.nextPageToken)}))],
  ]),
  ['trialControl',get(doc+`conversation_verified_observations_qa/${trial}?mask.fieldPaths=enabled`,x=>({enabled:fs(x).enabled===true}))],
  ['reciprocityControl',get(doc+'conversation_analytics_rollout/v1_reciprocity?mask.fieldPaths=enabled',x=>({enabled:fs(x).enabled===true}))],
 ].map(async([name,result])=>[name,await result]));
 return {project,cloudWrites:0,modelCalls:0,checks:Object.fromEntries(rows)};
}

try {console.log(JSON.stringify(await inspect(),null,2));}
catch(error) {
 console.error(JSON.stringify({project,cloudWrites:0,modelCalls:0,error:'firebase-cli-auth-unavailable',detail:error.cause?.code??error.code??error.name}));
 process.exitCode=1;
}
