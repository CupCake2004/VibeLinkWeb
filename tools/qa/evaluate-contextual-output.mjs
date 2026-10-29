// Offline acceptance report for human-adjudicated contextual predictions.
// Input contains labels and evidence IDs, never raw conversation text.
import { CENTER_IDS } from '../../frontend/analysis/dialogue-observations.mjs';

const LABELS = ['support', 'counter'];
const OUTCOMES = [...LABELS, 'abstain'];
const GATED_LANGUAGES = ['ro', 'en'];
const MIN_EVALUABLE_PER_CENTER = 30;
const MIN_AMBIGUOUS_PER_LANGUAGE = 10;
const MIN_EACH_LABEL_PER_CENTER = 5;
const MIN_DISTINCT_CONVERSATIONS = 10;

function ratio(numerator, denominator) { return denominator ? numerator / denominator : null; }
function mean(numbers) { return numbers.length ? numbers.reduce((a, b) => a + b, 0) / numbers.length : null; }

function validateCase(item, seen) {
  if (!item || typeof item.id !== 'string' || !item.id.trim() || seen.has(item.id) ||
      typeof item.language !== 'string' || !item.language.trim() ||
      !CENTER_IDS.includes(item.dimension) ||
      !OUTCOMES.includes(item.gold?.label) || !OUTCOMES.includes(item.prediction?.label) ||
      !Array.isArray(item.eligibleEvidenceIds) || !Array.isArray(item.gold?.evidenceIds) ||
      !Array.isArray(item.prediction?.evidenceIds)) throw new TypeError('invalid evaluation case');
  const validIds = new Set(item.eligibleEvidenceIds);
  for (const list of [item.eligibleEvidenceIds, item.gold.evidenceIds, item.prediction.evidenceIds]) {
    if (list.some(id => typeof id !== 'string' || !id)) throw new TypeError('invalid evidence ID');
    if (new Set(list).size !== list.length) throw new TypeError('duplicate evidence ID');
  }
  if (item.gold.evidenceIds.some(id => !validIds.has(id)) ||
      (item.gold.label !== 'abstain' && !item.gold.evidenceIds.length) ||
      (item.gold.label === 'abstain' && item.gold.evidenceIds.length) ||
      (item.prediction.label !== 'abstain' && !item.prediction.evidenceIds.length) ||
      (item.prediction.label === 'abstain' && item.prediction.evidenceIds.length))
    throw new TypeError('invalid gold or missing predicted evidence');
  seen.add(item.id);
}

function groupMetrics(items, activeLabels = LABELS) {
  const evaluable = items.filter(item => item.gold.label !== 'abstain');
  const ambiguous = items.filter(item => item.gold.label === 'abstain');
  const f1ByLabel = Object.fromEntries(activeLabels.map(label => {
    const tp = items.filter(item => item.gold.label === label && item.prediction.label === label).length;
    const fp = items.filter(item => item.gold.label !== label && item.prediction.label === label).length;
    const fn = items.filter(item => item.gold.label === label && item.prediction.label !== label).length;
    const precision = ratio(tp, tp + fp), recall = ratio(tp, tp + fn);
    return [label, { support: tp + fn, precision, recall,
      f1: precision === null || recall === null || precision + recall === 0
        ? 0 : 2 * precision * recall / (precision + recall) }];
  }));
  const predictions = items.filter(item => item.prediction.label !== 'abstain');
  const evidence = predictions.flatMap(item => item.prediction.evidenceIds.map(id => ({
    eligible: item.eligibleEvidenceIds.includes(id),
    gold: item.gold.evidenceIds.includes(id),
  })));
  const adjudicated = items.filter(item => {
    const annotation = item.gold.annotation;
    return annotation?.adjudicated === true && annotation?.split === 'holdout' &&
      Array.isArray(annotation.annotatorIds) &&
      new Set(annotation.annotatorIds.filter(id => typeof id === 'string' && id.trim())).size >= 2 &&
      typeof annotation.conversationGroupId === 'string' && !!annotation.conversationGroupId.trim();
  });
  return { cases: items.length, evaluable: evaluable.length, ambiguous: ambiguous.length,
    independentlyAdjudicated: adjudicated.length,
    distinctConversations: new Set(adjudicated.map(item => item.gold.annotation.conversationGroupId)).size,
    abstentionRecall: ratio(ambiguous.filter(item => item.prediction.label === 'abstain').length, ambiguous.length),
    macroF1: activeLabels.every(label=>f1ByLabel[label].support)
      ? mean(activeLabels.map(label => f1ByLabel[label].f1)) : null,
    f1ByLabel,
    evidencePrecision: ratio(evidence.filter(ref => ref.gold).length, evidence.length),
    invalidEvidenceReferences: evidence.filter(ref => !ref.eligible).length };
}

