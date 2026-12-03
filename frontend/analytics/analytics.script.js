import { auth } from '../login/firebase-config.js';
import {directEmulatorConfig} from '../analysis/direct-base/main-app/gate.mjs';
import {mountAnalysisWindowView,mountMainDirectAnalytics} from '../analysis/direct-base/main-app/analytics.mjs';
import {directPilotRequested,directQaOwner} from '../analysis/direct-base/pilot/gate.mjs';
import {mountPilotResult} from '../analysis/direct-base/pilot/runtime.mjs';
import { beforeAuthStateChanged, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';
import { getApp } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';
import { mount } from './neural/index.js';
import { WORLD } from './neural/config.js';
import { CENTERS, centerHubs, nextCenter } from './analytics.model.mjs';
import { createAnalyticsSession } from './analytics.session.mjs';
import { emptyOverview } from './analytics.model.mjs';
import { ANALYSIS_SOURCE_ENABLED } from './analytics.source.mjs';
import { loadFactualOverview } from './analytics.factual.mjs';
import { createAccountAnalysisSession, onlineQaRequested } from './analytics.account-window.mjs';
import { readCurrentObservationQaTrace, traceForVerifiedQaRoom } from '../analysis/indicators/verified-observations-trace.mjs';
import { analyticsV1Mode, analyticsV1PilotEnabled, analyticsV1RhythmEnabled, analyticsV1IntegratedQa, createReciprocityAudience } from './analytics.v1.mjs';
import { reciprocityCloudQaRequested, structuralQaChatRequested, structuralQaOrigin, structuralQaOwner, structuralQaRoomIds,
  verifiedObservationQaReceiptScope,verifiedObservationsCloudQaRequested,VERIFIED_OBSERVATIONS_QA_PAIR } from '../app/structural-cloud-qa.mjs';
import { getOwnDialogueAggregate } from '../analysis/analysis-session.runtime.mjs';
import { aggregateE2eeLocalFacts } from '../analysis/e2ee-local-coverage.mjs';
import { aggregateE2eeEightCenterEstimates } from '../analysis/e2ee-eight-center-estimator.mjs';
import { PACKAGED_TYPED_CONTEXTUAL_REPORTS } from '../analysis/contextual-validation-report.mjs';
import { openLocalConversationStore } from '../crypto/local-conversation-store.mjs';
import { mainEncryptedAnalysisRequested } from '../crypto/e2ee-gate.mjs';
import {aggregateEightCenterObservations} from '../analysis/eight-center-contract.mjs';
import {formatEightCenterObservation,formatCenterAvailability} from './analytics.observations.mjs';

const COPY = {
  ro: { title: 'Universul conversațiilor tale', subtitle: 'Opt direcții, construite din felul în care conversați.',
    home: 'Conversații', discovery: 'Descoperă-mă', selected: 'Direcția selectată',
    sessions: 'Conversații încheiate', messages: 'Mesaje confirmate', rounds: 'Runde împreună', discoveryRounds: 'Runde de descoperire', next: 'Următoarea direcție',
    insufficient: 'Date insuficiente', unvalidated: 'Scor nevalidat', note: 'Observațiile locale sunt separate de scorul numeric, care necesită validarea modelului.',
    hint: 'Trage pentru a explora · scroll pentru zoom', window: 'În ultimele 25 de cereri de conversație, nu totalul contului.',
    pending: 'Noua sursă de conversații nu este activată încă. Harta rămâne disponibilă, fără rezultate demonstrative.',
    loading: 'Se încarcă…', error: 'Datele nu au putut fi încărcate. Poți reîncerca.', login: 'Autentifică-te pentru rezultatele tale.',
    ready: 'Acoperire din conversații confirmate. Interpretarea celor opt direcții urmează separat.',
    localFactual: 'Date factuale E2EE de pe acest dispozitiv. Cele opt scoruri nu sunt evaluate.',
    localWindow: 'Doar conversațiile criptate încheiate pe acest dispozitiv; fără sincronizare între dispozitive.',
    localNote: (rooms, messages, unavailable, candidates) => `${rooms} conversații E2EE încheiate; ${messages} mesaje observate local${unavailable ? `, ${unavailable} conversații fără observații complete` : ''}${candidates ? `; ${candidates} cu observații semantice candidate` : ''}. Fără scor validat.`,
    zoomIn: 'Mărește', zoomOut: 'Micșorează', reset: 'Recentrează', pause: 'Pauză animație', play: 'Reia animația', refresh: 'Reîncarcă' },
  en: { title: 'Your conversation universe', subtitle: 'Eight directions, shaped by how you communicate.',
    home: 'Conversations', discovery: 'Discover me', selected: 'Selected direction',
    sessions: 'Completed conversations', messages: 'Confirmed messages', rounds: 'Rounds together', discoveryRounds: 'Discovery rounds', next: 'Next direction',
    insufficient: 'Not enough data', unvalidated: 'Score not validated', note: 'Local observations are separate from the numeric score, which requires model validation.',
    hint: 'Drag to explore · scroll to zoom', window: 'Within the latest 25 conversation requests, not a lifetime total.',
    pending: 'The new conversation source is not enabled yet. Explore the map without demonstration results.',
    loading: 'Loading…', error: 'Could not load your data. You can retry.', login: 'Sign in for your results.',
    ready: 'Coverage from confirmed conversations. Interpretation of the eight directions is a separate next step.',
    localFactual: 'Factual E2EE data from this device. The eight scores are not evaluated.',
    localWindow: 'Only encrypted conversations completed on this device; not synchronized across devices.',
    localNote: (rooms, messages, unavailable, candidates) => `${rooms} completed E2EE conversations; ${messages} messages observed locally${unavailable ? `, ${unavailable} conversations without complete observations` : ''}${candidates ? `; ${candidates} with candidate semantic observations` : ''}. No validated score.`,
    zoomIn: 'Zoom in', zoomOut: 'Zoom out', reset: 'Recenter', pause: 'Pause animation', play: 'Resume animation', refresh: 'Refresh' },
};
let cleanup = null;
export function disposeAnalytics() { cleanup?.(); cleanup = null; }

function mountAuthenticatedAccountAnalytics(root, { v1Mode = null, emulator = null, onPilotUnavailable = null } = {}) {
  const stop = new AbortController();
  const structuralTrial = !v1Mode && structuralQaOrigin();
  const labels = COPY[window.LanguageProvider?.currentLang === 'en' ? 'en' : 'ro'];
  root.querySelector('#analytics-title').textContent = labels.title;
  root.querySelector('#analytics-map-hint').textContent = labels.hint;
  root.querySelectorAll('[data-copy]').forEach(element => { element.textContent = labels[element.dataset.copy]; });
  const mainFlow = v1Mode === 'main';
  const pilot = Boolean(v1Mode && !mainFlow && analyticsV1PilotEnabled(globalThis.location, emulator));
  const readCloudPage = v1Mode === 'emulator' ? null
    : httpsCallable(getFunctions(getApp(), 'us-central1'), pilot ? 'getConversationReciprocityPageV1' : 'getConversationAnalysisPageV2', { timeout: 12000 });
  const fetchPage = v1Mode === 'emulator'
    ? payload => {
      const runtime = globalThis.__VIBELINK_DIRECT_RUNTIME__;
      const readPage = pilot ? runtime?.readAccountReciprocityPage : runtime?.readAccountFactsPage;
      if (typeof readPage !== 'function') throw new Error('analytics-v1-emulator-transport-unavailable');
      return readPage(payload);
    }
    : async payload => (await readCloudPage(payload)).data;
  const ownerAllowed = v1Mode === 'emulator' ? uid => Boolean(emulator?.identities?.some(identity => identity.uid === uid))
    : mainFlow || v1Mode === 'release' ? uid => auth.currentUser?.uid === uid && !auth.currentUser.isAnonymous
    : structuralTrial ? uid => structuralQaChatRequested() && structuralQaOwner(uid) : directQaOwner;
  const onlineObservations = structuralTrial&&verifiedObservationsCloudQaRequested();
  // The closed Reciprocity-only QA path keeps its original scope. Release
  // reads eligible local summaries; it doesn't enable any writer or evaluator.
  const releasePresentation = mainFlow||(v1Mode==='release'&&!reciprocityCloudQaRequested());
  const includeRhythm = releasePresentation||(!onlineObservations&&(!v1Mode || analyticsV1RhythmEnabled(globalThis.location, emulator)));
  const integratedQa = !mainFlow&&analyticsV1IntegratedQa(globalThis.location,emulator);
  const observationsQa = onlineObservations||(v1Mode==='emulator'&&emulator?.observationsOnly===true&&!pilot&&!integratedQa);
  const view = mountAnalysisWindowView(root, { onlineQa: !v1Mode, v1Mode, includeRhythm, integratedQa, observationsQa,
    releasePresentation, finalReflection:releasePresentation||(v1Mode==='emulator'&&emulator?.deviceObservations===true),
    onRefresh: () => void session.refresh() });
  const proof = structuralTrial ? root.ownerDocument.createElement('p') : null;
  if (proof) { proof.id = 'structural-qa-window-proof'; root.append(proof); }
  const deleteRoomB=onlineObservations?root.ownerDocument.createElement('button'):null;
  const qaTraceView=onlineObservations?root.ownerDocument.createElement('pre'):null;
  if(qaTraceView){
    const panel=root.ownerDocument.createElement('details'), label=root.ownerDocument.createElement('summary');
    label.textContent='QA · Traseul observațiilor (numai stări)';
    qaTraceView.id='qa-verified-observation-trace';panel.append(label,qaTraceView);root.append(panel);
  }
  let roomForDeletion=null;
  if(deleteRoomB){
    deleteRoomB.id='qa-delete-own-room-b';deleteRoomB.type='button';deleteRoomB.hidden=true;
    deleteRoomB.textContent=window.LanguageProvider?.currentLang==='en'?'QA P1: Delete my local summary for room B':'QA P1: Șterge rezumatul meu local pentru camera B';
    root.append(deleteRoomB);
  }
  const session = createAccountAnalysisSession({
    getCurrentOwner: () => auth.currentUser?.uid,
    fetchPage,
    openStore: openLocalConversationStore,
    ownerAllowed,
    includeRhythm,
    includeDemonstrated: releasePresentation||observationsQa,
    receiptScope:onlineObservations?verifiedObservationQaReceiptScope():undefined,
    observationTrace:onlineObservations?(owner,id,stage,code)=>traceForVerifiedQaRoom(owner,id)?.(stage,code):null,
    fetchSemanticRoom: integratedQa ? (payload,signal) => globalThis.__VIBELINK_DIRECT_RUNTIME__.readAccountSemanticQaRoom(payload,signal) : null,
    checkPilotAccess: pilot ? () => fetchPage({mode:'access'}) : null,
    inspectStoredCounts: structuralTrial,
    onChange: ({phase, result}) => {
      if(deleteRoomB){deleteRoomB.hidden=true;roomForDeletion=null;}
      if (proof) {
        proof.textContent = ''; delete proof.dataset.windowMatch; delete proof.dataset.localSummaries;
        if (phase === 'ready' && result.view.unlocked) {
          let matches = false;
          try {
            const ids = structuralQaRoomIds(auth.currentUser?.uid);
            matches = result.eligible === 3 && ids.length === 3 && ids.every((id, i) => id === result.roomIds[i]);
          } catch { /* A corrupt or unavailable ledger is not accepted as a match. */ }
          if (!matches) {
            proof.textContent = 'QA: cele trei camere selectate nu coincid cu registrul probei.';
            view.render('error'); return;
          }
          proof.dataset.windowMatch = 'true';
          proof.dataset.localSummaries = String(result.localSummaries);
          const counts = result.localMessageRecords?.map(n => Number.isSafeInteger(n) ? n : '—').join(' / ') ?? '—';
          proof.textContent = `QA · ${result.localSummaries}/3 rezumate · înregistrări locale de mesaj în A/B/C: ${counts}`;
          if(deleteRoomB&&auth.currentUser?.uid===VERIFIED_OBSERVATIONS_QA_PAIR[0]&&result.view.demonstrated?.[1]?.status==='observed'){
            roomForDeletion=result.roomIds[1];deleteRoomB.hidden=false;
          }
        }
      }
      view.render(phase, result?.view);
      if(qaTraceView){
        if(phase==='ready'&&result?.view.demonstrated){
          const cards=[...root.querySelectorAll('#direct-demonstrated-summary article')];
          result.roomIds.forEach((id,i)=>{
            const status=result.view.demonstrated[i]?.status;
            traceForVerifiedQaRoom(auth.currentUser?.uid,id)?.('render',status===cards[i]?.dataset.roomState?status:'mismatch');
          });
        }
        qaTraceView.textContent=phase==='ready'?Object.entries(readCurrentObservationQaTrace(auth.currentUser?.uid))
          .filter(([,rows])=>rows.length).map(([slot,rows])=>slot+'\n'+rows.map(r=>r.stage+': '+r.code).join('\n')).join('\n\n'):'';
      }
      if (onPilotUnavailable && ['denied','error'].includes(phase)) onPilotUnavailable();
    },
  });
  deleteRoomB?.addEventListener('click',async()=>{
    const uid=auth.currentUser?.uid, roomId=roomForDeletion;
    if(uid!==VERIFIED_OBSERVATIONS_QA_PAIR[0]||!roomId||!verifiedObservationsCloudQaRequested())return;
    deleteRoomB.disabled=true;
    let store;
    try {
      store=await openLocalConversationStore(uid);
      if(stop.signal.aborted||auth.currentUser?.uid!==uid||!verifiedObservationsCloudQaRequested()||roomForDeletion!==roomId)return;
      await store.deleteRoomFacts(roomId);
      if(!stop.signal.aborted)void session.refresh();
    } catch { if(!stop.signal.aborted&&proof)proof.textContent='QA: ștergerea locală nu a fost confirmată.'; }
    finally {store?.close();deleteRoomB.disabled=false;}
  },{signal:stop.signal});
  const beforeAuth = beforeAuthStateChanged(auth, next => {
    if (next?.uid !== auth.currentUser?.uid) void session.setOwner(null);
  }, () => { void session.setOwner(auth.currentUser?.uid); });
  const onAuth = onAuthStateChanged(auth, user => { void session.setOwner(user?.uid); });
  const update = event => {
    const owner = auth.currentUser?.uid;
    if (owner && event.detail?.uid === owner) void session.refresh({ afterCurrent: mainFlow });
  };
  document.addEventListener('vibelink:conversation-changed', update, {signal: stop.signal});
  window.addEventListener('vibelink:e2ee-facts-changed', update, {signal: stop.signal});
  if (pilot) {
    window.addEventListener('focus', session.recheckAccess, {signal: stop.signal});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void session.recheckAccess();
    }, {signal: stop.signal});
  }
  if(onlineObservations){
    window.addEventListener('focus',()=>void session.refresh(),{signal:stop.signal});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void session.refresh();},{signal:stop.signal});
  }
  return () => { stop.abort(); beforeAuth(); onAuth(); session.destroy(); view.destroy(); proof?.remove();deleteRoomB?.remove(); };
}

