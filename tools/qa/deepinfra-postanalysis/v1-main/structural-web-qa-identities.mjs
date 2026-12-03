// Prepares only two disabled, credential-free Auth records. No Firebase grants,
// application profiles, verification flags, rooms, account deletion or deploy.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const HERE=new URL('./',import.meta.url), ROOT=fileURLToPath(new URL('../../../../',HERE));
const RELEASE=join(ROOT,'output/private-evaluation/2026-11-30-analytics-v1-production-pilot/structural-web-home-fix-AzU8Ys');
const project='vibelink3-888ba', version=`sites/${project}/versions/6a80d2a8275f4186`;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const emit=value=>console.log(JSON.stringify(value));
const need=(value,code)=>{if(!value)throw Error(code);};
async function loadPlan(){
  const raw=await readFile(new URL('structural-web-qa-identities.manifest.json',HERE));
  const plan=JSON.parse(raw);
  need(plan.project===project&&plan.version===version&&plan.scope==='create-disabled-auth-identities-only'&&
    plan.deploy===false&&plan.firestoreWrites===0&&plan.modelCalls===0&&plan.accounts.length===2,'manifest-target-mismatch');
  for(const [index,acct] of plan.accounts.entries()){
    const role=`p${index+1}`;
    need(acct.role===role.toUpperCase()&&acct.uid===`qa-structural-web-${role}-20261202`&&
      acct.email===`qa.structural.web.${role}@vibelink-release.example`&&acct.disabled===true&&acct.emailVerified===false&&
      Object.keys(acct).length===5,'manifest-identity-mismatch');
  }
  need(sha(await readFile(new URL(import.meta.url)))===plan.runnerSha256,'runner-sha-mismatch');
  const deploy=await readFile(join(RELEASE,'manifest.json'));
  need(sha(deploy)===plan.releaseManifestSha256,'release-manifest-sha-mismatch');
  return {plan,hash:sha(raw)};
}

async function cloud(){
  need(!process.env.FIRESTORE_EMULATOR_HOST&&!process.env.FIREBASE_AUTH_EMULATOR_HOST,'unexpected-emulator');
  const cli=createRequire(join(process.env.APPDATA??'','npm/node_modules/firebase-tools/lib/auth.js'));
  await cli('./requireAuth.js').requireAuth({project,projectRoot:ROOT,...cli('./auth.js').getProjectDefaultAccount(ROOT)});
  const token=cli('./apiv2.js').getAccessToken;
  const sdk=createRequire(join(RELEASE,'backend/cloud/package.json'));
  const {initializeApp,deleteApp}=sdk('firebase-admin/app');
  const {getAuth}=sdk('firebase-admin/auth');
  const app=initializeApp({projectId:project,credential:{getAccessToken:async()=>({access_token:await token(),expires_in:300})}},'structural-web-qa-identities');
  const auth=getAuth(app);
  const db=`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
  const get=async(url,allowMissing=false)=>{
    const r=await fetch(url,{headers:{Authorization:'Bearer '+await token()},redirect:'error',signal:AbortSignal.timeout(15000)});
    if(allowMissing&&r.status===404)return null;
    need(r.ok,`preflight-http-${r.status}`);return r.json();
  };
  async function noAuthCreationHook(){
    for (const [api,field] of [['v1','eventTrigger(eventType)'],['v2','eventTrigger(eventType)']]){
      let next;let pages=0;
      do{
        need(++pages<=10,'function-inventory-incomplete');
        const q=new URLSearchParams({pageSize:'100',fields:`functions(${field}),nextPageToken,unreachable`});
        if(next)q.set('pageToken',next);
        const x=await get(`https://cloudfunctions.googleapis.com/${api}/projects/${project}/locations/-/functions?${q}`);
        need(!x.unreachable?.length,'function-inventory-incomplete');
        need(!(x.functions??[]).some(f=>/auth/i.test(f.eventTrigger?.eventType??'')&&/creat/i.test(f.eventTrigger?.eventType??'')),'auth-creation-hook-present');
        next=x.nextPageToken;
      }while(next);
    }
  }
  async function preflight(plan){
    const [look,signIn,releases,control,analytics,grants]=await Promise.all([
      auth.getUsers(plan.accounts.flatMap(a=>[{uid:a.uid},{email:a.email}])),
      get(`https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config?fields=signIn(email(enabled)),blockingFunctions(triggers)`),
      get(`https://firebasehosting.googleapis.com/v1beta1/sites/${project}/releases?pageSize=1`),
      get(`${db}/conversation_structural_web/v1?mask.fieldPaths=enabled`,true),
      get(`${db}/conversation_analytics_rollout/v1_reciprocity?mask.fieldPaths=enabled`),
      Promise.all(plan.accounts.flatMap(a=>['v2','e2ee'].map(k=>get(`${db}/conversation_${k}_pilots/${a.uid}?mask.fieldPaths=enabled`,true)))),
      noAuthCreationHook(),
    ]);
    need(look.users.length===0&&look.notFound.length===4,'uid-or-email-already-exists');
    need(signIn.signIn?.email?.enabled===true,'email-provider-not-enabled');
    // The existing sign-in hook is unchanged. No sign-in is performed here.
    need(Object.keys(signIn.blockingFunctions?.triggers??{}).every(event=>event==='beforeSignIn'),'unexpected-auth-blocking-hook');
    need(releases.releases?.[0]?.version?.name===plan.version,'hosting-version-changed');
    need(control===null&&analytics.fields?.enabled?.booleanValue===false&&grants.every(g=>g===null),'pilot-not-closed');
  }
  async function create(account){
    const u=await auth.createUser({uid:account.uid,email:account.email,disabled:true,emailVerified:false});
    need(u.uid===account.uid&&u.email===account.email&&u.disabled===true&&u.emailVerified===false,'created-account-state-unconfirmed');
    const verified=await auth.getUser(account.uid);
    need(verified.uid===account.uid&&verified.email===account.email&&verified.disabled===true&&verified.emailVerified===false&&
      !verified.providerData.some(provider=>provider.providerId!=='password'),'created-account-state-unconfirmed');
    return {role:account.role,uid:account.uid,disabled:true,emailVerified:false};
  }
  return {preflight,create,dispose:()=>deleteApp(app)};
}