// Typed v3 report reuses the same metrics/adjudication/evidence checks. It is
// deliberately NOT an old v2 score-unlock report. Structural arithmetic and
// construct validation are different receipts, not fictional S/C labels.
export function evaluateTypedContextualOutput(cases){
 const semantic=['clarity','continuity','listening','expression','repair','reflection'];
 const seen=new Set();for(const c of cases){validateCase(c,seen);
  if(!semantic.includes(c.dimension)||c.dimension==='expression'&&[c.gold.label,c.prediction.label].includes('counter'))throw new TypeError('typed-center-label');}
 const legacy=evaluateContextualOutput(cases);
 const byLanguage=Object.fromEntries(GATED_LANGUAGES.map(language=>{
  const rows=cases.filter(c=>c.language===language),centers={};
  for(const id of semantic){const subset=rows.filter(c=>c.dimension===id),labels=id==='expression'?['support','abstain']:LABELS,m=groupMetrics(subset,labels),reasons=[];
   if(m.evaluable<MIN_EVALUABLE_PER_CENTER)reasons.push('insufficient-evaluable');
   for(const label of labels)if(m.f1ByLabel[label].support<MIN_EACH_LABEL_PER_CENTER)reasons.push('insufficient-'+label);
   if(m.macroF1===null||m.macroF1<.65)reasons.push('f1-below-gate');
   if(m.independentlyAdjudicated!==m.cases)reasons.push('missing-independent-adjudication');
   centers[id]={...m,activeLabels:labels,accepted:!reasons.length,reasons};
  }
  const reasons=legacy.byLanguage[language].reasons.filter(s=>!CENTER_IDS.some(c=>s.startsWith(c+':')));
  for(const[id,c]of Object.entries(centers))if(!c.accepted)reasons.push(id+': blocked');
  return[language,{centers,accepted:!reasons.length,reasons}];
 }));
 return{rubricVersion:'contextual-acceptance-typed-3',modelVersion:legacy.modelVersion,byLanguage,
  readyForSemanticRoEnObservations:GATED_LANGUAGES.every(l=>byLanguage[l].accepted),
  structural:{reciprocity:{arithmeticReport:null,interpretationReport:null},rhythm:{arithmeticReport:null,interpretationReport:null}},
  readyForEightProductScores:false,analyticsMappingReport:null};
}

export function evaluateContextualOutput(cases) {
  if (!Array.isArray(cases)) throw new TypeError('evaluation cases must be an array');
  const seen = new Set();
  for (const item of cases) validateCase(item, seen);
  const versions = new Set(cases.map(item => item.prediction.modelVersion));
  const modelVersion = versions.size === 1 && typeof cases[0]?.prediction.modelVersion === 'string' &&
    /^[a-z0-9._-]{3,100}$/iu.test(cases[0].prediction.modelVersion)
    ? cases[0].prediction.modelVersion : null;
  const languages = [...new Set([...GATED_LANGUAGES, ...cases.map(item => item.language)])];
  const byLanguage = Object.fromEntries(languages.map(language => {
    const items = cases.filter(item => item.language === language);
    const centers = Object.fromEntries(CENTER_IDS.map(dimension =>
      [dimension, groupMetrics(items.filter(item => item.dimension === dimension))]));
    const overall = groupMetrics(items);
    const reasons = [];
    if (GATED_LANGUAGES.includes(language)) {
      if (!modelVersion) reasons.push('missing-or-mixed-model-version');
      for (const [dimension, metrics] of Object.entries(centers)) {
        if (metrics.evaluable < MIN_EVALUABLE_PER_CENTER) reasons.push(`${dimension}: insufficient-evaluable`);
        else if (metrics.macroF1 === null || metrics.macroF1 < 0.65) reasons.push(`${dimension}: f1-below-gate`);
        for (const label of LABELS)
          if (metrics.f1ByLabel[label].support < MIN_EACH_LABEL_PER_CENTER)
            reasons.push(`${dimension}: insufficient-${label}`);
      }
      if (overall.independentlyAdjudicated !== items.length) reasons.push('missing-independent-adjudication');
      if (overall.distinctConversations < MIN_DISTINCT_CONVERSATIONS)
        reasons.push('insufficient-independent-conversations');
      if (overall.ambiguous < MIN_AMBIGUOUS_PER_LANGUAGE) reasons.push('insufficient-ambiguous');
      if (overall.macroF1 === null || overall.macroF1 < 0.75) reasons.push('language-f1-below-gate');
      if (overall.abstentionRecall === null || overall.abstentionRecall < 0.9) reasons.push('abstention-below-gate');
      if (overall.evidencePrecision === null || overall.evidencePrecision < 0.9) reasons.push('evidence-below-gate');
      if (overall.invalidEvidenceReferences) reasons.push('invalid-evidence-reference');
    } else reasons.push('language-not-yet-gated');
    return [language, { ...overall, centers, accepted: reasons.length === 0, reasons }];
  }));
  return { rubricVersion: 'contextual-acceptance-2', modelVersion, totalCases: cases.length,
    readyForRoEnScores: GATED_LANGUAGES.every(language => byLanguage[language].accepted),
    byLanguage };
}

// The metrics are shared with the browser's device-only development screen.
// Node filesystem APIs are loaded only when this module is the CLI entrypoint.
if (typeof process !== 'undefined' && process.argv?.[1]) {
  const { pathToFileURL } = await import('node:url');
  if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
      const { readFile } = await import('node:fs/promises');
      const filename = process.argv[2];
      if (!filename) throw new Error('evaluation-input-required');
      const lines = (await readFile(filename, 'utf8')).split(/\r?\n/u).filter(Boolean);
      const report = evaluateContextualOutput(lines.map(line => JSON.parse(line)));
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      if (!report.readyForRoEnScores) process.exitCode = 2;
    } catch (_) {
      process.stderr.write('Contextual evaluation input was rejected. Private input and raw errors are not printed.\n');
      process.exitCode = 1;
    }
  }
}
