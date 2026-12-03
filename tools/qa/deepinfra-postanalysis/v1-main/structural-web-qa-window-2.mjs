// Owner-attended, one-shot repeat of the production chat smoke test. Never
// changes Hosting, rules, providers, App Check, Analytics, or other accounts.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { open, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const HERE=new URL('./',import.meta.url), ROOT=fileURLToPath(new URL('../../../../',HERE));
const PROJECT='vibelink3-888ba', CONTROL='conversation_structural_web/v1';
const ART=join(ROOT,'output/private-evaluation/2026-11-30-analytics-v1-production-pilot');
const RELEASE=join(ART,'structural-web-home-fix-AzU8Ys');
const OLD=join(ART,'structural-web-qa-window-receipt.json'), RECEIPT=join(ART,'structural-web-qa-window-2-receipt.json');
const PAIR=[1,2].map(n=>({role:`P${n}`,uid:`qa-structural-web-p${n}-20261202`,email:`qa.structural.web.p${n}@vibelink-release.example`}));
const UIDS=PAIR.map(x=>x.uid), GRANTS=UIDS.flatMap(uid=>['v2','e2ee'].map(k=>({uid,path:`conversation_${k}_pilots/${uid}`})));
const URL_PILOT=`https://${PROJECT}.web.app/app/app.html?structuralChat=1`;
const WINDOW=25*60_000;
const id=/^[A-Za-z0-9_-]{8,128}$/, scope=/^structural-qa-[a-f0-9-]{36}$/;
const sha=x=>createHash('sha256').update(x).digest('hex');
const reqd=(v,code)=>{if(!v)throw Error(code);};
const emit=x=>console.log(JSON.stringify(x));
const code=e=>{const s=String(e?.code??e?.message??'unexpected').toLowerCase();return /^[a-z0-9/-]{1,130}$/.test(s)?s:'cloud-or-local-error';};
const ownPair=a=>Array.isArray(a)&&a.length===2&&new Set(a).size===2&&UIDS.every(u=>a.includes(u));
const exactFields=(a,b)=>a!=null&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
const validPassword=x=>typeof x==='string'&&x.length===10&&!/[^A-Za-z0-9!@#$%&*?_.,]/.test(x)&&/[a-z]/.test(x)&&/[A-Z]/.test(x)&&/[0-9]/.test(x)&&/[!@#$%&*?_.,]/.test(x);
const newPassword=()=>`Qa!7${randomBytes(8).toString('hex')}`;
const unwrap=v=>'arrayValue' in v?(v.arrayValue.values??[]).map(unwrap):'integerValue' in v?Number(v.integerValue):v.stringValue??v.booleanValue??null;
const toWire=v=>Array.isArray(v)?{arrayValue:{values:v.map(toWire)}}:typeof v==='number'?{integerValue:String(v)}:
  typeof v==='boolean'?{booleanValue:v}:{stringValue:v};
const grantFor=(uid,run,enabled)=>({schemaVersion:1,uid,enabled,trialId:run.trialId,expiresAtMs:run.expiresAtMs});

function exactAccount(user,a){
  return user?.uid===a.uid&&user.email===a.email&&user.providerData?.length===1&&
    user.providerData[0].providerId==='password'&&!user.multiFactor?.enrolledFactors?.length;
}
function disabledAccount(user,a,since){
  return exactAccount(user,a)&&user.disabled===true&&user.emailVerified===false&&Date.parse(user.tokensValidAfterTime)>=since-1000;
}
function matchGate(doc,run,enabled){
  const v=doc?.value;
  return v?.schemaVersion===1&&v.enabled===enabled&&v.scopeId===run.scopeId&&v.expiresAtMs===run.expiresAtMs&&ownPair(v.participants)&&
    Object.keys(v).every(k=>['schemaVersion','enabled','scopeId','expiresAtMs','participants','roomId'].includes(k))&&
    (!Object.hasOwn(v,'roomId')||id.test(v.roomId??''));
}
function initialState(old,gate,grants,now){
  const v=gate?.value;
  return old.expiresAtMs<=now&&gate?.updateTime&&v?.schemaVersion===1&&v.enabled===false&&ownPair(v.participants)&&
    scope.test(v.scopeId??'')&&Object.keys(v).length===5&&!Object.hasOwn(v,'roomId')&&
    Number.isSafeInteger(v.expiresAtMs)&&v.expiresAtMs===old.gateExpiresAtMs&&v.scopeId===old.scopeId&&
    Number.isFinite(Date.parse(gate.createTime))&&Date.parse(gate.createTime)>=old.startedAtMs&&v.expiresAtMs<=old.expiresAtMs&&
    grants.every((g,i)=>g?.updateTime&&exactFields(g.value,grantFor(GRANTS[i].uid,old,false)));
}

async function load(){
  const raw=await readFile(new URL('structural-web-qa-window-2.manifest.json',HERE)), plan=JSON.parse(raw);
  const previous=await readFile(OLD), old=JSON.parse(previous);
  const deployed=await readFile(join(RELEASE,'manifest.json')), release=JSON.parse(deployed);
  const trial=await readFile(new URL('structural-web-live-trial.manifest.json',HERE)), spec=JSON.parse(trial);
  const sources=await readFile(join(RELEASE,'functions-source-deploy-receipt.json'));
  reqd(plan.project===PROJECT&&plan.windowMs===WINDOW&&plan.roomLimit===1&&!plan.deploy&&plan.modelCalls===0&&
    sha(previous)===plan.previousReceiptSha256&&old.project===PROJECT&&ownPair(old.uids)&&
    scope.test(plan.previousScopeId??'')&&Number.isSafeInteger(plan.previousGateExpiresAtMs)&&
    sha(deployed)===plan.releaseManifestSha256&&sha(trial)===plan.trialManifestSha256&&sha(sources)===plan.functionsReceiptSha256&&
    spec.project===PROJECT&&spec.url===URL_PILOT&&spec.roomMinutes===15&&spec.messages.length===3&&
    sha(await readFile(new URL('structural-web-live-browser.js',HERE)))===spec.localFiles['structural-web-live-browser.js']&&
    sha(await readFile(new URL(import.meta.url)))===plan.runnerSha256,'manifest-or-dependency-mismatch');
  return {plan,old:{...old,scopeId:plan.previousScopeId,gateExpiresAtMs:plan.previousGateExpiresAtMs},
    hash:sha(raw),spec,targets:release.backend.targets,revisions:JSON.parse(sources).verified};
}

function operations(io,context){
  const {old,spec,targets,revisions}=context;
  const gate=()=>io.get(CONTROL);
  const grants=()=>Promise.all(GRANTS.map(x=>io.get(x.path)));
  const users=()=>Promise.all(PAIR.map(a=>io.getUser(a.uid)));
  const update=(path,previous,value,mask)=>({path,version:previous.updateTime,value,mask});
  const approvedScope=run=>({schemaVersion:1,enabled:true,scopeId:run.scopeId,participants:UIDS,expiresAtMs:run.expiresAtMs});
  async function preflight(){
    const [g,gs,us,analytics,hosting,functions,members,devices,policy]=await Promise.all([
      gate(),grants(),users(),io.analyticsClosed(),io.activeHosting(),Promise.all(targets.map(io.fn)),
      Promise.all(UIDS.map(u=>io.get(`conversation_memberships/${u}`,'status'))),
      Promise.all(UIDS.map(u=>io.get(`conversation_e2ee_accounts/${u}`,'generation'))),io.passwordConfig(),
    ]);
    reqd(initialState(old,g,gs,Date.now()),'prior-window-not-confirmed-closed-without-room');
    reqd(us.every((u,i)=>disabledAccount(u,PAIR[i],old.startedAtMs)),'synthetic-identity-baseline-changed');
    reqd(members.every(m=>m===null)&&devices.every(d=>d===null),'synthetic-room-or-device-already-exists');
    reqd(analytics&&hosting===spec.version&&functions.every((f,i)=>f.state==='ACTIVE'&&
      f.serviceConfig?.revision===(targets[i]===spec.callable?spec.callableRevision:revisions[targets[i]]?.revision)),'published-release-changed');
    const pc=policy.passwordPolicyConfig, rules=pc?.passwordPolicyVersions?.[0]?.customStrengthOptions;
    reqd(policy.signIn?.email?.enabled===true&&Object.keys(policy.blockingFunctions?.triggers??{}).every(k=>k==='beforeSignIn')&&
      pc?.passwordPolicyEnforcementState==='ENFORCE'&&pc.passwordPolicyVersions.length===1&&
      rules?.minPasswordLength<=10&&rules?.maxPasswordLength===20&&
      ['containsLowercaseCharacter','containsUppercaseCharacter','containsNumericCharacter','containsNonAlphanumericCharacter'].every(k=>rules[k]===true),'auth-policy-changed');
    return {g,gs};
  }
  async function activate(run,baseline,passwords,signal){
    reqd(!signal.aborted,'not-started');
    // Atomically bind only the exact old disabled control and four grants.
    await io.commit([update(CONTROL,baseline.g,approvedScope(run)),
      ...GRANTS.map(({uid,path},i)=>update(path,baseline.gs[i],grantFor(uid,run,true)))]);
    for (const [i,a] of PAIR.entries()){
      reqd(!signal.aborted&&Date.now()<run.expiresAtMs-60_000,'activation-interrupted');
      reqd(disabledAccount(await io.getUser(a.uid),a,old.startedAtMs),'synthetic-identity-changed');
      const u=await io.updateUser(a.uid,{disabled:false,emailVerified:true,password:passwords[i]});
      passwords[i]='';
      reqd(exactAccount(u,a)&&!u.disabled&&u.emailVerified,'activation-not-confirmed');
    }
    const [after,gr]=await Promise.all([gate(),grants()]);
    reqd(matchGate(after,run,true)&&gr.every((g,i)=>exactFields(g?.value,grantFor(GRANTS[i].uid,run,true))),'lease-not-confirmed');
  }
  async function evidence(run){
    const g=await gate();reqd(matchGate(g,run,true),'trial-control-changed');
    const roomId=g.value.roomId;
    if(!roomId){
      const rows=await Promise.all(UIDS.map(uid=>io.get(`conversation_memberships/${uid}`,'status','structuralScope')));
      return {phase:'room-proof',status:'not-created',accounts:rows.map((r,i)=>({role:PAIR[i].role,status:r?.value.structuralScope===run.scopeId?r.value.status:'not-in-scope'}))};
    }
    const {value:r}=(await io.get(`conversation_sessions/${roomId}`,'status','participants','structuralScope','encryptionMode','messageCount','encryptedMessageCount','contentRevision'))??{};
    reqd(ownPair(r?.participants)&&r.structuralScope===run.scopeId&&r.encryptionMode==='e2ee-v1','room-binding-mismatch');
    const receipts=await Promise.all(UIDS.map(async(uid)=>{
      if(r.status!=='ended')return false;
      const {value:s}=(await io.get(`conversation_memberships/${uid}/analysis_sources/${roomId}`,'uid','roomId','status','messageCount','contentRevision'))??{};
      return s?.uid===uid&&s.roomId===roomId&&s.status==='ended'&&s.messageCount===r.messageCount&&s.contentRevision===r.contentRevision;
    }));
    return {phase:'room-proof',roomId,status:r.status,e2ee:true,messageCount:r.messageCount,encryptedCount:r.encryptedMessageCount,
      receipts:{P1:receipts[0],P2:receipts[1]},serverPassed:r.status==='ended'&&r.messageCount===3&&r.encryptedMessageCount===3&&receipts.every(Boolean)};
  }
  async function close(run){
    const disableControl=async()=>{
      const g=await gate();
      if(matchGate(g,run,true))await io.commit([update(CONTROL,g,{enabled:false},['enabled'])]);
      const after=await gate();
      reqd(matchGate(after,run,false)||initialState(old,after,await grants(),Date.now()),'control-revocation-not-confirmed');
      return 'disabled';
    };
    const disableGrants=async()=>{
      const before=await grants();
      const writes=GRANTS.flatMap(({uid,path},i)=>exactFields(before[i]?.value,grantFor(uid,run,true))?
        [update(path,before[i],{enabled:false},['enabled'])]:[]);
      if(writes.length)await io.commit(writes);
      const after=await grants();
      reqd(after.every((g,i)=>[old,run].some(owner=>exactFields(g?.value,grantFor(GRANTS[i].uid,owner,false)))),'grants-revocation-not-confirmed');
      return 4;
    };
    const disableAccount=async a=>{
      // Never edit a differently bound account or credentials set by another run.
      const g=await gate();
      const u=await io.getUser(a.uid);reqd(exactAccount(u,a),'synthetic-identity-changed');
      if(!u.disabled||u.emailVerified){
        reqd(matchGate(g,run,true)||matchGate(g,run,false),'refuse-to-edit-another-window');
        if(!u.disabled)await io.updateUser(a.uid,{disabled:true});
        await io.updateUser(a.uid,{emailVerified:false,password:newPassword()});
        await io.revoke(a.uid);
      }else if(!disabledAccount(u,a,run.startedAtMs)&& (matchGate(g,run,true)||matchGate(g,run,false)))await io.revoke(a.uid);
      const final=await io.getUser(a.uid);
      reqd(disabledAccount(final,a,matchGate(g,run,true)||matchGate(g,run,false)?run.startedAtMs:old.startedAtMs),'auth-revocation-not-confirmed');
      return 'disabled';
    };
    const result=await Promise.allSettled([disableControl(),disableGrants(),...PAIR.map(disableAccount),io.analyticsClosed()]);
    const facts=Object.fromEntries(['control','disabledGrants','P1','P2','analyticsOff'].map((k,i)=>[k,result[i].status==='fulfilled'?result[i].value:code(result[i].reason)]));
    return {phase:'qa-window-revocation',confirmed:result.every(x=>x.status==='fulfilled')&&facts.analyticsOff===true,...facts};
  }
  return {preflight,activate,evidence,close};
}

async function connect(){
  reqd(!process.env.FIRESTORE_EMULATOR_HOST&&!process.env.FIREBASE_AUTH_EMULATOR_HOST,'unexpected-emulator');
  const cli=createRequire(join(process.env.APPDATA??'','npm/node_modules/firebase-tools/lib/auth.js'));
  await cli('./requireAuth.js').requireAuth({project:PROJECT,projectRoot:ROOT,...cli('./auth.js').getProjectDefaultAccount(ROOT)});
  const token=cli('./apiv2.js').getAccessToken;
  const sdk=createRequire(join(RELEASE,'backend/cloud/package.json'));
  const {initializeApp,deleteApp}=sdk('firebase-admin/app'),{getAuth}=sdk('firebase-admin/auth');
  const app=initializeApp({projectId:PROJECT,credential:{getAccessToken:async()=>({access_token:await token(),expires_in:300})}},'structural-web-qa-window-2');
  const auth=getAuth(app), docs=`projects/${PROJECT}/databases/(default)/documents`, base=`https://firestore.googleapis.com/v1/${docs}`;
  async function request(url,body,missing=false){
    const r=await fetch(url,{headers:{Authorization:'Bearer '+await token(),...(body?{'Content-Type':'application/json'}:{})},
      method:body?'POST':'GET',...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
    if(missing&&r.status===404)return null;
    reqd(r.ok,`${body?'lease-write':'preflight-read'}-http-${r.status}`);return r.json();
  }
  async function get(path,...mask){
    const fields=new URLSearchParams(mask.map(f=>['mask.fieldPaths',f]));
    const doc=await request(`${base}/${path}?${fields}`,null,true);
    return doc?{createTime:doc.createTime,updateTime:doc.updateTime,value:Object.fromEntries(Object.entries(doc.fields??{}).map(([k,v])=>[k,unwrap(v)]))}:null;
  }
  return {get,analyticsClosed:async()=>((await get('conversation_analytics_rollout/v1_reciprocity','enabled'))?.value.enabled===false),
    activeHosting:async()=>(await request(`https://firebasehosting.googleapis.com/v1beta1/sites/${PROJECT}/releases?pageSize=1`)).releases?.[0]?.version?.name,
    fn:name=>request(`https://cloudfunctions.googleapis.com/v2/projects/${PROJECT}/locations/us-central1/functions/${name}?fields=state,serviceConfig(revision)`),
    passwordConfig:()=>request(`https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/config?fields=signIn(email(enabled)),blockingFunctions(triggers),passwordPolicyConfig`),
    getUser:uid=>{reqd(UIDS.includes(uid),'identity-outside-trial');return auth.getUser(uid);},
    updateUser:(uid,change)=>{reqd(UIDS.includes(uid),'identity-outside-trial');return auth.updateUser(uid,change);},
    revoke:uid=>{reqd(UIDS.includes(uid),'identity-outside-trial');return auth.revokeRefreshTokens(uid);},
    commit:writes=>request(`${base}:commit`,{writes:writes.map(w=>{
      reqd((w.path===CONTROL||GRANTS.some(g=>g.path===w.path))&&typeof w.version==='string','write-outside-trial');
      return {update:{name:`${docs}/${w.path}`,fields:Object.fromEntries(Object.entries(w.value).map(([k,v])=>[k,toWire(v)]))},
        currentDocument:{updateTime:w.version},...(w.mask?{updateMask:{fieldPaths:w.mask}}:{})};
    })}),dispose:()=>deleteApp(app)};
}

async function persist(run){
  const handle=await open(RECEIPT,'wx',0o600);
  try {await handle.writeFile(JSON.stringify(run)+'\n');await handle.sync();}
  finally{await handle.close();}
}
async function main(){
  const context=await load(), {hash,plan}=context;
  const [mode,wanted,...extra]=process.argv.slice(2);
  if(mode==='--offline'&&!wanted&&!extra.length){emit({phase:'offline-ready',project:PROJECT,manifestSha256:hash,windowMinutes:25,modelCalls:0});return;}
  reqd(extra.length===0&&['--run','--preflight','--close'].includes(mode)&&wanted===hash,'expected-exact-manifest-sha256');
  const receipt=await readFile(RECEIPT,'utf8').then(JSON.parse,error=>{if(error.code==='ENOENT')return null;throw error;});
  if(mode==='--close')reqd(receipt?.project===PROJECT&&receipt.manifestSha256===hash&&scope.test(receipt.scopeId??'')&&
    receipt.trialId===`web-qa-2-${receipt.scopeId.slice(14)}`&&receipt.expiresAtMs-receipt.startedAtMs===plan.windowMs,'no-matching-local-lease-receipt');
  else reqd(!receipt,'window-already-attempted-no-restart');
  if(mode==='--run')reqd(process.stdin.isTTY&&process.stdout.isTTY,'interactive-terminal-required');
  const io=await connect(), api=operations(io,context), stop=new AbortController();
  const interrupt=()=>stop.abort();process.on('SIGINT',interrupt);process.on('SIGTERM',interrupt);
  let run,timer,rl,out,passwords,muted=false;
  const shutdown=async row=>{const result=await api.close(row);emit(result);reqd(result.confirmed,'cleanup-not-confirmed-use-close');};
  try{
    if(mode==='--close'){await shutdown(receipt);return;}
    await api.preflight();emit({phase:'read-only-preflight-passed',project:PROJECT,priorWindow:'closed',manifestSha256:hash});
    if(mode==='--preflight')return;
    out=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk,encoding);callback();}});
    rl=createInterface({input:process.stdin,output:out,terminal:true,historySize:0});rl.on('SIGINT',interrupt);
    const question=s=>rl.question(s,{signal:stop.signal});
    const password=async label=>{process.stdout.write(label);muted=true;try{return await question('');}finally{muted=false;process.stdout.write('\n');}};
    passwords=[await password('Parola noua P1 (10 caractere: 7 cifre + o majuscula + o minuscula + punct (.) sau virgula (,)): '),
      await password('Parola noua P2 (acelasi format, diferita de P1): ')];
    reqd(passwords.every(validPassword)&&passwords[0]!==passwords[1],'choose-two-different-10-character-passwords');
    if(await question('Aprobi o singura fereastra noua de 25 min pentru P1/P2 si o camera QA in vibelink3-888ba? Scrie APROB PILOT: ')!=='APROB PILOT')return;
    const baseline=await api.preflight();if(stop.signal.aborted)return;
    const suffix=randomUUID(),startedAtMs=Date.now();
    const next={project:PROJECT,manifestSha256:hash,scopeId:`structural-qa-${suffix}`,trialId:`web-qa-2-${suffix}`,startedAtMs,expiresAtMs:startedAtMs+WINDOW};
    await persist(next);run=next;timer=setTimeout(interrupt,Math.max(1,run.expiresAtMs-Date.now()));
    await api.activate(run,baseline,passwords,stop.signal);
    emit({phase:'access-open',url:URL_PILOT,P1:PAIR[0].email,P2:PAIR[1].email,expiresAtMs:run.expiresAtMs,modelCalls:0});
    while(!stop.signal.aborted){
      const input=await question('VERIFICA = stare camera/ID/confirmari; INCHIDE = revoca accesul: ');
      if(input==='INCHIDE')break;
      if(input==='VERIFICA')emit(await api.evidence(run));
    }
  }catch(e){if(!stop.signal.aborted)throw e;}
  finally{
    clearTimeout(timer);passwords?.fill('');rl?.close();out?.end();
    try {if(run)await shutdown(run);}finally{process.off('SIGINT',interrupt);process.off('SIGTERM',interrupt);await io.dispose();}
  }
}

export { operations, matchGate, initialState, validPassword };
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))main().catch(e=>{emit({phase:'stopped',code:code(e)});process.exitCode=1;});
