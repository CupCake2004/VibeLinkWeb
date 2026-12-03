const origin = 'http://127.0.0.1:5542';
const productionProject = 'vibelink3-888ba';
const productionNumber = '349281218255';
const productionAppCheckSite = '6Leq6SYtAAAAAAYtgVPOLbqXRtMxRhyy2-aBitgB';
const maxWindowMs = 90 * 60 * 1000;
const uidPattern = /^[A-Za-z0-9_-]{8,128}$/u;
const roomPattern = /^[A-Za-z0-9_-]{8,128}$/u;
let configured = null;

export const STRUCTURAL_QA_ORIGIN = origin;
export const RECIPROCITY_QA_MODE = 'isolated-firebase-reciprocity-qa';
export const VERIFIED_OBSERVATIONS_QA_MODE = 'isolated-firebase-verified-observations-qa';
export const VERIFIED_OBSERVATIONS_QA_TRIAL = 'analysis-v1-verified-observations-firebase-qa-1';
export const VERIFIED_OBSERVATIONS_QA_PAIR = Object.freeze(['qa-observation-p1-7c92','qa-observation-p2-7c92']);
export const VERIFIED_OBSERVATIONS_QA_QUERY = '?conversationV2Pilot=1&e2eePilot=1&onlineAnalysisQa=1&structuralOnlineQa=1&verifiedObservationsOnlineQa=1';
export const DEVICE_OBSERVATIONS_QA_MODE = 'isolated-firebase-device-observations-qa';
export const DEVICE_OBSERVATIONS_QA_TRIAL = 'analysis-v1-device-observations-live-qa-2';
export const DEVICE_OBSERVATIONS_QA_PAIR = Object.freeze(['qa-structural-p1-7c92','qa-structural-p2-7c92']);
export const DEVICE_OBSERVATIONS_QA_QUERY = '?conversationV2Pilot=1&e2eePilot=1&structuralOnlineQa=1&deviceObservationsOnlineQa=1';
export const structuralQaOrigin = (loc = globalThis.location) => loc?.origin === origin;

export function structuralQaRequested(loc = globalThis.location) {
  const q = new URLSearchParams(loc?.search ?? '');
  return q.get('structuralOnlineQa') === '1';
}

