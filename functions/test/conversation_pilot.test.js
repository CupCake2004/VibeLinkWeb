'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { pilotAllowed, requireConversationAccess } = require('../conversation.pilot');

const now = Date.parse('2026-10-08T14:00:00Z');
const valid = { schemaVersion: 1, uid: 'alice', enabled: true, expiresAtMs: now + 60000 };

test('only an exact, enabled and short-lived server pilot grant unlocks V2', async () => {
  assert.equal(pilotAllowed(valid, 'alice', now), true);
  for (const record of [null, { ...valid, uid: 'bob' }, { ...valid, enabled: false },
    { ...valid, expiresAtMs: now }, { ...valid, expiresAtMs: now + 31 * 86400000 }])
    assert.equal(pilotAllowed(record, 'alice', now), false);
  const db = { doc(path) { assert.equal(path, 'conversation_v2_pilots/alice');
    return { get: async () => ({ data: () => valid }) }; } };
  await assert.doesNotReject(requireConversationAccess(db, 'alice', false, now));
});

test('global mode needs no pilot read and missing pilot fails closed', async () => {
  const noRead = { doc() { throw new Error('unexpected-read'); } };
  await assert.doesNotReject(requireConversationAccess(noRead, 'alice', true, now));
  const db = { doc: () => ({ get: async () => ({ data: () => undefined }) }) };
  await assert.rejects(requireConversationAccess(db, 'alice', false, now),
    error => error.code === 'failed-precondition' && error.reason === 'conversation-v2-disabled');
});
