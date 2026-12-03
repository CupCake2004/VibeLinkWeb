// One user-launched development QA call. --prepare and default verification are offline.
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {mkdir, open, readFile, readdir, unlink} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {EXPLANATION_RULE} from '../../../functions/conversation.postanalysis.contract-v2.mjs';
import {RUN as BASE, assemble as assembleBase, verifyApproval, assessCompatible} from './probe-reflection-full-compatible.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {reviewReflectionContract} from './review-reflection-contract.mjs';

export const RUN = resolve('output/private-evaluation/2026-11-04-postanalysis-explanation-specific-1');
const LOCK = resolve('output/private-evaluation/deepinfra-qa-budget-1/active-run.lock');
const FIXED = ['manifest.json', 'references.json', 'request-body.json', 'review-blank.json'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const now = () => performance.now();

export const SPECIFIC_EXPLANATION_RULE = `Câmpul reflection este explicația fiecărei celule, pentru toate cele șase centre și ambele ramuri; nu este rubrica Reflecție.
Regulă comună: În fiecare explicație, numește detaliul concret din conversație și spune cum justifică verdictul. La support și counter, folosește informația din fragmentele selectate. Dacă explicația s-ar potrivi neschimbată la o altă conversație, e prea generică. La abstain, spune ce anume nu se poate stabili în cazul acesta. După eliminarea spațiilor de la capete, explicația are 1–160 de caractere Unicode, în limba cerută de conversație (română pentru ro; pentru mixed, limba turei evaluate). Nu lăsa text gol sau substituenți. Câmpul missing numește lipsa concretă, fără câmpuri de dovezi; limita și limba lui rămân neschimbate.
Ce trebuie să numească explicația pentru fiecare centru:
- Claritate: ce idee, condiție sau referință se înțelege ori rămâne neclară.
- Continuitate: ce idee din intervenția precedentă este continuată și prin ce contribuție.
- Ascultare: ce informație sau restricție a dat interlocutorul și cum a fost folosită, deformată ori ignorată demonstrabil.
- Exprimare: care este ideea, preferința sau limita proprie și cui îi aparține. Un fapt exterior relatat nu devine opinie proprie.
- Clarificare: ce era ambiguu și cum întrebarea, răspunsul sau autorepararea încearcă să-l lămurească.
- Reflecție: ce credea participantul înainte și ce reconsideră acum. Cele două pot fi în aceeași replică; nu cere o tură anterioară separată dacă replica le arată pe ambele. Selectează dovezi care susțin ambele părți. Acordul generic sau simpla respectare a unei cereri nu demonstrează reconsiderare.
Exemple fictive de justificare, separate de conversația evaluată:
- Reflecție: „Credeam că întâlnirea e online; acum înțeleg că e la sediu.” Justificare: „Își revizuiește interpretarea: se aștepta la o întâlnire online, dar înțelege că este la sediu.”
- Abținere la Reflecție: „Am înțeles, mulțumesc.” Justificare: „Confirmă că a înțeles, fără să spună ce interpretare proprie a revizuit.”`;

export function replaceExplanationRule(prompt) {
  assert(prompt.endsWith(EXPLANATION_RULE), 'baseline-explanation-suffix-changed');
  return prompt.slice(0, -EXPLANATION_RULE.length) + SPECIFIC_EXPLANATION_RULE;
}

const totals = review => ({planned: review.totals.planned, technicallyValid: review.totals.technicallyValid,
  concreteExplanations: review.rows.filter(c => c.explanationCorrect === true && c.explanationInLanguage === true).length,
  verdictAgreement: review.totals.verdictCorrect, integrallyCorrect: review.totals.integrallyCorrect});
const focus = ['t6:repair', 't7:repair', 't8:repair', 't8:reflection'];
const rowKey = c => c.targetId + ':' + c.center;

export function compareReviewed(baselineReview, candidateReview) {
  assert.equal(baselineReview.rows.length, 72);
  if (!candidateReview || candidateReview.rows.every(c => c.technical === 'unavailable')) {
    return {status: 'not-measured', baseline: totals(baselineReview), candidate: null, recovered: null, regressions: null};
  }
  assert.equal(candidateReview.rows.length, 72);
  const baseline = new Map(baselineReview.rows.map(c => [rowKey(c), c]));
  assert.equal(baseline.size, 72);
  assert.equal(new Set(candidateReview.rows.map(rowKey)).size, 72);
  const regressions = {technical: [], concreteExplanation: [], verdictAgreement: [], integrallyCorrect: []}, recovered = [];
  for (const c of candidateReview.rows) {
    const key = rowKey(c), b = baseline.get(key);
    assert(b && c.reference === b.reference && c.author === b.author, 'paired-reference-mismatch');
    if (focus.includes(key)) recovered.push({key, technical: c.technical, verdictRecovered: c.verdictCorrect, fullyRecovered: c.integrallyCorrect});
    if (c.technical !== 'valid') {
      if (b.technical === 'valid') regressions.technical.push(key);
      continue;
    }
    assert([c.explanationCorrect, c.explanationInLanguage, c.integrallyCorrect,
      c.prediction === 'abstain' ? c.abstainLackReal : c.evidenceSufficient].every(v => typeof v === 'boolean'), 'incomplete-manual-review');
    if (b.explanationCorrect && b.explanationInLanguage && !(c.explanationCorrect && c.explanationInLanguage)) regressions.concreteExplanation.push(key);
    if (b.verdictCorrect && c.verdictCorrect !== true) regressions.verdictAgreement.push(key);
    if (b.integrallyCorrect && c.integrallyCorrect !== true) regressions.integrallyCorrect.push(key);
  }
  return {status: 'reviewed', baseline: totals(baselineReview), candidate: totals(candidateReview), recovered, regressions};
}

export async function assemble(heldLockToken = null) {
  const [base, manifest, attempt, result, done, judgments] = await Promise.all([
    assembleBase(heldLockToken), ...['manifest.json','attempt.json','result.json','completion.json','semantic-judgments.json'].map(n => json(join(BASE,n)))
  ]);
  assert.deepEqual(manifest, base.manifest);
  for (const [name, content] of Object.entries(base.files)) assert.deepEqual(await readFile(join(BASE, name)), content);
  assert.equal(attempt.requestSha256, manifest.requestBody.sha256);
  assert.equal(attempt.capMicroUSD, 1054590);
  assert.equal(attempt.priorReservedMicroUSD + attempt.reservationMicroUSD, attempt.capMicroUSD);
  assert.equal(attempt.reservationMicroUSD, manifest.budgetMicroUSD.requestedReservation);
  assert.equal(result.approval.capMicroUSD, attempt.capMicroUSD);
  assert.equal(result.approval.requestSha256, attempt.requestSha256);
  assert.equal(result.outsideReservation, false);
  assert.equal(result.transport.httpStatus, 200);
  assert.equal(result.finishReason, 'stop');
  assert.equal(done.noNextRun, true);
  const baselineReview = reviewReflectionContract(base.prepared, result.contract, base.references, judgments);
  assert.equal(judgments.length, 72);
  assert.equal(baselineReview.totals.integralUndecided, 0);
  assert.deepEqual(totals(baselineReview), {planned: 72, technicallyValid: 72, concreteExplanations: 2, verdictAgreement: 62, integrallyCorrect: 2});
  for (const k of focus) assert.equal(baselineReview.rows.find(c => rowKey(c) === k)?.behaviorOmitted, true);

  const body = JSON.parse(base.files['request-body.json']);
  const priorPrompt = body.messages[0].content;
  assert.equal(body.messages[0].role, 'system');
  body.messages[0].content = replaceExplanationRule(priorPrompt);
  const wire = Buffer.from(JSON.stringify(body), 'utf8'), inputGuard = wire.length + 4096;
  assert(inputGuard <= 98304);
  const reservation = Math.ceil((inputGuard * 10 + body.max_tokens * 32) * 125 / 10000);
  const priorReserved = attempt.capMicroUSD;
  const candidate = {...manifest,
    version: 'explanation-specific-prompt-only-probe-1', state: 'prepared-not-dispatched-user-launch-only',
    changed: ['only messages[0].content: replace explanation instruction with shared rule, six center-specific requirements and two unrelated fictional examples'],
    compatibility: 'identical wire schema to the completed baseline; the exact prompt-only candidate is untested',
    requestBody: {...manifest.requestBody, bytes: wire.length, sha256: sha(wire)}, inputGuard,
    previousRequestSha256: manifest.requestBody.sha256,
    budgetMicroUSD: {...manifest.budgetMicroUSD, priorReserved, currentCap: priorReserved,
      currentAvailable: 0, requestedReservation: reservation, requestedCumulativeCap: priorReserved + reservation,
      incrementAboveCurrentCap: reservation, newFundsReserved: 0},
    comparison: {baseline: totals(baselineReview), baselineJudgmentsSha256: sha(await readFile(join(BASE, 'semantic-judgments.json'))),
      followUpCells: focus, paired: true, developmentOnly: true,
      rule: 'Same reference and relecture criteria. Compare concrete explanations in Romanian, verdict agreement and integral correctness out of 72. For targeted omissions report verdict recovery and full recovery separately, and enumerate regressions. No response means not measured.'}};
  return {manifest: candidate, files: {...base.files, 'request-body.json': wire}, prepared: base.prepared,
    references: base.references, baselineReview};
}

async function exclusive(path, content) {
  const file = await open(path, 'wx');
  try { await file.writeFile(content); await file.sync(); }
  finally { await file.close(); }
}
const receipt = (name, value) => exclusive(join(RUN, name), JSON.stringify(value, null, 2) + '\n');

export async function verifyFrozen(heldLockToken = null) {
  assert.deepEqual((await readdir(RUN)).sort(), FIXED, 'probe-already-attempted-or-directory-changed');
  const [expected, manifest] = await Promise.all([assemble(heldLockToken), json(join(RUN, 'manifest.json'))]);
  assert.deepEqual(manifest, expected.manifest, 'manifest-changed');
  const bytes = await readFile(join(RUN, manifest.requestBody.path));
  for (const [entry, saved] of [[manifest.requestBody, bytes], [manifest.references, await readFile(join(RUN, manifest.references.path))],
    [manifest.blankReview, await readFile(join(RUN, manifest.blankReview.path))]]) {
    assert.equal(sha(saved), entry.sha256, 'artifact-sha256-mismatch');
    assert.deepEqual(saved, expected.files[entry.path], 'artifact-bytes-mismatch');
  }
  return {...expected, bytes};
}

async function paid(args, key) {
  assert(typeof key === 'string' && /^[A-Za-z0-9._~+/-]+=*$/.test(key), 'setup-blocker-key-missing-or-invalid-in-this-process');
  const start = now(), token = randomUUID(), l = {prepare: 10000, headers: 360000, body: 30000, save: 10000, total: 410000};
  const hardStop = start + l.total, prepareUntil = start + l.prepare;
  const stopAt = (at, reason) => setTimeout(() => { console.error(reason); process.exit(1); }, Math.max(0, Math.ceil(at - now())));
  const watchdog = stopAt(hardStop, 'total-deadline-reservation-if-attempted-kept-no-retry');
  let phase = stopAt(prepareUntil, 'preparation-deadline-no-dispatch'), ownsLock = false;
  try {
    await exclusive(LOCK, JSON.stringify({token, pid: process.pid, run: RUN}));
    ownsLock = true;
    const checked = await verifyFrozen(token), m = checked.manifest;
    assert.deepEqual(m.limitsMs, l);
    verifyApproval(args, m);
    const b = m.budgetMicroUSD;
    const approval = {calls: 1, retries: 0, fallback: false, requestSha256: m.requestBody.sha256,
      priorReservedMicroUSD: b.priorReserved, reservationMicroUSD: b.requestedReservation, capMicroUSD: b.requestedCumulativeCap};
    assert(now() < prepareUntil, 'preparation-deadline-no-dispatch');
    await receipt('attempt.json', {at: new Date().toISOString(), contract: m.contract, conversationId: m.conversationId,
      ...approval, limitsMs: l, qaOnly: true});
    console.log('Încercare unică înregistrată. Aștept antetele până la 360 s. Nu relansa comanda.');
    assert.equal(sha(checked.bytes), approval.requestSha256, 'request-integrity-before-send');
    assert(now() < prepareUntil, 'preparation-deadline-no-dispatch-reservation-kept');
    clearTimeout(phase);
    const preparationMs = now() - start;
    const outcome = await receive(checked.bytes, key, {headerMs: l.headers, bodyMs: l.body,
      maxBytes: m.responseBytesMaximum, networkUntil: hardStop - l.save});
    phase = stopAt(Math.min(now() + l.save, hardStop), 'receipt-deadline-reservation-kept-no-retry');
    const result = assessCompatible(outcome, checked, key);
    await receipt('result.json', {...result, preparationMs, approval, meteringUnknown: result.conservativeCostMicroUSD === null, noNextRun: true});
    const summary = {at: new Date().toISOString(), elapsedMs: now() - start, stage: outcome.stage,
      error: result.transport.error, httpStatus: outcome.httpStatus, contract: result.contract?.status ?? 'unavailable',
      technicallyValid: result.review?.totals.technicallyValid ?? null, verdictAgreement: result.review?.totals.verdictCorrect ?? null,
      manualSemanticReview: result.manualSemanticReview, providerEstimatedCostUSD: result.providerEstimatedCostUSD, noNextRun: true};
    await receipt('completion.json', summary);
    return summary;
  } finally {
    try { if (ownsLock && (await json(LOCK)).token === token) await unlink(LOCK); }
    finally { clearTimeout(phase); clearTimeout(watchdog); }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args[0] === '--paid-qa' && args.length === 3) {
      console.log(JSON.stringify(await paid(args, process.env.DEEPINFRA_QA_TOKEN || process.env.DEEPINFRA_API_KEY)));
    } else if (args.length === 1 && args[0] === '--prepare') {
      const checked = await assemble();
      await mkdir(RUN);
      for (const [name, content] of Object.entries(checked.files)) await exclusive(join(RUN, name), content);
      await receipt('manifest.json', checked.manifest);
      await verifyFrozen();
      console.log(JSON.stringify(checked.manifest, null, 2));
    } else if (args.length === 0) {
      const {manifest} = await verifyFrozen();
      console.log(JSON.stringify({status: 'verified-not-dispatched', requestSha256: manifest.requestBody.sha256,
        budgetMicroUSD: manifest.budgetMicroUSD, paidCalls: 0}));
    } else throw new Error('one-explicit-mode-required');
  } catch (e) {
    console.error(/^[a-z0-9-]{1,140}$/.test(e.message) ? e.message : 'local-check-failed');
    process.exitCode = 1;
  }
}