export function validateStructuralQaConfig(value, now = Date.now()) {
  const firebase = value?.firebase;
  const { projectId, authDomain, messagingSenderId, appId, apiKey, storageBucket } = firebase ?? {};
  const accounts = value?.accounts;
  const observations = value?.mode === VERIFIED_OBSERVATIONS_QA_MODE;
  const device = value?.mode === DEVICE_OBSERVATIONS_QA_MODE;
  const maxDuration = device || value?.mode === RECIPROCITY_QA_MODE ? 30 * 60 * 1000 : observations ? 60 * 60 * 1000 : maxWindowMs;
  if (value?.schemaVersion !== 1 || !['isolated-firebase-structural-qa',RECIPROCITY_QA_MODE,VERIFIED_OBSERVATIONS_QA_MODE,DEVICE_OBSERVATIONS_QA_MODE].includes(value.mode) ||
      !/^vibelink-structural-qa(?:-[a-z0-9]{1,8})?$/.test(projectId ?? '') || projectId === productionProject ||
      authDomain !== `${projectId}.firebaseapp.com` || !/^\d+$/.test(messagingSenderId ?? '') || messagingSenderId === productionNumber ||
      typeof appId !== 'string' || !appId.startsWith(`1:${messagingSenderId}:web:`) ||
      typeof apiKey !== 'string' || !/^AIza[A-Za-z0-9_-]{30,50}$/.test(apiKey) ||
      ![`${projectId}.firebasestorage.app`, `${projectId}.appspot.com`].includes(storageBucket) ||
      !Array.isArray(accounts) || accounts.length !== 2 || accounts[0]?.role !== 'P1' || accounts[1]?.role !== 'P2' ||
      accounts.some(account => typeof account?.uid !== 'string' || !uidPattern.test(account.uid)) || accounts[0].uid === accounts[1].uid ||
      ((observations || device) && (projectId !== 'vibelink-structural-qa-7c92' || appId !== '1:825874147388:web:8e188b7cae94b7fbf27b39' ||
        value.trialId !== (device ? DEVICE_OBSERVATIONS_QA_TRIAL : VERIFIED_OBSERVATIONS_QA_TRIAL) ||
        !accounts.every((account,i)=>account.uid===(device?DEVICE_OBSERVATIONS_QA_PAIR:VERIFIED_OBSERVATIONS_QA_PAIR)[i]))) ||
      (value.observationResumeQa!==undefined&&(value.observationResumeQa!==true||!observations)) ||
      typeof value.trialId !== 'string' || !roomPattern.test(value.trialId) ||
      value.appCheckProvider !== 'recaptcha-enterprise' || typeof value.appCheckSiteKey !== 'string' ||
      value.appCheckSiteKey === productionAppCheckSite || !/^[A-Za-z0-9_-]{30,100}$/.test(value.appCheckSiteKey) ||
      !Number.isSafeInteger(value.startsAtMs) || !Number.isSafeInteger(value.expiresAtMs) ||
      value.startsAtMs > now || value.expiresAtMs <= now || value.expiresAtMs <= value.startsAtMs || value.expiresAtMs - value.startsAtMs > maxDuration)
    throw new Error('invalid-structural-qa-configuration');
  return Object.freeze({ schemaVersion: 1, mode: value.mode, trialId: value.trialId, startsAtMs: value.startsAtMs,
    expiresAtMs: value.expiresAtMs, appCheckProvider: value.appCheckProvider, appCheckSiteKey: value.appCheckSiteKey,
    ...(value.observationResumeQa===true?{observationResumeQa:true}:{}),
    firebase: Object.freeze({ projectId, authDomain, messagingSenderId, appId, apiKey, storageBucket }),
    accounts: Object.freeze(accounts.map(({role, uid}) => Object.freeze({role, uid}))) });
}

export async function loadStructuralQaConfig(loc = globalThis.location, fetchFn = globalThis.fetch) {
  if (!structuralQaOrigin(loc)) {
    if (structuralQaRequested(loc) || ['reciprocityOnlineQa','verifiedObservationsOnlineQa','deviceObservationsOnlineQa'].some(k=>new URLSearchParams(loc?.search || '').has(k)))
      throw new Error('structural-qa-requires-isolated-origin');
    return null;
  }
  const q = new URLSearchParams(loc.search ?? '');
  if (['directPilot', 'directEmulator', 'directReplayDetails', 'semanticHead'].some(key => q.has(key)))
    throw new Error('structural-qa-conflicting-pilot');
  const response = await fetchFn('/__structural-qa/config', { mode: 'same-origin', cache: 'no-store', credentials: 'omit', redirect: 'error' });
  if (!response.ok) throw new Error('structural-qa-config-not-ready');
  const next = validateStructuralQaConfig(await response.json());
  if ((q.has('reciprocityOnlineQa') && next.mode !== RECIPROCITY_QA_MODE) ||
      (next.mode === RECIPROCITY_QA_MODE && loc.pathname === '/frontend/app/app.html' && loc.search !== '?reciprocityOnlineQa=1'))
    throw new Error('reciprocity-qa-route-mismatch');
  if ((q.has('verifiedObservationsOnlineQa') && next.mode !== VERIFIED_OBSERVATIONS_QA_MODE) ||
      (next.mode === VERIFIED_OBSERVATIONS_QA_MODE && loc.pathname === '/frontend/app/app.html' && loc.search !== VERIFIED_OBSERVATIONS_QA_QUERY))
    throw new Error('observations-qa-route-mismatch');
  if ((q.has('deviceObservationsOnlineQa') && next.mode !== DEVICE_OBSERVATIONS_QA_MODE) ||
      (next.mode === DEVICE_OBSERVATIONS_QA_MODE && loc.pathname === '/frontend/app/app.html' && loc.search !== DEVICE_OBSERVATIONS_QA_QUERY))
    throw new Error('device-observations-qa-route-mismatch');
  configured = next;
  return configured;
}

