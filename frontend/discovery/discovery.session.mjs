import { normalizeDiscovery } from './discovery.model.mjs';

// Keep asynchronous work tied to the account and request that started it.
// Firestore requests cannot be cancelled; late results must never update a new account's form.
export function createDiscoverySession({ store, onChange, loadTimeoutMs = 15000, saveNoticeMs = 15000 }) {
  let generation = 0;
  let destroyed = false;
  let loadTimer = null;
  let saveTimer = null;
  let state = { uid: null, phase: 'signed-out', revision: 0, profile: normalizeDiscovery(), formVersion: 0 };
  const publish = patch => {
    if (destroyed) return;
    state = { ...state, ...patch };
    onChange({ ...state, profile: normalizeDiscovery(state.profile) });
  };
  const current = (owner, request) => !destroyed && state.uid === owner && generation === request;
  const clearTimers = () => {
    clearTimeout(loadTimer); clearTimeout(saveTimer);
    loadTimer = null; saveTimer = null;
  };

  async function reload() {
    if (destroyed || ['saving', 'save-delayed'].includes(state.phase)) return;
    const owner = state.uid, request = ++generation;
    clearTimers();
    publish({ phase: owner ? 'loading' : 'signed-out', revision: 0,
      profile: normalizeDiscovery(), formVersion: state.formVersion + 1 });
    if (!owner) return;
    loadTimer = setTimeout(() => {
      if (!current(owner, request)) return;
      generation++;
      publish({ phase: 'load-error' });
    }, loadTimeoutMs);
    try {
      const data = await store.load(owner);
      if (!current(owner, request)) return;
      if (data && data.schemaVersion !== 1) { publish({ phase: 'unsupported' }); return; }
      const revision = data?.revision ?? 0;
      if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('invalid-revision');
      const profile = normalizeDiscovery(data || {});
      publish({ phase: data ? 'saved' : 'ready', revision, profile, formVersion: state.formVersion + 1 });
    } catch {
      if (current(owner, request)) publish({ phase: 'load-error' });
    } finally {
      if (current(owner, request)) { clearTimeout(loadTimer); loadTimer = null; }
    }
  }

  return {
    getState: () => ({ ...state, profile: normalizeDiscovery(state.profile) }),
    setOwner(uid) {
      generation++;
      clearTimers();
      publish({ uid: uid || null, phase: 'signed-out', revision: 0,
        profile: normalizeDiscovery(), formVersion: state.formVersion + 1 });
      return reload();
    },
    reload,
    markDirty() {
      if (['ready', 'saved', 'dirty', 'save-error', 'invalid'].includes(state.phase)) publish({ phase: 'dirty' });
    },
    async save(input) {
      if (destroyed || !state.uid || !['ready', 'saved', 'dirty', 'save-error', 'invalid'].includes(state.phase)) return false;
      let draft;
      try { draft = normalizeDiscovery(input); } catch { publish({ phase: 'invalid' }); return false; }
      const owner = state.uid, request = generation, expected = state.revision;
      publish({ phase: 'saving' });
      saveTimer = setTimeout(() => {
        if (current(owner, request)) publish({ phase: 'save-delayed' });
      }, saveNoticeMs);
      try {
        const saved = await store.save(owner, draft, expected, () => current(owner, request));
        if (!current(owner, request)) return false;
        publish({ phase: 'saved', revision: saved.revision, profile: draft });
        return true;
      } catch (error) {
        if (current(owner, request)) publish({ phase: error.message === 'conflict' ? 'conflict' : error.message === 'unsupported-version' ? 'unsupported' : 'save-error' });
        return false;
      } finally {
        // A previous account's completion must not unlock another account's ongoing save.
        if (current(owner, request)) { clearTimeout(saveTimer); saveTimer = null; }
      }
    },
    destroy() {
      generation++; clearTimers();
      publish({ uid: null, phase: 'signed-out', revision: 0,
        profile: normalizeDiscovery(), formVersion: state.formVersion + 1 });
      destroyed = true;
    },
  };
}
