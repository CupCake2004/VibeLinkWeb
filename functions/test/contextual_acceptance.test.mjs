import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateContextualOutput } from '../../tools/qa/evaluate-contextual-output.mjs';

function item(id, language, dimension, gold, prediction, ids = ['m1']) {
  return { id, language, dimension, eligibleEvidenceIds: ids,
    gold: { label: gold, evidenceIds: gold === 'abstain' ? [] : ['m1'] },
    prediction: { label: prediction, evidenceIds: prediction === 'abstain' ? [] : ['m1'] } };
}

test('empty or tiny fixtures cannot unlock contextual scores', () => {
  const empty = evaluateContextualOutput([]);
  assert.equal(empty.readyForRoEnScores, false);
  assert.equal(empty.byLanguage.ro.accepted, false);
  assert.equal(empty.byLanguage.en.accepted, false);
  const tiny = evaluateContextualOutput([
    item('r1', 'ro', 'clarity', 'support', 'support'),
    item('e1', 'en', 'clarity', 'counter', 'counter'),
  ]);
  assert.equal(tiny.readyForRoEnScores, false);
  assert.equal(tiny.byLanguage.ro.evaluable, 1);
  assert.equal(tiny.byLanguage.en.evaluable, 1);
  assert.equal(tiny.byLanguage.ro.centers.clarity.macroF1, null);
});

test('reports each language separately and keeps future languages gated', () => {
  const result = evaluateContextualOutput([
    item('r1', 'ro', 'listening', 'support', 'counter'),
    item('e1', 'en', 'listening', 'counter', 'counter'),
    item('f1', 'fr', 'listening', 'abstain', 'abstain'),
  ]);
  assert.equal(result.byLanguage.ro.centers.listening.f1ByLabel.support.recall, 0);
  assert.equal(result.byLanguage.en.centers.listening.f1ByLabel.counter.recall, 1);
  assert.deepEqual(result.byLanguage.fr.reasons, ['language-not-yet-gated']);
  assert.equal(result.readyForRoEnScores, false);
});

test('flags invented evidence and rejects duplicate or malformed gold labels', () => {
  const fabricated = item('r1', 'ro', 'repair', 'support', 'support');
  fabricated.prediction.evidenceIds = ['another-room-message'];
  const report = evaluateContextualOutput([fabricated]);
  assert.equal(report.byLanguage.ro.invalidEvidenceReferences, 1);
  assert.equal(report.byLanguage.ro.evidencePrecision, 0);
  assert.equal(report.byLanguage.ro.accepted, false);
  assert.throws(() => evaluateContextualOutput([fabricated, fabricated]), /invalid evaluation case/);
  const malformed = item('r2', 'ro', 'repair', 'unknown', 'abstain');
  assert.throws(() => evaluateContextualOutput([malformed]), /invalid evaluation case/);
});

test('ambiguous gold examples require abstention', () => {
  const report = evaluateContextualOutput([
    item('r1', 'ro', 'expression', 'abstain', 'support'),
    item('r2', 'ro', 'expression', 'abstain', 'abstain'),
  ]);
  assert.equal(report.byLanguage.ro.abstentionRecall, 0.5);
  assert.equal(report.byLanguage.ro.accepted, false);
});

test('perfect fixture labels cannot certify scores without independent holdout adjudication', () => {
  const dimensions = ['clarity', 'continuity', 'listening', 'reciprocity',
    'expression', 'rhythm', 'repair', 'reflection'];
  const cases = ['ro', 'en'].flatMap(language => dimensions.flatMap(dimension =>
    Array.from({ length: 30 }, (_, index) => {
      const label = index < 15 ? 'support' : 'counter';
      return item(`${language}-${dimension}-${index}`, language, dimension, label, label);
    })));
  const report = evaluateContextualOutput(cases);
  assert.equal(report.readyForRoEnScores, false);
  assert.equal(report.byLanguage.ro.macroF1, 1);
  assert.ok(report.byLanguage.ro.reasons.includes('missing-independent-adjudication'));
  assert.ok(report.byLanguage.en.reasons.includes('insufficient-independent-conversations'));
});

test('independent adjudication and conversation diversity are checked per language', () => {
  const example = item('ro-1', 'ro', 'clarity', 'support', 'support');
  example.gold.annotation = { annotatorIds: ['one', 'two'], adjudicated: true,
    split: 'holdout', conversationGroupId: 'group-1' };
  const report = evaluateContextualOutput([example]);
  assert.equal(report.byLanguage.ro.independentlyAdjudicated, 1);
  assert.equal(report.byLanguage.ro.distinctConversations, 1);
  assert.ok(!report.byLanguage.ro.reasons.includes('missing-independent-adjudication'));
  assert.ok(report.byLanguage.ro.reasons.includes('insufficient-independent-conversations'));
});