function mountNormalAnalyticsWithReciprocityPilot(root) {
  const check = httpsCallable(getFunctions(getApp(), 'us-central1'), 'getConversationReciprocityPageV1', { timeout: 12000 });
  const audience = createReciprocityAudience({
    getCurrentUid: () => auth.currentUser?.uid,
    checkAccess: async () => (await check({mode:'access'})).data,
    mountRegular: () => mountRegularAnalytics(root),
    mountPilot: onPilotUnavailable => mountAuthenticatedAccountAnalytics(root, {v1Mode:'release',onPilotUnavailable}),
  });
  const removeBefore = beforeAuthStateChanged(auth, next => {
    if (next?.uid !== auth.currentUser?.uid) audience.reset();
  });
  const removeAuth = onAuthStateChanged(auth, user => { void audience.setUser(user); });
  return () => { removeBefore(); removeAuth(); audience.destroy(); };
}

export function initAnalytics() {
  const root = document.querySelector('#analytics-view #conversation-analytics');
  if (!root || root.closest('.view-section')?.classList.contains('hidden')) return;
  if (reciprocityCloudQaRequested()) root.querySelectorAll('[data-app-page]').forEach(node => { node.hidden = true; });
  disposeAnalytics();
  const emulator = directEmulatorConfig();
  const v1Mode = analyticsV1Mode(globalThis.location, emulator);
  if (v1Mode === 'release') {
    cleanup = mountNormalAnalyticsWithReciprocityPilot(root);
    return;
  }
  if (v1Mode) {
    cleanup = mountAuthenticatedAccountAnalytics(root, { v1Mode, emulator });
    return;
  }
  if(emulator){
    cleanup=mountMainDirectAnalytics(root,globalThis.__VIBELINK_DIRECT_RUNTIME__);
    return;
  }
  if (!structuralQaOrigin() && mainEncryptedAnalysisRequested()) {
    cleanup = mountAuthenticatedAccountAnalytics(root, { v1Mode: 'main' });
    return;
  }
  if (onlineQaRequested()) {
    cleanup = mountAuthenticatedAccountAnalytics(root);
    return;
  }
  cleanup = mountRegularAnalytics(root);
}
function mountRegularAnalytics(root) {
  const abort = new AbortController(), signal = abort.signal;
  const language = window.LanguageProvider?.currentLang === 'en' ? 'en' : 'ro', t = COPY[language];
  const $ = selector => root.querySelector(selector);
  const scene = $('#analytics-neural-scene');
  let disposed = false, selected = CENTERS[0].id, renderer = null, resizeObserver = null;
  let localE2eeCoverage = null, localE2eeEstimates = null, localEightObservations = null, latestState = null, localFactsGeneration = 0;
  let authUnsubscribe = null, beforeAuthUnsubscribe = null, drag = null;
  let pilotStore=null,pilotDispose=null,pilotGeneration=0;
  const listen = (target, event, fn, options = {}) => target.addEventListener(event, fn, { ...options, signal });
  $('#analytics-title').textContent = t.title; $('#analytics-subtitle').textContent = t.subtitle;
  root.querySelectorAll('[data-copy]').forEach(el => { el.textContent = t[el.dataset.copy]; });
  $('#analytics-map-hint').textContent = t.hint; $('#analytics-window-note').textContent = t.window;
  for (const [id, key] of Object.entries({ 'analytics-zoom-in': 'zoomIn', 'analytics-zoom-out': 'zoomOut',
    'analytics-reset': 'reset', 'analytics-motion': 'pause', 'analytics-refresh': 'refresh' })) {
    $('#' + id).setAttribute('aria-label', t[key]); $('#' + id).title = t[key];
  }
  function centerButton(center, className) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = className; button.dataset.center = center.id;
    button.textContent = center[language]; button.setAttribute('aria-pressed', String(center.id === selected));
    listen(button, 'click', () => selectCenter(center.id));
    return button;
  }
  $('#analytics-center-labels').replaceChildren(...CENTERS.map(c => centerButton(c, 'analytics-center-label')));
  function placeLabels() {
    if (!renderer || disposed) return;
    for (const center of CENTERS) {
      const point = renderer.project(center), label = $('#analytics-center-labels [data-center="' + center.id + '"]');
      label.style.left = point.x * 100 + '%'; label.style.top = point.y * 100 + '%';
      label.hidden = point.x < .06 || point.x > .94 || point.y < .08 || point.y > .86;
      label.tabIndex = label.hidden ? -1 : 0;
    }
    const state = renderer.getState();
    $('#analytics-motion').setAttribute('aria-pressed', String(!state.playing));
    $('#analytics-motion').setAttribute('aria-label', state.playing ? t.pause : t.play);
    $('#analytics-motion').title = state.playing ? t.pause : t.play;
    $('#analytics-motion i').className = state.playing ? 'fa-solid fa-pause' : 'fa-solid fa-play';
    $('#analytics-motion').disabled = !state.supported;
  }
  function localEvidenceNote() {
    const localTurns = ANALYSIS_SOURCE_ENABLED
      ? getOwnDialogueAggregate(auth.currentUser?.uid)?.coverage.turns || 0 : 0;
    const structural = localTurns
      ? `${language === 'en'
        ? `${localTurns} turns observed locally in this browser; semantic evaluation is pending.`
        : `${localTurns} ture observate local în acest browser; evaluarea semantică urmează.`}`
      : '';
    const encrypted = localE2eeCoverage?.completedSessions
      ? t.localNote(localE2eeCoverage.completedSessions, localE2eeCoverage.confirmedMessages,
        localE2eeCoverage.unavailableSessions, localE2eeCoverage.candidateSessions) : '';
    const ro = localE2eeEstimates?.byLanguage.ro[selected];
    const en = localE2eeEstimates?.byLanguage.en[selected];
    const languageCounts = ro?.observed || en?.observed || ro?.abstained || en?.abstained
      ? language === 'en'
        ? `Exchanges processed for this direction: RO ${ro.observed + ro.abstained}, EN ${en.observed + en.abstained}; ${ro.abstained + en.abstained} without a verdict. These are not validated scores.`
        : `Schimburi procesate pentru această direcție: RO ${ro.observed + ro.abstained}, EN ${en.observed + en.abstained}; ${ro.abstained + en.abstained} fără verdict. Acestea nu sunt scoruri validate.`
      : '';
    const typed=localEightObservations?.centers.find(c=>c.id===selected);
    return [t.note, typed?formatEightCenterObservation(typed,language):structural, encrypted,typed?'':languageCounts].filter(Boolean).join(' ');
  }
  function selectedCenterStatus() {
    const estimate = localE2eeEstimates?.byLanguage[language]?.[selected];
    return estimate?formatCenterAvailability(estimate,language):t.unvalidated;
  }
  function selectCenter(id) {
    const center = CENTERS.find(c => c.id === id); if (!center) return;
    selected = id;
    root.querySelectorAll('[data-center]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.center === id)));
    $('#analytics-center-title').textContent = center[language];
    $('#analytics-center-description').textContent = center[language + 'Detail'];
    $('#analytics-center-status').textContent = selectedCenterStatus();
    $('#analytics-center-note').textContent = localEvidenceNote();
    const nextLabel = `${t.next}: ${nextCenter(id)[language]}`;
    $('#analytics-next').setAttribute('aria-label', nextLabel);
    $('#analytics-next').title = nextLabel;
    if (renderer && scene.clientWidth < 420) renderer.setView({
      x: (center.x - .5) * WORLD.width, y: (.5 - center.y) * WORLD.height, zoom: 1,
    });
  }
  listen($('#analytics-next'), 'click', () => selectCenter(nextCenter(selected).id));
  selectCenter(selected);
  listen(scene, 'neural:change', placeLabels);
  renderer = mount(scene, { hubs: centerHubs(), density: .72, glow: .8, speed: .35,
    fit: scene.clientWidth < 420 ? 'cover' : 'contain', interactive: true });
  selectCenter(selected);
  placeLabels();
  resizeObserver = new ResizeObserver(() => {
    if (!renderer || disposed) return;
    const fit = scene.clientWidth < 420 ? 'cover' : 'contain';
    if (renderer.getState().fit !== fit) { renderer.update({ fit }); renderer.setView({ x: 0, y: 0, zoom: 1 }); }
    placeLabels();
  });
  resizeObserver.observe(scene);
  function zoom(value) { renderer?.setView({ zoom: value }); }
  listen($('#analytics-zoom-in'), 'click', () => zoom(renderer.getView().zoom + .2));
  listen($('#analytics-zoom-out'), 'click', () => zoom(renderer.getView().zoom - .2));
  listen($('#analytics-reset'), 'click', () => renderer.setView({ zoom: 1, x: 0, y: 0 }));
  listen($('#analytics-motion'), 'click', () => renderer.getState().playing ? renderer.pause() : renderer.play());
  listen(scene, 'wheel', event => {
    if (event.ctrlKey) return; // Browser accessibility/pinch zoom remains native.
    const before = renderer.getView().zoom;
    const next = Math.max(1, Math.min(2.6, before * Math.exp(-event.deltaY * .0015)));
    if (next === before) return;
    event.preventDefault(); zoom(next);
  }, { passive: false });
  listen(scene, 'pointerdown', event => {
    if (event.button !== 0 || event.target.closest('button')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, view: renderer.getView(), moved: false };
  });
  listen(scene, 'pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true; scene.setPointerCapture(event.pointerId); scene.classList.add('is-dragging');
    renderer.setView({ x: drag.view.x - dx / scene.clientWidth * (drag.view.right - drag.view.left),
      y: drag.view.y + dy / scene.clientHeight * (drag.view.top - drag.view.bottom) });
  });
  const stopDrag = () => { drag = null; scene.classList.remove('is-dragging'); };
  listen(scene, 'pointerup', stopDrag); listen(scene, 'pointercancel', stopDrag); listen(scene, 'lostpointercapture', stopDrag);
  listen(scene, 'keydown', event => {
    if (event.target !== scene) return;
    const view = renderer.getView(), step = 90 / view.zoom;
    const moves = { ArrowLeft: { x: view.x - step }, ArrowRight: { x: view.x + step },
      ArrowUp: { y: view.y + step }, ArrowDown: { y: view.y - step } };
    if (moves[event.key]) { event.preventDefault(); renderer.setView(moves[event.key]); }
    if (event.key === 'Home') { event.preventDefault(); renderer.setView({ x: 0, y: 0, zoom: 1 }); }
    if (event.key === '+' || event.key === '=') { event.preventDefault(); zoom(view.zoom + .2); }
    if (event.key === '-') { event.preventDefault(); zoom(view.zoom - .2); }
  });

  const getFactsPage = httpsCallable(getFunctions(getApp(), 'us-central1'), 'getConversationAnalysisPageV2', { timeout: 12000 });
  const session = createAnalyticsSession({
    async load(owner) {
      if (auth.currentUser?.uid !== owner) throw new Error('account-changed');
      if (!ANALYSIS_SOURCE_ENABLED) return emptyOverview();
      return loadFactualOverview(async (cursor, generation) => {
        if (auth.currentUser?.uid !== owner) throw new Error('account-changed');
        return (await getFactsPage({ cursor, generation })).data; // Server derives identity from auth, never from this payload.
      });
    },
    onChange(state) {
      if (disposed) return;
      latestState = state;
      renderData(state);
    },
  });
  function renderData(state) {
      if (disposed || !state) return;
      const labels = { loading: t.loading, 'signed-out': t.login, pending: t.pending, ready: t.ready, error: t.error };
      const localCoverage = state.phase !== 'signed-out' && localE2eeCoverage &&
        (localE2eeCoverage.completedSessions || localE2eeCoverage.unavailableSessions)
        ? localE2eeCoverage : null;
      const coverage = state.overview.coverage || localCoverage;
      $('#analytics-data-status').textContent = coverage?.window === 'local-e2ee'
        ? t.localFactual : labels[state.phase];
      $('.analytics-coverage').hidden = !coverage;
      $('#analytics-coverage-values').hidden = !coverage; $('#analytics-window-note').hidden = !coverage;
      $('#analytics-window-note').textContent = coverage?.window === 'local-e2ee' ? t.localWindow
        : coverage?.window === 'confirmed-sessions'
        ? (language === 'en' ? 'Across all available completed v2 conversations.'
          : 'Din toate conversațiile v2 încheiate disponibile.') : t.window;
      $('#analytics-center-note').textContent = localEvidenceNote();
      $('#analytics-center-status').textContent = selectedCenterStatus();
      $('#analytics-session-count').textContent = coverage?.completedSessions ?? '—';
      $('#analytics-message-count').textContent = coverage?.window === 'local-e2ee' && !coverage.factualSessions
        ? '—' : coverage?.confirmedMessages ?? '—';
      $('#analytics-round-count').textContent = coverage?.window === 'local-e2ee'
        ? '—' : coverage?.completedPulseRounds ?? '—';
      $('#analytics-discovery-count').textContent = coverage?.window === 'local-e2ee'
        ? '—' : coverage?.completedDiscoveryRounds ?? '—';
      $('#analytics-refresh').disabled = state.phase === 'loading' || state.phase === 'signed-out';
  }
  async function refreshLocalFacts() {
    const uid = auth.currentUser?.uid, generation = ++localFactsGeneration;
    if (!uid) { localE2eeCoverage = null; localE2eeEstimates = null; localEightObservations = null; renderData(latestState); return; }
    try {
      const store = await openLocalConversationStore(uid);
      let facts;
      try { facts = await store.listFacts(); } finally { store.close(); }
      if (disposed || generation !== localFactsGeneration || auth.currentUser?.uid !== uid) return;
      const coverage=aggregateE2eeLocalFacts(facts),observations=directPilotRequested()?null:aggregateEightCenterObservations(facts);
      // Do not mix archived classifier estimates into the new direct QA result.
      const estimates=directPilotRequested()?null:await aggregateE2eeEightCenterEstimates(facts,PACKAGED_TYPED_CONTEXTUAL_REPORTS);
      if(disposed||generation!==localFactsGeneration||auth.currentUser?.uid!==uid)return;
      localE2eeCoverage=coverage;localEightObservations=observations;localE2eeEstimates=estimates;
    } catch (_) {
      if (disposed || generation !== localFactsGeneration) return;
      localE2eeCoverage = null;
      localE2eeEstimates = null;
      localEightObservations = null;
    }
    renderData(latestState);
  }
  listen($('#analytics-refresh'), 'click', () => { void session.refresh(); void refreshLocalFacts(); });
  listen(document, 'vibelink:conversation-changed', event => {
    if (event.detail?.uid === auth.currentUser?.uid) {
      void session.refresh(); void refreshLocalFacts();
    }
  });
  // Final analysis may complete after the chat view has already closed. The
  // store emits this only after summary + transcript erasure commit together.
  listen(window, 'vibelink:e2ee-facts-changed', event => {
    if (event.detail?.uid === auth.currentUser?.uid) void refreshLocalFacts();
  });
  beforeAuthUnsubscribe = beforeAuthStateChanged(auth, next => {
    if (next?.uid !== auth.currentUser?.uid) {pilotGeneration++;pilotDispose?.();pilotDispose=null;pilotStore?.close();pilotStore=null;void session.setOwner(null);}
  });
  authUnsubscribe = onAuthStateChanged(auth, user => {
    const pilotRequest=++pilotGeneration;pilotDispose?.();pilotDispose=null;pilotStore?.close();pilotStore=null;
    if(directPilotRequested()&&directQaOwner(user?.uid)){
      const owner=user.uid;
      void openLocalConversationStore(owner).then(store=>{
        if(disposed||pilotRequest!==pilotGeneration||auth.currentUser?.uid!==owner){store.close();return;}
        pilotStore=store;pilotDispose=mountPilotResult(root,{uid:owner,contentStore:store,isCurrent:()=>!disposed&&pilotRequest===pilotGeneration&&auth.currentUser?.uid===owner});
      }).catch(()=>{});
    }
    localE2eeCoverage = null;
    localE2eeEstimates = null;
    localEightObservations = null;
    void session.setOwner(user?.uid || null);
    void refreshLocalFacts();
  });
  return () => {
    pilotGeneration++;pilotDispose?.();pilotStore?.close();
    disposed = true; localFactsGeneration += 1; abort.abort(); authUnsubscribe?.(); beforeAuthUnsubscribe?.();
    resizeObserver?.disconnect(); session.destroy(); renderer?.destroy();
  };
}
window.initCharts = initAnalytics;
window.disposeConversationAnalytics = disposeAnalytics;
