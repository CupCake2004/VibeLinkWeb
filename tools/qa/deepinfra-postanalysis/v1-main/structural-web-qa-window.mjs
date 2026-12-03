// Owner-attended single lease. Uses the published client and frozen room runner.
// Only the two synthetic Firebase Auth records and their own temporary grants
// are changed here; no deploy, IAM, rules, Firebase provider or Analytics writes.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const HERE=new URL('./',import.meta.url), ROOT=fileURLToPath(new URL('../../../../',HERE));
const project='vibelink3-888ba', control='conversation_structural_web/v1';
const ART=join(ROOT,'output/private-evaluation/2026-11-30-analytics-v1-production-pilot');
const statePath=join(ART,'structural-web-qa-window-receipt.json');
const release=join(ART,'structural-web-home-fix-AzU8Ys');
const sha=b=>createHash('sha256').update(b).digest('hex');
const readJson=async path=>JSON.parse(await readFile(path,'utf8'));
const need=(ok,code)=>{if(!ok)throw Error(code);};
const log=row=>console.log(JSON.stringify(row));
const code=e=>{const s=String(e?.code??e?.message??'unexpected').toLowerCase();return /^[a-z0-9/-]{1,100}$/.test(s)?s:'cloud-or-local-error';};
const decode=v=>'arrayValue' in v?(v.arrayValue.values??[]).map(decode):'integerValue' in v?Number(v.integerValue):v.stringValue??v.booleanValue??null;
const fields=data=>Object.fromEntries(Object.entries(data).map(([k,v])=>[k,
  typeof v==='number'?{integerValue:String(v)}:typeof v==='boolean'?{booleanValue:v}:{stringValue:v},
]));
const samePair=(actual,expected)=>Array.isArray(actual)&&actual.length===2&&new Set(actual).size===2&&expected.every(uid=>actual.includes(uid));
const validTemporaryPasswords=(p1,p2)=>p1!==p2&&[p1,p2].every(p=>typeof p==='string'&&p.length===10&&
  !/[^A-Za-z0-9!@#$%&*?_.,]/.test(p)&&/[a-z]/.test(p)&&/[A-Z]/.test(p)&&/[0-9]/.test(p)&&/[!@#$%&*?_.,]/.test(p));

async function prepare(){
  const raw=await readFile(new URL('structural-web-qa-window.manifest.json',HERE));const plan=JSON.parse(raw);
  const identity=await readFile(new URL('structural-web-qa-identities.manifest.json',HERE));
  const trial=await readFile(new URL('structural-web-live-trial.manifest.json',HERE));
  const child=JSON.parse(trial), pair=JSON.parse(identity).accounts;
  need(plan.project===project&&plan.control===control&&plan.windowMs===35*60_000&&plan.deploy===false&&plan.modelCalls===0&&
    plan.identityManifestSha256===sha(identity)&&plan.trialManifestSha256===sha(trial)&&sha(await readFile(new URL(import.meta.url)))===plan.runnerSha256&&
    sha(await readFile(new URL('structural-web-live-trial.mjs',HERE)))===child.localFiles['structural-web-live-trial.mjs']&&
    sha(await readFile(join(release,'manifest.json')))===child.releaseManifestSha256&&child.project===project&&child.windowMs===25*60_000&&
    pair.length===2&&samePair(pair.map(a=>a.uid),['qa-structural-web-p1-20261202','qa-structural-web-p2-20261202'])&&
    pair.every((a,i)=>a.email===`qa.structural.web.p${i+1}@vibelink-release.example`),'manifest-or-dependency-mismatch');
  return {plan,hash:sha(raw),child,pair};
}
function leaseValue(row,uid){return {uid,schemaVersion:1,enabled:true,expiresAtMs:row.expiresAtMs,trialId:row.trialId};}
function ownedGrant(value,row,uid){
  const wanted=leaseValue(row,uid);
  return Object.keys(value??{}).length===5&&Object.entries(wanted).every(([k,v])=>k==='enabled'?typeof value?.enabled==='boolean':value?.[k]===v);
}
const ownedControl=(row,record,ids)=>record?.value.schemaVersion===1&&typeof record.value.enabled==='boolean'&&
  /^structural-qa-[a-f0-9-]{36}$/.test(record.value.scopeId??'')&&samePair(record.value.participants,ids)&&
  Number.isSafeInteger(record.value.expiresAtMs)&&record.value.expiresAtMs>row.startedAtMs&&record.value.expiresAtMs<=row.expiresAtMs&&
  Number.isFinite(Date.parse(record.createTime))&&Date.parse(record.createTime)>=row.startedAtMs&&Date.parse(record.createTime)<row.expiresAtMs;

async function cloud(context){
  const {pair,child}=context, ids=pair.map(a=>a.uid);
  need(!process.env.FIRESTORE_EMULATOR_HOST&&!process.env.FIREBASE_AUTH_EMULATOR_HOST,'unexpected-emulator');
  const cli=createRequire(join(process.env.APPDATA??'','npm/node_modules/firebase-tools/lib/auth.js'));
  await cli('./requireAuth.js').requireAuth({project,projectRoot:ROOT,...cli('./auth.js').getProjectDefaultAccount(ROOT)});
  const token=cli('./apiv2.js').getAccessToken;
  const sdk=createRequire(join(release,'backend/cloud/package.json'));
  const {initializeApp,deleteApp}=sdk('firebase-admin/app'),{getAuth}=sdk('firebase-admin/auth');
  const app=initializeApp({projectId:project,credential:{getAccessToken:async()=>({access_token:await token(),expires_in:300})}},'structural-web-qa-window');
  const auth=getAuth(app), docs=`projects/${project}/databases/(default)/documents`, base=`https://firestore.googleapis.com/v1/${docs}`;
  const paths=pair.flatMap(a=>['v2','e2ee'].map(k=>({uid:a.uid,path:`conversation_${k}_pilots/${a.uid}`})));
  async function request(url,{body,missing=false,label='cloud-read'}={}){
    const r=await fetch(url,{headers:{Authorization:'Bearer '+await token(),...(body?{'Content-Type':'application/json'}:{})},
      method:body?'POST':'GET',...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
    if(missing&&r.status===404)return null;
    need(r.ok,`${label}-http-${r.status}`);return r.json();
  }
  async function get(path,...mask){
    const query=new URLSearchParams(mask.map(f=>['mask.fieldPaths',f]));
    const doc=await request(`${base}/${path}?${query}`,{missing:true});
    return doc?{createTime:doc.createTime,updateTime:doc.updateTime,value:Object.fromEntries(Object.entries(doc.fields??{}).map(([k,v])=>[k,decode(v)]))}:null;
  }
  const lookup=identity=>auth.getUser(identity.uid);
  const exact=(user,identity)=>user.uid===identity.uid&&user.email===identity.email&&user.providerData.every(p=>p.providerId==='password')&&!(user.multiFactor?.enrolledFactors?.length);
  const getControl=()=>get(control,'enabled','schemaVersion','scopeId','participants','roomId','expiresAtMs');
  const getGrants=()=>Promise.all(paths.map(({path})=>get(path)));
  const analyticsClosed=async()=>((await get('conversation_analytics_rollout/v1_reciprocity','enabled'))?.value.enabled===false);
  const update=(path,data,precondition,mask)=>{
    need(path===control||paths.some(g=>g.path===path),'write-outside-trial');
    return {update:{name:`${docs}/${path}`,fields:fields(data)},currentDocument:precondition,...(mask?{updateMask:{fieldPaths:mask}}:{})};
  };
  const commit=writes=>request(`${base}:commit`,{body:{writes},label:'lease-write'});
  async function preflight(){
    const [users,grants,gate,analytics,hosting,members,e2ee,authConfig,fn]=await Promise.all([
      Promise.all(pair.map(lookup)),getGrants(),getControl(),analyticsClosed(),
      request(`https://firebasehosting.googleapis.com/v1beta1/sites/${project}/releases?pageSize=1`),
      Promise.all(ids.map(uid=>get(`conversation_memberships/${uid}`,'status'))),
      Promise.all(ids.map(uid=>get(`conversation_e2ee_accounts/${uid}`,'generation'))),
      request(`https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config?fields=signIn(email(enabled)),blockingFunctions(triggers),passwordPolicyConfig`),
      request(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/us-central1/functions/${child.callable}?fields=state,serviceConfig(revision)`),
    ]);
    need(users.every((u,i)=>exact(u,pair[i])&&u.disabled&&u.emailVerified===false&&!u.providerData.length),'synthetic-account-baseline-changed');
    need(grants.every(g=>g===null)&&gate===null&&analytics,'pilot-access-not-closed');
    need(members.every(m=>m===null)&&e2ee.every(d=>d===null),'synthetic-account-not-fresh');
    need(hosting.releases?.[0]?.version?.name===child.version&&fn.state==='ACTIVE'&&fn.serviceConfig?.revision===child.callableRevision,'release-drift');
    need(authConfig.signIn?.email?.enabled===true&&Object.keys(authConfig.blockingFunctions?.triggers??{}).every(k=>k==='beforeSignIn'),'auth-config-drift');
    const policy=authConfig.passwordPolicyConfig, rules=policy?.passwordPolicyVersions?.[0]?.customStrengthOptions;
    need(policy?.passwordPolicyEnforcementState==='ENFORCE'&&policy.passwordPolicyVersions.length===1&&rules?.minPasswordLength<=10&&
      rules?.maxPasswordLength===20&&['containsLowercaseCharacter','containsUppercaseCharacter','containsNumericCharacter','containsNonAlphanumericCharacter'].every(k=>rules[k]===true),'password-policy-drift');
  }
  async function open(row,passwords,signal){
    need(!signal.aborted&&row.expiresAtMs-Date.now()>31*60_000,'lease-start-interrupted');
    await commit(paths.map(({uid,path})=>update(path,leaseValue(row,uid),{exists:false})));
    const grants=await getGrants();
    need(grants.every((g,i)=>ownedGrant(g?.value,row,paths[i].uid)&&g.value.enabled),'grants-not-confirmed');
    for (const [i,account] of pair.entries()){
      need(!signal.aborted&&row.expiresAtMs-Date.now()>29*60_000,'lease-activation-interrupted');
      const before=await lookup(account);
      need(exact(before,account)&&before.disabled&&before.emailVerified===false&&!before.providerData.length,'synthetic-account-baseline-changed');
      const updated=await auth.updateUser(account.uid,{password:passwords[i],emailVerified:true,disabled:false});
      passwords[i]='';
      need(exact(updated,account)&&!updated.disabled&&updated.emailVerified&&updated.providerData.some(p=>p.providerId==='password'),'auth-enable-not-confirmed');
    }
  }
  async function close(row){
    // Independent cleanup paths: a drifted control must not leave the owned
    // grants or synthetic accounts enabled. Foreign records are never edited.
    const closeControl=async()=>{
      const record=await getControl();if(!record)return 'absent';
      need(ownedControl(row,record,ids),'refusing-to-edit-foreign-control');
      if(record.value.enabled)await commit([update(control,{enabled:false},{updateTime:record.updateTime},['enabled'])]);
      const next=await getControl();
      need(ownedControl(row,next,ids)&&next.value.scopeId===record.value.scopeId&&next.value.enabled===false,'control-revocation-not-confirmed');
      return 'disabled';
    };
    const closeGrants=async()=>{
      const before=await getGrants(),relevant=paths.map(({uid,path},i)=>({uid,path,previous:before[i]}));
      const owned=relevant.filter(({uid,previous})=>ownedGrant(previous?.value,row,uid)&&previous.value.enabled);
      if(owned.length)await commit(owned.map(({path,previous})=>update(path,{enabled:false},{updateTime:previous.updateTime},['enabled'])));
      const after=await getGrants();
      need(after.every((g,i)=>g===null||(ownedGrant(g.value,row,paths[i].uid)&&g.value.enabled===false)),'grants-revocation-not-confirmed');
      return after.filter(Boolean).length;
    };
    const closeIdentity=async(account)=>{
      const before=await lookup(account);
      need(exact(before,account),'refusing-to-edit-foreign-account');
      if(!before.disabled||before.emailVerified){
        // Disable first, then invalidate refresh sessions and the one-use password.
        if(!before.disabled)await auth.updateUser(account.uid,{disabled:true});
        const revokedPassword='Qa!7'+randomBytes(8).toString('hex'); // 20 chars; conforms to the live policy.
        await auth.updateUser(account.uid,{emailVerified:false,password:revokedPassword});
      }
      const revokeAt=Date.now();await auth.revokeRefreshTokens(account.uid);
      const after=await lookup(account);
      need(exact(after,account)&&after.disabled&&after.emailVerified===false&&Date.parse(after.tokensValidAfterTime)>=revokeAt-3000,'auth-revocation-not-confirmed');
      return 'disabled';
    };
    const calls=await Promise.allSettled([closeControl(),closeGrants(),...pair.map(closeIdentity),analyticsClosed()]);
    const results=Object.fromEntries(['control','disabledGrants','P1','P2','analyticsOff'].map((k,i)=>[k,calls[i].status==='fulfilled'?calls[i].value:code(calls[i].reason)]));
    const confirmed=calls.every(r=>r.status==='fulfilled')&&results.analyticsOff===true;
    return {phase:'qa-window-revocation',confirmed,...results};
  }
  return {preflight,open,close,dispose:()=>deleteApp(app)};
}

async function input(signal){
  need(process.stdin.isTTY&&process.stdout.isTTY,'interactive-terminal-required');
  let muted=false;
  const output=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk,encoding);callback();}});
  const rl=createInterface({input:process.stdin,output,terminal:true,historySize:0});
  const interrupt=()=>process.emit('SIGINT');rl.on('SIGINT',interrupt);
  const ask=async label=>{
    process.stdout.write(label);muted=true;
    try {return await rl.question('',{signal});}
    finally{muted=false;process.stdout.write('\n');}
  };
  try{
    const format='10 caractere: litera mare, mica, cifra si un simbol: punct (.), virgula (,) sau unul din !@#$%&*?_';
    const p1=await ask(`Parola P1 (${format}; nu se afiseaza): `);
    const p2=await ask(`Parola P2 (${format}; diferita de P1, nu se afiseaza): `);
    need(validTemporaryPasswords(p1,p2),'choose-two-10-character-passwords-with-upper-lower-digit-symbol');
    const approval=await rl.question('Aprobi o singura fereastra de max. 35 min pentru P1/P2 sintetici in vibelink3-888ba? Scrie APROB PILOT: ',{signal});
    return approval==='APROB PILOT'?[p1,p2]:null;
  }finally{rl.close();output.end();}
}

async function conduct(context,signal){
  const args=[fileURLToPath(new URL('structural-web-live-trial.mjs',HERE)),'--run',context.plan.trialManifestSha256,...context.pair.map(a=>a.uid)];
  const child=spawn(process.execPath,args,{cwd:ROOT,stdio:'inherit'});
  const ended=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
  let abortHandler;
  const interrupted=new Promise(resolve=>{abortHandler=()=>resolve('interrupted');signal.addEventListener('abort',abortHandler,{once:true});if(signal.aborted)abortHandler();});
  try{
    const first=await Promise.race([ended,interrupted]);
    if(first!=='interrupted'){need(first===0,'room-runner-stopped');return;}
    // Console Ctrl+C is delivered to both processes; allow the child to close
    // its control normally. Parent still reconciles the owned control/grants.
    if(await Promise.race([ended,sleep(3500,'terminate',{ref:false})])==='terminate'){
      child.kill();await Promise.race([ended,sleep(2000,null,{ref:false})]);
    }
  }finally{signal.removeEventListener('abort',abortHandler);}
}

async function existingReceipt(){
  try{return await readJson(statePath);}catch(e){if(e.code==='ENOENT')return null;throw e;}
}
async function main(){
  const context=await prepare(), {plan,hash}=context;
  const [mode,expected,...extra]=process.argv.slice(2);
  if(mode==='--offline'&&!expected&&!extra.length){log({phase:'offline-ready',project,manifestSha256:hash,windowMinutes:35,modelCalls:0});return;}
  need(extra.length===0&&['--preflight','--run','--close'].includes(mode)&&expected===hash,'expected-exact-manifest-sha256');
  const prev=await existingReceipt();
  if(mode!=='--close')need(!prev,'window-already-attempted-no-restart');
  else need(prev?.project===project&&prev.manifestSha256===hash&&prev.expiresAtMs-prev.startedAtMs===plan.windowMs&&
    /^web-qa-[a-f0-9-]{36}$/.test(prev.trialId??'')&&samePair(prev.uids,context.pair.map(a=>a.uid)),'no-matching-local-lease-receipt');
  const api=await cloud(context), stop=new AbortController();let row,timer,passwords;
  const interrupt=()=>stop.abort();process.on('SIGINT',interrupt);process.on('SIGTERM',interrupt);
  async function close(r){const result=await api.close(r);log(result);need(result.confirmed,'cleanup-not-confirmed-use-close');}
  try{
    if(mode==='--close'){await close(prev);return;}
    await api.preflight();log({phase:'read-only-preflight-passed',project,pilot:'closed'});
    if(mode==='--preflight')return;
    passwords=await input(stop.signal);if(!passwords||stop.signal.aborted)return;
    await api.preflight();if(stop.signal.aborted)return;
    const t=Date.now();
    const draft={project,manifestSha256:hash,startedAtMs:t,expiresAtMs:t+plan.windowMs,trialId:`web-qa-${randomUUID()}`,uids:context.pair.map(a=>a.uid)};
    await writeFile(statePath,JSON.stringify(draft)+'\n',{flag:'wx',mode:0o600});row=draft;
    timer=setTimeout(interrupt,plan.windowMs);
    await api.open(row,passwords,stop.signal);
    log({phase:'pair-access-active',expiresAtMs:row.expiresAtMs,P1:context.pair[0].email,P2:context.pair[1].email,modelCalls:0});
    if(!stop.signal.aborted)await conduct(context,stop.signal);
  }catch(error){if(!stop.signal.aborted)throw error;}
  finally{
    clearTimeout(timer);passwords?.fill('');
    try {if(row)await close(row);}finally{process.off('SIGINT',interrupt);process.off('SIGTERM',interrupt);await api.dispose();}
  }
}

main().catch(e=>{log({phase:'stopped',code:code(e)});process.exitCode=1;});
