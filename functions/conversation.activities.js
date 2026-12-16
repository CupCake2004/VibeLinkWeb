'use strict';

const crypto = require('node:crypto');
const { accountAllowed, fail, requireId, requireParticipant, requireUid } = require('./conversation.logic');
const { requireCurrentE2eeAuth } = require('./conversation.e2ee.authorization');
const { requireProductOpen, sameProductLane } = require('./conversation.product');
const { REVEAL_ACTIONS, parseRevealCommand, handleDiscoveryReveal, choices: DISCOVERY_CHOICES, ageAt } =
  require('./conversation.discovery-reveal');
const { decks, challenges, GUESS_FACTS, GUESS_LABELS, AGE_BUCKETS, ageBucket } = require('./conversation.activities.decks');
const { requestConnection } = require('./connections.logic');

const MODES = ['preferences', 'scenarios'];
const KINDS = ['ab', 'truth-dare', 'mystery', 'story', 'guess'];
const OPEN = ['offered', 'open'];
const MAX_ROUNDS = 40, ROUND_MS = 3 * 60_000;
// Normal close discards the state. TTL is the fallback if both clients disappear.
const CLEANUP_GRACE_MS = 60 * 60_000;
const GUESS_ORDER = ['music', 'hobby', 'place', 'weekend', 'drink', 'birthDate'];
// Reveal progress: every completed shared game moves both players towards it.
const POINTS = Object.freeze({ abCompleted: 10, abSame: 10, guessCompleted: 5, guessCorrect: 10, together: 5 });

const totals = () => ({
  ...Object.fromEntries(MODES.map(mode => [mode, { completed: 0, same: 0, example: null }])),
  guess: { completed: 0, correct: 0 }, together: { done: 0 },
});
// Older stored states have only the two A/B modes; missing counters are zero.
const withDefaults = compatibility => ({ ...totals(), ...(compatibility ?? {}) });
const initial = () => ({ revision: 0, used: [], round: null, compatibility: totals() });

function command(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('invalid-argument', 'invalid-activity-command');
  const { action, roomId, roundId, kind, mode, choice } = input;
  const fields = { state: ['action', 'roomId'], discard: ['action', 'roomId'], invite: ['action', 'roomId', 'roundId', 'kind', 'mode'],
    accept: ['action', 'roomId', 'roundId'], skip: ['action', 'roomId', 'roundId'],
    choose: ['action', 'roomId', 'roundId', 'choice'], done: ['action', 'roomId', 'roundId'],
    revealState: ['action', 'roomId'], revealConsent: ['action', 'roomId', 'profileStamp', 'revision', 'factIds'],
    revealWithdraw: ['action', 'roomId', 'revision'], revealConnect: ['action', 'roomId'] };
  if (!Object.hasOwn(fields, action) || Object.keys(input).some(k => !fields[action].includes(k)))
    fail('invalid-argument', 'invalid-activity-command');
  requireId(roomId);
  if (REVEAL_ACTIONS.has(action)) return { action, roomId, ...parseRevealCommand(input) };
  if (action === 'revealConnect') return { action, roomId };
  if (action !== 'state' && action !== 'discard') requireId(roundId);
  if (action === 'invite' &&
      (!KINDS.includes(kind) || (kind === 'ab' ? !MODES.includes(mode) : mode !== undefined)))
    fail('invalid-argument', 'invalid-activity-kind');
  if (action === 'choose' && (typeof choice !== 'string' ||
      !(['A', 'B', 'truth', 'dare'].includes(choice) || Object.hasOwn(GUESS_LABELS, choice))))
    fail('invalid-argument', 'invalid-activity-choice');
  return { action, roomId, roundId, kind, mode, choice };
}

const count = (value, max) => value === undefined ? 0
  : Number.isSafeInteger(value) && value >= 0 && value <= max ? value : null;
