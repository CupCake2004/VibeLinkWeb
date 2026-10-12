// A local projection of participant-readable, server-written reveal events.
// It describes completed play; it never infers attraction or compatibility.
export const REVEALED_GAME_EVENTS_VERSION = 'revealed-game-events-1';
const OUTCOMES = new Set(['first_try', 'after_hint', 'second_try', 'not_guessed']);

const empty = () => ({ completedPulseRounds: 0, sharedPulseChoices: 0,
  completedDiscoveryRounds: 0, firstTryDiscoveries: 0, afterHintDiscoveries: 0 });

export function projectRevealedGameEvents({ roomId, participants, events = null } = {}) {
  if (typeof roomId !== 'string' || !roomId || !Array.isArray(participants) ||
      participants.length !== 2 || new Set(participants).size !== 2)
    throw new TypeError('a two-participant room is required');
  if (events == null) return { version: REVEALED_GAME_EVENTS_VERSION,
    status: 'unavailable', coverage: null, observations: [], revisionTokens: [] };
  if (!Array.isArray(events)) throw new TypeError('events must be an array');

  const byRound = new Map();
  let conflict = false, invalid = false;
  for (const event of events) {
    // Non-reveal events cannot disclose a result. A malformed reveal, however,
    // makes coverage unknown rather than silently turning it into zero.
    if (!['pulse_revealed', 'guess_revealed'].includes(event?.type)) continue;
    if (event.schemaVersion !== 2 || event.roomId !== roomId) { invalid = true; continue; }
    const id = event.id ?? event.eventId;
    if (typeof id !== 'string' || !id || !Number.isSafeInteger(event.createdAtMs) || event.createdAtMs < 0) {
      invalid = true; continue;
    }
    let key, signature, projected;
    if (event.type === 'pulse_revealed') {
      if (typeof event.roundId !== 'string' || !event.roundId || typeof event.sameChoice !== 'boolean') {
        invalid = true; continue;
      }
      key = `pulse:${event.roundId}`;
      signature = String(event.sameChoice);
      projected = { type: 'pulse_revealed', id, roundId: event.roundId,
        sameChoice: event.sameChoice, createdAtMs: event.createdAtMs };
    } else if (event.type === 'guess_revealed') {
      if (typeof event.gameId !== 'string' || !event.gameId ||
          !participants.includes(event.ownerUid) || !participants.includes(event.actorUid) ||
          event.actorUid === event.ownerUid || !OUTCOMES.has(event.outcome) ||
          ![1, 2].includes(event.attemptCount) || typeof event.hintUsed !== 'boolean' ||
          (event.outcome === 'first_try' && (event.attemptCount !== 1 || event.hintUsed)) ||
          (event.outcome === 'after_hint' && (event.attemptCount !== 2 || !event.hintUsed)) ||
          (event.outcome === 'second_try' && (event.attemptCount !== 2 || event.hintUsed)) ||
          (event.outcome === 'not_guessed' && event.attemptCount !== 2)) {
        invalid = true; continue;
      }
      key = `guess:${event.gameId}`;
      signature = `${event.actorUid}:${event.ownerUid}:${event.outcome}:${event.attemptCount}:${event.hintUsed}`;
      projected = { type: 'guess_revealed', id, gameId: event.gameId, ownerUid: event.ownerUid,
        outcome: event.outcome, createdAtMs: event.createdAtMs };
    } else continue; // In particular, never use answers or attempts before reveal.
    const previous = byRound.get(key);
    if (previous && (previous.signature !== signature || previous.projected.id !== id ||
        previous.projected.createdAtMs !== event.createdAtMs)) { conflict = true; continue; }
    if (!previous) byRound.set(key, { signature, projected });
  }
  if (conflict) return { version: REVEALED_GAME_EVENTS_VERSION,
    status: 'conflict', coverage: null, observations: [], revisionTokens: [] };
  if (invalid) return { version: REVEALED_GAME_EVENTS_VERSION,
    status: 'invalid', coverage: null, observations: [], revisionTokens: [] };

  const coverage = empty();
  const byOwner = Object.fromEntries(participants.map(uid => [uid,
    { completedDiscoveryRounds: 0, firstTryDiscoveries: 0, afterHintDiscoveries: 0 }]));
  const observations = [], revisionTokens = [];
  for (const [key, { signature, projected: event }] of [...byRound].sort(([left], [right]) => left.localeCompare(right))) {
    revisionTokens.push(`${key}:${event.id}:${event.createdAtMs}:${signature}`);
    if (event.type === 'pulse_revealed') {
      coverage.completedPulseRounds++;
      if (event.sameChoice) coverage.sharedPulseChoices++;
      observations.push({ type: 'revealed_shared_choice', opportunityId: key,
        actorUid: null, evidenceMessageIds: [], evidenceEventIds: [event.id],
        result: event.sameChoice ? 'same' : 'different' });
    } else {
      coverage.completedDiscoveryRounds++;
      byOwner[event.ownerUid].completedDiscoveryRounds++;
      if (event.outcome === 'first_try') {
        coverage.firstTryDiscoveries++; byOwner[event.ownerUid].firstTryDiscoveries++;
      }
      if (event.outcome === 'after_hint') {
        coverage.afterHintDiscoveries++; byOwner[event.ownerUid].afterHintDiscoveries++;
      }
      observations.push({ type: 'revealed_discovery_round', opportunityId: key,
        actorUid: participants.find(uid => uid !== event.ownerUid), ownerUid: event.ownerUid,
        evidenceMessageIds: [], evidenceEventIds: [event.id], result: event.outcome });
    }
  }
  return { version: REVEALED_GAME_EVENTS_VERSION, status: 'ready',
    coverage: { ...coverage, byOwner }, observations, revisionTokens };
}
