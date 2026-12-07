import { directEmulatorConfig } from '../analysis/direct-base/main-app/gate.mjs';
import { reciprocityCloudQaRequested } from '../app/structural-cloud-qa.mjs';

// The published frontend stays off until release approval. A production
// build also requires the server's admission decision, not a URL flag.
export const ANALYTICS_V1_RELEASE_ENABLED = false;

export function analyticsV1Mode(locationLike = globalThis.location, emulator = directEmulatorConfig()) {
  if (!locationLike) return null;
  const params = new URLSearchParams(locationLike.search || '');
  if (reciprocityCloudQaRequested(locationLike)) return 'release';
  if (['onlineAnalysisQa','structuralOnlineQa','structuralQa','directPilot','directReplayDetails','semanticHead']
    .some(key => params.has(key))) return null;
  const isLoopback = ['127.0.0.1','localhost'].includes(locationLike.hostname);
  if (isLoopback && emulator?.qaOnly === true && emulator.projectId === 'demo-vibelink-direct-v1' &&
      emulator.externalCallable === false && params.get('directEmulator') === '1' &&
      params.get('analyticsV1') === '1') return 'emulator';
  return !isLoopback && ANALYTICS_V1_RELEASE_ENABLED && !params.has('directEmulator') ? 'release' : null;
}

// Timing retention is emulator-only. The release view can read eligible
// timing summaries already in the vault; it must not turn on this writer.
export function analyticsV1RhythmEnabled(locationLike = globalThis.location, emulator = directEmulatorConfig()) {
  if (analyticsV1Mode(locationLike, emulator) !== 'emulator') return false;
  const params = new URLSearchParams(locationLike.search || '');
  return !params.has('analyticsV1Pilot') && (params.get('analyticsV1Rhythm') === '1' ||
    analyticsV1IntegratedQa(locationLike,emulator));
}

export function analyticsV1IntegratedQa(locationLike = globalThis.location, emulator = directEmulatorConfig()) {
  if (analyticsV1Mode(locationLike,emulator) !== 'emulator') return false;
  const params = new URLSearchParams(locationLike.search || '');
  return !params.has('analyticsV1Pilot') && params.get('analyticsV1IntegratedQa') === '1';
}

export function analyticsV1PilotEnabled(locationLike = globalThis.location, emulator = directEmulatorConfig()) {
  const mode = analyticsV1Mode(locationLike, emulator);
  return mode === 'release' || (mode === 'emulator' &&
    new URLSearchParams(locationLike.search || '').get('analyticsV1Pilot') === '1');
}

// Keep ordinary Analytics mounted unless this account is currently entitled.
export function createReciprocityAudience({getCurrentUid,checkAccess,mountRegular,mountPilot}) {
  let disposed=false, generation=0, showingPilot=false, disposeView=mountRegular();
  function showRegular() {
    if (!showingPilot) return;
    disposeView();
    showingPilot=false;
    disposeView=mountRegular();
  }
  function reset() { generation++; if (!disposed) showRegular(); }
  return {
    reset,
    async setUser(user) {
      if (disposed) return;
      reset();
      const current = generation;
      if (!user?.uid || user.uid !== getCurrentUid() || user.isAnonymous || user.emailVerified !== true) return;
      let access;
      try {
        const start=performance.now(); access=await checkAccess();
        const {leaseMs}=access;
        if (disposed || current!==generation || user.uid!==getCurrentUid() || !Number.isSafeInteger(leaseMs) ||
          leaseMs<=0 || leaseMs>60_000 || performance.now()>=start+leaseMs) return;
      } catch { return; }
      const release = () => { if (!disposed && current===generation) reset(); };
      disposeView();
      showingPilot=true;
      disposeView=mountPilot(release,access);
    },
    destroy() { if (!disposed) {disposed=true;generation++;disposeView();} },
  };
}
