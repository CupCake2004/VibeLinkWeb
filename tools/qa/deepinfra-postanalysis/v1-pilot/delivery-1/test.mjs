import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {setImmediate as flush} from 'node:timers/promises';
import {watchPilotDelivery, DELIVERY_CHECK_LIMIT, DELIVERY_WATCH_MS} from '../../../../../frontend/analysis/direct-base/pilot/delivery.mjs';
import {DIRECT_QA_UIDS} from '../../../../../frontend/analysis/direct-base/pilot/gate.mjs';
import {PROFILE} from '../../../../../frontend/analysis/direct-base/profile.mjs';
import {DIRECT_RESULT_VERSION} from '../../../../../frontend/analysis/direct-base/results.mjs';
import {VERSION as PARSER_VERSION} from '../../../../../frontend/analysis/direct-base/parser-v3.mjs';
import {createDirectAppStore} from '../../../../../frontend/crypto/postanalysis-direct-app-store.mjs';
import {sealPersonal} from '../../../../../functions/postanalysis-direct/relay.mjs';
import {MetaDb, vault} from '../../v1-local/fixtures.mjs';
import ro from '../../../../../frontend/analysis/direct-base/pilot/delivery-copy.ro.mjs';
import en from '../../../../../frontend/analysis/direct-base/pilot/delivery-copy.en.mjs';

const [uid, peer] = DIRECT_QA_UIDS;
const roomId = 'qa_delivery_test_room';
const binding = {audience: uid, roomId, fixtureId: roomId, revision: 1, role: 'P1', snapshotDigest: 'a'.repeat(64), state: 'pending'};
const envelope = {aad: 'mock'};

function deferred() {
  let resolve;
  return {promise: new Promise(ok => {resolve = ok;}), resolve};
}

function fixture({replies = [], initial = binding, existing = null, store = null, owner = uid} = {}) {
  let at = 0, active = true, saved = existing, local = initial, next = 0;
  const calls = [], states = [], writes = [], events = [], timers = new Map();
  const localStore = store || {
    session: async () => local,
    get: async () => saved,
    async accept(id, value, current, bound) {
      assert(current()); assert.equal(id, roomId); assert.equal(value, envelope); assert.deepEqual(bound, local);
      writes.push(value); saved = {value};
    },
  };
  const stop = watchPilotDelivery({uid: owner, store: localStore, isCurrent: () => active, clock: () => at,
    readStatus: async id => { calls.push(id); const reply = replies[calls.length - 1] ?? {state: 'processing'}; return typeof reply === 'function' ? reply() : reply; },
    onState: st => states.push(st), onSaved: () => events.push('saved'),
    schedule: (run, delay) => {assert.equal(timers.size, 0); timers.set(++next, {run, delay}); return next;},
    unschedule: id => timers.delete(id),
  });
  return {calls, states, writes, events, timers, stop, rebind: b => {local = b;}, deactivate: () => {active = false;},
    advance: async override => {
      const [id, timer] = timers.entries().next().value; timers.delete(id);
      at += override ?? timer.delay; timer.run(); await flush();
    }};
}

test('receiver can wait in Analytics through pending and processing and save the terminal result once', async () => {
  const q = fixture({replies: [{state:'pending'}, {state:'processing', envelope}, {state:'complete', envelope}]});
  await flush(); assert.deepEqual(q.states, ['checking','waiting']); assert.equal([...q.timers.values()][0].delay, 15_000);
  await q.advance(); assert.equal([...q.timers.values()][0].delay, 30_000); assert.equal(q.writes.length, 0);
  await q.advance(); assert.deepEqual(q.calls, Array(3).fill(roomId)); assert.equal(q.writes.length, 1);
  assert.deepEqual(q.events, ['saved']); assert.equal(q.states.at(-1), 'saved'); assert.equal(q.timers.size, 0);
});

test('an existing local final result needs no cloud access on reopen', async () => {
  const q = fixture({existing:{directResult:{}}, initial:{...binding,state:'complete'}});
  await flush(); assert.equal(q.states.at(-1),'local'); assert.deepEqual(q.calls,[]);
});

test('a saved processing snapshot can be superseded by a partial terminal result with correct state', async () => {
  const q=fixture({existing:{directResult:{}},initial:{...binding,state:'processing'},replies:[{state:'partial',envelope}]});
  await flush(); assert.equal(q.states.at(-1),'saved-partial'); assert.equal(q.writes.length,1); assert.equal(q.timers.size,0);
});

for (const [reply, expected] of [
  [{state:'unavailable',reason:'pilot-delivery-expired'},'expired'],
  [{state:'unavailable',reason:'pilot-setup-incomplete',missing:['approvalExpired']},'expired'],
  [{state:'unavailable',reason:'pilot-setup-incomplete',missing:['control']},'not-enabled'],
  [{state:'cancelled',envelope},'cancelled'], [{state:'complete'},'unavailable'],
  [() => {throw Object.assign(Error('denied'),{details:{reason:'pilot-bilateral-consent-required'}});},'not-authorized'],
  [() => {throw Object.assign(Error('offline'),{code:'functions/deadline-exceeded'});},'unavailable'],
]) test('terminal status stops checking and never saves: '+expected, async () => {
  const q=fixture({replies:[reply]}); await flush();
  assert.equal(q.states.at(-1),expected); assert.equal(q.timers.size,0); assert.equal(q.writes.length,0);
});

