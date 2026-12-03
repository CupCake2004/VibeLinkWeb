import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setImmediate as afterEvents } from 'node:timers/promises';
import { DIRECT_QA_UIDS } from '../../../../frontend/analysis/direct-base/pilot/gate.mjs';
import { ANALYTICS_V1_RELEASE_ENABLED, analyticsV1Mode, analyticsV1RhythmEnabled } from '../../../../frontend/analytics/analytics.v1.mjs';
import { deriveE2eeLocalFacts } from '../../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import { STRUCTURAL_ROOMS } from './structural-online-trial.mjs';

const productModule = new URL('../../../../frontend/analytics/analytics.script.js', import.meta.url);
const firebase = 'https://www.gstatic.com/firebasejs/10.11.1/firebase-';
const local = path => new URL(path, productModule).href;
const hookModules = new Map([
  [local('../login/firebase-config.js'), ['auth', 'app']],
  [firebase + 'auth.js', ['beforeAuthStateChanged', 'onAuthStateChanged']],
  [firebase + 'app.js', ['getApp']],
  [firebase + 'functions.js', ['getFunctions', 'httpsCallable']],
  [local('../crypto/local-conversation-store.mjs'), ['openLocalConversationStore']],
  [local('../analysis/direct-base/main-app/analytics.mjs'), ['mountAnalysisWindowView', 'mountMainDirectAnalytics']],
]);

const emulator = Object.freeze({qaOnly:true,projectId:'demo-vibelink-direct-v1',externalCallable:false});
const v1Url = 'http://127.0.0.1:5520/frontend/app/app.html?directEmulator=1&analyticsV1=1';
test('V1 cannot be activated online, with a URL alone, or alongside another pilot', () => {
  assert.equal(ANALYTICS_V1_RELEASE_ENABLED,false);
  assert.equal(analyticsV1Mode(new URL(v1Url),emulator),'emulator');
  assert.equal(analyticsV1Mode(new URL(v1Url),null),null);
  assert.equal(analyticsV1Mode(new URL(v1Url),{...emulator,externalCallable:true}),null);
  assert.equal(analyticsV1Mode(new URL(v1Url.replace('127.0.0.1:5520','vibelink3-888ba.web.app')),emulator),null);
  for(const conflict of ['onlineAnalysisQa','structuralOnlineQa','directPilot','directReplayDetails','semanticHead']){
    assert.equal(analyticsV1Mode(new URL(v1Url+'&'+conflict+'=1'),emulator),null);
  }
});

test('the timing opt-in requires both V1 and the trusted local emulator configuration', () => {
 const on = v1Url+'&analyticsV1Rhythm=1';
 assert.equal(analyticsV1RhythmEnabled(new URL(on),emulator),true);
 for(const [url,config] of [
  [v1Url,emulator],[on.replace('analyticsV1=1&',''),emulator],
  [on.replace('127.0.0.1:5520','vibelink3-888ba.web.app'),emulator],[on,null],
  [on+'&structuralOnlineQa=1',emulator],[on+'&directPilot=1',emulator],
 ]) assert.equal(analyticsV1RhythmEnabled(new URL(url),config),false);
});

