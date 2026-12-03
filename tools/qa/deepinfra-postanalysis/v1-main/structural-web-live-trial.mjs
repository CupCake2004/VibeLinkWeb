// Owner-attended, one-room production smoke test. No deploy, account changes,
// grant changes, models or transcript collection. The only write target is CONTROL.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';

const HERE = new URL('./', import.meta.url), ROOT = fileURLToPath(new URL('../../../../', HERE));
const RELEASE = join(ROOT,'output/private-evaluation/2026-11-30-analytics-v1-production-pilot/structural-web-home-fix-AzU8Ys');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(bytes.toString());
const manifestFile = new URL('structural-web-live-trial.manifest.json', HERE);
const emit = row => console.log(JSON.stringify(row));
const requireThat = (ok, code) => { if (!ok) throw Error(code); };
const validUid = uid => typeof uid === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(uid);
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(id);
const samePair = (a,b) => Array.isArray(a) && a.length === 2 && a[0] !== a[1] && b.every(uid=>a.includes(uid));
const fromWire = value => 'arrayValue' in value ? (value.arrayValue.values ?? []).map(fromWire) :
  'integerValue' in value ? Number(value.integerValue) : value.stringValue ?? value.booleanValue ?? null;
const wireFields = data => Object.fromEntries(Object.entries(data).map(([k,v])=>[k,
  Array.isArray(v)?{arrayValue:{values:v.map(stringValue=>({stringValue}))}}:
    typeof v==='number'?{integerValue:String(v)}:typeof v==='boolean'?{booleanValue:v}:{stringValue:v},
]));

async function loadPlan() {
  const bytes = await readFile(manifestFile), plan = json(bytes);
  requireThat(plan.project==='vibelink3-888ba' && plan.control==='conversation_structural_web/v1' &&
    plan.windowMs===25*60_000 && plan.roomMinutes===15 && plan.messages.length===3 &&
    plan.accessChanges.length===1 && plan.accessChanges[0]===plan.control && plan.modelCalls===0,'manifest-scope-mismatch');
  for (const [file, hash] of Object.entries(plan.localFiles)) {
    assert.match(file,/^structural-web-live-[a-z.-]+$/);
    requireThat(sha(await readFile(new URL(file,HERE)))===hash,'qa-file-hash-mismatch');
  }
  const deploy = await readFile(join(RELEASE,'manifest.json'));
  const published = json(await readFile(join(RELEASE,'structural-live-verification.json')));
  requireThat(sha(deploy)===plan.releaseManifestSha256 && published.version===plan.version &&
    published.structuralAccess==='closed' && published.analyticsV1==='closed' && published.verifiedFunctions.includes(plan.callable),
    'publication-receipt-mismatch');
  return { plan, hash:sha(bytes), targets:json(deploy).backend.targets };
}

