import test from 'node:test';
import assert from 'node:assert/strict';
import { loadStructuralQaConfig, RECIPROCITY_QA_MODE, reciprocityCloudQaRequested, recordStructuralQaRoom, requirePreviouslyStoredQaSummaries, requireStructuralMatchHistory, structuralQaChatRequested,
  structuralQaOwner, structuralQaRoomIds, structuralQaTimingAllowed, validateStructuralQaConfig } from '../../../../frontend/app/structural-cloud-qa.mjs';
import { readOnlineQaWindow } from '../../../../frontend/analytics/analytics.account-window.mjs';
import { analyticsV1Mode, analyticsV1PilotEnabled, analyticsV1RhythmEnabled } from '../../../../frontend/analytics/analytics.v1.mjs';

const now = Date.now(), owners = ['isolated_qa_p1', 'isolated_qa_p2'];
const config = {
  schemaVersion: 1, mode: 'isolated-firebase-structural-qa', trialId: 'structural-test-01',
  startsAtMs: now - 1000, expiresAtMs: now + 60_000, appCheckProvider: 'recaptcha-enterprise', appCheckSiteKey: 'test_'.repeat(8),
  firebase: { projectId: 'vibelink-structural-qa', authDomain: 'vibelink-structural-qa.firebaseapp.com',
    messagingSenderId: '123456789012', appId: '1:123456789012:web:test123', apiKey: 'AIza' + 'x'.repeat(35),
    storageBucket: 'vibelink-structural-qa.firebasestorage.app' },
  accounts: owners.map((uid, i) => ({ uid, role: `P${i + 1}` })),
};
const loc = new URL('http://127.0.0.1:5542/frontend/app/app.html?conversationV2Pilot=1&e2eePilot=1&onlineAnalysisQa=1&structuralOnlineQa=1');

test('isolated bootstrap rejects production, wrong origin, mixed pilot flags, expired or missing configuration', async () => {
  assert(structuralQaChatRequested(loc));
  assert(!structuralQaChatRequested(new URL(loc.href.replace(':5542', ':5501'))));
  const refuseFetch = () => assert.fail('unexpected network request');
  assert.equal(await loadStructuralQaConfig(new URL(loc.origin.replace(':5542', ':5501')), refuseFetch), null);
  await assert.rejects(loadStructuralQaConfig(new URL(loc.href.replace(':5542', ':5501')), refuseFetch), /isolated-origin/);
  await assert.rejects(loadStructuralQaConfig(new URL(loc.href + '&directPilot=1'), refuseFetch), /conflicting-pilot/);
  await assert.rejects(loadStructuralQaConfig(loc, async () => ({ok: false})), /config-not-ready/);
  for (const overrides of [
    {firebase: {...config.firebase, projectId: 'vibelink3-888ba'}},
    {firebase: {...config.firebase, messagingSenderId: '349281218255'}},
    {firebase: {...config.firebase, authDomain: 'vibelink3-888ba.firebaseapp.com'}},
    {firebase: {...config.firebase, storageBucket: 'vibelink3-888ba.firebasestorage.app'}},
    {appCheckProvider: 'recaptcha-v3'},
    {expiresAtMs: now}, {expiresAtMs: now + 91 * 60_000}, {accounts: [config.accounts[0], config.accounts[0]]},
  ]) assert.throws(() => validateStructuralQaConfig({...config,...overrides}, now), /invalid-structural/);
  const selected = await loadStructuralQaConfig(loc, async (url, options) => {
    assert.equal(url, '/__structural-qa/config'); assert.equal(options.mode, 'same-origin');
    assert.equal(options.credentials, 'omit'); return {ok: true, json: async () => config};
  });
  assert(Object.isFrozen(selected.accounts));
  assert.equal(selected.firebase.projectId, config.firebase.projectId);
});

test('only confirmed rooms for the exact pair within the window are admitted, at most three per owner ledger', () => {
  const map = new Map(), storage = {getItem: key => map.get(key), setItem: (key, value) => map.set(key, value)};
  const options = {config: validateStructuralQaConfig(config, now), now, storage, loc};
  const room = {status: 'active', encryptionMode: 'e2ee-v1', participants: owners, roomId: 'qa-room-0001', startedAtMs: now};
  assert(!structuralQaTimingAllowed(owners[0], room.roomId, options));
  for (const invalid of [{...room, participants: [owners[0], 'outsider_qa']}, {...room, status: 'ended'},
    {...room, startedAtMs: config.startsAtMs - 1}, {...room, encryptionMode: 'plaintext'}])
    assert.throws(() => recordStructuralQaRoom(owners[0], invalid, options), /pair-not-confirmed/);
  assert.throws(() => recordStructuralQaRoom('outsider_qa', room, options), /pair-not-confirmed/);
  recordStructuralQaRoom(owners[0], room, options);
  recordStructuralQaRoom(owners[0], room, options);
  assert.deepEqual(structuralQaRoomIds(owners[0], options), [room.roomId]);
  assert.deepEqual(structuralQaRoomIds(owners[1], options), []);
  assert(structuralQaTimingAllowed(owners[0], room.roomId, options));
  assert(!structuralQaTimingAllowed(owners[0], room.roomId, {...options, loc: new URL('https://vibelink3-888ba.web.app')}));
  assert(!structuralQaTimingAllowed(owners[0], room.roomId, {...options, now: config.expiresAtMs}));
  recordStructuralQaRoom(owners[0], {...room, roomId: 'qa-room-0002'}, options);
  recordStructuralQaRoom(owners[0], {...room, roomId: 'qa-room-0003'}, options);
  assert.throws(() => recordStructuralQaRoom(owners[0], {...room, roomId: 'qa-room-0004'}, options), /room-limit/);
});

