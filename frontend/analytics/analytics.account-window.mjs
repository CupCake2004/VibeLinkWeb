import { directQaOwner } from '../analysis/direct-base/pilot/gate.mjs';
import { localConversationPilotRequested } from '../app/conversation-pilot.mjs';
import { REQUIRED_CONVERSATIONS } from '../analysis/indicators/window.mjs';
import { projectAccountAnalysis } from '../analysis/indicators/structural-window.mjs';
import { loadFactualOverview } from './analytics.factual.mjs';

// An opt-in on loopback only. Firebase Auth, App Check and the server grant
// still decide access. Never combine this read-only path with either pilot.
export function onlineQaRequested(loc = globalThis.location) {
  if (!localConversationPilotRequested(loc)) return false;
  const params = new URLSearchParams(loc.search);
  return params.get('onlineAnalysisQa') === '1' &&
    !['directPilot', 'directEmulator', 'directReplayDetails'].some(key => params.has(key));
}

export async function readOnlineQaWindow({ owner, isCurrent, fetchPage, openStore, ownerAllowed = directQaOwner,
  inspectStoredCounts = false, includeRhythm = true, fetchSemanticRoom = null, includeDemonstrated = false, observationTrace = null, receiptScope }) {
  const checkOwner = () => {
    if (!ownerAllowed(owner) || !isCurrent()) throw new Error('qa-owner-not-current');
  };
  checkOwner();
  const progress = await loadFactualOverview((cursor, generation) => {
    checkOwner();
    return fetchPage({ cursor, generation }); // The server derives ownership from Auth.
  },{receiptScope});
  checkOwner();
  let facts = [];
  let localMessageRecords = null;
  const semantic = fetchSemanticRoom ? { owner, batches: [] } : null;
  if (progress.roomIds.length === REQUIRED_CONVERSATIONS) {
    let store;
    try {
      store = await openStore(owner);
      checkOwner();
      facts = await Promise.all(progress.roomIds.map(async id => {
        try {
          const fact = await store.getFacts(id);
          if(isCurrent())observationTrace?.(id,'card-read',!fact?'missing':fact.roomId!==id?'wrong-room':
            fact.status==='factual-only'?'factual-record':'unavailable');
          return fact?.roomId === id ? fact : null;
        } catch { if(isCurrent())observationTrace?.(id,'card-read','unreadable');return null; }
      }));
      if (inspectStoredCounts) localMessageRecords = await Promise.all(progress.roomIds.map(async id => {
        try { return await store.countRoomMessageRecords(id); } catch { return null; }
      }));
    } catch {
      if(isCurrent())for(const id of progress.roomIds)observationTrace?.(id,'card-read','store-error');
      // A local failure does not change server-confirmed progress.
    }
    finally { try { store?.close(); } catch { /* No result depends on closing the handle. */ } }
    checkOwner();
    if(semantic){
      // Best effort: an optional semantic read may not tie up the whole V1 view.
      const limit=AbortSignal.timeout(2500);
      const timedOut=new Promise(resolve=>limit.addEventListener('abort',()=>resolve(null),{once:true}));
      semantic.batches = await Promise.all(progress.roomIds.map(roomId => Promise.race([timedOut,
        Promise.resolve().then(()=>fetchSemanticRoom({roomId},limit)).catch(()=>null)])));
    }
  }
  checkOwner();
  const view = projectAccountAnalysis(progress, facts.filter(Boolean), { includeRhythm,semantic,
    demonstratedOwner:includeDemonstrated?owner:null, observationTrace });
  return { view, roomIds: progress.roomIds,
    eligible: progress.sources.filter(source => source.messageCount > 0).length,
    receipts: progress.sources.length, localSummaries: facts.filter(fact => fact?.status === 'factual-only').length,
    localMessageRecords };
}