async function cloud(plan) {
  requireThat(!process.env.FIRESTORE_EMULATOR_HOST && !process.env.FIREBASE_AUTH_EMULATOR_HOST,'unexpected-emulator');
  const local = createRequire(import.meta.url);
  let cliPath; try { cliPath=local.resolve('firebase-tools/lib/auth.js'); }
  catch { cliPath=join(process.env.APPDATA ?? '', 'npm/node_modules/firebase-tools/lib/auth.js'); }
  const cli=createRequire(cliPath);
  await cli('./requireAuth.js').requireAuth({project:plan.project,projectRoot:ROOT,...cli('./auth.js').getProjectDefaultAccount(ROOT)});
  const token=cli('./apiv2.js').getAccessToken;
  const docs=`projects/${plan.project}/databases/(default)/documents`;
  const base=`https://firestore.googleapis.com/v1/${docs}`;
  async function req(url,{method='GET',body,missing=false,label}={}) {
    const r=await fetch(url,{method,signal:AbortSignal.timeout(15000),redirect:'error',
      headers:{Authorization:'Bearer '+await token(),...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{})});
    if(missing && r.status===404)return null;
    requireThat(r.ok,`${label??'cloud-read'}-http-${r.status}`);
    return r.json();
  }
  const get=async(path,...fields)=>{
    assert.match(path,/^[\w-]+(?:\/[\w-]+)+$/);
    const query=new URLSearchParams(fields.map(k=>['mask.fieldPaths',k]));
    const obj=await req(`${base}/${path}?${query}`,{missing:true,label:'firestore-read'});
    return obj ? {updateTime:obj.updateTime,value:Object.fromEntries(Object.entries(obj.fields??{}).map(([k,v])=>[k,fromWire(v)]))} : null;
  };
  // Only called with the exact control path, never a participant grant.
  const control=()=>get(plan.control,'enabled','schemaVersion','scopeId','participants','roomId','expiresAtMs');
  const commit=async(fields,currentDocument,mask)=>req(`${base}:commit`,{method:'POST',label:'structural-control-write',body:{writes:[{
    update:{name:`${docs}/${plan.control}`,fields:wireFields(fields)},currentDocument,...(mask?{updateMask:{fieldPaths:mask}}:{}),
  }]}});
  const analytics=async()=>requireThat((await get('conversation_analytics_rollout/v1_reciprocity','enabled'))?.value.enabled===false,'analytics-v1-not-confirmed-off');
  const accounts=async(pair)=>{
    const data=await req(`https://identitytoolkit.googleapis.com/v1/projects/${plan.project}/accounts:lookup?fields=users(localId,emailVerified,disabled,providerUserInfo(providerId))`,
      {method:'POST',body:{localId:pair},label:'auth-read'});
    requireThat(data.users?.length===2,'pair-not-found-in-production');
    const now=Date.now();
    for (const [i,uid] of pair.entries()){
      const tag=`p${i+1}`, user=data.users.find(u=>u.localId===uid);
      requireThat(user?.emailVerified===true && user.disabled!==true && user.providerUserInfo?.some(p=>p.providerId && p.providerId!=='anonymous'),`${tag}-auth-ineligible`);
      const [v2,e2ee,member,lifecycle,wallet]=await Promise.all([
        ...['v2','e2ee'].map(k=>get(`conversation_${k}_pilots/${uid}`,'uid','enabled','schemaVersion','expiresAtMs')),
        get(`conversation_memberships/${uid}`,'status'),get(`user_account_lifecycle/${uid}`,'status'),
        get(`conversation_wallets/${uid}`,'uid','schemaVersion','availableMinutes','reservedMinutes','spentMinutes','currentStreak','lastStreakDay'),
      ]);
      for (const [k,r] of [['v2',v2],['e2ee',e2ee]])requireThat(r?.value.schemaVersion===1 && r.value.uid===uid && r.value.enabled===true &&
        Number.isSafeInteger(r.value.expiresAtMs) && r.value.expiresAtMs>=now+plan.windowMs+60_000 && r.value.expiresAtMs<=now+30*24*60*60_000,`${tag}-${k}-grant-ineligible`);
      requireThat(!member || ['ended','cancelled','expired'].includes(member.value.status),`${tag}-membership-not-terminal`);
      requireThat(!['deactivated','pending_deletion','processing_deletion'].includes(lifecycle?.value.status),`${tag}-account-inactive`);
      const w=wallet?.value;
      requireThat(!wallet || (w.uid===uid && [1,2].includes(w.schemaVersion) &&
        ['availableMinutes','reservedMinutes','spentMinutes','currentStreak'].every(k=>Number.isSafeInteger(w[k])&&w[k]>=0) &&
        (w.lastStreakDay===null || /^\d{4}-\d{2}-\d{2}$/.test(w.lastStreakDay??'')) &&
        w.availableMinutes+(w.schemaVersion===1?w.spentMinutes:0)>=plan.roomMinutes),`${tag}-time-bank-ineligible`);
    }
  };
  async function preflight(pair,targets) {
    const [existing,releases,active]=await Promise.all([
      control(),req(`https://firebasehosting.googleapis.com/v1beta1/sites/${plan.project}/releases?pageSize=1`,{label:'hosting-read'}),
      Promise.all(targets.map(name=>req(`https://cloudfunctions.googleapis.com/v2/projects/${plan.project}/locations/us-central1/functions/${name}?fields=state,serviceConfig(revision)`,{label:'functions-read'}))),
      analytics(),accounts(pair),
    ]);
    requireThat(!existing,'pilot-control-already-exists-stop');
    requireThat(releases.releases?.[0]?.version?.name===plan.version,'hosting-version-changed');
    const receipt=json(await readFile(join(RELEASE,'functions-source-deploy-receipt.json')));
    requireThat(active.every((f,i)=>f.state==='ACTIVE' && f.serviceConfig?.revision &&
      f.serviceConfig.revision===(targets[i]===plan.callable?plan.callableRevision:receipt.verified[targets[i]]?.revision)), 'function-revision-changed');
  }
  async function evidence(lease) {
    const record=(await control())?.value;
    requireThat(record?.scopeId===lease.scopeId && samePair(record.participants,lease.participants),'lease-ownership-changed');
    if(!record.roomId)return {phase:'room-proof',status:'not-created'};
    requireThat(validId(record.roomId),'invalid-bound-room');
    const roomId=record.roomId;
    const room=(await get(`conversation_sessions/${roomId}`,'status','encryptionMode','structuralScope','participants','messageCount','encryptedMessageCount','contentRevision'))?.value;
    requireThat(room?.structuralScope===lease.scopeId && samePair(room.participants,lease.participants),'room-binding-mismatch');
    const receipts=room.status==='ended' ? await Promise.all(lease.participants.map(async(uid)=>{
      const v=(await get(`conversation_memberships/${uid}/analysis_sources/${roomId}`,'uid','roomId','status','messageCount','contentRevision'))?.value;
      return v?.uid===uid && v.roomId===roomId && v.status==='ended' && v.messageCount===room.messageCount && v.contentRevision===room.contentRevision;
    })) : [false,false];
    return {phase:'room-proof',roomId,status:room.status,e2ee:room.encryptionMode==='e2ee-v1',messageCount:room.messageCount,
      encryptedCount:room.encryptedMessageCount,receipts:{P1:receipts[0],P2:receipts[1]}};
  }
  async function close(lease) {
    const before=await control();
    if(!before)return {phase:'revocation',confirmed:true,control:'absent'};
    const safe=row=>row?.value.schemaVersion===1 && row.value.scopeId===lease.scopeId &&
      row.value.expiresAtMs===lease.expiresAtMs && (!lease.participants || samePair(row.value.participants,lease.participants));
    requireThat(safe(before),'refuse-to-edit-another-scope');
    if(before.value.enabled===true)await commit({enabled:false},{updateTime:before.updateTime},['enabled']);
    const after=await control();
    requireThat(safe(after) && after.value.enabled===false,'revocation-not-confirmed');
    return {phase:'revocation',confirmed:true,control:'disabled'};
  }
  return {preflight,evidence,close,analytics,
    open:lease=>commit({schemaVersion:1,enabled:true,...lease},{exists:false})};
}

