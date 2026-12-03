import test from 'node:test';
import assert from 'node:assert/strict';
import { STRUCTURAL_ROOMS, compareStructuralCaptures, referenceStructuralTrial, requireFreshStructuralAccounts, requireExactStructuralWindow } from './structural-online-trial.mjs';
import { deriveE2eeLocalFacts } from '../../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import { deriveAccountWindowTiming, projectAccountAnalysis } from '../../../../frontend/analysis/indicators/structural-window.mjs';
import { indicatorNode } from '../../../../frontend/analysis/indicators/synapse.mjs';
import { presentIndicator } from '../../../../frontend/analysis/indicators/presentation.mjs';

const ids = ['qa-room-a', 'qa-room-b', 'qa-room-c'];
const count = (roomId, endedAtMs, messageCount = 1) => ({ roomId, endedAtMs, messageCount, completedPulseRounds: 0,
  sharedPulseChoices: 0, completedDiscoveryRounds: 0, firstTryDiscoveries: 0, afterHintDiscoveries: 0 });
const transport = sources => async () => ({ schemaVersion: 2, source: 'conversation-service-v2', window: 'page',
  sources, generation: 1, examinedSources: sources.length, hasMore: false });

test('planned three rooms exercise asymmetric turns, bursts and unequal within-room interval samples', () => {
  const reference = referenceStructuralTrial(STRUCTURAL_ROOMS.map(room => room.messages));
  assert.deepEqual(reference, { totalTurns: 16, byRole: {
    P1: { turns: 9, messages: 11, intervalsMs: [5000, 6000, 8000, 9000, 10000, 11000, 14000],
      turnSharePct: 56.25, samples: 7, medianSeconds: 9 },
    P2: { turns: 7, messages: 8, intervalsMs: [3000, 4000, 6000, 7000, 8000, 12000],
      turnSharePct: 43.75, samples: 6, medianSeconds: 6.5 },
  } });
  for (const [role, expected] of Object.entries(reference.byRole)) {
    const facts = STRUCTURAL_ROOMS.map((room, i) => {
      const roomId = ids[i];
      const messages = room.messages.map(({ speaker, offsetMs, line }, j) => ({ id: `room_${i}_msg_${j}`,
        roomId, senderUid: speaker, sentAtMs: 100_000 + i * 120_000 + offsetMs, body: line }));
      const summary = deriveE2eeLocalFacts({ roomId, ownerUid: role, messages });
      return { ...summary, windowTiming: deriveAccountWindowTiming(messages, role, summary.structuralObservations) };
    });
    const result = projectAccountAnalysis({ roomIds: ids }, facts).result;
    const reciprocity = result.centers.reciprocity;
    const rhythm = result.centers.rhythm;
    assert.equal(reciprocity.value, expected.turnSharePct);
    assert.equal(reciprocity.ownTurns, expected.turns);
    assert.equal(reciprocity.messages, expected.messages);
    assert.equal(rhythm.value, expected.medianSeconds);
    assert.equal(rhythm.samples, expected.samples);
    assert.equal(indicatorNode(reciprocity).value, presentIndicator(reciprocity).bar);
    assert.equal(indicatorNode(rhythm).label, presentIndicator(rhythm).label);
    assert.equal(presentIndicator(rhythm).bar, null);
    const perRoom = facts.map(fact => fact.structuralObservations.rhythm.selfReplyTiming.medianMs / 1000);
    assert.notEqual(rhythm.value, perRoom.reduce((a,b)=>a+b,0)/perRoom.length, 'this fixture distinguishes pooling from averaging medians');
    const {windowTiming: dropped,...withoutTiming} = facts[1];
    const unmeasured = projectAccountAnalysis({roomIds:ids}, [facts[0],withoutTiming,facts[2]]).result;
    assert.deepEqual(unmeasured.centers.reciprocity, reciprocity);
    assert.equal(unmeasured.centers.rhythm.status, 'unavailable');
    const corrupt = {...facts[1],windowTiming:{...dropped,selfIntervalsMs:[0,...dropped.selfIntervalsMs.slice(1)]}};
    const rejected = projectAccountAnalysis({roomIds:ids}, [facts[0],corrupt,facts[2]]).result;
    assert.deepEqual(rejected.centers.reciprocity,reciprocity);
    assert.equal(rejected.centers.rhythm.value,null);
    const off = projectAccountAnalysis({ roomIds: ids }, facts, {includeRhythm:false}).result;
    assert.deepEqual(off.centers.reciprocity, reciprocity);
    assert.equal(off.centers.rhythm.value, null, 'V1 does not reuse timing even when QA data exists');
    const substitute = projectAccountAnalysis({roomIds:ids}, [facts[0],facts[1],{...facts[2],roomId:'different-room'}]);
    assert.equal(substitute.completed,3);
    assert.equal(substitute.result.centers.reciprocity.value,null);
  }
});

test('preflight refuses old eligible history on either account and later refuses a different first three', async () => {
  const empty = transport([]);
  const stale = transport([count('earlier-eligible', 0)]);
  assert.deepEqual(await requireFreshStructuralAccounts({ P1: empty, P2: transport([count('empty-ended', 0, 0)]) }),
    { P1: 0, P2: 1 });
  await assert.rejects(requireFreshStructuralAccounts({ P1: empty, P2: stale }), /P2: account already/);
  await assert.rejects(requireFreshStructuralAccounts({ P1: stale, P2: empty }), /P1: account already/);
  const three = [count(ids[2], 30), count(ids[1], 20), count(ids[0], 10)];
  assert.deepEqual(await requireExactStructuralWindow(transport([...three, count('empty-ended', 0, 0)]), ids), ids);
  await assert.rejects(requireExactStructuralWindow(transport([...three, count('earlier-eligible', 0)]), ids), /selected first three/);
  await assert.rejects(requireExactStructuralWindow(transport([...three, count('fourth-eligible', 40)]), ids), /extra eligible/);
});

test('live reference uses observed timing rather than scheduled offsets and refuses a different script order', () => {
  const actual = STRUCTURAL_ROOMS.map((room, i) => room.messages.map(({ speaker, offsetMs }, j) => ({
    speaker, offsetMs: offsetMs + (i + 1) * j * 200,
  })));
  const expected = referenceStructuralTrial(actual);
  assert.equal(expected.byRole.P1.samples, 7);
  assert.equal(expected.byRole.P2.samples, 6);
  assert.notEqual(expected.byRole.P1.medianSeconds, 9);
  actual[0][2].speaker = 'P1';
  assert.throws(() => referenceStructuralTrial(actual), /unexpected-message-order/);
});

test('the two perspectives must agree on role order and observed offsets in all six finalized captures', () => {
  const captures = Object.fromEntries(['P1','P2'].map(role => [role, STRUCTURAL_ROOMS.map(room => ({
    schemaVersion:1,kind:'real-app-structural-qa-1',captureId:role+'-'+room.name,
    checks:{independentComparison:true,encryptedFinalization:true,transcriptUnavailable:true},
    trace:room.messages.map(({speaker,offsetMs},ordinal) => ({role:speaker === role ? 'self' : 'partner',
      offsetMs,ordinal})),
  }))]));
  assert.deepEqual(compareStructuralCaptures(captures),referenceStructuralTrial(STRUCTURAL_ROOMS.map(room => room.messages)));
  captures.P2[0].trace[1].offsetMs++;
  assert.throws(() => compareStructuralCaptures(captures),/different role order or times/);
  captures.P2[0].checks.encryptedFinalization = false;
  assert.throws(() => compareStructuralCaptures(captures),/unaudited or duplicate/);
});