function projectRevealProgress(compatibility) {
  const invalid = { percent: null, reached: false };
  const c = withDefaults(compatibility);
  let points = 0;
  for (const mode of MODES) {
    const counts = c[mode];
    if (!Number.isSafeInteger(counts?.completed) || !Number.isSafeInteger(counts.same) ||
        counts.completed < 0 || counts.completed > MAX_ROUNDS || counts.same < 0 || counts.same > counts.completed)
      return invalid;
    // Both counters advance only in the transaction that confirms the second answer.
    points += counts.completed * POINTS.abCompleted + counts.same * POINTS.abSame;
  }
  const guessed = count(c.guess?.completed, MAX_ROUNDS), correct = count(c.guess?.correct, MAX_ROUNDS);
  const together = count(c.together?.done, MAX_ROUNDS);
  if (guessed === null || correct === null || correct > guessed || together === null) return invalid;
  points += guessed * POINTS.guessCompleted + correct * POINTS.guessCorrect + together * POINTS.together;
  const percent = Math.min(points, 100);
  return { percent, reached: percent === 100 };
}

const label = id => GUESS_LABELS[id];
function project(state, slot, time) {
  const { revision, round: r } = state;
  const compatibility = withDefaults(state.compatibility);
  const revealProgress = projectRevealProgress(compatibility);
  if (!r) return { revision, compatibility, revealProgress, round: null };
  const phase = OPEN.includes(r.phase) && r.expiresAtMs <= time ? 'expired' : r.phase;
  const result = { id: r.id, kind: r.kind, mode: r.mode, phase, initiatedByMe: r.owner === slot };
  if (r.kind === 'ab') {
    result.question = decks[r.mode][r.questionIndex % decks[r.mode].length];
    if (['open', 'revealed'].includes(phase)) result.myChoice = r.answers[slot];
    if (phase === 'revealed') {
      result.partnerChoice = r.answers[1 - slot];
      result.same = r.answers[0] === r.answers[1];
    }
  } else if (r.kind === 'guess') {
    // The owner is the person being guessed; only they see the answer before the guess.
    result.question = GUESS_FACTS[r.factId]?.question ?? null;
    result.options = r.options.map(id => ({ id, label: label(id) }));
    result.myTurn = phase === 'open' && r.owner !== slot;
    if (r.owner === slot) result.answer = { id: r.answer, label: label(r.answer) };
    if (phase === 'revealed') {
      result.guess = { id: r.guess, label: label(r.guess) };
      result.answer = { id: r.answer, label: label(r.answer) };
      result.correct = r.guess === r.answer;
    }
  } else if (['open', 'done'].includes(phase)) {
    if (r.kind === 'truth-dare') result.myTurn = r.owner !== slot;
    if (r.kind === 'story') {
      result.step = r.storyStep + 1;
      result.myTurn = phase === 'open' && slot === (r.storyStep === 0 ? r.owner : 1 - r.owner);
    }
    const prompts = r.kind === 'mystery' || r.kind === 'story' ? challenges[r.kind] : challenges[r.challenge];
    if (prompts) result.prompt = prompts[r.questionIndex % prompts.length];
  }
  return { revision, compatibility, revealProgress, round: result };
}