export function structuralQaOwner(uid, config = configured, now = Date.now()) {
  return Boolean(config && now >= config.startsAtMs && now < config.expiresAtMs && config.accounts.some(account => account.uid === uid));
}

export function reciprocityCloudQaRequested(loc = globalThis.location, config = configured, now = Date.now()) {
  return structuralQaOrigin(loc) && loc.search === '?reciprocityOnlineQa=1' &&
    config?.mode === RECIPROCITY_QA_MODE && now >= config.startsAtMs && now < config.expiresAtMs;
}

export function structuralQaChatRequested(loc = globalThis.location) {
  if (!structuralQaOrigin(loc) || !structuralQaRequested(loc) || configured?.mode === RECIPROCITY_QA_MODE) return false;
  if (configured?.mode === VERIFIED_OBSERVATIONS_QA_MODE) return verifiedObservationsCloudQaRequested(loc);
  if (configured?.mode === DEVICE_OBSERVATIONS_QA_MODE) return deviceObservationsCloudQaRequested(loc);
  const q = new URLSearchParams(loc.search ?? '');
  return q.get('conversationV2Pilot') === '1' && q.get('e2eePilot') === '1' && q.get('onlineAnalysisQa') === '1';
}

export function verifiedObservationsCloudQaRequested(loc = globalThis.location, config = configured, now = Date.now()) {
  return structuralQaOrigin(loc) && loc.search === VERIFIED_OBSERVATIONS_QA_QUERY &&
    config?.mode === VERIFIED_OBSERVATIONS_QA_MODE && now >= config.startsAtMs && now < config.expiresAtMs;
}

export function deviceObservationsCloudQaRequested(loc = globalThis.location, config = configured, now = Date.now()) {
  return structuralQaOrigin(loc) && loc.search === DEVICE_OBSERVATIONS_QA_QUERY &&
    config?.mode === DEVICE_OBSERVATIONS_QA_MODE && now >= config.startsAtMs && now < config.expiresAtMs;
}

export function structuralQaLedgerKey(config, uid) {
 const prefix=`vibelink-structural-qa:${config.firebase.projectId}:${config.trialId}:${uid}`;
 return config.observationResumeQa===true||config.mode===DEVICE_OBSERVATIONS_QA_MODE?`${prefix}:window:${config.startsAtMs}`:prefix;
}

// Only the isolated resume probe has a QA-specific window; never change the
// first-three-conversations account policy for normal Analytics.
export function verifiedObservationQaReceiptScope(loc=globalThis.location,config=configured,now=Date.now()){
 if(!config?.observationResumeQa||!verifiedObservationsCloudQaRequested(loc,config,now))return undefined;
 const {startsAtMs,expiresAtMs}=config;
 return ({endedAtMs})=>endedAtMs>=startsAtMs&&endedAtMs<expiresAtMs;
}

export function structuralQaRoomIds(uid, { config = configured, storage = globalThis.localStorage, now = Date.now() } = {}) {
  if (!structuralQaOwner(uid, config, now)) throw new Error('structural-qa-owner-not-current');
  const ids = JSON.parse(storage.getItem(structuralQaLedgerKey(config, uid)) ?? '[]');
  if (!Array.isArray(ids) || ids.length > (config.mode===DEVICE_OBSERVATIONS_QA_MODE?1:3) || new Set(ids).size !== ids.length ||
      ids.some(id => typeof id !== 'string' || !roomPattern.test(id))) throw new Error('invalid-structural-qa-ledger');
  return ids;
}

