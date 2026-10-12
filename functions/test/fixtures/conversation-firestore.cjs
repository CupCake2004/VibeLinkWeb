'use strict';

// A deliberately small optimistic-transaction adapter, NOT a Firestore emulator.
// It detects conflicting document/query reads, retries, and rejects reads after writes.
const clone = value => value === undefined ? undefined : structuredClone(value);
class Ref {
  constructor(db, path) { this.db = db; this.path = path; this.id = path.split('/').at(-1); }
}
class Query {
  constructor(db, path, filters = [], order = null, max = Infinity, last = false, before = null, after = null) {
    Object.assign(this, { db, path, filters, order, max, last, before, after });
  }
  where(field, op, value) { return new Query(this.db, this.path, [...this.filters, [field, op, value]], this.order, this.max, this.last, this.before, this.after); }
  orderBy(field) { return new Query(this.db, this.path, this.filters, field, this.max, this.last, this.before, this.after); }
  limit(max) { return new Query(this.db, this.path, this.filters, this.order, max, false, this.before, this.after); }
  limitToLast(max) { return new Query(this.db, this.path, this.filters, this.order, max, true, this.before, this.after); }
  endBefore(snapshot) { return new Query(this.db, this.path, this.filters, this.order, this.max, this.last, snapshot.ref.path, this.after); }
  startAfter(snapshot) { return new Query(this.db, this.path, this.filters, this.order, this.max, this.last, this.before, snapshot.ref.path); }
}
const snapshot = (ref, value) => ({ ref, id: ref.id, exists: value !== undefined, data: () => clone(value) });
function assertDefined(value) {
  if (value === undefined) throw new Error('Undefined Firestore field');
  if (value && typeof value === 'object') for (const item of Object.values(value)) assertDefined(item);
}
function createMemoryFirestore() {
  const records = new Map(), versions = new Map(), collections = new Map();
  let retryCount = 0;
  const parent = path => path.split('/').slice(0, -1).join('/');
  const touch = path => {
    versions.set(path, (versions.get(path) || 0) + 1);
    const collection = parent(path);
    collections.set(collection, (collections.get(collection) || 0) + 1);
  };
  const db = {
    doc: path => new Ref(db, path),
    collection: path => new Query(db, path),
    seed(path, value) { assertDefined(value); records.set(path, clone(value)); touch(path); },
    read: path => clone(records.get(path)),
    list: path => [...records].filter(([key]) => parent(key) === path).map(([path, data]) => ({ path, data: clone(data) })),
    get retryCount() { return retryCount; },
    async runTransaction(handler) {
      for (let attempt = 0; attempt < 80; attempt++) {
        const view = new Map([...records].map(([key, data]) => [key, clone(data)]));
        const docVersions = new Map(versions), queryVersions = new Map(collections);
        const reads = new Set(), queries = new Set(), writes = [];
        const tx = {
          async get(ref) {
            if (writes.length) throw new Error('Transaction read after write');
            if (ref instanceof Ref) { reads.add(ref.path); return snapshot(ref, view.get(ref.path)); }
            queries.add(ref.path);
            let rows = [...view].filter(([key, data]) => parent(key) === ref.path && ref.filters.every(([field, op, value]) => {
              if (op !== '==') throw new Error('Unsupported test query');
              return data[field] === value;
            }));
            // Firestore orderBy(field) excludes documents without that field.
            if (ref.order && ref.order !== '__name__') rows = rows.filter(([, data]) => data[ref.order] !== undefined);
            if (ref.order) rows.sort((a, b) => ref.order === '__name__'
              ? a[0].localeCompare(b[0])
              : a[1][ref.order] - b[1][ref.order] || a[0].localeCompare(b[0]));
            if (ref.before) {
              const index = rows.findIndex(([path]) => path === ref.before);
              if (index < 0) throw new Error('Invalid test query cursor');
              rows = rows.slice(0, index);
            }
            if (ref.after) {
              const index = rows.findIndex(([path]) => path === ref.after);
              if (index < 0) throw new Error('Invalid test query cursor');
              rows = rows.slice(index + 1);
            }
            rows = ref.last ? rows.slice(-ref.max) : rows.slice(0, ref.max);
            return { docs: rows.map(([key, data]) => snapshot(db.doc(key), data)), empty: rows.length === 0 };
          },
          set(ref, value) { assertDefined(value); writes.push([ref.path, clone(value)]); },
          delete(ref) { writes.push([ref.path, undefined]); },
        };
        const result = await handler(tx);
        if ([...reads].some(path => (versions.get(path) || 0) !== (docVersions.get(path) || 0)) ||
            [...queries].some(path => (collections.get(path) || 0) !== (queryVersions.get(path) || 0))) {
          retryCount++; continue;
        }
        for (const [path, value] of writes) {
          if (value === undefined) records.delete(path); else records.set(path, value);
          touch(path);
        }
        return result;
      }
      throw new Error('Transaction retry limit');
    },
  };
  return db;
}
module.exports = { createMemoryFirestore };
