// Offline invariants and comparison fixtures. No provider contact or paid CLI.
import assert from 'node:assert/strict';
import {access, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {RUN, assemble, verifyFrozen, compareReviewed, SPECIFIC_EXPLANATION_RULE} from './probe-explanation-specific.mjs';
import {verifyApproval} from './probe-reflection-full-compatible.mjs';

const checked = await assemble();
const baseDir = 'output/private-evaluation/2026-11-04-postanalysis-full-compatible-1';
const base = JSON.parse(await readFile(join(baseDir, 'request-body.json'), 'utf8'));
const body = JSON.parse(checked.files['request-body.json']);

test('only the system-prompt instruction differs; schema, input, model and references are exact', async () => {
  assert.notEqual(body.messages[0].content, base.messages[0].content);
  const restored = structuredClone(body);
  restored.messages[0].content = base.messages[0].content;
  assert.deepEqual(restored, base);
  assert.deepEqual(checked.files['references.json'], await readFile(join(baseDir, 'references.json')));
  assert.deepEqual(checked.files['review-blank.json'], await readFile(join(baseDir, 'review-blank.json')));
  assert.equal(checked.manifest.limitsMs.total, 410000);
});

test('prompt names all six centers, keeps the 160-character rule and uses unrelated examples', () => {
  for (const c of ['Claritate','Continuitate','Ascultare','Exprimare','Clarificare','Reflecție']) {
    assert(SPECIFIC_EXPLANATION_RULE.includes('- ' + c + ':'));
  }
  assert.match(SPECIFIC_EXPLANATION_RULE, /1–160 de caractere/);
  assert.match(SPECIFIC_EXPLANATION_RULE, /nu cere o tură anterioară separată/);
  assert.match(SPECIFIC_EXPLANATION_RULE, /întâlnirea e online; acum înțeleg că e la sediu/);
  assert.match(SPECIFIC_EXPLANATION_RULE, /Am înțeles, mulțumesc/);
  const payload = JSON.parse(body.messages[1].content);
  for (const part of payload.messages.flatMap(m => m.parts)) assert(!body.messages[0].content.includes(part.text.trim()));
});

test('candidate is pinned to one hash and new cap; preflight rejects an existing attempt', async () => {
  const m = checked.manifest, b = m.budgetMicroUSD;
  assert.equal(b.priorReserved, 1054590);
  assert.equal(b.requestedCumulativeCap, b.priorReserved + b.requestedReservation);
  verifyApproval(['--paid-qa','--sha256=' + m.requestBody.sha256,'--cap-micro-usd=' + b.requestedCumulativeCap], m);
  assert.throws(() => verifyApproval(['--paid-qa','--sha256=' + m.requestBody.sha256,'--cap-micro-usd=' + b.priorReserved], m), /exact-hash-and-cap/);
  const attempted = await access(join(RUN, 'attempt.json')).then(() => true, e => {
    if (e.code === 'ENOENT') return false;
    throw e;
  });
  if (attempted) await assert.rejects(verifyFrozen(), /probe-already-attempted/);
  else assert.deepEqual((await verifyFrozen()).bytes, checked.files['request-body.json']);
});

test('paired review distinguishes verdict recovery, full recovery and regressions', () => {
  const candidate = structuredClone(checked.baselineReview);
  const row = (targetId, center) => candidate.rows.find(c => c.targetId === targetId && c.center === center);
  Object.assign(row('t8','reflection'), {prediction: 'support', verdictCorrect: true, evidenceSufficient: true,
    explanationCorrect: true, explanationInLanguage: true, integrallyCorrect: true, abstainLackReal: null});
  Object.assign(row('t6','repair'), {prediction: 'support', verdictCorrect: true, evidenceSufficient: false,
    explanationCorrect: false, integrallyCorrect: false, abstainLackReal: null});
  Object.assign(row('t0','continuity'), {explanationCorrect: false, integrallyCorrect: false});
  candidate.totals.verdictCorrect += 2;
  const result = compareReviewed(checked.baselineReview, candidate);
  assert.equal(result.baseline.concreteExplanations, 2);
  assert.equal(result.candidate.verdictAgreement, 64);
  assert.deepEqual(result.regressions.concreteExplanation, ['t0:continuity']);
  assert.deepEqual(result.regressions.integrallyCorrect, ['t0:continuity']);
  assert.deepEqual(result.recovered.filter(r => r.fullyRecovered).map(r => r.key), ['t8:reflection']);
  assert.deepEqual(result.recovered.filter(r => r.verdictRecovered).map(r => r.key), ['t6:repair','t8:reflection']);
  row('t1','clarity').explanationCorrect = null;
  assert.throws(() => compareReviewed(checked.baselineReview, candidate), /incomplete-manual-review/);
});

test('no response leaves comparison unmeasured rather than creating regressions', () => {
  const result = compareReviewed(checked.baselineReview, null);
  assert.equal(result.status, 'not-measured');
  assert.equal(result.candidate, null);
  assert.equal(result.regressions, null);
});
