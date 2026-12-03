// Descriptive turn/timing facts, not semantic labels or a score of a person.
import { medianAndIqr } from './dialogue-observations.mjs';

export const STRUCTURAL_OBSERVATION_VERSION = 'turn-timing-observations-1';
export const STRUCTURAL_ACTIVE_GAP_MS = 30 * 60 * 1000;
const role = (actor, owner) => actor === owner ? 'self' : 'partner';
const share = (own, total) => total ? own / total : null;
const count = n => Number.isSafeInteger(n) && n >= 0;
function validTiming(value,samples,limit=Infinity) {
 return samples===0 ? value===null : value?.samples===samples &&
  Number.isFinite(value.medianMs) && value.medianMs>=0 && value.medianMs<=limit &&
  (samples<4 ? value.iqrMs===null : Number.isFinite(value.iqrMs) && value.iqrMs>=0 && value.iqrMs<=limit);
}

// Callers supply already ordered, deduplicated, confirmed turns. Message bodies,
// IDs, participant UIDs and absolute timestamps are never copied to the result.
export function deriveStructuralObservations({ ownerUid, turns } = {}) {
 if (typeof ownerUid !== 'string' || !ownerUid || turns !== null && !Array.isArray(turns))
  throw new TypeError('invalid-structural-input');
 const base = { schemaVersion: 1, algorithmVersion: STRUCTURAL_OBSERVATION_VERSION,
  status: turns === null ? 'unavailable' : turns.length ? 'observed' : 'empty',
  activeGapMs: STRUCTURAL_ACTIVE_GAP_MS, timingBasis: 'message-send-times-not-reading-or-availability',
  reciprocity: null, rhythm: null, scores: null };
 if (turns === null) return base;
 const actors = new Set([ownerUid]);
 for (const [i,t] of turns.entries()) {
  if (typeof t?.actorUid !== 'string' || !t.actorUid ||
      !Number.isSafeInteger(t.startedAtMs) || t.startedAtMs < 0 ||
      !Number.isSafeInteger(t.endedAtMs) || t.endedAtMs < t.startedAtMs ||
      !Number.isSafeInteger(t.messageCount) || t.messageCount < 1 ||
      i && t.startedAtMs < turns[i-1].endedAtMs)
   throw new TypeError('invalid-structural-turn');
  actors.add(t.actorUid);
 }
 if (actors.size > 2) return { ...base, status: 'unsupported-participants' };
 const counts = { self: { turns: 0, messages: 0, largestMessageBurst: 0, activeReplies: 0 },
  partner: { turns: 0, messages: 0, largestMessageBurst: 0, activeReplies: 0 } };
 const delays = { self: [], partner: [] }, pooled = [], inactive = [];
 let episodes = turns.length ? 1 : 0, crossSpeakerBoundaries = 0,
  sameSpeakerEpisodeBreaks = 0, inactiveCrossSpeakerBoundaries = 0, simultaneousCrossSpeakerBoundaries = 0;
 for (const [i,t] of turns.entries()) {
  const who = role(t.actorUid,ownerUid), c = counts[who];
  c.turns++; c.messages += t.messageCount;
  c.largestMessageBurst = Math.max(c.largestMessageBurst,t.messageCount);
  if (!i) continue;
  const prior = turns[i-1], gap = t.startedAtMs-prior.endedAtMs;
  if (gap > STRUCTURAL_ACTIVE_GAP_MS) { episodes++; inactive.push(gap); }
  if (prior.actorUid === t.actorUid) {
   // Consecutive same-speaker messages inside an episode must be one turn.
   if (gap <= STRUCTURAL_ACTIVE_GAP_MS) throw new TypeError('unmerged-structural-turns');
   sameSpeakerEpisodeBreaks++; continue;
  }
  crossSpeakerBoundaries++;
  if (gap === 0) { simultaneousCrossSpeakerBoundaries++; continue; }
  if (gap > STRUCTURAL_ACTIVE_GAP_MS) { inactiveCrossSpeakerBoundaries++; continue; }
  delays[who].push(gap); pooled.push(gap); c.activeReplies++;
 }
 const messages = counts.self.messages+counts.partner.messages;
 return { ...base,
  reciprocity: { status: 'factual-only', self: counts.self, partner: counts.partner,
   ownTurnShare: share(counts.self.turns,turns.length), ownMessageShare: share(counts.self.messages,messages),
   bothSpeakersObserved: counts.self.turns>0 && counts.partner.turns>0,
   crossSpeakerBoundaries, value: null },
  rhythm: { status: 'factual-only', episodes, activePositiveTransitions: pooled.length,
   inactiveCrossSpeakerBoundaries, sameSpeakerEpisodeBreaks, simultaneousCrossSpeakerBoundaries,
   selfReplyTiming: medianAndIqr(delays.self), partnerReplyTiming: medianAndIqr(delays.partner),
   pooledReplyTiming: medianAndIqr(pooled), excludedInactiveGapTiming: medianAndIqr(inactive), value: null } };
}

