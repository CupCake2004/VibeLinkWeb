// Run only against a deliberately named local Firestore emulator. Never use
// production project IDs or credentials for these access-control tests.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  assertFails, assertSucceeds, initializeTestEnvironment,
} from '@firebase/rules-unit-testing';

assert.equal(process.env.GCLOUD_PROJECT, 'demo-vibelink');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');

const rules = await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8');
const environment = await initializeTestEnvironment({
  projectId: 'demo-vibelink',
  firestore: { host: '127.0.0.1', port: 8080, rules },
});

async function seed(path, value) {
  await environment.withSecurityRulesDisabled(async context => {
    await context.firestore().doc(path).set(value);
  });
}

test('v2 participants can read their room but not hidden answers or server state', async () => {
  await environment.clearFirestore();
  await seed('conversation_sessions/room-test', {
    schemaVersion: 2, participants: ['alice', 'bob'], status: 'active',
  });
  await seed('conversation_sessions/room-test/messages/message-1', {
    schemaVersion: 2, senderId: 'alice', text: 'Salut',
  });
  await seed('conversation_sessions/room-test/pulses/pulse-1', {
    schemaVersion: 2, revealed: true,
  });
  await seed('conversation_sessions/room-test/pulse_answers/answer-1', {
    actorUid: 'alice', secretChoice: 'A',
  });
  await seed('conversation_sessions/room-test/guess_answers/answer-1', {
    actorUid: 'bob', secretChoice: 'B',
  });
  await seed('conversation_sessions/room-test/extensions/offer-1', {
    initiatorUid: 'alice', minutes: 10, status: 'settled',
  });
  await seed('conversation_sessions/room-test/message_operations/retry-1', {
    digest: 'private',
  });
  await seed('conversation_sessions/room-test/moderation/report-1', {
    status: 'private',
  });
  await seed('conversation_memberships/alice', { uid: 'alice', roomId: 'room-test' });
  await seed('conversation_memberships/alice/analysis_sources/room-test', {
    ownerUid: 'alice', confirmedMessages: 1,
  });
  await seed('conversation_memberships/alice/analysis_meta/summary', { generation: 1 });
  await seed('conversation_wallets/alice', { uid: 'alice', availableMinutes: 20,
    reservedMinutes: 10, currentStreak: 1 });
  await seed('conversation_wallets/alice/reservations/first', { uid: 'alice', reservedMinutes: 10 });
  await seed('conversation_wallets/alice/daily_quests/2026-10-07', { uid: 'alice', awardedMinutes: 5 });
  await seed('conversation_v2_pilots/alice', { uid: 'alice', enabled: true });
  await seed('trending_daily/2026-10-08', { counts: { music: 3 } });

  const alice = environment.authenticatedContext('alice').firestore();
  const bob = environment.authenticatedContext('bob').firestore();
  const stranger = environment.authenticatedContext('stranger').firestore();
  const publicClient = environment.unauthenticatedContext().firestore();
  const room = 'conversation_sessions/room-test';

  for (const client of [alice, bob]) {
    await assertSucceeds(client.doc(room).get());
    await assertSucceeds(client.doc(`${room}/messages/message-1`).get());
    await assertSucceeds(client.doc(`${room}/pulses/pulse-1`).get());
    await assertFails(client.doc(`${room}/pulse_answers/answer-1`).get());
    await assertFails(client.doc(`${room}/guess_answers/answer-1`).get());
    await assertFails(client.doc(`${room}/extensions/offer-1`).get());
    await assertFails(client.doc(`${room}/message_operations/retry-1`).get());
    await assertFails(client.doc(`${room}/moderation/report-1`).get());
    await assertFails(client.doc(`${room}/messages/forged`).set({ text: 'forged' }));
  }
  await assertFails(stranger.doc(room).get());
  await assertFails(stranger.doc(`${room}/messages/message-1`).get());
  await assertFails(publicClient.doc(room).get());
  await assertSucceeds(alice.doc('conversation_memberships/alice').get());
  await assertFails(bob.doc('conversation_memberships/alice').get());
  await assertFails(alice.doc('conversation_memberships/alice/analysis_sources/room-test').get());
  await assertFails(alice.doc('conversation_memberships/alice/analysis_meta/summary').get());
  await assertFails(alice.doc('conversation_memberships/alice').set({ roomId: 'forged' }));
  await assertSucceeds(alice.doc('conversation_wallets/alice').get());
  await assertSucceeds(alice.doc('conversation_wallets/alice/reservations/first').get());
  await assertSucceeds(alice.doc('conversation_wallets/alice/daily_quests/2026-10-07').get());
  await assertFails(bob.doc('conversation_wallets/alice').get());
  await assertFails(alice.doc('conversation_wallets/alice').update({ availableMinutes: 999 }));
  await assertFails(alice.doc('conversation_wallets/alice/reservations/first').delete());
  await assertFails(alice.doc('conversation_wallets/alice/daily_quests/2026-10-07').delete());
  await assertFails(alice.doc('conversation_v2_pilots/alice').get());
  await assertFails(alice.doc('conversation_v2_pilots/alice').set({ uid: 'alice', enabled: true }));
  await assertFails(alice.doc('trending_daily/2026-10-08').get());
});

test('deactivated participants lose room access', async () => {
  await environment.clearFirestore();
  await seed('conversation_sessions/room-test', {
    schemaVersion: 2, participants: ['alice', 'bob'], status: 'active',
  });
  await seed('user_account_lifecycle/alice', { status: 'deactivated' });
  const alice = environment.authenticatedContext('alice').firestore();
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(alice.doc('conversation_sessions/room-test').get());
  await assertSucceeds(bob.doc('conversation_sessions/room-test').get());
});

test('legacy matchmaking stays usable without exposing or forging other rooms and Trending', async () => {
  await environment.clearFirestore();
  const alice = environment.authenticatedContext('alice').firestore();
  const bob = environment.authenticatedContext('bob').firestore();
  const stranger = environment.authenticatedContext('stranger').firestore();
  const room = 'chat_rooms/legacy-room';
  await assertSucceeds(alice.doc(room).set({ user1: 'alice', user2: null,
    status: 'waiting', duration: 15, createdAt: new Date() }));
  await assertSucceeds(bob.collection('chat_rooms').where('status', '==', 'waiting').limit(20).get());
  await assertSucceeds(bob.doc(room).update({ user2: 'bob', status: 'active', startedAt: new Date() }));
  await assertFails(stranger.doc(room).get());
  await assertSucceeds(alice.doc(room).get());
  await assertSucceeds(bob.doc(`${room}/messages/m1`).set({ senderId: 'bob', kind: 'text',
    text: 'Muzică și filme', createdAt: new Date() }));
  await assertSucceeds(alice.doc(room).update({ promptIds: ['icebreak-01'] }));
  await assertSucceeds(alice.doc(`${room}/messages/prompt_icebreak-01`).set({
    senderId: 'alice', kind: 'conversation_prompt', isSystem: true,
    promptId: 'icebreak-01', text: 'Ce muzică asculți?', createdAt: new Date(),
  }));
  await assertFails(stranger.doc(`${room}/messages/m1`).get());
  await assertFails(stranger.doc(`${room}/messages/m2`).set({ senderId: 'bob', kind: 'text',
    text: 'Concert', createdAt: new Date() }));
  await assertFails(bob.doc(`${room}/messages/m1`).update({ text: 'forged' }));
  await assertFails(alice.doc('app_data/trending').set({ topics: [{ topic: 'fabricat' }] }));
  await assertSucceeds(bob.doc(room).update({ status: 'ended' }));
});

test.after(async () => environment.cleanup());
