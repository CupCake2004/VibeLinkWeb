// Private, deterministic groundwork shared by Home and Analytics. This module
// does not score emotions, personality, listening quality or compatibility.
import { projectRevealedGameEvents } from './revealed-game-events.mjs';
export const OBSERVATION_VERSION = 'dialogue-observations-4';
export const CENTER_IDS = Object.freeze([
  'clarity', 'continuity', 'listening', 'reciprocity',
  'expression', 'rhythm', 'repair', 'reflection',
]);
const EPISODE_GAP_MS = 30 * 60 * 1000;
const RO = new Set('acum aici ambele asta bine buna care cand chiar cine cum dar daca despre dintre este faci fost intr intre intrebare mai mult noi pentru pot spune sunt tine tot tu unde vreau'.split(' '));
const EN = new Set('about after again all are because both can could did do does for from have how i is like more our please said that the them there this together want was were what when where why with would you your'.split(' '));
const fold = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const tokens = value => fold(value).match(/[\p{L}\p{N}]+/gu) || [];

export function detectMessageLanguage(text) {
  const original = String(text || '');
  const parts = tokens(original);
  const ro = parts.filter(part => RO.has(part)).length + (/[ăâîșț]/iu.test(original) ? 2 : 0);
  const en = parts.filter(part => EN.has(part)).length;
  if (ro >= 2 && en >= 2) return 'mixed';
  if (ro >= 2 && ro > en) return 'ro';
  if (en >= 2 && en > ro) return 'en';
  return 'unknown';
}

export function surfaceDialogueActs(text) {
  const value = fold(text);
  const acts = [];
  if (/[?？]/u.test(value)) acts.push('question_marker');
  if (/\b(?:ce vrei sa spui|poti (?:sa )?(?:clarifici|explici)|nu am inteles|what do you mean|could you clarify|can you explain|i did not understand)\b/u.test(value))
    acts.push('clarification_request_candidate');
  if (/\b(?:multumesc|mersi|thank you|thanks)\b/u.test(value)) acts.push('thanks_marker');
  return acts;
}

export function jaccardKnown(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right)) throw new TypeError('known choices must be arrays');
  const a = new Set(left.filter(value => typeof value === 'string' && value.trim()));
  const b = new Set(right.filter(value => typeof value === 'string' && value.trim()));
  if (!a.size || !b.size) return null;
  const union = new Set([...a, ...b]);
  return [...a].filter(value => b.has(value)).length / union.size;
}

export function recencyWeight(ageMs, halfLifeMs) {
  if (!Number.isFinite(ageMs) || ageMs < 0 || !Number.isFinite(halfLifeMs) || halfLifeMs <= 0)
    throw new RangeError('valid age and positive half-life are required');
  return 2 ** (-ageMs / halfLifeMs);
}

// Frequencies must come from a separately licensed and evaluated RO/EN
// function-word resource. Without one, callers receive null, never a score.
export function languageStyleMatching(left, right) {
  if (!left || !right || left.language !== right.language || !['ro', 'en'].includes(left.language) ||
      !Number.isSafeInteger(left.tokens) || !Number.isSafeInteger(right.tokens) ||
      left.tokens < 100 || right.tokens < 100 || !left.categories || !right.categories) return null;
  const available = Object.keys(left.categories).filter(key =>
    Number.isSafeInteger(left.categories[key]) && left.categories[key] >= 0 && left.categories[key] <= left.tokens &&
    Number.isSafeInteger(right.categories[key]) && right.categories[key] >= 0 && right.categories[key] <= right.tokens &&
    left.categories[key] + right.categories[key] > 0);
  if (available.length < 3) return null;
  const values = available.map(key => {
    const a = left.categories[key] / left.tokens, b = right.categories[key] / right.tokens;
    return 1 - Math.abs(a - b) / (a + b + 0.0001);
  });
  return { descriptor: values.reduce((sum, value) => sum + value, 0) / values.length,
    categories: values.length, language: left.language, status: 'research-only' };
}

export function medianAndIqr(values) {
  const sorted = values.filter(value => Number.isFinite(value) && value >= 0).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const median = items => items.length % 2 ? items[(items.length - 1) / 2] :
    (items[items.length / 2 - 1] + items[items.length / 2]) / 2;
  const mid = Math.floor(sorted.length / 2);
  const lower = sorted.slice(0, mid), upper = sorted.slice(Math.ceil(sorted.length / 2));
  return { medianMs: median(sorted), iqrMs: sorted.length < 4 ? null : median(upper) - median(lower), samples: sorted.length };
}