export function recordStructuralQaRoom(uid, room, options = {}) {
  const {config = configured, storage = globalThis.localStorage, now = Date.now()} = options;
  if (config?.mode === RECIPROCITY_QA_MODE || !structuralQaOwner(uid, config, now) || room?.status !== 'active' || room.encryptionMode !== 'e2ee-v1' ||
      !Number.isSafeInteger(room.startedAtMs) || room.startedAtMs < config.startsAtMs || room.startedAtMs >= config.expiresAtMs ||
      typeof room.roomId !== 'string' || !roomPattern.test(room.roomId) || !Array.isArray(room.participants) ||
      room.participants.length !== 2 || !config.accounts.every(account => room.participants.includes(account.uid)))
    throw new Error('structural-qa-pair-not-confirmed');
  const ids = structuralQaRoomIds(uid, {config, storage, now});
  if (ids.includes(room.roomId)) return;
  if (ids.length >= (config.mode===DEVICE_OBSERVATIONS_QA_MODE?1:3)) throw new Error('structural-qa-room-limit');
  storage.setItem(structuralQaLedgerKey(config, uid), JSON.stringify([...ids, room.roomId]));
}

export async function requirePreviouslyStoredQaSummaries({uid,overview,admitted,openStore,isCurrent}) {
  if (!isCurrent() || admitted.length !== 3 || !Array.isArray(overview?.roomIds) || overview.roomIds.length !== 3 ||
      overview.sources.filter(source=>source.messageCount>0).length !== 3 ||
      !admitted.every((roomId,i)=>roomId===overview.roomIds[i])) throw Error('reciprocity-qa-existing-window-mismatch');
  const store = await openStore(uid);
  try {
    if (!isCurrent()) throw Error('reciprocity-qa-owner-changed');
    const summaries = await Promise.all(admitted.map(roomId=>store.getFacts(roomId)));
    if (!isCurrent() || !summaries.every((item,i)=>item?.status === 'factual-only' && item.roomId === admitted[i]))
      throw Error('reciprocity-qa-local-summaries-missing');
  } finally { store.close(); }
}

export function structuralQaRoomAllowed(uid, roomId, { loc = globalThis.location, ...options } = {}) {
  if (!structuralQaChatRequested(loc)) return false;
  try { return structuralQaRoomIds(uid, options).includes(roomId); }
  catch { return false; }
}

export function structuralQaTimingAllowed(uid, roomId, { loc = globalThis.location, ...options } = {}) {
  return ![VERIFIED_OBSERVATIONS_QA_MODE,DEVICE_OBSERVATIONS_QA_MODE].includes((options.config??configured)?.mode) &&
    structuralQaRoomAllowed(uid,roomId,{loc,...options});
}

export function deviceObservationQaRoom(uid,roomId,{loc=globalThis.location,config=configured,storage=globalThis.localStorage,now=Date.now()}={}) {
  if (!deviceObservationsCloudQaRequested(loc,config,now)||!structuralQaOwner(uid,config,now)) return null;
  try {
    return structuralQaRoomIds(uid,{config,storage,now})[0]===roomId&&typeof roomId==='string'?
      {roomId,owner:uid,project:config.firebase.projectId,startsAtMs:config.startsAtMs,expiresAtMs:config.expiresAtMs,
        participants:config.accounts.map(a=>a.uid)}:null;
  } catch { return null; }
}

export function verifiedObservationQaRoom(uid,roomId,{loc=globalThis.location,config=configured,storage=globalThis.localStorage,now=Date.now()}={}) {
  if (!verifiedObservationsCloudQaRequested(loc,config,now)||!structuralQaOwner(uid,config,now)) return null;
  try {
    const index=structuralQaRoomIds(uid,{config,storage,now}).indexOf(roomId);
    return index<0?null:{index,trialId:config.trialId,accounts:config.accounts};
  }catch{return null;}
}

export function requireStructuralMatchHistory(overview, admitted) {
  if (admitted.length >= 3) throw new Error('structural-qa-room-limit');
  if (overview.sources.filter(source => source.messageCount > 0).length !== admitted.length ||
      overview.roomIds.length !== admitted.length || !admitted.every((roomId, i) => roomId === overview.roomIds[i]))
    throw new Error('structural-qa-unexpected-history');
}