export function createAccountAnalysisSession({ getCurrentOwner, fetchPage, openStore, onChange, timeoutMs = 12000, ownerAllowed = directQaOwner,
  inspectStoredCounts = false, includeRhythm = true, checkPilotAccess = null, fetchSemanticRoom = null, includeDemonstrated = false,
  observationTrace = null, receiptScope }) {
  let owner = null, active = null, lease = null, destroyed = false;
  const publish = (phase, result = null) => onChange({ phase, result });
  const phaseFor = error => error?.details?.reason === 'conversation-v2-disabled' ||
    error?.details?.reason === 'reciprocity-pilot-unavailable' ||
    ['functions/permission-denied','functions/unauthenticated'].includes(error?.code) ? 'denied' : 'error';
  function discardLease() {
    if (!lease) return;
    clearTimeout(lease.expiry);
    clearTimeout(lease.renewal);
    lease = null;
  }
  async function authorizeDisplay() {
    const started = performance.now();
    const {leaseMs} = await checkPilotAccess();
    if (!Number.isSafeInteger(leaseMs) || leaseMs <= 0 || leaseMs > 60_000 || started + leaseMs <= performance.now())
      throw new Error('invalid-or-expired-reciprocity-lease');
    // Anchor a relative server TTL to the start of I/O, not its receipt or the wall clock.
    return started + leaseMs;
  }
  function keepLease(account, until) {
    discardLease();
    const current = { account, until, checking: false, expiry: null, renewal: null };
    lease = current;
    const remaining = until - performance.now();
    current.expiry = setTimeout(() => {
      if (lease !== current) return;
      discardLease();
      if (owner === account && getCurrentOwner() === account) publish('denied');
    }, Math.max(0, remaining));
    // Recheck permissions only, without re-reading receipts or the local vault.
    if (remaining > 1000) current.renewal = setTimeout(recheckAccess, Math.min(30_000, remaining / 2));
  }
  async function recheckAccess() {
    const current = lease;
    if (!current || current.account !== owner || owner !== getCurrentOwner()) return;
    if (current.until <= performance.now()) { discardLease(); publish('denied'); return; }
    if (current.checking) return;
    current.checking = true;
    try {
      const until = await authorizeDisplay();
      if (lease === current && owner === getCurrentOwner()) keepLease(owner,until);
    } catch (error) {
      if (lease !== current) return;
      discardLease();
      if (owner === getCurrentOwner()) publish(phaseFor(error));
    }
  }
  function invalidate() {
    if (!active) return;
    clearTimeout(active.timer);
    active = null;
  }
  function refresh({ afterCurrent = false } = {}) {
    if (destroyed || !owner || owner !== getCurrentOwner()) return;
    if (active) {
      if (afterCurrent) active.refreshQueued = true;
      return;
    }
    discardLease();
    if (!ownerAllowed(owner)) { publish('denied'); return; }
    const account = owner;
    const request = { timer: null };
    active = request;
    const isCurrent = () => !destroyed && active === request && owner === account && getCurrentOwner() === account;
    const finish = (phase, result) => {
      invalidate();
      publish(phase, result);
      if (request.refreshQueued && owner === account) return refresh();
    };
    request.timer = setTimeout(() => {
      if (isCurrent()) void finish('error');
    }, timeoutMs);
    publish('loading');
    return (async () => {
      try {
        const result = await readOnlineQaWindow({ owner: account, isCurrent, fetchPage, openStore, ownerAllowed, inspectStoredCounts, includeRhythm,
          fetchSemanticRoom,includeDemonstrated,receiptScope,observationTrace:observationTrace&&((roomId,stage,code)=>observationTrace(account,roomId,stage,code)) });
        if (!isCurrent()) return;
        if (checkPilotAccess) {
          const until = await authorizeDisplay();
          if (!isCurrent()) return;
          keepLease(account,until);
        }
        return finish('ready',result);
      } catch (error) {
        if (!isCurrent()) return;
        return finish(phaseFor(error));
      }
    })();
  }
  return {
    setOwner(uid) {
      if (destroyed) return;
      invalidate();
      discardLease();
      owner = uid || null;
      if (!owner) publish('signed-out');
      else if (!ownerAllowed(owner)) publish('denied');
      else return refresh();
    },
    refresh, recheckAccess,
    destroy() { destroyed = true; owner = null; invalidate(); discardLease(); },
  };
}
