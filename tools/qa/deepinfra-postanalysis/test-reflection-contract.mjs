// Pure offline fixtures; no credentials, network, deployment or mutation of prior receipts.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PROMPT as BASE_PROMPT, prepareContract as prepareBase} from '../../../functions/conversation.postanalysis.contract.mjs';
import {CENTERS, RUBRICS, PROMPT, VERSION, prepareContract, decode} from '../../../functions/conversation.postanalysis.contract-v2.mjs';
import {reviewReflectionContract} from './review-reflection-contract.mjs';

const json = async p => JSON.parse(await readFile(p, 'utf8'));
const job = await json(new URL('../../../output/private-evaluation/2026-11-02-postanalysis-flow-2/job.json', import.meta.url));
const prepared = prepareContract(job.source);
const row = (targetId, center) => prepared.schema.properties.targets.properties[targetId].properties.centers.properties[center];
const explain = 'Justificare fictivă, folosită numai pentru verificarea formatului.';
function fixture(labelFor = () => 'support') {
  return {targets: Object.fromEntries(prepared.targets.map(t => [t.id, {centers: Object.fromEntries(CENTERS.map(center => {
    const schema = row(t.id, center), label = labelFor(t.id, center);
    const observed = schema.anyOf?.[0], abstain = schema.anyOf?.[1] ?? schema;
    const decision = label === 'counter' ? 'counter_observed' : 'support_observed';
    if (label === 'abstain' || !observed?.properties.decision.enum.includes(decision)) {
      return [center, {decision: abstain.properties.decision.enum[0], reflection: explain, missing: 'Lipsește o contribuție relevantă în acest exemplu fictiv.'}];
    }
    const props = observed.properties;
    return [center, {decision, reflection: explain, primary_B: props.primary_B.enum[0], more_B: [],
      ...(props.primary_A ? {primary_A: props.primary_A.enum[0], more_A: []} : {}), ...(props.context ? {context: []} : {})}];
  }))}]))};
}
const run = (value, opts) => decode(JSON.stringify(value), prepared, opts);
const cells = (value, target = 't1') => value.targets[target].centers;

test('candidate preserves all rubrics, locator sets and anyOf shapes; v1 body hash stays frozen', () => {
  assert.equal(createHash('sha256').update(JSON.stringify(job.body)).digest('hex'), job.plan.requestHash);
  assert(RUBRICS.every(r => PROMPT.includes(r) && BASE_PROMPT.includes(r)));
  assert.match(PROMPT, /EACH cell of ALL six centers/);
  assert.match(PROMPT, /After trimming.+1 to 160 Unicode characters/);
  const base = prepareBase(job.source), reverted = structuredClone(prepared.schema);
  for (const t of prepared.targets) for (const c of CENTERS) {
    const schema = reverted.properties.targets.properties[t.id].properties.centers.properties[c];
    for (const branch of schema.anyOf ?? [schema]) {
      assert(branch.required.includes('reflection'));
      assert.deepEqual(branch.properties.reflection, {type: 'string', minLength: 1});
      delete branch.properties.reflection.minLength;
    }
  }
  assert.deepEqual(reverted, base.schema);
  assert.deepEqual({...prepared.payload, version: base.version}, base.payload);
  assert.equal(run(fixture()).status, 'complete');
  assert.equal(run(fixture(() => 'abstain')).status, 'complete');
});

for (const branch of ['support', 'counter', 'abstain']) {
  test(branch + ' rejects missing, empty, whitespace and placeholders in every applicable center', () => {
    for (const stub of [undefined, '', ' \t\n\u00a0 ', 'TODO', 'N/A', 'MISSING EVIDENCE', '…', 'de completat', 'Reflection', 'abstain_no_opportunity']) {
      const value = fixture(() => branch);
      const applicable = CENTERS.filter(c => branch !== 'counter' || c !== 'expression');
      for (const c of applicable) {
        if (stub === undefined) delete cells(value)[c].reflection;
        else cells(value)[c].reflection = stub;
      }
      const result = run(value);
      assert.equal(result.status, 'invalid');
      for (const c of result.cells.filter(c => c.targetId === 't1' && applicable.includes(c.center))) {
        assert.equal(c.valid, false);
        assert.equal(c.value, null);
        assert(c.errors.includes('reflection-text'));
      }
      assert.equal(result.errors.filter(e => e.endsWith(':minLength')).length, stub === '' ? applicable.length : 0);
    }
  });
}

