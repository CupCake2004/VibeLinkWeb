// Offline-only reprocessing of one immutable receipt. No dispatch mode, key, retry or budget write.
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,open} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseTerminal,calculateModelSubset} from './terminal-verdict-contract.mjs';
import {validateAnalysis} from './probe-minimal-analysis.mjs';
import {parseTerminalV2,adaptVotesV2,VERSION} from './terminal-verdict-parser-v2.mjs';
import {sha} from './prepare-paired-details.mjs';
const ROOT=resolve('output/private-evaluation'),SELF=fileURLToPath(import.meta.url);
export const SOURCE=join(ROOT,'2026-11-12-postanalysis-terminal-ceiling-1');
export const RUN=join(ROOT,'2026-11-12-postanalysis-terminal-parser-2');
export const SOURCE_SHA='af4b7be857c14e53e4e615dff0c95176fecd8b9929938501176c70330e4a87ea';
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n'),info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
export function modelOnly(bindings,receipts){const votes=adaptVotesV2(bindings,receipts);return{votes,indicators:calculateModelSubset(votes),referencesRead:false,qualityFiltering:false};}
export async function readSource(){
 const sources=new Map(),load=async p=>{const b=await readFile(p);sources.set(p,info(p,b));return b;};
 const mb=await load(join(SOURCE,'manifest.json'));assert.equal(sha(mb),SOURCE_SHA);const m=JSON.parse(mb);
 for(const s of m.sources)assert.equal(sha(await load(s.path)),s.sha256,'original-source-changed');
 for(const f of m.artifacts)assert.equal(sha(await load(join(SOURCE,f.path))),f.sha256,'original-artifact-changed');
 const r=JSON.parse(await load(join(SOURCE,'result-01.json'))),attempt=JSON.parse(await load(join(SOURCE,'attempt.json'))),completion=JSON.parse(await load(join(SOURCE,'completion.json')));
 const reply=await load(join(SOURCE,'reply-01.txt')),analysis=await load(join(SOURCE,'analysis-01.txt')),originalBindings=JSON.parse(await load(join(SOURCE,'bindings.json'))),requestBytes=await load(join(SOURCE,'request-01.json'));
 const target=JSON.parse(await load(join(SOURCE,'targets.json')))[0],q=m.requests[0];assert.equal(target.key,'NEW-RO-02:t6');assert.equal(target.author,'P1');assert.deepEqual(q.B,target.B);assert.deepEqual(q.A,target.A);assert.deepEqual(q.visibleMessages,target.prefix.map(x=>x.id));
 const bindings=originalBindings.map(b=>({...b,AIds:q.A,BIds:q.B,eligibleIds:q.visibleMessages,sourceReceiptFile:join(SOURCE,'result-01.json')}));
 assert.equal(attempt.manifestSha256,SOURCE_SHA);assert.equal(r.manifestSha256,SOURCE_SHA);assert.equal(sha(requestBytes),m.requests[0].body.sha256);assert.equal(r.requestSha256,m.requests[0].body.sha256);assert.equal(attempt.capMicroUSD,m.budgetMicroUSD.requestedCumulativeCap);
 assert.equal(r.target,'NEW-RO-02:t6');assert.equal(r.participant,'P1');assert.equal(r.conversationId,'NEW-RO-02');assert.equal(r.request,'01');assert.equal(r.finishReason,'stop');assert(r.completeReply&&r.usableAnalysis);
 assert.equal(r.reply,JSON.parse(r.rawEnvelope).choices[0].message.content);assert.deepEqual(Buffer.from(r.reply),reply);assert.deepEqual(Buffer.from(r.analysis),analysis);assert.equal(sha(analysis),'1ba5e908fc517632621ba95bc3075249b3e31c31e46cbf9f82f83f691ab12acd');
 assert.equal(sha(reply),'ac5f7df447ae005a6aa7a8b577cfa0ea6d0284898bcfe67ad6e87e6f934bbbd9');assert.equal(sha(r.rawEnvelope),'c6e2f378f614ad622a47dbe42c4ca498cc1453d4fba9db66c4103de51ba87475');
 const v=validateAnalysis(r.reply);assert.equal(v.status,'valid');assert.equal(v.analysis,r.analysis);assert.equal(completion.mechanics.availableVotes,0);assert.deepEqual(completion.mechanics.invalidBlock,['begin-marker-not-on-own-line']);
 const automatic=JSON.parse(await load(join(SOURCE,'automatic-summary.json')));assert.equal(automatic.mechanics.availableVotes,0);
 // Freeze all source-run files, including the unchanged later semantic re-reading and reports.
 const scan=async dir=>{for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);assert(!e.isSymbolicLink(),'unexpected-source-symlink');if(e.isDirectory())await scan(p);else await load(p);}};await scan(SOURCE);
 // Read-only fingerprint of ledger attempts. These are never released, rewritten or incremented.
 const ledger=[];for(const e of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(e.isDirectory()){
  const p=join(ROOT,e.name,'attempt.json');try{const b=await load(p),x=JSON.parse(b);if(Number.isSafeInteger(x.capMicroUSD))ledger.push({...info(p,b),capMicroUSD:x.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 const old2304Path=join(ROOT,'2026-11-11-postanalysis-terminal-verdicts-1/result-01.json'),old2304=JSON.parse(await load(old2304Path));
 assert.equal(sha(Buffer.from(old2304.reply)),'33217e859dd00035c8798fa07d4e84e9237c612a44bac557b4c043fb17c74403');
 return{m,r,bindings,completion,automatic,sources,load,jsonValidation:v,ledger,old2304};
}
export async function derive(){
 const c=await readSource(),old=parseTerminal(c.r.analysis),parsed=parseTerminalV2(c.r.analysis);
 assert.equal(old.status,'invalid');assert.deepEqual(old.errors,['begin-marker-not-on-own-line']);
 const model=modelOnly(c.bindings,[c.r]); // No references/re-reading are arguments or inputs here.
 // References enter only the offline comparison AFTER explicit model extraction and calculation.
 const refs=JSON.parse(await c.load(join(SOURCE,'references.json'))),review=JSON.parse(await c.load(join(SOURCE,'semantic-review-ai.json')));
 assert.equal(review.sourceManifestSha256,SOURCE_SHA);assert.equal(review.sourceAnalysisSha256,sha(c.r.analysis));
 const refMap=new Map(refs.map(r=>[r.id,r]));assert.equal(refMap.size,6);
 const refVotes=model.votes.map(v=>({...v,terminalLabel:v.voteAvailable?refMap.get(v.id).label:null,provenance:{referenceId:v.id,labelOrigin:'Fixed reference in OFFLINE comparison only; never available to model-only adapter.'}}));
 const referenceIndicators=calculateModelSubset(refVotes).map(x=>({...x,referencesUsed:true,scope:'same-single-contribution-subset-offline-reference-only'}));
 const comparison=model.votes.map(v=>{const j=review.rows.find(x=>x.id===v.id),ref=refMap.get(v.id);assert(j);return{id:v.id,center:v.center,model:v.terminalLabel,reference:ref.label,
  available:v.voteAvailable,agreement:v.voteAvailable?v.terminalLabel===ref.label:null,
  existingReview:{manualLabel:j.manualLabel,manualTerminalVsProse:j.manualTerminalVsProse,explanationSupported:j.explanationSupported,evidenceRelevant:j.evidenceRelevant,evidenceSufficient:j.evidenceSufficient,
   manualQualityFullySupportedWithoutFormat:j.manualQualityFullySupportedWithoutFormat,unjustifiedObservation:j.unjustifiedObservation,note:j.note},
  reviewChanged:false,qualityUsedToSelectVote:false};});
 assert.equal(model.votes.length,6);assert.equal(model.votes.find(v=>v.center==='expression').terminalLabel,'support','do-not-remove-wrong-expression-vote');
 for(const x of comparison)if(x.available)assert.equal(x.model,x.existingReview.manualLabel,'new-parser-changed-original-label');
 const files={},put=(n,x)=>files[n]=pretty(x);
 put('parser-result-v2.json',parsed);put('parser-comparison.json',{sourceManifestSha256:SOURCE_SHA,jsonValid:c.jsonValidation.status==='valid',generationComplete:c.r.completeReply,
  old:{parserVersion:old.version,status:old.status,errors:old.errors,availableVotes:0,historicalResultPreserved:true},
  new:{parserVersion:VERSION,status:parsed.status,errors:parsed.errors,acceptanceReason:parsed.acceptanceReason,availableVotes:model.votes.filter(v=>v.voteAvailable).length},
  sourceAnalysisSha256:sha(c.r.analysis),sourceModified:false,labelModified:false,newInferenceCalls:0});
 put('model-votes-v2.json',model.votes);put('model-only-indicators-v2.json',model.indicators);put('offline-reference-indicators.json',referenceIndicators);put('offline-semantic-comparison.json',comparison);
 put('prose-extract.json',parsed.status==='valid'?{text:parsed.prose.text,start:parsed.prose.start,end:parsed.prose.end,sourceAnalysisSha256:sha(c.r.analysis),offsetUnit:parsed.offsetUnit,derivedExtractOnly:true,originalSectionParserUnchanged:true}:null);
 if(parsed.status==='valid')assert.equal(parsed.prose.text+parsed.block.text+parsed.trailingWhitespace,c.r.analysis,'source-partition-not-exact');
 const summary={version:'terminal-parser-v2-offline-reprocessing-1',parserVersion:VERSION,sourceManifestSha256:SOURCE_SHA,
  sourceRequest:{request:c.r.request,requestSha256:c.r.requestSha256,target:c.r.target,conversationId:c.r.conversationId,participant:c.r.participant,B:'m6',analysisSha256:sha(c.r.analysis),rawEnvelopeSha256:sha(c.r.rawEnvelope),replySha256:sha(c.r.reply)},
  mechanics:{jsonValid:true,generationComplete:true,oldParserStatus:old.status,oldVotes:0,newParserStatus:parsed.status,newVotes:model.votes.filter(v=>v.voteAvailable).length,plannedCells:6,additionalRelaxationsNeeded:false,textModified:false,labelsModified:false},
  quality:{comparisonScope:'Reuse existing AI re-reading unchanged; not new gold, re-adjudication or new model improvement.',
   labelAgreement:comparison.filter(x=>x.agreement===true).length,existingSupportedExplanations:review.manualDiagnosticCounts.supportedExplanations,
   existingSemanticallySupportedIgnoringFormat:review.manualDiagnosticCounts.semanticallySupportedWithSufficientEvidenceIgnoringFormatForDiagnosticOnly,
   existingUnjustifiedObservations:review.manualDiagnosticCounts.unjustifiedBehaviorObservations,explicitlyWrongExpressionVoteKept:true,semanticInterpretationsChanged:false},
  scope:'One contribution NEW-RO-02:t6 of P1, not full conversation, general participant competence or a validated product score.',
  budget:{newCalls:0,newReservationMicroUSD:0,budgetWrites:0,ledgerFingerprintSha256:sha(pretty(c.ledger)),conservativeRecordedCapMicroUSD:Math.max(...c.ledger.map(x=>x.capMicroUSD))},
  noAPI:true,noPromptChange:true,noModelChange:true,noSchemaChange:true,noCalculatorChange:true,noIntegration:true,noDeploy:true,productScoresEnabled:false};
 put('summary.json',summary);files['report.md']=Buffer.from(report(summary,parsed,model.indicators,referenceIndicators));
 for(const n of ['terminal-verdict-parser-v2.mjs','reprocess-terminal-parser-v2.mjs','test-terminal-parser-v2.mjs'])await c.load(fileURLToPath(new URL('./'+n,import.meta.url)));
 const provenance={version:'offline-derived-files-proof-1',sourceDirectory:SOURCE,sources:[...c.sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),outputs:Object.entries(files).map(([p,b])=>info(p,b)),
  parserChange:{oldVersion:old.version,newVersion:VERSION,onlyAdditionalAcceptedBoundary:'BEGIN preceded by a space or tab, with all other original block grammar unchanged.',ambiguityGuards:'Conventional straight/curly/guillemet quotes, unclosed quotes, Markdown blockquote/fence/backtick contexts. No keyword rules or model semantics.',
   limitation:'Plain unmarked illustrative text with exactly the terminal grammar is not distinguishable from a deliberate terminal block by syntax alone. Parser success establishes neither semantic consistency nor reference correctness.'},
  noOriginalFilesWritten:true,newPaidCalls:0,newReservation:0};
 put('provenance.json',provenance);return{files,summary,provenance,source:c,parsed,model,referenceIndicators,comparison};
}
export function report(s,p,groups,refs){
 const f=x=>x===null?'indisponibil':x.toFixed(6),lines=['# Reprocesare offline — parser terminal QA v2','',
  'Sursa este singurul răspuns 8192 deja salvat, NEW-RO-02:t6 / P1 / B=m6. Nu s-a executat inferență și nu s-a modificat textul, promptul, schema, modelul, relectura, calculatorul v2 sau bugetul.','',
  '## Recuperare mecanică','',
  '| Verificare | Istoric v1 | Reprocesare v2 |','|---|---|---|','| JSON minimal | valid | același JSON valid |',
  '| Parser terminal | respins: begin-marker-not-on-own-line | '+p.status+' |','| Voturi disponibile | 0/6 | '+s.mechanics.newVotes+'/6 |','',
  'Singura acceptare suplimentară este separatorul orizontal înainte de BEGIN; nu a fost inserat newline. Ambiguitatea de citare are verificări conservative separate; nu se aleg primul/ultimul bloc. Celelalte reguli de linii, chei, valori, END și whitespace final sunt neschimbate.','',
  p.status==='valid'?`Proză extrasă exact din analysis [${p.prose.start},${p.prose.end}); bloc [${p.block.start},${p.block.end}); BEGIN la ${p.block.beginStart}. Offseturi UTF-16, de la zero. Proza + blocul + whitespace-ul final reconstruiesc exact sursa.`:'Blocul rămâne indisponibil.','',
  'Originalele și raportul vechi cu zero voturi sunt păstrate. Intervalele istorice ale parserului de secțiuni nu au fost recalculate sau modificate.','',
  '## Indicatori QA numai pe această contribuție','',
  '| Centru | S/C/A/I model | Brut | Beta(1,1) | Wilson 95%, numărări reale | Referință offline |','|---|---|---:|---:|---|---|'];
 for(const g of groups){const n=g.counts,r=refs.find(x=>x.center===g.center),cs=n.support+'/'+n.counter+'/'+n.abstain+'/'+n.inconclusive;
  lines.push(`| ${g.center} | ${cs} | ${g.center==='expression'?'doar numărări':f(g.raw.percentage)} | ${g.center==='expression'?'nu se aplică':f(g.betaUniform.percentage)} | ${g.center==='expression'?'nu se aplică':g.wilson95.intervalPercent?.map(f).join(' – ')??'indisponibil'} | ${r.counts.support}/${r.counts.counter}/${r.counts.abstain}/${r.counts.inconclusive} |`);
 }
 lines.push('','La Exprimare, modelul numără o contribuție proprie, iar referința zero. Votul support greșit a fost păstrat: relectura nu filtrează statisticile. La Reflecție există o abținere validă, dar niciun support/counter; brutul, Beta și Wilson rămân indisponibile, nu zero.','',
  'Valorile 100% brute provin dintr-un singur support și zero counter, nu înseamnă competență 100%. Beta include priorul fix, Wilson are numitorul observat n=1 și este foarte larg. Niciun indicator nu aparține întregii conversații sau persoanei în general.','',
  '## Semantica păstrată, nu îmbunătățită de parser','',
  'Acord cu referința: '+s.quality.labelAgreement+'/6. Relectura AI existentă păstrează '+s.quality.existingSupportedExplanations+'/6 explicații susținute și '+s.quality.existingSemanticallySupportedIgnoringFormat+'/6 celule semantic susținute cu dovezi. Nu sunt șase rezultate corecte și nu este un nou câștig al modelului.','',
  'Persistă eroarea Exprimării: întrebarea de clarificare este confundată cu exprimarea curiozității proprii. Claritatea are o concluzie justificată, dar o explicație imprecisă (numește întrebarea „explicație”). Celelalte constatări și citarea rămân cele din relectura salvată, fără adjudecare sau reetichetare nouă.','',
  '## Proveniență și limite','',JSON.stringify(s.sourceRequest,null,2),'',
  'Parserul poate respinge citatele și contextele Markdown marcate; nu poate deduce intenția unui exemplu nemarcat care are aceeași gramatică. Acest lucru, consecvența proză–verdict și relevanța dovezilor rămân distincte de validarea mecanică.','',
  'Etapă încheiată exclusiv offline. Zero apeluri, costuri/rezerve noi sau scrieri în registru. Fără integrare, deploy, bare ori scoruri activate.','');return lines.join('\n');
}
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
export async function verifyOriginals(provenance){for(const x of provenance.sources)assert.equal(sha(await readFile(x.path)),x.sha256,'original-bytes-changed');}
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{assert.equal(process.argv.length,2,'offline-only-no-paid-mode');const c=await derive();await verifyOriginals(c.provenance);await mkdir(RUN);for(const[p,b]of Object.entries(c.files))await exclusive(join(RUN,p),b);await verifyOriginals(c.provenance);console.log(JSON.stringify({state:'offline-reprocessing-complete',directory:RUN,oldVotes:0,newVotes:c.summary.mechanics.newVotes,referenceAgreement:c.summary.quality.labelAgreement,newPaidCalls:0,newReservationMicroUSD:0}));}catch(e){console.error(/^[a-z0-9-]{1,140}$/u.test(e.message)?e.message:'offline-verification-failed');process.exitCode=1;}}