// Picks one of the owner's own Discovery clues that they allowed in games.
// The value is snapshotted in the round, so a later profile edit cannot change
// the answer after the partner has seen the options.
function guessSeed(snapshot, state, slot, roundId, time) {
  const data = snapshot?.data?.();
  if (data?.schemaVersion !== 1 || !Array.isArray(data.enabledFacts) || !data.answers) fail('failed-precondition', 'guess-no-clues');
  const available = [];
  for (const factId of GUESS_ORDER) {
    if (!data.enabledFacts.includes(factId)) continue;
    const raw = data.answers[factId];
    const answer = factId === 'birthDate' ? ageBucket(ageAt(raw, time))
      : DISCOVERY_CHOICES[factId]?.includes(raw) ? raw : null;
    if (answer) available.push({ factId, answer });
  }
  if (!available.length) fail('failed-precondition', 'guess-no-clues');
  const used = (state.guessFacts ?? []).filter(entry => entry.startsWith(`${slot}:`)).length;
  const fresh = available.filter(f => !(state.guessFacts ?? []).includes(`${slot}:${f.factId}`));
  const pick = (fresh.length ? fresh : available)[(fresh.length ? 0 : used) % (fresh.length || available.length)];
  const seed = crypto.createHash('sha256').update(roundId).digest();
  let options;
  if (pick.factId === 'birthDate') options = [...AGE_BUCKETS];
  else {
    const others = DISCOVERY_CHOICES[pick.factId].filter(id => id !== pick.answer)
      .map((id, i) => ({ id, key: seed[i % seed.length] * 31 + i })).sort((a, b) => a.key - b.key).slice(0, 3).map(x => x.id);
    options = [pick.answer, ...others].map((id, i) => ({ id, key: seed[(i + 7) % seed.length] * 17 + i }))
      .sort((a, b) => a.key - b.key).map(x => x.id);
  }
  return { factId: pick.factId, answer: pick.answer, options };
}

function advance(state, op, slot, time, roomEndsAtMs, seed = null) {
  const round = state.round, { action, roundId, kind, mode, choice } = op;
  const active = round && OPEN.includes(round.phase) && round.expiresAtMs > time;
  if (action === 'invite') {
    if (state.used.includes(roundId)) {
      if (round?.id === roundId && round.owner === slot && round.kind === kind && (round.mode ?? undefined) === mode) return state;
      fail('already-exists', 'activity-round-id-reused');
    }
    if (active) fail('failed-precondition', 'activity-round-in-progress');
    if (state.used.length >= MAX_ROUNDS) fail('resource-exhausted', 'activity-round-limit');
    const compatibility = withDefaults(state.compatibility);
    // A skipped or expired question is not offered again right away.
    const abIndex = kind === 'ab' ? state.abIndex?.[mode] ?? compatibility[mode].completed : null;
    const next = { ...state, revision: state.revision + 1, used: [...state.used, roundId],
      ...(kind === 'ab' ? { abIndex: { ...state.abIndex, [mode]: abIndex + 1 } } : {}),
      round: { id: roundId, kind, mode: mode ?? null, owner: slot, phase: 'offered',
        questionIndex: kind === 'ab' ? abIndex % decks[mode].length : state.used.length,
        answers: [null, null], challenge: null, ...(kind === 'story' ? { storyStep: 0 } : {}),
        expiresAtMs: Math.min(time + ROUND_MS, roomEndsAtMs) } };
    if (kind === 'guess') {
      if (!seed) fail('failed-precondition', 'guess-no-clues');
      next.round = { ...next.round, factId: seed.factId, answer: seed.answer, options: seed.options, guess: null };
      next.guessFacts = [...(state.guessFacts ?? []), `${slot}:${seed.factId}`];
    }
    return next;
  }
  if (round?.id !== roundId) fail('failed-precondition', 'activity-round-not-current');
  // Idempotence is based on the exact round, actor and choice; a repeated submit
  // cannot award compatibility twice or overwrite a locked answer.
  if (action === 'choose' && round.kind === 'ab' && round.phase === 'revealed' && round.answers[slot] === choice) return state;
  if (action === 'choose' && round.kind === 'guess' && round.phase === 'revealed' && round.owner !== slot && round.guess === choice) return state;
  if (action === 'accept' && active && round.phase === 'open' && round.owner !== slot) return state;
  if (action === 'skip' && round.phase === 'skipped') return state;
  if (action === 'done' && round.phase === 'done') return state;
  if (!active) fail('failed-precondition', 'activity-round-closed');
  const r = { ...round, answers: [...round.answers] };
  let compatibility = state.compatibility;
  const bump = (key, values) => { const c = withDefaults(compatibility); compatibility = { ...c, [key]: { ...c[key], ...values(c[key]) } }; };
  if (action === 'skip') { r.phase = 'skipped'; r.answers = [null, null]; }
  else if (action === 'accept' && r.phase === 'offered' && r.owner !== slot) r.phase = 'open';
  else if (action === 'choose' && r.phase === 'open' && r.kind === 'ab' && ['A', 'B'].includes(choice)) {
    if (r.answers[slot] === choice) return state;
    if (r.answers[slot]) fail('failed-precondition', 'activity-choice-locked');
    r.answers[slot] = choice;
    if (r.answers.every(Boolean)) {
      const same = r.answers[0] === r.answers[1];
      r.phase = 'revealed';
      const q = decks[r.mode][r.questionIndex % decks[r.mode].length];
      bump(r.mode, previous => ({ completed: previous.completed + 1, same: previous.same + Number(same),
        example: same ? { question: q.prompt, answer: q.options[r.answers[0] === 'A' ? 0 : 1] } : previous.example }));
    }
  } else if (action === 'choose' && r.phase === 'open' && r.kind === 'guess' && r.owner !== slot) {
    if (!r.options.includes(choice)) fail('invalid-argument', 'invalid-activity-choice');
    r.guess = choice; r.phase = 'revealed';
    bump('guess', previous => ({ completed: previous.completed + 1, correct: previous.correct + Number(choice === r.answer) }));
  } else if (action === 'choose' && r.phase === 'open' && r.kind === 'truth-dare' && r.owner !== slot &&
      ['truth', 'dare'].includes(choice)) {
    if (r.challenge === choice) return state;
    if (r.challenge) fail('failed-precondition', 'activity-choice-locked');
    r.challenge = choice;
  } else if (action === 'done' && r.phase === 'open' && r.kind === 'story' &&
      slot === (r.storyStep === 0 ? r.owner : 1 - r.owner)) {
    // Acknowledges the player's own turn, not any content in the encrypted chat.
    if (r.storyStep === 0) r.storyStep = 1;
    else { r.phase = 'done'; bump('together', previous => ({ done: previous.done + 1 })); }
  } else if (action === 'done' && r.phase === 'open' &&
      (r.kind === 'mystery' || r.kind === 'truth-dare' && r.challenge && r.owner !== slot)) {
    r.phase = 'done'; bump('together', previous => ({ done: previous.done + 1 }));
  }
  else fail('failed-precondition', 'activity-action-not-available');
  return { ...state, revision: state.revision + 1, round: r, compatibility };
}

