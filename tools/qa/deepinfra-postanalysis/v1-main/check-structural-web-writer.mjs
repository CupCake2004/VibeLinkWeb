// Isolated browser integration: real bundled E2EE/OPFS and IndexedDB,
// existing backend services on in-memory Firestore, no Firebase/network writes.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

assert(process.argv[2], 'Pass the staged writer directory');
const root = fileURLToPath(new URL('../../../../', import.meta.url)), stage = resolve(process.argv[2]);
const req = createRequire(import.meta.url);
const { chromium } = req(join(root, 'output/private-evaluation/analytics-v1-browser-deps/node_modules/playwright'));
const { createMemoryFirestore } = req(join(root, '../Documentatii si teste/VibeLinkWeb/tests-backend/fixtures/conversation-firestore.cjs'));
const { createE2eeKeyService } = req(join(root, 'functions/conversation.e2ee.keys.js'));
const { createE2eeMailboxService } = req(join(root, 'functions/conversation.e2ee.service.js'));
const { createConversationService } = req(join(root, 'functions/conversation.service.js'));
const manifestBytes = await readFile(join(stage, 'manifest.json'));
const manifest = JSON.parse(manifestBytes), sha = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(manifest.eligibleForDeploy, false);
const assets = new Map();
for (const { path, sha256 } of manifest.files) {
  const bytes = await readFile(join(stage, 'overlay', path)); assert.equal(sha(bytes), sha256, path); assets.set(path, bytes);
}
const analytics = join(root, 'output/private-evaluation/2026-11-30-analytics-v1-production-pilot/frontend-uIuprA');
const active = JSON.parse(await readFile(join(analytics, 'manifest.json')));
for (const f of active.files.filter(x => x.path.startsWith('analytics/v1-release/'))) {
  const bytes = await readFile(join(analytics, 'overlay', f.path)); assert.equal(sha(bytes), f.sha256); assets.set(f.path, bytes);
}

