const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function database() {
  const values = new Map();
  const snap = (ref) => ({ id: ref.id, ref, exists: values.has(ref.path), data: () => values.get(ref.path) });
  const collection = (base) => ({
    doc(id) { const ref = { id, path: `${base}/${id}`, get: async () => snap(ref),
      set: async (data, options) => values.set(ref.path, options?.merge ? { ...values.get(ref.path), ...data } : data),
      delete: async () => values.delete(ref.path),
      collection: (name) => collection(`${ref.path}/${name}`) }; return ref; },
    where(field, op, value) { return { limit() { return { get: async () => {
      const docs = [...values].filter(([key, data]) => key.startsWith(`${base}/`) && data[field] === value).map(([key]) => snap(collection(base).doc(key.slice(base.length + 1))));
      return { docs, empty: !docs.length };
    } }; } }; },
  });
  let tail = Promise.resolve();
  return { values, collection, runTransaction(action) {
    const work = tail.then(async () => {
      const writes = [];
      const deletes = [];
      const result = await action({ get: (ref) => ref.get(), set: (...args) => writes.push(args), delete: (ref) => deletes.push(ref) });
      for (const [ref, data, options] of writes) await ref.set(data, options);
      for (const ref of deletes) await ref.delete();
      return result;
    }); tail = work.catch(() => {}); return work;
  } };
}
function loadBilling(db, stripe, overrides = {}) {
  const file = path.join(__dirname, '../../billing.functions.js');
  const native = require('node:module').createRequire(file);
  const module = { exports: {} };
  const settings = { enabled: true, mode: 'sandbox', origin: 'https://example.test', prices: { monthly: 'price_month', annual: 'price_year' }, ...overrides };
  const customRequire = (name) => {
    if (name === 'firebase-admin/firestore') return { getFirestore: () => db };
    if (name === 'firebase-functions/v2/https') return { onCall: (_, fn) => fn, HttpsError: class extends Error { constructor(code, msg) { super(msg); this.code = code; } } };
    if (name === './billing.config') return { config: () => settings, stripeClient: () => stripe, stripeSecret: {} };
    if (name === './account_state_guard') return { requireActiveAuthenticatedRequest: async (request) => {
      if (!request.auth?.uid) throw new Error('unauthenticated'); return request.auth.uid;
    } };
    return native(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${fs.readFileSync(file, 'utf8')}\n})`, { filename: file })(customRequire, module, module.exports);
  return module.exports;
}
module.exports = { database, loadBilling };