// Separate from room messages, encrypted envelopes and Analytics receipts.
// Firestore clients never access the underlying activity document directly.
function createConversationActivityService({ db, now = Date.now, eligiblePeer = async () => false }) {
  return async (uid, input, authTimeSec) => {
    requireUid(uid);
    const op = command(input);
    const ref = db.doc(`conversation_sessions/${op.roomId}/product_activity/state`);
    return db.runTransaction(async tx => {
      const room = (await tx.get(db.doc(`conversation_sessions/${op.roomId}`))).data();
      const time = now();
      requireParticipant(room, uid);
      sameProductLane(room, true);
      if (room.mode !== 'anonymous' || room.participants.length !== 2 || new Set(room.participants).size !== 2)
        fail('failed-precondition', 'activity-room-not-eligible');
      const deviceRef = db.doc(`conversation_e2ee_accounts/${uid}/devices/1`);
      const verifyDevice = snapshot => {
        const device = snapshot.data();
        if (!device?.registered || !device.enabled) fail('permission-denied', 'activity-device-not-ready');
        requireCurrentE2eeAuth(device, authTimeSec);
      };
      // Discard is only possible for a server-confirmed ended room. It does not
      // need the games, the partner's account or the rollout to stay active.
      if (op.action === 'discard') {
        if (room.status !== 'ended') fail('failed-precondition', 'activity-room-not-closed');
        const [device, stored] = await Promise.all([tx.get(deviceRef), tx.get(ref)]);
        verifyDevice(device);
        if (stored.exists) tx.delete(ref);
        return { discarded: true };
      }
      if (room.status !== 'active' || !Number.isSafeInteger(room.endsAtMs) || room.endsAtMs <= time)
        fail('failed-precondition', 'activity-room-ended');
      await requireProductOpen(db, tx);
      const guessInvite = op.action === 'invite' && op.kind === 'guess';
      const [device, own, peer, outgoing, incoming, stored, discovery] = await Promise.all([
        tx.get(deviceRef),
        tx.get(db.doc(`user_account_lifecycle/${uid}`)),
        tx.get(db.doc(`user_account_lifecycle/${room.participants.find(p => p !== uid)}`)),
        tx.get(db.collection('user_blocks').where('blockerId', '==', uid)),
        tx.get(db.collection('user_blocks').where('blockedId', '==', uid)),
        tx.get(ref),
        guessInvite ? tx.get(db.doc(`users/${uid}/private/discovery`)) : null,
      ]);
      const peerUid = room.participants.find(p => p !== uid);
      verifyDevice(device);
      if (!accountAllowed(own.data()) || !accountAllowed(peer.data()) ||
          [...outgoing.docs, ...incoming.docs].some(doc => {
            const row = doc.data();
            return row.blockerId === peerUid || row.blockedId === peerUid;
          })) fail('permission-denied', 'activity-participant-unavailable');
      const state = stored.data() ?? initial(), slot = room.participants.indexOf(uid);
      let next = state, discoveryView, connection;
      if (op.action === 'revealConnect') {
        // Only after both people chose to reveal who they are. The server knows
        // the partner; no account id is ever sent to the browser.
        const grants = state.discoveryReveal?.grants;
        if (!projectRevealProgress(state.compatibility).reached || !Array.isArray(grants) ||
            !grants.every(grant => Array.isArray(grant?.factIds) && grant.factIds.includes('identity')))
          fail('failed-precondition', 'reveal-identity-required');
        connection = await requestConnection(tx, db, uid, peerUid, time);
      } else if (REVEAL_ACTIONS.has(op.action)) {
        if (!projectRevealProgress(state.compatibility).reached) fail('failed-precondition', 'reveal-not-ready');
        const memberships = await Promise.all(room.participants.map(participant =>
          tx.get(db.doc(`conversation_memberships/${participant}`))));
        if (!memberships.every(snapshot => {
          const member = snapshot.data();
          return member?.status === 'active' && member.roomId === op.roomId && member.productEncrypted === true;
        })) fail('failed-precondition', 'reveal-room-not-current');
        const reveal = await handleDiscoveryReveal({ db, tx, room, slot, ownDevice: device.data(),
          stored: state.discoveryReveal, command: op, time, eligiblePeer });
        if (room.endsAtMs <= now()) fail('failed-precondition', 'activity-room-ended');
        if (reveal.changed)
          next = { ...state, revision: state.revision + 1, discoveryReveal: reveal.next };
        discoveryView = reveal.view;
      } else if (op.action !== 'state') {
        const replay = guessInvite && state.used.includes(op.roundId);
        const seed = guessInvite && !replay ? guessSeed(discovery, state, slot, op.roundId, time) : null;
        next = advance(state, op, slot, time, room.endsAtMs, seed);
      }
      const deadline = Math.min(room.endsAtMs + CLEANUP_GRACE_MS, 253402300799999);
      const previousDeadline = state.expiresAt instanceof Date ? state.expiresAt.getTime() : state.expiresAt?.toMillis?.();
      // Firestore stores a Date as a timestamp. Do not write on every poll:
      // refresh an existing record only if the confirmed room deadline changed.
      if (next !== state || stored.exists && previousDeadline !== deadline)
        tx.set(ref, { ...next, expiresAt: new Date(deadline) });
      return { ...project(next, slot, time), ...(discoveryView ? { discovery: discoveryView } : {}),
        ...(connection ? { connection } : {}) };
    });
  };
}

module.exports = { createConversationActivityService, projectRevealProgress, POINTS };