export function confirmedMessages(messages, participants) {
  const byId = new Map();
  for (const message of Array.isArray(messages) ? messages : []) {
    if (message?.schemaVersion !== 2 || message.kind !== 'text' ||
        !participants.includes(message.senderId) ||
        !Number.isSafeInteger(message.createdAtMs) || message.createdAtMs < 0) continue;
    const id = message.messageId || message.id;
    if (typeof id !== 'string' || !id) continue;
    const revision = Number.isSafeInteger(message.revision) && message.revision > 0 ? message.revision : 1;
    const deleted = message.deletedAtMs != null;
    if (!deleted && (typeof message.text !== 'string' || !message.text.trim())) continue;
    const previous = byId.get(id);
    const text = deleted ? '' : message.text.trim();
    if (previous && (previous.senderId !== message.senderId || previous.createdAtMs !== message.createdAtMs ||
        (previous.revision === revision && previous.deleted === deleted && previous.text !== text)))
      throw new Error('conflicting-message-revision');
    if (!previous || revision > previous.revision || (revision === previous.revision && deleted && !previous.deleted))
      byId.set(id, { id, senderId: message.senderId, text,
        createdAtMs: message.createdAtMs, revision, deleted });
  }
  return [...byId.values()].filter(message => !message.deleted)
    .map(message => ({ ...message, language: detectMessageLanguage(message.text) }))
    .sort((a, b) => a.createdAtMs - b.createdAtMs || a.id.localeCompare(b.id));
}

// A fingerprint for in-memory cache invalidation, not a security hash or a
// substitute for a server revision. It is never synchronized to Firebase.
function revisionKey(messages, messageStatus, gameProjection) {
  let value = 2166136261;
  const tokens = messages.map(message =>
    `${message.id}:${message.revision}:${message.senderId}:${message.createdAtMs}:${message.text}`)
    .concat(`messages:${messageStatus}`, `games:${gameProjection.status}`, ...gameProjection.revisionTokens);
  for (const token of tokens) for (const char of `${token}\0`) {
    value ^= char.codePointAt(0); value = Math.imul(value, 16777619);
  }
  return `${messages.length}-${gameProjection.revisionTokens.length}-${(value >>> 0).toString(16)}`;
}

export function observeConfirmedDialogue({ roomId, ownerUid, participants, messages = null, events = null } = {}) {
  if (typeof roomId !== 'string' || !roomId || typeof ownerUid !== 'string' ||
      !Array.isArray(participants) || participants.length !== 2 ||
      new Set(participants).size !== 2 || !participants.includes(ownerUid))
    throw new TypeError('a two-participant owned room is required');
  if (messages !== null && !Array.isArray(messages)) throw new TypeError('messages must be an array or null');
  const messageStatus = messages === null ? 'unavailable' : 'ready';
  const eligible = confirmedMessages(messages, participants);
  const gameProjection = projectRevealedGameEvents({ roomId, participants, events });
  const turns = [];
  for (const message of eligible) {
    const last = turns.at(-1);
    if (last && last.actorUid === message.senderId &&
        message.createdAtMs - last.endedAtMs <= EPISODE_GAP_MS) {
      last.messageIds.push(message.id); last.endedAtMs = message.createdAtMs;
      last.text += ` ${message.text}`;
    } else turns.push({ actorUid: message.senderId, messageIds: [message.id],
      startedAtMs: message.createdAtMs, endedAtMs: message.createdAtMs, text: message.text });
  }
  const observations = [];
  const activeReplyDelays = [];
  let questions = 0, followedByTurn = 0, clarificationRequests = 0;
  for (let index = 0; index < turns.length; index += 1) {
    const turn = turns[index], next = turns[index + 1];
    const acts = surfaceDialogueActs(turn.text);
    const isQuestion = acts.includes('question_marker');
    if (isQuestion) {
      questions++;
      observations.push({ type: 'question_marker', actorUid: turn.actorUid,
        opportunityId: `question:${turn.messageIds[0]}`, evidenceMessageIds: [...turn.messageIds] });
    }
    for (const act of acts.filter(value => value !== 'question_marker')) {
      if (act === 'clarification_request_candidate') clarificationRequests++;
      observations.push({ type: act, actorUid: turn.actorUid,
        opportunityId: `${act}:${turn.messageIds[0]}`, evidenceMessageIds: [...turn.messageIds] });
    }
    if (next && next.actorUid !== turn.actorUid) {
      const delay = next.startedAtMs - turn.endedAtMs;
      const activeFollowUp = delay >= 0 && delay <= EPISODE_GAP_MS;
      if (activeFollowUp) activeReplyDelays.push(delay);
      // A next-day message is not evidence of a response to this question.
      if (isQuestion && activeFollowUp) {
        followedByTurn++;
        observations.push({ type: 'question_followed_by_turn', actorUid: next.actorUid,
          opportunityId: `reply:${turn.messageIds[0]}`,
          evidenceMessageIds: [...turn.messageIds, ...next.messageIds] });
      }
    }
  }
  const languageCounts = { ro: 0, en: 0, mixed: 0, unknown: 0 };
  for (const message of eligible) languageCounts[message.language]++;
  const turnCounts = Object.fromEntries(participants.map(uid => [uid, turns.filter(turn => turn.actorUid === uid).length]));
  return { schemaVersion: 1, algorithmVersion: OBSERVATION_VERSION, roomId, ownerUid,
    sourceRevision: revisionKey(eligible, messageStatus, gameProjection),
    observations: [...observations, ...gameProjection.observations],
    coverage: { messageStatus,
      messages: messageStatus === 'ready' ? eligible.length : null,
      turns: messageStatus === 'ready' ? turns.length : null,
      turnCounts: messageStatus === 'ready' ? turnCounts : null,
      languageCounts: messageStatus === 'ready' ? languageCounts : null,
      questionMarkers: messageStatus === 'ready' ? questions : null,
      questionsFollowedByTurn: messageStatus === 'ready' ? followedByTurn : null,
      clarificationRequestCandidates: messageStatus === 'ready' ? clarificationRequests : null,
      activeTurnTransitions: messageStatus === 'ready' ? activeReplyDelays.length : null,
      activeReplyTiming: medianAndIqr(activeReplyDelays),
      revealedGameStatus: gameProjection.status, revealedGames: gameProjection.coverage },
    // Structural observations are not validated semantic dimensions.
    dimensions: CENTER_IDS.map(id => ({ id, status: 'insufficient', value: null, evidenceCount: 0 })) };
}