async function main() {
  const prepared=await loadPlan();const {plan,hash,targets}=prepared;
  const [mode,expected,...args]=process.argv.slice(2);
  if(mode==='--offline' && !expected){emit({phase:'offline-ready',project:plan.project,manifestSha256:hash,windowMinutes:25,modelCalls:0});return;}
  requireThat(hash===expected,'expected-exact-manifest-sha256');
  requireThat(['--preflight','--run','--revoke'].includes(mode),'unknown-command');
  requireThat(mode==='--revoke' ? args.length===2 && validId(args[0]) && Number.isSafeInteger(+args[1]) :
    args.length===2 && args.every(validUid) && args[0]!==args[1],'invalid-command-arguments');
  const api=await cloud(plan);
  if(mode==='--revoke'){emit(await api.close({scopeId:args[0],expiresAtMs:+args[1]}));return;}
  await api.preflight(args,targets);
  emit({phase:'read-only-preflight-passed',P1:'eligible',P2:'eligible',access:'closed',manifestSha256:hash,project:plan.project});
  if(mode==='--preflight')return;
  requireThat(process.stdin.isTTY,'interactive-owner-approval-required');
  const rl=createInterface({input:process.stdin,output:process.stdout});
  const stop=new AbortController();let lease, timer, openConfirmed=false;
  const interrupt=()=>stop.abort();
  rl.on('SIGINT',interrupt);process.on('SIGINT',interrupt);process.on('SIGTERM',interrupt);
  try{
    const approval=await rl.question('Confirmi că P1 și P2 din comandă sunt cele două conturi sintetice aprobate? Deschizi o singură cameră, max. 25 min, în vibelink3-888ba. Scrie APROB: ',{signal:stop.signal});
    if(approval!=='APROB')return;
    await api.preflight(args,targets);
    if(stop.signal.aborted)return;
    lease={scopeId:`structural-qa-${randomUUID()}`,participants:args,expiresAtMs:Date.now()+plan.windowMs};
    timer=setTimeout(interrupt,plan.windowMs);
    emit({phase:'lease-intent',scopeId:lease.scopeId,expiresAtMs:lease.expiresAtMs});
    await api.open(lease);
    openConfirmed=true;
    emit({phase:'access-open',url:plan.url,expiresAtMs:lease.expiresAtMs,modelCalls:0});
    while(!stop.signal.aborted){
      const choice=await rl.question('Scrie VERIFICA după încheiere pentru ID și recepții; INCHIDE după verificarea rezumatelor: ',{signal:stop.signal});
      if(choice==='VERIFICA')emit(await api.evidence(lease));
      if(choice==='INCHIDE')break;
    }
  }catch(error){if(!stop.signal.aborted)throw error;}
  finally{
    clearTimeout(timer);rl.close();
    try { if(lease){
      const closed=await api.close(lease);
      if(!openConfirmed && closed.control==='absent')emit({...closed,confirmed:false,code:'open-outcome-not-verified'});
      else emit(closed);
      await api.analytics();
    } }
    finally{process.off('SIGINT',interrupt);process.off('SIGTERM',interrupt);}
  }
}

main().catch(error=>{
  const message=String(error?.message??'unexpected');
  emit({phase:'stopped',code:/^[a-z0-9-]{1,100}$/.test(message)?message:'local-or-cloud-error'});
  process.exitCode=1;
});
