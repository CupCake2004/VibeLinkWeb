import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createAccountAnalysisSession} from '../../../../frontend/analytics/analytics.account-window.mjs';
import {createReciprocityAudience} from '../../../../frontend/analytics/analytics.v1.mjs';

const require = createRequire(new URL('../../../../functions/package.json',import.meta.url));
const {readReciprocityPilot, CONTROL, GRANTS} = require('./conversation.reciprocity-pilot');
const {getConversationReciprocityPageV1} = require('./conversation.reciprocity-pilot.functions');
const p1 = 'qa-direct-one', p2 = 'qa-direct-two', instant = 1_800_000_000_000, rolloutId = 'beta-2026-01';
const token = {email_verified:true,firebase:{sign_in_provider:'password'}};
const grant = (uid, expiresAtMs=instant+120_000) => ({uid, schemaVersion:1, enabled:true, expiresAtMs,rolloutId});
const denied = e => e.code === 'permission-denied' && e.reason === 'reciprocity-pilot-unavailable';
function fixture(){
  const rows = new Map(), reads = [];
  const docs = path => ({path});
  let txCount = 0;
  const db = {doc:docs,collection(path){return {orderBy(){return {limit(){return {path,query:true};}};}};},
    async runTransaction(fn){
      const tx = ++txCount;
      return fn({async get({path,query}){reads.push([tx,path]);return query?{docs:[]}:{data:()=>rows.get(path)};}});
    }};
  const access = (uid=p1,data={mode:'access'},claims=token) => readReciprocityPilot({db,auth:{uid,token:claims},data,now:()=>instant});
  return {rows,reads,access};
}

test('App Check is required by the callable wrapper; rollout denied by default, even with V2',async()=>{
  assert(getConversationReciprocityPageV1.__endpoint.callableTrigger);
  const wrapper=await readFile(new URL('../../../../functions/conversation.reciprocity-pilot.functions.js',import.meta.url),'utf8');
  assert.match(wrapper,/getConversationReciprocityPageV1 = onCall\(\{[^}]*enforceAppCheck:\s*true/s);
  const {rows,reads,access}=fixture();
  rows.set(`conversation_v2_pilots/${p1}`,grant(p1));
  await assert.rejects(access(p1,{cursor:null,generation:null}),denied);
  assert(!reads.some(([,path])=>path.includes('analysis_sources')));
  await assert.rejects(access(undefined,{mode:'access'},{email_verified:false}),denied);
  await assert.rejects(access(p1,{uid:p2}),e=>e.code==='invalid-argument');
});

test('grant is bound to Auth UID and rollout; expiry, revoke, pause and inactive accounts deny independently',async()=>{
  const {rows,reads,access}=fixture();
  rows.set(CONTROL,{schemaVersion:1,enabled:true,rolloutId});
  rows.set(`conversation_v2_pilots/${p1}`,grant(p1,instant+45_000));
  rows.set(`${GRANTS}/${p1}`,grant(p1));
  rows.set(`conversation_v2_pilots/${p2}`,grant(p2));
  assert.deepEqual(await access(),{leaseMs:45_000});
  assert(!reads.some(([,path])=>path.includes('analysis_sources')));
  await assert.rejects(access(p2),denied);
  await assert.rejects(access(p1,{mode:'access'},{...token,firebase:{sign_in_provider:'anonymous'}}),denied);
  const page=await access(p1,{cursor:null,generation:null});
  assert.equal(page.schemaVersion,2);
  const [lastTx]=reads.at(-1),inTransaction=reads.filter(([tx])=>tx===lastTx).map(([,path])=>path);
  assert(inTransaction.includes(CONTROL)&&inTransaction.includes(`${GRANTS}/${p1}`)&&
    inTransaction.includes(`conversation_memberships/${p1}/analysis_sources`));
  assert(!inTransaction.some(path=>path.includes(p2)));
  for(const stale of [{...grant(p1),expiresAtMs:instant},{...grant(p1),enabled:false},{...grant(p1),rolloutId:'old-rollout'},
    {...grant(p1),uid:p2}]){
    rows.set(`${GRANTS}/${p1}`,stale);
    await assert.rejects(access(),denied);
  }
  rows.set(`${GRANTS}/${p1}`,grant(p1));
  rows.set(`user_account_lifecycle/${p1}`,{status:'deactivated'});
  await assert.rejects(access(),denied);
  rows.delete(`user_account_lifecycle/${p1}`);
  rows.delete(`conversation_v2_pilots/${p1}`);
  await assert.rejects(access(),denied);
  rows.set(`conversation_v2_pilots/${p1}`,grant(p1));
  rows.set(CONTROL,{schemaVersion:1,enabled:false,rolloutId});
  await assert.rejects(access(),denied);
});

test('a displayed value clears at lease expiry even if revalidation cannot finish',async()=>{
  let listener;
  const ended = new Promise(resolve=>{listener=resolve;});
  const phases = [];
  const session=createAccountAnalysisSession({getCurrentOwner:()=>p1,ownerAllowed:()=>true,includeRhythm:false,
    fetchPage:async()=>({schemaVersion:2,source:'conversation-service-v2',window:'page',generation:0,sources:[],
      examinedSources:0,hasMore:false}),
    openStore:()=>assert.fail('no local summary reads without rooms'),
    checkPilotAccess:async()=>phases.includes('ready')?new Promise(()=>{}):{leaseMs:100},
    onChange:({phase})=>{phases.push(phase);if(phase==='denied')listener();}
  });
  try{
    await session.setOwner(p1);
    void session.recheckAccess();
    await ended;
    assert.deepEqual(phases,['loading','ready','denied']);
  }finally{session.destroy();}
});

test('the normal Analytics view stays for excluded accounts and returns when the pilot is revoked',async()=>{
  let current=p1, allow=false, revoke;
  const transitions=[];
  const audience=createReciprocityAudience({getCurrentUid:()=>current,
    checkAccess:async()=>{if(!allow)throw Error('permission-denied');return {leaseMs:60_000};},
    mountRegular:()=>{transitions.push('normal');return ()=>transitions.push('stop-normal');},
    mountPilot:stop=>{transitions.push('pilot');revoke=stop;return ()=>transitions.push('stop-pilot');}
  });
  await audience.setUser({uid:p1,emailVerified:true});
  assert.deepEqual(transitions,['normal']);
  allow=true;
  await audience.setUser({uid:p1,emailVerified:true});
  assert.deepEqual(transitions,['normal','stop-normal','pilot']);
  revoke();
  assert.deepEqual(transitions,['normal','stop-normal','pilot','stop-pilot','normal']);
  current=p2;
  await audience.setUser({uid:p2,emailVerified:false});
  audience.destroy();
  assert.deepEqual(transitions,['normal','stop-normal','pilot','stop-pilot','normal','stop-normal']);
});

test('a permission from an old identity cannot mount the pilot in a new session',async()=>{
  let current=p1, resolveAccess;
  const audience=createReciprocityAudience({getCurrentUid:()=>current,
    checkAccess:()=>new Promise(resolve=>{resolveAccess=resolve;}),
    mountRegular:()=>()=>{},mountPilot:()=>assert.fail('stale permit must not mount')});
  const waiting=audience.setUser({uid:p1,emailVerified:true});
  current=p2;audience.reset();
  resolveAccess({leaseMs:60_000});
  await waiting;
  audience.destroy();
});