test('the normal Analytics mount reuses the account path; V1 binds only three own summaries and never requests cloud', async () => {
  const [p1, p2] = DIRECT_QA_UIDS;
  const auth = { currentUser: { uid: p1 } };
  const root = { closest: () => null, querySelector: () => ({}), querySelectorAll: () => [] };
  const events = [], calls = [], openedStores = [];
  const browser = new EventTarget(), doc = new EventTarget();
  let isV1 = false, missing = false;
  browser.LanguageProvider = { currentLang: 'en' };
  doc.querySelector = selector => { assert.equal(selector, '#analytics-view #conversation-analytics'); return root; };
  let beforeAuth, onAuth, unmounted = false, beforeUnsubscribed = false, authUnsubscribed = false;
  const sources = ['first-room', 'second-room', 'third-room'].map((roomId, i) => ({
    roomId, endedAtMs: i + 1, messageCount: 1, completedPulseRounds: 0, sharedPulseChoices: 0,
    completedDiscoveryRounds: 0, firstTryDiscoveries: 0, afterHintDiscoveries: 0,
  }));
  const v1Reads = [], summaryReads = [];
  const v1Sources = [{...sources[0],roomId:'fourth-room',endedAtMs:66},...sources.slice().reverse(),
    {...sources[0],roomId:'empty-first',endedAtMs:0,messageCount:0},
    ...sources.slice(0,1)];
  const mock = {
    auth, app: 'test-app',
    beforeAuthStateChanged: (instance, change) => {
      assert.equal(instance, auth); beforeAuth = change; return () => { beforeUnsubscribed = true; };
    },
    onAuthStateChanged: (instance, change) => {
      assert.equal(instance, auth); onAuth = change; return () => { authUnsubscribed = true; };
    },
    getApp: () => 'test-app',
    getFunctions: (app, region) => { assert.equal(app, 'test-app'); assert.equal(region, 'us-central1'); return 'test-functions'; },
    httpsCallable: (functions, name, options) => {
      assert(!isV1, 'V1 emulator must not construct a cloud client');
      assert.equal(functions, 'test-functions'); assert.equal(name, 'getConversationAnalysisPageV2');
      assert.equal(options.timeout, 12000);
      return async payload => {
        calls.push({ owner: auth.currentUser.uid, payload });
        return { data: { schemaVersion: 2, source: 'conversation-service-v2', window: 'page', generation: 1,
          sources, examinedSources: 3, hasMore: false } };
      };
    },
    openLocalConversationStore: async owner => {
      openedStores.push(owner);
      return {getFacts: async roomId => {
        if(!isV1)return null;
        summaryReads.push([owner,roomId]);
        const i=sources.findIndex(source=>source.roomId===roomId);
        assert(i>=0, 'no summary may replace one of the first three');
        if(missing&&i===1)return null;
        const messages=STRUCTURAL_ROOMS[i].messages.map(({speaker,offsetMs,line},j)=>({
          id:`room_${i}_msg_${j}`,roomId,senderUid:speaker==='P1'?p1:p2,sentAtMs:100_000+offsetMs,body:line}));
        return deriveE2eeLocalFacts({roomId,ownerUid:owner,messages});
      }, close() {}};
    },
    mountAnalysisWindowView: (target, settings) => {
      assert.equal(target, root); assert.equal(settings.onlineQa, !isV1); assert.equal(typeof settings.onRefresh, 'function');
      assert.equal(settings.v1Mode,isV1?'emulator':null);
      return { render(...state) { events.push(state); }, destroy() { unmounted = true; } };
    },
    mountMainDirectAnalytics: () => assert.fail('no emulator or pilot replay'),
  };
  const hook = registerHooks({
    load(url, context, nextLoad) {
      if (!hookModules.has(url)) return nextLoad(url, context);
      return { format: 'module', shortCircuit: true, source: hookModules.get(url)
        .map(key => `export const ${key}=globalThis.__synapseRouteMock.${key};`).join('\n') };
    },
  });
  globalThis.__synapseRouteMock = mock;
  globalThis.window = browser;
  globalThis.document = doc;
  globalThis.location = new URL('http://127.0.0.1:5501/frontend/app/app.html?conversationV2Pilot=1&onlineAnalysisQa=1');
  try {
    const { initAnalytics, disposeAnalytics } = await import(productModule.href);
    initAnalytics(); onAuth(auth.currentUser); await afterEvents();
    const [phase, result] = events.at(-1);
    assert.equal(phase, 'ready'); assert.equal(result.completed, 3);
    assert.equal(result.result.centers.rhythm.status, 'unavailable');
    assert.equal(result.result.centers.reciprocity.status, 'unavailable');
    assert.equal(Object.keys(result.result.centers).length, 8);
    beforeAuth({ uid: p2 }); assert.deepEqual(events.at(-1), ['signed-out', undefined]);
    auth.currentUser = { uid: p2 }; onAuth(auth.currentUser); await afterEvents();
    assert.deepEqual(openedStores, [p1, p2]);
    assert.deepEqual(calls, [p1, p2].map(owner => ({ owner, payload: { cursor: null, generation: null } })));
    disposeAnalytics();
    assert(unmounted && beforeUnsubscribed && authUnsubscribed);
    browser.dispatchEvent(new CustomEvent('vibelink:e2ee-facts-changed', { detail: { uid: p2 } }));
    await afterEvents(); assert.equal(calls.length, 2);
    isV1=true;
    globalThis.location=new URL(v1Url);
    globalThis.__VIBELINK_DIRECT_EMULATOR__={...emulator,identities:[{uid:p1},{uid:p2}]};
    globalThis.__VIBELINK_DIRECT_RUNTIME__={async readAccountFactsPage(payload){
      v1Reads.push({owner:auth.currentUser.uid,payload});
      return {schemaVersion:2,source:'conversation-service-v2',window:'page',generation:2,
        sources:v1Sources,examinedSources:v1Sources.length,hasMore:false};
    }};
    initAnalytics();
    for(const [owner,share] of [[p1,56.25],[p2,43.75]]){
      beforeAuth({uid:owner});auth.currentUser={uid:owner};onAuth(auth.currentUser);await afterEvents();
      const [phase,view]=events.at(-1);
      assert.equal(phase,'ready');assert.equal(view.completed,3);
      assert.equal(view.result.centers.reciprocity.value,share);
      assert.equal(view.result.centers.rhythm.value,null);
      assert.deepEqual(summaryReads.slice(-3),sources.map(({roomId})=>[owner,roomId]));
    }
    missing=true;onAuth(auth.currentUser);await afterEvents();
    assert.equal(events.at(-1)[1].completed,3);
    assert.equal(events.at(-1)[1].result.centers.reciprocity.status,'unavailable');
    assert(v1Reads.every(({payload})=>Object.keys(payload).sort().join(',')==='cursor,generation'));
    assert.equal(calls.length,2);
    disposeAnalytics();
  } finally {
    hook.deregister();
    for (const key of ['__synapseRouteMock', '__VIBELINK_DIRECT_EMULATOR__', '__VIBELINK_DIRECT_RUNTIME__', 'window', 'document', 'location']) delete globalThis[key];
  }
});