test('two limits bound status calls even if the job never begins', async () => {
  const q=fixture(); await flush();
  for(let i=0;q.timers.size&&i<=DELIVERY_CHECK_LIMIT;i++) await q.advance();
  assert(q.calls.length>2&&q.calls.length<=DELIVERY_CHECK_LIMIT); assert.equal(q.states.at(-1),'watch-ended');
  assert.equal(q.timers.size,0); assert.equal(q.writes.length,0);
  const late=fixture(); await flush(); await late.advance(DELIVERY_WATCH_MS);
  assert.equal(late.calls.length,1); assert.equal(late.states.at(-1),'watch-ended');
});

test('no snapshot, foreign owner and local cancellation cannot call status', async () => {
  for (const initial of [null,{...binding,audience:peer},{...binding,state:'cancelled'}]) {
    const q=fixture({initial}); await flush(); assert.deepEqual(q.calls,[]); assert.equal(q.timers.size,0);
  }
});

test('leaving Analytics cancels the next scheduled read', async () => {
  const q=fixture(); await flush(); assert.equal(q.timers.size,1); q.stop(); assert.equal(q.timers.size,0);
});

for(const change of ['dispose','account','room','local-cancel'])test('late response cannot save after '+change, async () => {
  const gate=deferred(),q=fixture({replies:[()=>gate.promise]}); await flush(); assert.equal(q.calls.length,1);
  if(change==='dispose')q.stop(); if(change==='account')q.deactivate();
  if(change==='room')q.rebind({...binding,roomId:'another_qa_room',fixtureId:'another_qa_room'});
  if(change==='local-cancel')q.rebind({...binding,state:'cancelled'});
  gate.resolve({state:'complete',envelope}); await flush(); assert.equal(q.writes.length,0); assert.equal(q.timers.size,0);
});

async function withEncryption() {
  const database=new MetaDb(), {key}=await vault(uid,database), store=createDirectAppStore({database,key,uid});
  await store.remember(binding);
  const spki=await store.deliveryKey(roomId);
  const value={audience:uid,roomId,revision:1,role:'P1',snapshotDigest:binding.snapshotDigest,directResult:{
    version:DIRECT_RESULT_VERSION,profile:PROFILE.version,parser:PARSER_VERSION,owner:'P1',
    conversationId:roomId,snapshotDigest:binding.snapshotDigest,productScoresEnabled:false,globalScore:null,analyses:[],
  }};
  return {store,database,value,spki};
}
async function until(p) { for(let i=0;i<100;i++){if(p())return;await new Promise(r=>setTimeout(r,5));}assert(p(),'async-test-not-settled'); }

test('real WebCrypto stores only the correctly addressed existing result, without reserving or changing snapshot metadata', async () => {
  const f=await withEncryption(),e=sealPersonal(f.value,roomId,uid,f.spki), q=fixture({store:f.store,replies:[{state:'complete',envelope:e}]});
  await until(()=>q.states.at(-1)==='saved'); assert.deepEqual(await f.store.get(roomId),f.value);
  assert.deepEqual(await f.store.session(),binding); assert.equal(f.database.values.has('direct-app-emulator-1:'+roomId+':job'),false);
  assert(f.database.values.get('direct-app-emulator-1:'+roomId+':result').ciphertext instanceof Uint8Array);
});

for (const change of ['peer','digest','revoked']) test('real vault rejects '+change+' without publishing a result', async () => {
  const f=await withEncryption();
  const e=sealPersonal(change==='digest'?{...f.value,snapshotDigest:'b'.repeat(64)}:f.value,roomId,change==='peer'?peer:uid,f.spki);
  const gate=deferred(),q=fixture({store:f.store,replies:[()=>gate.promise]}); await until(()=>q.calls.length===1);
  if(change==='revoked')await f.store.revoke(roomId);
  gate.resolve({state:'complete',envelope:e}); await until(()=>q.states.at(-1)!=='checking');
  assert.equal(await f.store.get(roomId),null); assert.equal(q.events.length,0);
});

test('app loads delivery only for Analytics QA, and its transport never accepts an action/source from recovery', async () => {
  const app=await readFile('frontend/app/app.script.js','utf8'),view=await readFile('frontend/analysis/direct-base/pilot/delivery-view.mjs','utf8');
  assert.match(app,/name === 'analytics' && directPilotRequested\(\)/);
  assert.match(app,/if \(pageId !== 'analytics'\) \{\s*disposePilotDelivery\(\)/);
  assert.match(view,/directQaOwner\(uid\)/); assert.match(view,/status\(\{action: 'status', roomId\}\)/);
  assert.doesNotMatch(view,/action: '(key|consent|analyse|revoke|cancel)'/); assert.deepEqual(Object.keys(ro).sort(),Object.keys(en).sort());
});
