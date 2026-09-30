import { emptyOverview, parseOverview } from './analytics.model.mjs';

export function createAnalyticsSession({ load, onChange, timeoutMs = 12000 }) {
  let uid = null, generation = 0, destroyed = false, timer = null, loading = false;
  const publish = (phase, overview = emptyOverview()) => { if (!destroyed) onChange({ uid, phase, overview }); };
  async function refresh(force = false) {
    if (destroyed || (loading && !force)) return;
    const owner = uid, request = ++generation;
    clearTimeout(timer); loading = false;
    if (!owner) { publish('signed-out'); return; }
    loading = true; publish('loading');
    const current = () => !destroyed && uid === owner && request === generation;
    timer = setTimeout(() => {
      if (!current()) return;
      generation++; loading = false; publish('error');
    }, timeoutMs);
    try {
      const result = parseOverview(await load(owner));
      if (current()) publish(result.coverage ? 'ready' : 'pending', result);
    } catch (error) {
      if (current()) publish(error?.details?.reason === 'conversation-v2-disabled' || error?.code === 'functions/not-found' ? 'pending' : 'error');
    } finally {
      if (current()) { clearTimeout(timer); timer = null; loading = false; }
    }
  }
  return {
    setOwner(owner) { uid = owner || null; return refresh(true); }, refresh,
    destroy() { generation++; clearTimeout(timer); destroyed = true; uid = null; },
  };
}
