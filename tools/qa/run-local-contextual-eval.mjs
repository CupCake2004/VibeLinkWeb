// Offline, private RO/EN benchmark runner for the local discourse baseline.
// Input may contain consented raw excerpts; it is read locally and never
// printed, uploaded, or written back to disk. Only aggregate metrics leave it.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { CENTER_IDS } from '../../frontend/analysis/dialogue-observations.mjs';
import { localSemanticEvaluator } from '../../frontend/analysis/local-semantic-evaluator.mjs';
import { evaluateContextualOutput } from './evaluate-contextual-output.mjs';

export async function runLocalContextualEvaluation(cases) {
  if (!Array.isArray(cases)) throw new TypeError('cases must be an array');
  const annotated = [];
  for (const item of cases) {
    if (!item || typeof item.id !== 'string' || !['ro', 'en'].includes(item.language) ||
        !CENTER_IDS.includes(item.dimension) || typeof item.priorText !== 'string' ||
        typeof item.replyText !== 'string' || !Array.isArray(item.eligibleEvidenceIds) ||
        item.eligibleEvidenceIds.length !== 2 || !item.gold)
      throw new TypeError('invalid private evaluation case');
    const opportunity = { id: item.id, language: item.language,
      actorUid: 'bench-participant', priorText: item.priorText, replyText: item.replyText,
      evidenceMessageIds: item.eligibleEvidenceIds };
    const [prediction] = await localSemanticEvaluator.evaluateBatch({
      centerIds: [item.dimension], opportunities: [opportunity] });
    annotated.push({ id: item.id, language: item.language, dimension: item.dimension,
      eligibleEvidenceIds: item.eligibleEvidenceIds, gold: item.gold,
      prediction: { label: prediction.label, evidenceIds: prediction.evidenceMessageIds } });
  }
  return evaluateContextualOutput(annotated);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const filename = process.argv[2];
  if (!filename) throw new Error('Supply a private, adjudicated JSONL file path.');
  const lines = (await readFile(filename, 'utf8')).split(/\r?\n/u).filter(Boolean);
  const report = await runLocalContextualEvaluation(lines.map(line => JSON.parse(line)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.readyForRoEnScores) process.exitCode = 2;
}