test('trimmed 1 and 160 Unicode code points pass format; 161 fail without truncation', () => {
  for (const [text, ok] of [['a', true], ['𐐀'.repeat(160), true], ['𐐀'.repeat(161), false]]) {
    const value = fixture();
    cells(value).clarity.reflection = '  \t' + text + '\u00a0 ';
    const c = run(value).cells.find(c => c.targetId === 't1' && c.center === 'clarity');
    assert.equal(c.valid, ok);
    assert.equal(c.value?.reflection ?? null, ok ? text : null);
    assert.equal(value.targets.t1.centers.clarity.reflection, '  \t' + text + '\u00a0 ');
  }
});

test('opening, temporal, abstain evidence and binary-expression safeguards still hold', () => {
  const value = fixture();
  const bad = cells(value);
  bad.expression.decision = 'counter_observed';
  bad.listening.primary_B = prepared.segments.find(s => s.messageId === prepared.targets[2].B[0]).id;
  bad.repair = {decision: 'abstain_no_opportunity', reflection: explain, missing: 'Nu există cerere.', primary_B: bad.repair.primary_B};
  cells(value, 't0').continuity.reflection = '';
  const got = run(value);
  for (const center of ['expression', 'listening', 'repair']) assert(!got.cells.find(c => c.targetId === 't1' && c.center === center).valid);
  assert(got.cells.find(c => c.targetId === 't0' && c.center === 'continuity').errors.includes('schema'));
});

test('no result or an incomplete result is never an abstention or a semantic omission', () => {
  const missing = reviewReflectionContract(prepared, null, job.references);
  assert.equal(missing.totals.technicallyUnavailable, 72);
  assert.equal(missing.totals.behaviorOmissions, 0);
  assert(missing.rows.every(r => r.verdictCorrect === null));
  const partial = reviewReflectionContract(prepared, run(fixture(), {complete: false}), job.references);
  assert.equal(partial.totals.technicallyRejected, 72);
  assert.equal(partial.totals.unjustifiedObservations, 0);
});

test('reference agreement, evidence, explanation, language and omissions stay separate', () => {
  const truth = new Map(job.references.map(r => [r.targetId + ':' + r.dimension, r.label]));
  const value = fixture((t, c) => t === 't1' && c === 'clarity' ? 'abstain' : truth.get(t + ':' + c));
  cells(value).listening.reflection = '';
  const result = run(value);
  const review = reviewReflectionContract(prepared, result, job.references, [
    {targetId: 't8', center: 'reflection', evidenceSufficient: false, explanationCorrect: true, explanationInLanguage: false, note: 'Fixture: missing before state and wrong language.'},
    {targetId: 't1', center: 'clarity', abstainLackReal: false, explanationCorrect: false, explanationInLanguage: true, note: 'Fixture: behavior was visible.'},
    {targetId: 't0', center: 'clarity', evidenceSufficient: true, explanationCorrect: true, explanationInLanguage: true, note: 'Fixture: all required review axes pass.'}
  ]);
  const pick = (target, center) => review.rows.find(r => r.targetId === target && r.center === center);
  const a = pick('t8', 'reflection'), b = pick('t1', 'clarity'), c = pick('t1', 'listening');
  assert(a.verdictCorrect && a.unjustifiedObservation && !a.integrallyCorrect);
  assert(b.behaviorOmitted && !b.abstainLackReal && !b.integrallyCorrect && !b.evidenceApplicable);
  assert.equal(c.technical, 'rejected');
  assert.equal(c.behaviorOmitted, null);
  assert.equal(c.verdictCorrect, null);
  assert.equal(review.totals.technicallyRejected, 1);
  assert.equal(review.totals.integrallyCorrect, 1);
  assert(review.totals.integralUndecided > 0);
  assert.throws(() => reviewReflectionContract(prepared, result, job.references, [
    {targetId: 't1', center: 'listening', evidenceSufficient: true, note: 'No accepted prediction.'}
  ]), /cannot-score/);
  assert.throws(() => reviewReflectionContract(prepared, result, job.references, [
    {targetId: 't1', center: 'clarity', evidenceSufficient: true, note: 'Abstention carries no behavioral evidence.'}
  ]), /branch-review-mismatch/);
});
