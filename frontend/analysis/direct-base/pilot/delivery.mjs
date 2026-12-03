// QA receipt recovery. The transport passed in here can only ask for status.
export const DELIVERY_CHECK_LIMIT = 24;
export const DELIVERY_WATCH_MS = 21 * 60_000;
const delayAfter = count => count === 1 ? 15_000 : count === 2 ? 30_000 : 60_000;
const valid = (b, uid) => b?.audience === uid && ['P1', 'P2'].includes(b.role)
  && b.revision === 1 && typeof b.roomId === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(b.roomId)
  && b.fixtureId === b.roomId && typeof b.snapshotDigest === 'string' && /^[a-f0-9]{64}$/.test(b.snapshotDigest);
const sameBinding = (a, b) => a && b && ['audience', 'roomId', 'fixtureId', 'revision', 'role', 'snapshotDigest']
  .every(key => a[key] === b[key]);

export function deliveryUnavailable(reason, missing) {
  if (reason === 'pilot-delivery-expired' || (reason === 'pilot-setup-incomplete'
    && Array.isArray(missing) && missing.includes('approvalExpired'))) return 'expired';
  if (['pilot-bilateral-consent-required', 'pilot-room-not-approved', 'pilot-grant-unavailable',
    'pilot-account-inactive', 'pilot-account-changed', 'pilot-app-check-required',
    'functions/unauthenticated', 'functions/permission-denied'].includes(reason)) return 'not-authorized';
  if (reason === 'pilot-setup-incomplete') return 'not-enabled';
  if (reason === 'direct-result-revoked') return 'cancelled';
  return 'unavailable';
}

export function watchPilotDelivery({uid, store, readStatus, isCurrent, onState, onSaved,
  clock = () => performance.now(), schedule = setTimeout, unschedule = clearTimeout}) {
  let stopped = false, timer = null, checks = 0, binding = null;
  const deadline = clock() + DELIVERY_WATCH_MS;
  const active = () => !stopped && isCurrent();
  const emit = value => { if (active()) onState(value); };
  const bounded = () => checks >= DELIVERY_CHECK_LIMIT || clock() >= deadline;
  function again() {
    if (!active()) return;
    if (bounded()) { emit('watch-ended'); return; }
    const delay = Math.min(delayAfter(checks), deadline - clock());
    timer = schedule(() => { timer = null; void check(); }, Math.max(0, delay));
  }
  async function check() {
    if (!active()) return;
    try {
      const b = await store.session();
      if (!active()) return;
      if (!b || (binding && !sameBinding(binding, b))) { emit('no-snapshot'); return; }
      if (!valid(b, uid)) { emit('unavailable'); return; }
      if (b.state === 'cancelled') { emit('cancelled'); return; }
      binding = b;
      const existing = await store.get(b.roomId);
      if (!active()) return;
      // A processing checkpoint can contain an earlier partial view. Keep it visible
      // while checking. A final saved view needs no network, even after expiry.
      if (existing && b.state !== 'processing') { emit('local'); return; }
      if (bounded()) { emit('watch-ended'); return; }
      ++checks;
      const reply = await readStatus(b.roomId);
      if (!active()) return;
      const latest = await store.session();
      if (!active() || !sameBinding(b, latest)) return;
      if (latest.state === 'cancelled' || reply?.state === 'cancelled') { emit('cancelled'); return; }
      if (reply?.state === 'unavailable') { emit(deliveryUnavailable(reply.reason, reply.missing)); return; }
      if (reply?.state === 'pending' || reply?.state === 'processing') {
        emit(reply.state === 'pending' ? 'waiting' : 'processing'); again(); return;
      }
      if (reply?.state !== 'complete' && reply?.state !== 'partial') { emit('unavailable'); return; }
      if (!reply.envelope) { emit('unavailable'); return; }
      // Use the existing encrypted store and its atomic local revocation guard.
      // Never overwrite the session binding (the other tab may have moved rooms).
      await store.accept(b.roomId, reply.envelope, active, b);
      if (!active()) return;
      const savedFor = await store.session();
      if (!active() || !sameBinding(b, savedFor) || savedFor.state === 'cancelled') return;
      onSaved(); emit(reply.state === 'partial' ? 'saved-partial' : 'saved');
    } catch (e) {
      emit(deliveryUnavailable(e?.details?.reason || e?.code || e?.message, e?.details?.missing));
    }
  }
  emit('checking'); void check();
  return () => { stopped = true; if (timer !== null) unschedule(timer); timer = null; };
}
