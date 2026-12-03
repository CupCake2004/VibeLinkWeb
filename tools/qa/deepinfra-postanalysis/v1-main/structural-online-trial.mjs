import assert from 'node:assert/strict';
import { loadFactualOverview } from '../../../../frontend/analytics/analytics.factual.mjs';

// Strings are fictional. Offsets describe the ideal offline scenario, not
// authoritative times for a real delivery. Live QA uses observed send deltas.
const rows = (speakers, offsetsMs, lines) => Object.freeze([...speakers].map((speaker, i) => Object.freeze({
  speaker: `P${speaker}`, offsetMs: offsetsMs[i], line: lines[i],
})));
export const STRUCTURAL_ROOMS = Object.freeze([
  { name: 'A', messages: rows('112121', [0, 1000, 4000, 10000, 17000, 27000], [
    'Test fictiv: pregătim un panou despre constelații.', 'Încep cu o schiță pe carton.',
    'Eu pot scrie legendele.', 'Pune legenda lângă desen.', 'Bine. Las loc pentru o notă.',
    'Pun și o săgeată spre steaua cea mai vizibilă.',
  ]) },
  { name: 'B', messages: rows('21121', [0, 5000, 6000, 14000, 23000], [
    'Test fictiv: ordonăm trei mostre de lut.', 'Aș pune întâi mostra albastră.',
    'Îi las loc și etichetei.', 'Mostra albă vine după cea albastră.', 'Atunci o pun pe suportul din mijloc.',
  ]) },
  { name: 'C', messages: rows('12122121', [0, 4000, 12000, 18000, 19000, 30000, 42000, 56000], [
    'Test fictiv: planificăm o plimbare în parc.', 'Ne putem întâlni la fontână.', 'Acolo găsim intrarea de nord?',
    'Da, intrarea este lângă fontână.', 'Semnul verde se vede de pe alee.',
    'Atunci vin dinspre aleea cu semnul verde.', 'Te aștept lângă prima bancă.', 'Am notat: prima bancă după intrare.',
  ]) },
].map(Object.freeze));

const MATCH_GAP_MS = 30 * 60 * 1000; // Frozen QA reference, not an application calculator import.
const ROLES = Object.freeze(['P1', 'P2']);

export function referenceStructuralWindow(traces) {
  assert.equal(traces.length, STRUCTURAL_ROOMS.length, 'expected-exactly-three-conversations');
  const byRole = Object.fromEntries(ROLES.map(role => [role, { turns: 0, messages: 0, intervalsMs: [] }]));
  for (const trace of traces) {
    assert(trace.length > 0, 'empty-completed-fixture');
    for (const [index, { speaker, offsetMs }] of trace.entries()) {
      assert(ROLES.includes(speaker), 'unknown-fixture-speaker');
      assert(Number.isSafeInteger(offsetMs) && offsetMs >= 0, 'invalid-offset');
      const role = byRole[speaker];
      role.messages++;
      if (index === 0) {
        assert.equal(offsetMs, 0, 'trace-must-be-relative');
        role.turns++;
        continue;
      }
      const previous = trace[index - 1];
      const interval = offsetMs - previous.offsetMs;
      assert(interval > 0 && interval <= MATCH_GAP_MS, 'non-comparable-timing-in-qa-trace');
      if (previous.speaker !== speaker) {
        role.turns++;
        role.intervalsMs.push(interval);
      }
    }
  }
  const totalTurns = ROLES.reduce((sum, role) => sum + byRole[role].turns, 0);
  for (const role of Object.values(byRole)) {
    const samples = role.intervalsMs.sort((a, b) => a - b);
    const middle = Math.floor(samples.length / 2);
    role.turnSharePct = 100 * role.turns / totalTurns;
    role.samples = samples.length;
    role.medianSeconds = (samples.length % 2 ? samples[middle] : (samples[middle - 1] + samples[middle]) / 2) / 1000;
  }
  return { totalTurns, byRole };
}

export function referenceStructuralTrial(traces) {
  assert.equal(traces.length, STRUCTURAL_ROOMS.length, 'expected-exactly-three-conversations');
  for (const [i,plan] of STRUCTURAL_ROOMS.entries()) {
    assert.equal(traces[i].length, plan.messages.length, 'unexpected-message-count');
    for (const [j,row] of traces[i].entries())
      assert.equal(row.speaker,plan.messages[j].speaker,'unexpected-message-order');
  }
  return referenceStructuralWindow(traces);
}

// Match both perspectives without exporting account IDs, room IDs or text.
export function compareStructuralCaptures(byRole) {
  const seen = new Set();
  const normalized = Object.fromEntries(ROLES.map(role => {
    const captures = byRole[role];
    assert.equal(captures?.length, STRUCTURAL_ROOMS.length, `${role}: three captures required`);
    return [role,captures.map((capture,i) => {
      assert(capture?.schemaVersion === 1 && capture.kind === 'real-app-structural-qa-1' &&
        typeof capture.captureId === 'string' && !seen.has(capture.captureId) &&
        !capture.error && capture.checks?.independentComparison === true &&
        capture.checks.encryptedFinalization === true && capture.checks.transcriptUnavailable === true,
        `${role}:${STRUCTURAL_ROOMS[i].name}: unaudited or duplicate capture`);
      seen.add(capture.captureId);
      return capture.trace.map((row,j) => {
        assert(row.ordinal === j && ['self','partner'].includes(row.role),'invalid-capture-row');
        return {speaker:row.role === 'self' ? role : role === 'P1' ? 'P2' : 'P1',offsetMs:row.offsetMs};
      });
    })];
  }));
  assert.deepEqual(normalized.P1,normalized.P2,'the two profiles observed different role order or times');
  return referenceStructuralTrial(normalized.P1);
}

// Supply the existing signed-in callable transports, one from each QA profile.
// No history is edited. Before generating rooms both must be at 0 eligible.
export async function requireFreshStructuralAccounts(fetchPages) {
  const reads = await Promise.all(ROLES.map(role => loadFactualOverview(fetchPages[role])));
  for (const [i, overview] of reads.entries()) {
    assert.equal(overview.sources.filter(row => row.messageCount > 0).length, 0,
      `${ROLES[i]}: account already has eligible conversations; do not start`);
  }
  return Object.fromEntries(ROLES.map((role, i) => [role, reads[i].sources.length]));
}

export async function requireExactStructuralWindow(fetchPage, roomIds) {
  assert.equal(roomIds.length, 3);
  assert.equal(new Set(roomIds).size, 3);
  const overview = await loadFactualOverview(fetchPage);
  assert.deepEqual(overview.roomIds, roomIds, 'the selected first three do not match this trial');
  assert.equal(overview.sources.filter(row => row.messageCount > 0).length, 3, 'extra eligible conversation');
  return overview.roomIds;
}
