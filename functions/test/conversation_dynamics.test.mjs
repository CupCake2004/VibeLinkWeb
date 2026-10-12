import test from 'node:test';
import assert from 'node:assert/strict';
import { observeConversationDynamics } from '../../frontend/home/conversation-dynamics.mjs';

const dialogue = [
  ['a', 'Filmul thriller misterios din seara aceasta te interesează?'],
  ['b', 'Filmul thriller misterios din seara aceasta pare interesant.'],
  ['a', 'Povestea filmului are un final surprinzător pentru noi.'],
  ['b', 'Finalul filmului surprinzător poate porni o discuție.'],
  ['a', 'Discuția despre filmul acesta continuă după vizionare?'],
  ['b', 'Discuția despre filmul acesta poate continua oricând.'],
].map(([senderId, text], index) => ({ id: String(index), senderId, text, kind: 'text' }));

test('unknown stays unknown even after many one-sided messages', () => {
  const messages = Array.from({ length: 50 }, (_, index) => ({ id: String(index), senderId: 'a', text: 'Încă un mesaj cu foarte multe cuvinte.' }));
  assert.equal(observeConversationDynamics(messages).value, null);
  assert.equal(observeConversationDynamics(messages).status, 'insufficient');
});

test('same dialogue is deterministic and duplicate or system events do not increase it', () => {
  const baseline = observeConversationDynamics(dialogue);
  assert.ok(baseline.value !== null);
  assert.deepEqual(observeConversationDynamics(dialogue), baseline);
  assert.deepEqual(observeConversationDynamics([...dialogue,
    { ...dialogue[0] }, { id: 'system', senderId: 'system', text: 'anything', isSystem: true }]), baseline);
});

test('recent structural index can fall rather than rising with message count', () => {
  const baseline = observeConversationDynamics(dialogue);
  const longUnrelatedTurn = { id: 'more', senderId: 'a', kind: 'text',
    text: Array.from({ length: 45 }, (_, index) => `cuvant${index}`).join(' ') };
  const later = observeConversationDynamics([...dialogue, longUnrelatedTurn]);
  assert.ok(later.evidence.messages > baseline.evidence.messages);
  assert.ok(later.value < baseline.value, `${baseline.value} → ${later.value}`);
});

test('an isolated question does not manufacture follow-up evidence', () => {
  const single = observeConversationDynamics([
    { id: '1', senderId: 'a', text: 'Ce părere ai despre asta?', kind: 'text' },
    { id: '2', senderId: 'b', text: 'Da.', kind: 'text' },
  ]);
  assert.equal(single.value, null);
  assert.equal(single.indicators.followUp, null);
});

test('a deleted revision removes the original message from exploratory dynamics', () => {
  const original = { id: 'owned-message', senderId: 'a', kind: 'text', text: 'A conversation question?', revision: 1 };
  const tombstone = { ...original, text: '', revision: 2, deletedAtMs: 1000 };
  assert.equal(observeConversationDynamics([original, tombstone]).evidence.messages, 0);
  assert.equal(observeConversationDynamics([tombstone, original]).evidence.messages, 0);
});
