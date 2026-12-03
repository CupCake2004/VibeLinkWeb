// Offline review. Model output, references and reviewer judgments stay separate.
import assert from 'node:assert/strict';
import {CENTERS, VERSION} from '../../../functions/conversation.postanalysis.contract-v2.mjs';

const idOf = (targetId, center) => targetId + ':' + center;
const labels = ['support', 'counter', 'abstain'];
const reviewFields = ['evidenceSufficient', 'explanationCorrect', 'explanationInLanguage', 'abstainLackReal'];
const combine = checks => checks.includes(false) ? false : checks.every(x => x === true) ? true : null;

// Supply explicit, documented judgments only for technically valid predictions.
// With no judgments this is the pending review sheet, not a semantic score.
export function reviewReflectionContract(prepared, decoded, references, judgments = []) {
  assert.equal(prepared.version, VERSION);
  assert(!decoded || decoded.version === VERSION, 'wrong-contract-version');
  const expected = new Map(prepared.targets.flatMap(t => CENTERS.map(c => [idOf(t.id, c), {target: t, center: c}])));
  const unique = (items, getId, name) => {
    const map = new Map();
    for (const item of items) {
      const key = getId(item);
      assert(expected.has(key) && !map.has(key), name + '-unknown-or-duplicate-cell');
      map.set(key, item);
    }
    return map;
  };
  const refs = unique(references, r => idOf(r.targetId, r.dimension), 'reference');
  const cells = unique(decoded?.cells ?? [], c => idOf(c.targetId, c.center), 'prediction');
  const reviews = unique(judgments, j => idOf(j.targetId, j.center), 'review');
  assert.equal(refs.size, expected.size, 'incomplete-reference-coverage');

  const rows = [...expected].map(([key, {target, center}]) => {
    const r = refs.get(key), c = cells.get(key), j = reviews.get(key);
    assert(r.conversationId === prepared.source.id && r.author === target.author && r.language === prepared.source.language && labels.includes(r.label), 'reference-binding');
    const technical = !decoded ? 'unavailable' : decoded.status === 'incomplete' || !c?.valid ? 'rejected' : 'valid';
    const predicted = technical === 'valid' ? c.value : null;
    const row = {targetId: target.id, center, author: target.author, technical,
      technicalReasons: c?.errors ?? decoded?.errors ?? [],
      expectedLanguage: prepared.source.language === 'mixed' ? 'evaluated-turn-language' : prepared.source.language,
      reference: r.label, prediction: predicted?.label ?? null,
      referenceRationale: r.rationale ?? null, explanation: predicted?.reflection ?? null,
      claimedMissing: predicted?.label === 'abstain' ? predicted.missing : null,
      evidence: predicted?.evidence ?? null,
      verdictCorrect: predicted ? predicted.label === r.label : null,
      evidenceSufficient: null, explanationCorrect: null, explanationInLanguage: null, abstainLackReal: null,
      unjustifiedObservation: null, behaviorOmitted: null, integrallyCorrect: null, note: null};
    if (!predicted) { assert(!j, 'cannot-score-technically-unavailable-cell'); return row; }
    assert(labels.includes(predicted.label), 'prediction-label');
    const abstains = predicted.label === 'abstain';
    row.evidenceApplicable = !abstains;
    row.abstainLackApplicable = abstains;
    if (j) {
      assert(typeof j.note === 'string' && j.note.trim(), 'review-note-required');
      for (const k of reviewFields) {
        const v = j[k] ?? null;
        assert(v === null || typeof v === 'boolean', 'invalid-review-judgment');
        row[k] = v;
      }
      assert(abstains ? row.evidenceSufficient === null : row.abstainLackReal === null, 'branch-review-mismatch');
      row.note = j.note;
    }
    row.behaviorOmitted = r.label !== 'abstain' && !row.verdictCorrect;
    row.unjustifiedObservation = !abstains ? row.verdictCorrect === false || row.evidenceSufficient === false
      ? true : row.evidenceSufficient === true ? false : null : false;
    row.integrallyCorrect = combine([row.verdictCorrect, row.explanationCorrect, row.explanationInLanguage,
      abstains ? row.abstainLackReal : row.evidenceSufficient]);
    return row;
  });
  const counts = rows => ({planned: rows.length,
    technicallyValid: rows.filter(r => r.technical === 'valid').length,
    technicallyRejected: rows.filter(r => r.technical === 'rejected').length,
    technicallyUnavailable: rows.filter(r => r.technical === 'unavailable').length,
    verdictCorrect: rows.filter(r => r.verdictCorrect === true).length,
    evidenceSufficient: rows.filter(r => r.evidenceSufficient === true).length,
    evidenceInsufficient: rows.filter(r => r.evidenceSufficient === false).length,
    evidenceReviewed: rows.filter(r => r.evidenceSufficient !== null).length,
    explanationsCorrect: rows.filter(r => r.explanationCorrect === true).length,
    explanationCorrectnessReviewed: rows.filter(r => r.explanationCorrect !== null).length,
    explanationsInLanguage: rows.filter(r => r.explanationInLanguage === true).length,
    explanationLanguageReviewed: rows.filter(r => r.explanationInLanguage !== null).length,
    abstainLackReal: rows.filter(r => r.abstainLackReal === true).length,
    abstainLackWrong: rows.filter(r => r.abstainLackReal === false).length,
    abstainLackReviewed: rows.filter(r => r.abstainLackReal !== null).length,
    unjustifiedObservations: rows.filter(r => r.unjustifiedObservation === true).length,
    behaviorOmissions: rows.filter(r => r.behaviorOmitted === true).length,
    integrallyCorrect: rows.filter(r => r.integrallyCorrect === true).length,
    integralUndecided: rows.filter(r => r.technical === 'valid' && r.integrallyCorrect === null).length});
  return {contract: VERSION, language: prepared.source.language, developmentOnly: true, productAcceptance: false,
    scope: 'Fixed-reference verdict comparison plus explicit evidence, explanation and abstention review.',
    rows, totals: counts(rows), byCenter: Object.fromEntries(CENTERS.map(c => [c, counts(rows.filter(r => r.center === c))]))};
}