export function aggregateOwnDialogue(ownerUid, snapshots = []) {
  if (typeof ownerUid !== 'string' || !ownerUid || !Array.isArray(snapshots))
    throw new TypeError('owner and snapshots are required');
  const rooms = new Map();
  for (const snapshot of snapshots) {
    if (snapshot?.ownerUid !== ownerUid || snapshot.algorithmVersion !== OBSERVATION_VERSION ||
        typeof snapshot.roomId !== 'string') throw new TypeError('foreign or unsupported snapshot');
    if (rooms.has(snapshot.roomId) &&
        (rooms.get(snapshot.roomId).sourceRevision !== snapshot.sourceRevision ||
         JSON.stringify(rooms.get(snapshot.roomId)) !== JSON.stringify(snapshot)))
      throw new Error('conflicting-room-revisions');
    rooms.set(snapshot.roomId, snapshot);
  }
  const values = [...rooms.values()];
  const completeMessageRooms = values.filter(snapshot => snapshot.coverage.messageStatus === 'ready');
  const allMessagesReady = completeMessageRooms.length === values.length;
  const sum = field => allMessagesReady
    ? values.reduce((total, snapshot) => total + snapshot.coverage[field], 0) : null;
  const ownTurns = allMessagesReady
    ? values.reduce((total, snapshot) => total + snapshot.coverage.turnCounts[ownerUid], 0) : null;
  const otherTurns = allMessagesReady ? sum('turns') - ownTurns : null;
  const languageCounts = allMessagesReady ? Object.fromEntries(['ro', 'en', 'mixed', 'unknown'].map(language =>
    [language, values.reduce((total, snapshot) => total + snapshot.coverage.languageCounts[language], 0)])) : null;
  const completeGameRooms = values.filter(snapshot => snapshot.coverage.revealedGameStatus === 'ready');
  const gameFields = ['completedPulseRounds', 'sharedPulseChoices', 'completedDiscoveryRounds',
    'firstTryDiscoveries', 'afterHintDiscoveries'];
  const revealedGames = completeGameRooms.length === values.length && values.length
    ? Object.fromEntries(gameFields.map(field => [field, completeGameRooms.reduce((total, snapshot) =>
      total + snapshot.coverage.revealedGames[field], 0)])) : null;
  const status = !values.length ? 'empty' : allMessagesReady && revealedGames !== null
    ? 'collected' : 'incomplete';
  return { schemaVersion: 1, algorithmVersion: OBSERVATION_VERSION, ownerUid,
    scope: 'local-cached-rooms', status,
    coverage: { rooms: values.length, messageRoomsReady: completeMessageRooms.length,
      messages: sum('messages'), turns: sum('turns'),
      ownTurns, otherTurns, activeTurnTransitions: sum('activeTurnTransitions'),
      questionMarkers: sum('questionMarkers'),
      questionsFollowedByTurn: sum('questionsFollowedByTurn'), languageCounts,
      revealedGameRoomsReady: completeGameRooms.length, revealedGames },
    dimensions: CENTER_IDS.map(id => ({ id, status: 'insufficient', value: null, evidenceCount: 0 })) };
}
