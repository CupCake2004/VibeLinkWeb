// No localStorage entitlements: switching accounts discards all previous billing data.
export function createBillingState(client) {
  let state = {}, listeners = new Set(), stops = [], stopAuth, generation = 0;
  const emit = (patch) => { state = { ...state, ...patch }; listeners.forEach((next) => next(state)); };
  function start() {
    stopAuth = client.auth(async (user) => {
      const current = ++generation;
      stops.forEach((stop) => stop()); stops = [];
      state = { uid: user?.uid || null, ready: false, entitlement: null, transactions: [], transactionsReady: false, enabled: false, error: null };
      emit({});
      if (!user || user.isAnonymous) { emit({ ready: true, transactionsReady: true }); return; }
      const update = (patch) => { if (generation === current) emit(patch); };
      stops.push(client.watch(user.uid, (entitlement, ready) => update({ entitlement, ready }), () => update({ error: 'Billing could not be loaded. Please retry.', ready: false })));
      stops.push(client.transactions(user.uid, (transactions) => update({ transactions, transactionsReady: true }), () => update({ error: 'Transaction history could not be loaded. Please retry.' })));
      try { const config = await client.configuration(); update({ enabled: config.enabled === true }); }
      catch { update({ configurationError: 'Purchases are currently unavailable.' }); }
    });
  }
  function stop() { generation++; stopAuth?.(); stops.forEach((unsubscribe) => unsubscribe()); stops = []; stopAuth = null; }
  return { subscribe(next) { listeners.add(next); if (!stopAuth) start(); else next(state);
    return () => { listeners.delete(next); if (!listeners.size) stop(); }; },
    retry() { stop(); start(); }, getState: () => state };
}