const uids = ['writer-fixture-alice','writer-fixture-bob'];
const db = createMemoryFirestore(), keys = createE2eeKeyService({ db });
const mailbox = createE2eeMailboxService({ db }), service = createConversationService({ db });
const docs = (path, uid) => db.seed(`${path}/${uid}`, { schemaVersion: 1, uid, enabled: true, expiresAtMs: Date.now() + 3600000 });
for (const uid of uids) { docs('conversation_v2_pilots',uid); docs('conversation_e2ee_pilots',uid); }
const handler = new Map(Object.entries({
  registerConversationE2eeDevicePilot: (uid,x) => keys.registerPrimary(uid,x),
  uploadConversationE2eePreKeysPilot: (uid,x) => keys.uploadPreKeys(uid,x),
  getConversationE2eePreKeyInventoryPilot: (uid,x) => keys.getInventory(uid,x),
  getConversationE2eeDevicesPilot: (uid,x) => keys.getDevices(uid,x),
  getConversationE2eeIdentityPilot: (uid,x) => keys.getIdentity(uid,x),
  getConversationE2eeIdentityStatusPilot: (uid,x) => keys.getIdentityStatus(uid,x),
  fetchConversationE2eePreKeyBundlePilot: (uid,x) => keys.fetchBundle(uid,x),
  sendConversationE2eeEnvelopePilot: (uid,x) => mailbox.send(uid,x),
  acknowledgeConversationE2eeEnvelopePilot: (uid,x) => mailbox.acknowledge(uid,x),
}));
const origin = 'https://structural-writer-fixture.test';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const networkErrors = [], pages = [], outbound = [];
try {
  for (const uid of uids) {
    const context = await browser.newContext({ serviceWorkers:'block' });
    await context.exposeBinding('writerRelay', (_source, name, data) => {
      assert(handler.has(name), name);
      if (name === 'sendConversationE2eeEnvelopePilot') outbound.push(structuredClone(data));
      return handler.get(name)(uid,data);
    });
    await context.exposeBinding('writerInbox', (_source, roomId, target) => {
      assert.equal(uid,target); assert.match(roomId,/^[A-Za-z0-9_-]{8,128}$/u);
      return db.list(`conversation_sessions/${roomId}/e2ee_envelopes`).filter(x=>x.data.targetUserId===uid)
        .map(x=>({...x.data,serverTimestamp:x.data.createdAtMs}));
    });
    await context.route('**/*', route => {
      const url = new URL(route.request().url()), path = url.pathname.slice(1);
      if (route.request().method()!=='GET' || url.origin!==origin || (path && !assets.has(path))) {
        networkErrors.push('unexpected-request'); return route.abort();
      }
      const type = !path ? 'text/html' : path.endsWith('.wasm') ? 'application/wasm' : 'text/javascript';
      return route.fulfill({ contentType:type, body:!path ? '<!doctype html><title>Writer fixture</title>' : assets.get(path),
        headers:{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'} });
    });
    const page = await context.newPage(); pages.push(page);
    page.on('pageerror', e=>networkErrors.push(e.message));
    await page.goto(origin + '/');
    const ready = await page.evaluate(async uid => {
      const [{ openLocalE2eeClient }, { createConversationE2eeRelay }] = await Promise.all([
        import('/vendor/open-e2ee-10.1.0/conversation-e2ee.mjs'), import('/crypto/conversation-e2ee-relay.mjs'),
      ]);
      const relay = createConversationE2eeRelay({ uid, call: (name,data)=>window.writerRelay(name,data),
        watchInbox(roomId, target, onEnvelope, ready, failed) {
          let active = true, running = false; const received = new Set();
          const poll = async () => {
            if (!active || running) return;
            running = true;
            try { for(const row of await window.writerInbox(roomId,target)) {
              if(!active) break;
              if(!received.has(row.id)) { await onEnvelope(row); received.add(row.id); }
            } } catch(error) { if(active) failed?.(error); }
            finally { running=false; }
          };
          const timer=setInterval(poll,100); ready?.();
          return ()=>{ active=false;clearInterval(timer); };
        },
      });
      return (window.writerCrypto = await openLocalE2eeClient({ uid, relay })).transportReady;
    }, uid);
    assert.equal(ready,true,'actual cryptographic transport not ready');
  }
  assert.equal((await service.matchE2ee(uids[0],{requestId:'writer_fixture_request_p1',durationMinutes:15,mode:'anonymous'})).status,'queued');
  const match = await service.matchE2ee(uids[1],{requestId:'writer_fixture_request_p2',durationMinutes:15,mode:'anonymous'});
  assert.equal(match.status,'active'); assert.equal(match.room.encryptionMode,'e2ee-v1');
  const room = match.room;
  assert.deepEqual([...room.participants].sort(), [...uids].sort());
  for (const [i,page] of pages.entries()) await page.evaluate(async ({uid,room}) => {
    const { openStructuralEncryptedConversation } = await import('/crypto/structural-encrypted-conversation.mjs');
    window.writerSession = await openStructuralEncryptedConversation({ uid,room,localCrypto:window.writerCrypto,onMessages(){} });
    window.writerRoom = room.roomId;
  }, { uid:uids[i],room });
  const messages = ['Fictiv: alegem un panou albastru.', 'Fictiv: pregătesc materialele.', 'Fictiv: aduc și hârtie.'];
  for (const [i,body] of messages.entries()) {
    await pages[i%2].evaluate(body=>window.writerSession.send(body),body);
    await pages[1-i%2].waitForFunction(async count => (await window.writerCrypto.contentStore.list(window.writerRoom)).length===count, i+1);
  }
  assert.equal(outbound.length,3);
  assert(messages.every(text=>!JSON.stringify(outbound).includes(text)), 'cleartext sent through E2EE relay');
  const ended = (await service.end(uids[0], { roomId:room.roomId })).room;
  assert.equal(ended?.status,'ended'); assert.equal(ended.messageCount,3);
  assert.equal((await service.resume(uids[1])).room?.status,'ended');
  const results = [];
  for (const [i,page] of pages.entries()) {
    const result = await page.evaluate(async ({uid,ended,messages}) => {
      const { finalizeStructuralConversation } = await import('/crypto/finalize-structural-conversation.mjs');
      const localCrypto = window.writerCrypto;
      const finalized = await finalizeStructuralConversation({uid,room:ended,serverConfirmed:true,isCurrent:()=>true,
        drain:window.writerSession.close(),localCrypto});
      const count = await localCrypto.contentStore.countRoomMessageRecords(ended.roomId);
      const get = await localCrypto.contentStore.getFacts(ended.roomId);
      const serialized = JSON.stringify(get);
      await localCrypto.close();
      return { finalized:finalized.status,count,status:get?.status,modelFields:['semanticCandidates','demonstrated','windowTiming'].filter(k=>k in get),
        transcriptInSummary:messages.some(text=>serialized.includes(text)),turns:get?.structuralObservations?.reciprocity?.self?.turns };
    }, { uid:uids[i],ended,messages });
    assert.equal(result.finalized,'finalized'); assert.equal(result.count,0); assert.equal(result.status,'factual-only');
    assert.deepEqual(result.modelFields,[]); assert.equal(result.transcriptInSummary,false);
    await page.reload();
    const persisted = await page.evaluate(async ({uid,roomId}) => {
      const [{openReleaseSummaryReader},{projectAccountAnalysis}] = await Promise.all([
        import('/analytics/v1-release/summary-reader.mjs'), import('/analytics/v1-release/analysis/indicators/structural-window.mjs'),
      ]);
      const reader = await openReleaseSummaryReader(uid,()=>true);
      try { const fact = await reader.getFacts(roomId), window = projectAccountAnalysis({roomIds:[roomId]},[fact]);
        return { read:fact?.status, own:fact.structuralObservations.reciprocity.self.turns,
          other:fact.structuralObservations.reciprocity.partner.turns, progress:`${window.completed}/${window.required}`, unlocked:window.unlocked }; }
      finally { reader.close(); }
    }, {uid:uids[i],roomId:room.roomId});
    assert.deepEqual(persisted,{read:'factual-only',own:i===0?2:1,other:i===0?1:2,progress:'1/3',unlocked:false});
    results.push(persisted);
  }
  const partial = await pages[0].evaluate(async uid => {
    const {openLocalConversationStore}=await import('/crypto/structural-conversation-store.mjs');
    const {finalizeStructuralConversation}=await import('/crypto/finalize-structural-conversation.mjs');
    const store=await openLocalConversationStore(uid), roomId='partial-fixture-room';
    const room={roomId,status:'ended',encryptionMode:'e2ee-v1',messageCount:2,endedAtMs:Date.now(),participants:[uid,'writer-fixture-peer']};
    const localCrypto={finishConfirmedRoom:store.finishConfirmedRoom};
    await store.put(roomId,'partial-message-a',{body:'Fictiv incomplet',senderUid:uid,sentAtMs:Date.now()});
    const unconfirmed=await finalizeStructuralConversation({uid,room,serverConfirmed:false,isCurrent:()=>true,localCrypto});
    const before=await store.countRoomMessageRecords(roomId);
    await finalizeStructuralConversation({uid,room,serverConfirmed:true,isCurrent:()=>true,localCrypto});
    const status=(await store.getFacts(roomId)).status,after=await store.countRoomMessageRecords(roomId);
    store.close();return {unconfirmed:unconfirmed.status,before,status,after};
  }, uids[0]);
  assert.deepEqual(partial,{unconfirmed:'not-confirmed',before:1,status:'unavailable',after:0});
  assert.deepEqual(networkErrors,[]);
  const evidence={passed:true,manifestSha256:sha(manifestBytes),scope:'one fake conversation, actual Chrome SDK + OPFS + IndexedDB, simulated Cloud transport',
    e2eeEnvelopes:outbound.length,cleartextSent:false,realFirebase:false,modelCalls:0,results,partial};
  const evidencePath=join(stage,'writer-browser-verification.json');
  try { await writeFile(evidencePath,JSON.stringify(evidence,null,2)+'\n',{flag:'wx'}); }
  catch (error) {
    if(error.code!=='EEXIST')throw error;
    assert.deepEqual(JSON.parse(await readFile(evidencePath,'utf8')),evidence,'repeated evidence differs from the frozen receipt');
  }
  console.log(JSON.stringify(evidence));
} finally {await browser.close();}
