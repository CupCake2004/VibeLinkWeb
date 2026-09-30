import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { createDiscoverySession } from '../../frontend/discovery/discovery.session.mjs';
import { planDiscoverySave } from '../../frontend/discovery/discovery.model.mjs';

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const data = (hobby, revision = 1) => ({ schemaVersion: 1, answers: { hobby }, enabledFacts: ['hobby'], revision });

test('an old account load cannot expose private answers after an account switch', async () => {
  const first = deferred(), updates = [];
  const session = createDiscoverySession({ onChange: s => updates.push(s),
    store: { load: uid => uid === 'a' ? first.promise : Promise.resolve(data('art')) } });
  const pending = session.setOwner('a');
  await session.setOwner('b');
  first.resolve(data('reading')); await pending;
  assert.equal(session.getState().uid, 'b');
  assert.equal(session.getState().profile.answers.hobby, 'art');
  assert(!updates.some(s => s.uid === 'b' && s.profile.answers.hobby === 'reading'));
  await session.setOwner(null);
  assert.deepEqual(session.getState().profile.answers, {});
  session.destroy();
});

test('an old save completion cannot unlock or overwrite another account save', async () => {
  const a = deferred(), b = deferred();
  const session = createDiscoverySession({ onChange() {}, store: {
    load: async () => undefined,
    save: uid => uid === 'a' ? a.promise : b.promise,
  } });
  await session.setOwner('a'); const saveA = session.save(data('reading'));
  await session.setOwner('b'); const saveB = session.save(data('art'));
  a.resolve({ revision: 1 }); assert.equal(await saveA, false);
  assert.equal(session.getState().phase, 'saving');
  assert.equal(session.getState().revision, 0);
  b.resolve({ revision: 1 }); assert.equal(await saveB, true);
  assert.equal(session.getState().profile.answers.hobby, 'art');
  session.destroy();
});

test('an unresolved load has a retry state and ignores its eventual stale result', async () => {
  const pending = deferred(); let calls = 0;
  const session = createDiscoverySession({ onChange() {}, loadTimeoutMs: 5,
    store: { load: () => ++calls === 1 ? pending.promise : Promise.resolve(data('art')) } });
  const load = session.setOwner('a');
  await delay(20); assert.equal(session.getState().phase, 'load-error');
  await session.reload(); pending.resolve(data('reading')); await load;
  assert.equal(session.getState().profile.answers.hobby, 'art');
  session.destroy();
});

test('save delay never enables a second save before the first is confirmed', async () => {
  const pending = deferred(); let saves = 0;
  const session = createDiscoverySession({ onChange() {}, saveNoticeMs: 5, store: {
    load: async () => undefined, save: () => { saves++; return pending.promise; },
  } });
  await session.setOwner('a'); const save = session.save(data('art'));
  await delay(20); assert.equal(session.getState().phase, 'save-delayed');
  assert.equal(await session.save(data('reading')), false);
  await session.reload(); assert.equal(session.getState().phase, 'save-delayed');
  assert.equal(saves, 1);
  pending.resolve({ revision: 1 }); assert.equal(await save, true);
  assert.equal(session.getState().phase, 'saved');
  session.destroy();
});

test('conflicts require a fresh load and failed saves keep the same expected revision', async () => {
  let calls = 0;
  const session = createDiscoverySession({ onChange() {}, store: {
    load: async () => data('reading', calls ? 2 : 1),
    save: async (_, draft, expected) => {
      calls++;
      if (calls === 1) throw new Error('conflict');
      assert.equal(expected, 2);
      if (calls === 2) throw new Error('unavailable');
      return planDiscoverySave(data('reading', 2), draft, expected);
    },
  } });
  await session.setOwner('a'); assert.equal(await session.save(data('art')), false);
  assert.equal(session.getState().phase, 'conflict'); session.markDirty();
  assert.equal(await session.save(data('art')), false);
  await session.reload(); assert.equal(await session.save(data('art')), false);
  assert.equal(session.getState().phase, 'save-error'); assert.equal(session.getState().revision, 2);
  assert.equal(await session.save(data('art')), true); assert.equal(session.getState().revision, 3);
  session.destroy();
});

test('destroy clears the form and prevents late requests from publishing results', async () => {
  const pending = deferred(), updates = [];
  const session = createDiscoverySession({ onChange: s => updates.push(s), store: { load: () => pending.promise } });
  const load = session.setOwner('a'); session.destroy(); const count = updates.length;
  pending.resolve(data('reading')); await load;
  assert.equal(updates.length, count); assert.deepEqual(updates.at(-1).profile.answers, {});
  assert.equal(await session.save(data('art')), false);
});

test('unsupported documents and corrupt revisions cannot silently overwrite saved data', async () => {
  for (const value of [{ ...data('art'), schemaVersion: 2 }, { ...data('art'), revision: '1' }]) {
    const session = createDiscoverySession({ onChange() {}, store: { load: async () => value } });
    await session.setOwner('a'); assert(['unsupported', 'load-error'].includes(session.getState().phase));
    assert.equal(await session.save(data('reading')), false); session.destroy();
  }
  assert.throws(() => planDiscoverySave({ ...data('art'), revision: '1' }, {}, 1), /conflict/);
  assert.throws(() => planDiscoverySave(undefined, {}, Number.MAX_SAFE_INTEGER), /conflict/);
});
