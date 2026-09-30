import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { PACKS, PROMPTS, choosePrompt, availableCount, planPromptSend, countEmoji } from '../../frontend/home/conversation-catalog.mjs';

test('catalog has stable unique IDs and distinct text in both languages', () => {
  assert.equal(PACKS.length, 8); assert.equal(PROMPTS.length, 64);
  assert.equal(new Set(PROMPTS.map(p => p.id)).size, 64);
  for (const language of ['ro', 'en']) {
    assert.equal(new Set(PROMPTS.map(p => p.text[language].toLowerCase())).size, 64);
    assert(PROMPTS.every(p => p.text[language].length > 20));
  }
});
test('selection exhausts each pack without repeats; does not silently recycle', () => {
  for (const pack of PACKS) {
    const used = [];
    for (let i = 0; i < pack.prompts.length; i++) {
      const prompt = choosePrompt({ packId: pack.id, used, random: () => .5 });
      assert(prompt); assert(!used.includes(prompt.id)); used.push(prompt.id);
    }
    assert.equal(choosePrompt({ packId: pack.id, used }), null);
    assert.equal(availableCount(pack.id, used), 0);
  }
});
test('preview exclusions do not consume session quota; recent prompts are deprioritized', () => {
  const seen = ['icebreak-01'];
  const recent = PACKS[0].prompts.slice(1, 7).map(p => p.id);
  assert.equal(choosePrompt({ packId: 'icebreak', seen, recent }).id, 'icebreak-08');
  assert.equal(availableCount('icebreak'), 8);
  assert(choosePrompt({ packId: 'icebreak', recent: PACKS[0].prompts.map(p => p.id) }));
});
const active = () => ({ user1: 'a', user2: 'b', status: 'active', duration: 15, startedAt: Date.now(), promptIds: [] });
test('invitation contract rejects outsiders, ended sessions, unknown and repeated questions', () => {
  const base = { room: active(), uid: 'a', promptId: 'icebreak-01' };
  for (const [change, reason] of [
    [{ uid: 'intruder' }, 'not-participant'], [{ promptId: 'fake' }, 'unknown-prompt'],
    [{ room: { ...base.room, status: 'ended' } }, 'session-ended'],
    [{ room: { ...base.room, startedAt: null } }, 'session-not-ready'],
    [{ room: { ...base.room, promptIds: ['icebreak-01'] } }, 'already-used'],
    [{ now: base.room.startedAt + 900000 }, 'session-ended'],
  ]) assert.throws(() => planPromptSend({ ...base, ...change }), new RegExp(reason));
  const result = planPromptSend(base);
  assert.equal(result.message.senderId, 'a'); assert.equal(result.message.isSystem, true);
  assert.equal(result.message.kind, 'conversation_prompt'); assert.deepEqual(result.promptIds, ['icebreak-01']);
});
test('emoji counts graphemes rather than code points or picker clicks', () => {
  assert.equal(countEmoji('Salut 👨‍👩‍👧‍👦 👍🏽 🇷🇴 1️⃣!'), 4);
  assert.equal(countEmoji('așa da'), 0);
});

const controllerSource = readFileSync(new URL('../../frontend/home/chat.script.js', import.meta.url), 'utf8')
  .replace(/^import[\s\S]*?;\s*/gm, '').replace('export const ChatController', 'const ChatController') + '\nChatController;';
function controller(uid, transaction, addDoc = async () => ({})) {
  const notifications = [];
  const awards = []; const nodes = { 'chat-send-status': { textContent: '' }, 'message-input': { value: 'Mesaj 😊' } };
  const instance = runInNewContext(controllerSource, {
    db: {}, auth: { currentUser: { uid } }, planPromptSend, countEmoji, PACKS, console, Date,
    doc: (_, ...path) => path.join('/'), collection: (_, ...path) => path.join('/'),
    runTransaction: transaction, serverTimestamp: () => Date.now(), addDoc,
    notifyConversationChanged: owner => notifications.push(owner),
    document: { getElementById: id => nodes[id] || null },
    window: { AchievementEngine: { increment: (id, amount) => awards.push([id, amount]) } },
  });
  instance.isChatActive = true; instance.currentRoomId = 'room'; instance.roomData = active();
  instance.library = { refresh() {} };
  return { instance, awards, nodes, notifications };
}
test('simultaneous invitations retry atomically; a repeated command never adds another message', async () => {
  let version = 0;
  const store = new Map([['chat_rooms/room', active()]]);
  const transaction = async (_, handler) => {
    for (let attempt = 0; attempt < 10; attempt++) {
      const readVersion = version; const snapshot = structuredClone(store); const writes = [];
      await handler({ get: async ref => ({ exists: () => snapshot.has(ref), data: () => snapshot.get(ref) }),
        update: (ref, data) => writes.push([ref, { ...snapshot.get(ref), ...data }]), set: (ref, data) => writes.push([ref, data]) });
      if (readVersion !== version) continue;
      for (const [ref, data] of writes) store.set(ref, data);
      if (writes.length) version++;
      return;
    }
    throw new Error('too-many-retries');
  };
  const a = controller('a', transaction).instance, b = controller('b', transaction).instance;
  const command = uid => ({ roomId: 'room', uid, promptId: 'icebreak-01', language: 'ro' });
  const result = await Promise.allSettled([a.sendConversationPrompt(command('a')), b.sendConversationPrompt(command('b'))]);
  assert.equal(result.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(store.size, 2); assert.equal(store.get('chat_rooms/room').promptIds.length, 1);
  const winner = store.get('chat_rooms/room/messages/prompt_icebreak-01').senderId;
  await (winner === 'a' ? a : b).sendConversationPrompt(command(winner));
  assert.equal(store.size, 2);
  await b.sendConversationPrompt({ ...command('b'), promptId: 'icebreak-02' });
  assert.equal(store.size, 3); assert.equal(store.get('chat_rooms/room').promptIds.length, 2);
});
test('failed send keeps draft and awards nothing; success awards emoji only once', async () => {
  let fails = true;
  const { instance, awards, nodes, notifications } = controller('a', null, async () => { if (fails) throw new Error('offline'); });
  await instance.sendMessage(); assert.equal(nodes['message-input'].value, 'Mesaj 😊'); assert.equal(awards.length, 0);
  assert.equal(notifications.length, 0);
  fails = false; await instance.sendMessage();
  assert.equal(nodes['message-input'].value, '');
  assert.equal(awards.filter(([id]) => id === 'msg_sent').length, 1);
  assert.equal(awards.find(([id]) => id === 'expressive')[1], 1);
  assert.deepEqual(notifications, ['a']);
});