test('a fresh account or exact observed prefix may match, but not old history, an empty finished room, or a fourth room', () => {
  assert.doesNotThrow(() => requireStructuralMatchHistory({sources:[{messageCount:0}],roomIds:[]}, []));
  const one = {sources:[{messageCount:1}],roomIds:['qa-room-0001']};
  assert.doesNotThrow(() => requireStructuralMatchHistory(one, ['qa-room-0001']));
  assert.throws(() => requireStructuralMatchHistory(one, []), /unexpected-history/);
  assert.throws(() => requireStructuralMatchHistory(one, ['qa-room-0002']), /unexpected-history/);
  assert.throws(() => requireStructuralMatchHistory({sources:[],roomIds:[]}, ['qa-room-0002']), /unexpected-history/);
  assert.throws(() => requireStructuralMatchHistory(one, ['a','b','c']), /room-limit/);
});

test('separate staging identities can view their window and inspect raw local message counts without reading bodies', async () => {
  const ids = ['qa-room-0001', 'qa-room-0002', 'qa-room-0003'];
  for (const owner of owners) {
    const counted = [];
    const result = await readOnlineQaWindow({owner, isCurrent: () => true, inspectStoredCounts: true,
      ownerAllowed: uid => structuralQaOwner(uid, config, now),
      fetchPage: async () => ({ schemaVersion: 2, window: 'page', source: 'conversation-service-v2',
        generation: 3, examinedSources: 3, hasMore: false, sources: ids.map((roomId, i) => ({ roomId, endedAtMs: i + 10,
          messageCount: 4, completedPulseRounds: 0, sharedPulseChoices: 0, completedDiscoveryRounds: 0,
          firstTryDiscoveries: 0, afterHintDiscoveries: 0 })) }),
      openStore: async uid => {
        assert.equal(uid, owner);
        return {close() {}, getFacts: async roomId => ({roomId, status: 'factual-only'}),
          countRoomMessageRecords: async roomId => { counted.push(roomId); return 0; },
          list: () => assert.fail('no transcript access')};
      },
    });
    assert.equal(result.view.completed, 3);
    assert.equal(result.localSummaries, 3);
    assert.deepEqual(result.localMessageRecords, [0,0,0]);
    assert.deepEqual(counted, ids);
  }
});

test('reciprocity-only mode is scoped to the original origin and cannot opt into chat/timing', async () => {
  const qaLoc=new URL('http://127.0.0.1:5542/frontend/app/app.html?reciprocityOnlineQa=1');
  const newConfig={...config,mode:RECIPROCITY_QA_MODE};
  assert.throws(()=>validateStructuralQaConfig({...newConfig,expiresAtMs:now+31*60_000},now),/invalid-structural/);
  await assert.rejects(loadStructuralQaConfig(qaLoc,async()=>({ok:true,json:async()=>config})),/route-mismatch/);
  await assert.rejects(loadStructuralQaConfig(loc,async()=>({ok:true,json:async()=>newConfig})),/route-mismatch/);
  const approved=await loadStructuralQaConfig(qaLoc,async()=>({ok:true,json:async()=>newConfig}));
  assert(reciprocityCloudQaRequested(qaLoc,approved,now));
  assert.equal(analyticsV1Mode(qaLoc,null),'release');
  assert(analyticsV1PilotEnabled(qaLoc,null));
  assert(!analyticsV1RhythmEnabled(qaLoc,null));
  assert.equal(analyticsV1Mode(new URL(qaLoc.href.replace('127.0.0.1:5542','vibelink3-888ba.web.app')),null),null);
  assert(!reciprocityCloudQaRequested(new URL(qaLoc.href.replace('5542','5501')),approved,now));
  assert(!reciprocityCloudQaRequested(new URL(qaLoc.href+'&e2eePilot=1'),approved,now));
  assert(!structuralQaChatRequested(loc));
  assert(!structuralQaTimingAllowed(owners[0],'qa-room-0001',{loc,config:approved,now}));
  assert.throws(()=>recordStructuralQaRoom(owners[0],{},{config:approved,now}),/pair-not-confirmed/);
});

test('the cloud reuse check matches exact receipt IDs and owned local summaries without substituting a fourth room', async () => {
  const rooms=['qa-room-0001','qa-room-0002','qa-room-0003'];
  const overview={roomIds:rooms,sources:rooms.map(roomId=>({roomId,messageCount:1}))};
  for(const owner of owners){
    const opened=[];
    let closed=false, missing=false;
    const args={uid:owner,overview,admitted:rooms,isCurrent:()=>true,openStore:async uid=>{
      assert.equal(uid,owner);
      return {getFacts:async roomId=>{
        opened.push(roomId);
        return missing&&roomId===rooms[1]?null:{roomId,status:'factual-only'};
      },close(){closed=true;}};
    }};
    await requirePreviouslyStoredQaSummaries(args);
    assert.deepEqual(opened,rooms);
    assert(closed);
    missing=true;closed=false;
    await assert.rejects(requirePreviouslyStoredQaSummaries(args),/local-summaries-missing/);
    assert(closed);
    await assert.rejects(requirePreviouslyStoredQaSummaries({...args,admitted:[rooms[0],rooms[2],rooms[1]],
      openStore:()=>assert.fail('no reads on mismatch')}),/existing-window-mismatch/);
  }
});