// Old encrypted summaries lack this optional versioned payload. They remain
// unknown, not empty. Do not average session medians into a fake pooled median.
export function aggregateE2eeStructuralFacts(facts) {
 if (!Array.isArray(facts)) throw new TypeError('invalid-structural-facts');
 const seen = new Map(), totals = { selfTurns: 0, partnerTurns: 0, selfMessages: 0, partnerMessages: 0,
  activePositiveTransitions: 0, inactiveCrossSpeakerBoundaries: 0, simultaneousCrossSpeakerBoundaries: 0 },
  perSessionTiming = [];
 let observedSessions = 0, missingSessions = 0;
 for (const fact of facts) {
  if (typeof fact?.roomId !== 'string' || !fact.roomId) throw new TypeError('invalid-structural-room');
  const serialized = JSON.stringify(fact);
  if (seen.has(fact.roomId)) { if (seen.get(fact.roomId)!==serialized) throw new Error('conflicting-structural-room'); continue; }
  seen.set(fact.roomId,serialized);
  const s = fact.structuralObservations;
  if (fact.status!=='factual-only' || !s || s.algorithmVersion!==STRUCTURAL_OBSERVATION_VERSION || !['observed','empty'].includes(s.status)) { missingSessions++; continue; }
  const r=s.reciprocity, t=s.rhythm;
  const values=[r?.self?.turns,r?.partner?.turns,r?.self?.messages,r?.partner?.messages,
   t?.activePositiveTransitions,t?.inactiveCrossSpeakerBoundaries,t?.simultaneousCrossSpeakerBoundaries];
  if (s.schemaVersion!==1 || values.some(v=>!count(v)) || s.scores!==null || r.value!==null || t.value!==null ||
      ![r.self.activeReplies,r.partner.activeReplies,r.self.largestMessageBurst,r.partner.largestMessageBurst,
        r.crossSpeakerBoundaries,t.sameSpeakerEpisodeBreaks,t.episodes].every(count))
   throw new TypeError('invalid-structural-summary');
  const turns=r.self.turns+r.partner.turns,messages=r.self.messages+r.partner.messages;
  if (r.self.turns>r.self.messages || r.partner.turns>r.partner.messages ||
      r.self.largestMessageBurst>r.self.messages || r.partner.largestMessageBurst>r.partner.messages ||
      r.ownTurnShare!==share(r.self.turns,turns) || r.ownMessageShare!==share(r.self.messages,messages) ||
      r.crossSpeakerBoundaries+t.sameSpeakerEpisodeBreaks!==Math.max(0,turns-1) ||
      t.episodes!==(turns?1+t.sameSpeakerEpisodeBreaks+t.inactiveCrossSpeakerBoundaries:0) ||
      t.activePositiveTransitions!==r.self.activeReplies+r.partner.activeReplies ||
      t.activePositiveTransitions+t.inactiveCrossSpeakerBoundaries+t.simultaneousCrossSpeakerBoundaries!==r.crossSpeakerBoundaries)
   throw new TypeError('inconsistent-structural-summary');
  if (!validTiming(t.selfReplyTiming,r.self.activeReplies,STRUCTURAL_ACTIVE_GAP_MS) ||
      !validTiming(t.partnerReplyTiming,r.partner.activeReplies,STRUCTURAL_ACTIVE_GAP_MS) ||
      !validTiming(t.pooledReplyTiming,t.activePositiveTransitions,STRUCTURAL_ACTIVE_GAP_MS) ||
      !validTiming(t.excludedInactiveGapTiming,t.inactiveCrossSpeakerBoundaries+t.sameSpeakerEpisodeBreaks))
   throw new TypeError('invalid-structural-timing');
  observedSessions++;
  for (const [i,key] of Object.keys(totals).entries()) totals[key]+=values[i];
  perSessionTiming.push({roomId:fact.roomId,self:t.selfReplyTiming,partner:t.partnerReplyTiming,pooled:t.pooledReplyTiming});
 }
 return { schemaVersion:1,algorithmVersion:STRUCTURAL_OBSERVATION_VERSION,
  sessions:seen.size,observedSessions,missingSessions,totals,
  ownTurnShare:observedSessions?share(totals.selfTurns,totals.selfTurns+totals.partnerTurns):null,
  ownMessageShare:observedSessions?share(totals.selfMessages,totals.selfMessages+totals.partnerMessages):null,
  timing:{scope:'per-session-only-no-pooled-median',sessions:perSessionTiming},scores:null };
}