async function main(){
  const [mode,expected,...extra]=process.argv.slice(2),{plan,hash}=await loadPlan();
  if(mode==='--offline'&&!expected&&!extra.length){emit({phase:'offline-ready',project,manifestSha256:hash,planned:plan.accounts.map(a=>a.uid)});return;}
  need(extra.length===0&&['--preflight','--create-disabled'].includes(mode)&&expected===hash,'expected-exact-manifest-sha256');
  const api=await cloud();
  try{
    await api.preflight(plan);
    emit({phase:'preflight-passed',project,manifestSha256:hash,available:plan.accounts.map(a=>a.uid),pilot:'closed'});
    if(mode==='--preflight')return;
    need(process.stdin.isTTY,'interactive-owner-approval-required');
    const rl=createInterface({input:process.stdin,output:process.stdout});
    const stop=new AbortController(),interrupt=()=>stop.abort();
    rl.on('SIGINT',interrupt);process.on('SIGINT',interrupt);process.on('SIGTERM',interrupt);
    try{
      const approval=await rl.question('Aprobi crearea exact a conturilor QA P1/P2 din manifest în vibelink3-888ba, DEZACTIVATE, fără parole, granturi sau acces? Scrie APROB CONTURI: ',{signal:stop.signal});
      if(approval!=='APROB CONTURI')return;
      await api.preflight(plan);
      for(const identity of plan.accounts){
        if(stop.signal.aborted)break;
        emit({phase:'create-intent',role:identity.role,uid:identity.uid});
        emit({phase:'created-disabled',...await api.create(identity)});
      }
      if(!stop.signal.aborted)emit({phase:'identities-created',project,access:'closed',firestoreWrites:0,modelCalls:0});
    }finally{rl.close();process.off('SIGINT',interrupt);process.off('SIGTERM',interrupt);}
  }finally{await api.dispose();}
}

main().catch(error=>{
  const publicCode=String(error?.code??error?.message??'').toLowerCase();
  emit({phase:'stopped',code:/^[a-z0-9/-]{1,100}$/.test(publicCode)?publicCode:'blocked-local-or-cloud'});
  process.exitCode=1;
});
