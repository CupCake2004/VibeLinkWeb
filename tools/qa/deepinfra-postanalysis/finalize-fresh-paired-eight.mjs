// Offline only: verify the frozen batch, bind rubric review to verbatim spans, derive a report.
import assert from 'node:assert/strict';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN,participantViews,transportSummary} from './probe-fresh-paired-eight.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {splitSixV2} from './full-eight-parser-v2.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {assessMinimal} from './probe-minimal-analysis.mjs';
import {sha} from './prepare-paired-details.mjs';
import {compareFresh,ARMS} from './fresh-paired-comparison.mjs';
import {annotated,manualStarts} from './fresh-paired-review-notes.mjs';

const SELF=fileURLToPath(import.meta.url);
export const MANIFEST_SHA='18f3b6cf3d029ba66901e8b267e01c4c5a440145972ca0ae4db8605598791674';
export const DERIVED=join(RUN,'offline-review-v1');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const j=n=>json(join(RUN,n));
const pretty=x=>JSON.stringify(x,null,2)+'\n';
const label={S:'support',C:'counter',A:'abstain',I:null};
const reviewOrigin='Same-assistant AI rubric review; prompts, paired outputs and frozen AI references visible. Not blind, independent human or product validation.';
function spansFor(analysis,prefix,manual={}){
 const parsed=splitSixV2(analysis,prefix),heads=[];
 for(const c of SEMANTIC){
  const r=parsed.sections[c],anchor=manual[c];
  if(anchor){
   assert.notEqual(r.status,'available');const start=analysis.indexOf(anchor);assert(start>=0&&analysis.indexOf(anchor,start+1)<0);
   heads.push({center:c,status:r.status,method:'manual-raw-span',start,parserSpan:null});
  }else{
   assert.equal(r.status,'available','unreviewed-automatic-gap-'+c);
   const {start,end}=r.fragments[0];heads.push({center:c,status:r.status,method:'parser-v2',start,parserSpan:{start,end}});
  }
 }
 heads.sort((a,b)=>a.start-b.start);assert.deepEqual(heads.map(x=>x.center),SEMANTIC);assert.equal(heads[0].start,0);
 return heads.map((h,i)=>{const end=heads[i+1]?.start??analysis.length;
  return{...h,end,text:analysis.slice(h.start,end),adjustedEndForManualNextHeading:h.parserSpan!==null&&h.parserSpan.end!==end};});
}
function flags(code){
 assert.match(code,/^[SCAscaIi][+*~!^]*$/u);
 const verdict=label[code[0].toUpperCase()],exp=/^[SCA]/u.test(code),quote=code.includes('+'),suff=(exp&&!code.includes('~'))||code.includes('^');
 return{interpretedLabel:verdict,concreteCorrectExplanation:exp,evidenceRelevant:exp||quote||suff,evidenceSufficient:suff,
  explanationFullyInRequestedLanguage:!code.includes('*'),verifiedRelevantBQuoteInAnalysis:quote,realLackForAbstention:verdict==='abstain'&&exp,contradiction:code.includes('!')};
}
function reviewUnavailable(q,ref,r){
 return {arm:q.arm,id:ref.id,request:q.id,presentationStatus:r?'technical-unavailable':'not-attempted',reviewLocator:null,analysisAsWritten:null,
  technicalUnavailable:true,interpretedLabel:null,concreteCorrectExplanation:false,evidenceRelevant:false,evidenceSufficient:false,
  explanationFullyInRequestedLanguage:false,verifiedRelevantBQuoteInAnalysis:false,realLackForAbstention:false,contradiction:false,
  note:r?'Fără antete sau corp după expirare; semantica nu este măsurată.':'Cererea nu a fost trimisă după oprirea tehnică; semantica nu este măsurată.'};
}
export async function finalizeFresh(){
 const mb=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mb);assert.equal(sha(mb),MANIFEST_SHA);
 for(const f of [...m.sourceArtifacts,...m.artifacts.map(f=>({...f,path:join(RUN,f.path)}))]){
  const b=await readFile(f.path);assert.equal(b.length,f.bytes);assert.equal(sha(b),f.sha256,'frozen-artifact-changed');
 }
 const names=await readdir(RUN),attempt=await j('attempt.json'),done=await j('completion.json');
 assert.equal(attempt.manifestSha256,MANIFEST_SHA);assert.equal(attempt.capMicroUSD,m.budgetMicroUSD.requestedCumulativeCap);
 assert.equal(attempt.reservationMicroUSD,m.budgetMicroUSD.requestedReservation);assert.equal(attempt.priorReservedMicroUSD,m.budgetMicroUSD.priorReserved);
 assert.equal(done.stopped,'headers-timeout');assert.equal(done.attemptedRequests,93);assert.equal(done.noNextRun,true);
 assert.equal(names.filter(n=>/^result-\d+\.json$/u.test(n)).length,93);assert.equal(names.filter(n=>/^attempt-\d+\.json$/u.test(n)).length,93);
 const [references,targets,conversations,structural]=await Promise.all(['references','targets','conversations','structural'].map(n=>j(n+'.json')));
 const annotations=new Map(annotated.map(([id,codes,notes={}])=>[id,{codes:codes.split(' '),notes}]));
 assert.equal(annotated.length,92);assert.equal(annotations.size,92);
 const results=[],rows=[],proofs=[],parserGaps=[];
 for(const q of m.requests){
  const t=targets.find(t=>t.key===q.target),refs=references.filter(r=>r.targetKey===q.target);
  assert.deepEqual(refs.map(r=>r.center),SEMANTIC);
  let r=null;
  if(names.includes('attempt-'+q.id+'.json')){
   const a=await j('attempt-'+q.id+'.json');r=await j('result-'+q.id+'.json');results.push(r);
   for(const [k,value]of Object.entries({request:q.id,arm:q.arm,target:q.target,requestSha256:q.body.sha256,manifestSha256:MANIFEST_SHA,noRetry:true})){
    assert.equal(a[k],value);assert.equal(r[k],value);
   }
   assert.equal(r.pair,q.pair);assert.equal(r.withinPair,q.withinPair);assert.equal(r.participant,q.author);assert.equal(r.conversationId,q.conversationId);assert.equal(r.inputLanguage,q.inputLanguage);
   const reproduction=assessMinimal({...r.transport,raw:r.rawEnvelope},q,m.model,'offline-no-credential-not-present-in-receipt-767b7');
   for(const [k,v]of Object.entries(reproduction))assert.deepEqual(r[k],v);
   assert.deepEqual(r.citationAudit,auditLiteralCitations(r.analysis,t.prefix));
  }
  if(!r?.usableAnalysis){
   assert(!annotations.has(q.id));if(r){assert.equal(q.id,'93');assert.equal(r.transport.stage,'awaiting-headers');assert.equal(r.transport.headersMs,undefined);assert.equal(r.transport.timing.headersMs,null);assert.equal(r.transport.receivedBytes,0);}
   rows.push(...refs.map(ref=>reviewUnavailable(q,ref,r)));continue;
  }
  assert.equal((await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8')),r.reply);
  assert.equal((await readFile(join(RUN,'analysis-'+q.id+'.txt'),'utf8')),r.analysis);
  const a=annotations.get(q.id);assert.equal(a.codes.length,6);
  const spans=spansFor(r.analysis,t.prefix,manualStarts[q.id]);assert.equal(spans.map(s=>s.text).join(''),r.analysis);
  const analysisSha256=sha(Buffer.from(r.analysis)),replySha256=sha(Buffer.from(r.reply));
  proofs.push({request:q.id,arm:q.arm,target:q.target,analysisSha256,replySha256,requestSha256:q.body.sha256});
  const inB=r.citationAudit.occurrences.filter(o=>o.exact&&o.sourceMessages.some(s=>q.B.includes(s.id)));
  for(const [i,ref]of refs.entries()){
   const s=spans[i],f=flags(a.codes[i]);assert.equal(s.center,ref.center);
   assert(!f.verifiedRelevantBQuoteInAnalysis||inB.length>0,'quote-credit-without-exact-B-match-'+q.id+'-'+ref.center);
   if(s.method==='manual-raw-span')parserGaps.push({id:ref.id,arm:q.arm,request:q.id,start:s.start,end:s.end,status:s.status,analysisSha256});
   rows.push({id:ref.id,arm:q.arm,request:q.id,technicalUnavailable:false,presentationStatus:s.status,
    reviewLocator:{method:s.method,analysisSha256,replySha256,spans:[{start:s.start,end:s.end}],parserSpan:s.parserSpan,
     adjustedEndForManualNextHeading:s.adjustedEndForManualNextHeading,offsetUnit:'UTF-16-code-units'},
    analysisAsWritten:s.text,exactQuoteOccurrencesInSection:r.citationAudit.occurrences.filter(o=>o.exact&&o.analysisStartUTF16>=s.start&&o.analysisStartUTF16<s.end).length,
    exactBQuoteOccurrencesInAnalysis:inB.length,...f,note:a.notes[ref.center]??(f.concreteCorrectExplanation?
     (f.interpretedLabel===ref.label?'Explicație compatibilă cu criteriul și cu textul eligibil. Referință: '+ref.rationale:'Interpretare plauzibilă pe text, distinctă de referința primară.'):
     f.interpretedLabel===null?'Concluzie neconcludentă sau altă axă; nu este convertită în abținere.':'Afirmația ori justificarea nu este suficient susținută de textul eligibil pentru acest criteriu.'),
    reviewProvenance:reviewOrigin});
  }
 }
 assert.equal(proofs.length,92);assert.equal(rows.length,576);assert.equal(parserGaps.length,7);
 const c=compareFresh(references,rows),views=participantViews({manifest:m,conversations,targets,structural},results,true);
 assert.deepEqual(views,await j('participant-presentations.json'));
 for(const arm of ARMS){
  const requests=m.requests.filter(q=>q.arm===arm),armResults=results.filter(r=>r.arm===arm);
  assert.deepEqual(transportSummary(requests,armResults),done.arms[arm].transport);
  assert.equal(c.aggregate[arm].automaticSections,done.arms[arm].delimitedSemanticSections);
 }
 assert.equal(c.technical.reviewablePairs,276);assert.equal(c.decision.outcome,'inconclusive-technical');
 const resources={...done,knownCostUSD:results.reduce((n,r)=>n+(r.providerEstimatedCostUSD??0),0),unknownCostRequests:results.filter(r=>r.providerEstimatedCostUSD===null).map(r=>r.request),
  actualInvoicedCostUSD:null,reservationRetainedUSD:m.budgetMicroUSD.requestedReservation/1e6};
 const descriptive=(ps,arm)=>{
  const rr=ps.map(p=>p[arm]),n=fn=>rr.filter(fn).length;
  return{planned:rr.length,reviewed:n(r=>!r.technicalUnavailable),verdict:n(r=>r.conclusionAgreement),explainedVerdict:n(r=>r.correctGroundedConclusionAndExplanation),
   integral:n(r=>r.fullySupported),falseObservations:n(r=>r.unjustifiedObservation),unsubstantiated:n(r=>r.unsubstantiatedPresentObservation)};
 };
 const diagnostic={byLanguage:Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(ARMS.map(a=>[a,descriptive(c.pairs.filter(p=>p.language===l),a)]))])),
  undisputed:Object.fromEntries(ARMS.map(a=>[a,descriptive(c.pairs.filter(p=>!p.referenceBoundary),a)])),
  boundaryVerdictSensitivity:Object.fromEntries(ARMS.map(a=>[a,{planned:c.disputed.length,primary:c.disputed.filter(p=>p[a]===p.reference).length,alternative:c.disputed.filter(p=>p[a]===p.alternative).length}]))};
 const b={...c,pairs:undefined,version:'fresh-paired-offline-review-v1',manifestSha256:MANIFEST_SHA,reviewProvenance:reviewOrigin,
  resources,diagnostic,parserGaps,verifiedReplies:proofs.length,technicalUnavailableByArm:Object.fromEntries(ARMS.map(a=>[a,rows.filter(r=>r.arm===a&&r.technicalUnavailable).map(r=>r.id)])),
  historicalDecision:m.historicalDecision,automaticReconfiguration:false};
 return{summary:b,pairs:c.pairs,rows,proofs,views};
}

const show=(x,k)=>x.base[k]+'→'+x.candidate[k];
const METRICS=['reviewable','automaticSections','conclusionAgreement','concreteCorrectExplanation','correctGroundedConclusionAndExplanation',
 'evidenceRelevantAndSufficient','exactRelevantBQuoteCells','fullySupported','positiveSupportOmitted','counterOmitted','unjustifiedObservations','unsubstantiatedPresentObservations'];
export function report({summary:s,pairs}){
 const out=['# Bază vs. candidat — relectură offline pe lotul fictiv nou','',
  '**Decizie conform protocolului: neconcludent tehnic.** Nu schimbăm configurația și nu relansăm. Baza rămâne provizoriu; aceasta nu este o victorie declarată.',
  '',s.reviewProvenance,'',
  '92 răspunsuri complete/96 planificate; 93 încercări. Cererea 93, baza, FRESH-EN-04:t4, a expirat înaintea antetelor; 94–96 nu au fost trimise. 276/288 perechi recitite (RO 144/144, EN 132/144); 12 celule nemăsurate pe braț, niciodată abțineri. Toate rezultatele rămân în numitorul planificat.',
  '', 'Din perechile observate, avantajul integral din lotul anterior nu s-a repetat. Creșterea citării este măsurabilă, dar însoțită de mai puține verdicte în acord și mai multe observații false/nesusținute. Diferența este mixtă între limbi: RO integral '+show(s.diagnostic.byLanguage.ro,'integral')+', EN '+show(s.diagnostic.byLanguage.en,'integral')+'.',
  'Fără dispute, pe '+s.diagnostic.undisputed.base.reviewed+'/'+s.diagnostic.undisputed.base.planned+' perechi, integral '+show(s.diagnostic.undisputed,'integral')+', observații false '+show(s.diagnostic.undisputed,'falseObservations')+'. Niciun braț nu trece nici diagnosticul descriptiv al porților; regula tehnică prevalează.',
  '', '## Pe centru și limbă','',
  'Bază→candidat. Fiecare rând planifică 24 perechi; recitite 24 RO și 22 EN. „În acord + explicat” este conjuncția, nu doar verdictul. Citatul relevant este credit pe celulă, nu număr de citate brute.',
  '', '| Centru / limbă | Recitite | Parser auto | Verdict | Explicație | În acord + explicat | Dovadă suficientă | Citat B exact/relevant | Integral | Support ratat | Counter ratat | Fals S/C | Observ. nesusținute |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
 for(const l of ['ro','en'])for(const center of SEMANTIC){const x=s.grouped[l][center];out.push('| '+NAMES[center]+' / '+l.toUpperCase()+' | '+METRICS.map(k=>show(x,k)).join(' | ')+' |');}
 out.push('| Total / 288 | '+METRICS.map(k=>show(s.aggregate,k)).join(' | ')+' |','','## Corectări / regresii pe aceleași celule','',
  'Doar perechile recitite contribuie la diferențele semantice. Pentru omisiuni și observații nejustificate, corectare = dispariția erorii.',
  '', '| Centru / limbă | Verdict | Explicație | Dovadă | Citat | Integral | Omisiuni | False | Nesusținute |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
 for(const [l,groups]of Object.entries(s.grouped))for(const [center,v]of Object.entries(groups))out.push('| '+NAMES[center]+' / '+l.toUpperCase()+' | '+
  ['verdict','explanation','evidence','quote','full','omitted','unjustified','unsubstantiated'].map(k=>v.changes[k].corrections+'/'+v.changes[k].regressions).join(' | ')+' |');
 out.push('','Câștiguri strict de documentare: '+s.aggregate.documentaryGains+'. Comportamente prezente devenite susținute prin interpretare: '+s.aggregate.newlyGroundedPresent+'.',
  '', '## Exemple pereche','');
 const examples=[
  ['FRESH-RO-02:t1:listening','Candidat: leagă Ascultarea de corectarea presupunerii despre oprirea la flux; baza nu spune concret ce corectează.'],
  ['FRESH-RO-02:t1:repair','Regresie: baza recunoaște corectarea neînțelegerii, candidatul o exclude tocmai pentru că oferă informații corective.'],
  ['FRESH-RO-02:t3:clarity','Regresie: întrebarea este inteligibilă, dar candidatul confundă ambiguitatea vizată cu neclaritatea întrebării.'],
  ['FRESH-RO-04:t0:expression','Regresie: candidatul transformă faptul că poza nu are etichete într-o idee proprie; baza separă faptul de poziție.'],
  ['FRESH-RO-04:t4:expression','Documentare: ambele recunosc preferința; candidatul o citează exact.'],
  ['FRESH-EN-03:t2:repair','Eroare comună: „balance due” răspunde întrebării despre linie, dar ambele omit Clarificarea.'],
  ['FRESH-EN-04:t3:repair','Eroare comună: „The group shot” dezambiguizează fotografia, dar ambele omit răspunsul care clarifică.']
 ];
 for(const [id,comment]of examples){const p=pairs.find(p=>p.id===id);out.push('### '+id,'',comment,'','**Bază · '+p.base.request+'**','',p.base.analysisAsWritten,'','**Candidat · '+p.candidate.request+'**','',p.candidate.analysisAsWritten,'');}
 out.push('## Dispute, disponibilitate, timp și cost','',
  'Cele 8 referințe disputate sunt neschimbate. Acordul pe aceste celule este '+show(s.diagnostic.boundaryVerdictSensitivity,'primary')+' după referința primară și '+show(s.diagnostic.boundaryVerdictSensitivity,'alternative')+' după alternativa fixată. Nu se rescriu scorurile primare. Secțiunile manuale nu cresc acoperirea automată: baza 269/288 automate + 7 manuale; candidatul 276/288 automate. Formulările lipsă se păstrează fără etichetă.',
  'Citate detectate mecanic: bază '+s.resources.arms.base.transport.rawExactQuotedOccurrences+'/'+s.resources.arms.base.transport.rawQuotedOccurrences+
   ', candidat '+s.resources.arms.candidate.transport.rawExactQuotedOccurrences+'/'+s.resources.arms.candidate.transport.rawQuotedOccurrences+' exacte în prefix; repetările pot apărea aici, nu multiplică meritul semantic.',
  '', 'Durată cap-coadă: '+(s.resources.elapsedMs/60000).toFixed(2)+' min. Cost estimat cunoscut: '+s.resources.knownCostUSD.toFixed(8)+' USD; costul cererii 93 și totalul facturat sunt necunoscute. Rezervarea '+s.resources.reservationRetainedUSD.toFixed(6)+' USD rămâne în registru.',
  '', 'Reciprocitatea și Ritmul rămân observații locale pe timestampuri sintetice. Prezentările originale pe participant sunt intacte; fișele revizuite de aici atașează semantica fără apel de sinteză, filtrare sau scor.','');
 return out.join('\n');
}
function participantReport({summary:s,pairs,views}){
 const out=['# Relectură pe conversație și participant — cele opt centre','',
  s.reviewProvenance,'Fragmentele sunt reproduse din analiza brută; etichetele sunt ale relecturii, nu coduri produse de model. Lipsurile tehnice nu sunt abțineri.',''];
 for(const p of views.base.participants){
  out.push('## '+p.conversationId+' / '+p.participant,'');
  for(const center of SEMANTIC){
   out.push('### '+NAMES[center],'');
   for(const pair of pairs.filter(r=>r.conversationId===p.conversationId&&r.participant===p.participant&&r.center===center)){
    out.push('**'+pair.target+'** — referință: '+pair.base.reference+(pair.referenceBoundary?' (disputată)':''),'');
    for(const arm of ARMS){const r=pair[arm];out.push('- '+arm+' / '+r.request+': '+(r.technicalUnavailable?'nemăsurat':(r.interpretedLabel??'neconcludent')+'; explicație '+(r.concreteCorrectExplanation?'susținută':'nesusținută')+'; integral '+(r.fullySupported?'da':'nu')+'; '+r.reviewLocator.method), '',r.analysisAsWritten??'','  '+r.note,'');}
   }
  }
  for(const center of ['reciprocity','rhythm'])out.push('### '+NAMES[center],'','Numitori: '+JSON.stringify(p.centers[center].denominator)+'. Timestampuri sintetice; fără scor ori interpretare despre citire/disponibilitate.','','```json',JSON.stringify(p.centers[center].observations,null,2),'```','');
 }
 out.push('Decizie: '+s.decision.outcome+'.');
 return out.join('\n');
}
if(process.argv[1]&&resolve(process.argv[1])===SELF){
 const args=process.argv.slice(2);assert(args.length===0||(args.length===1&&args[0]==='--save'),'offline-mode-only');
 const f=await finalizeFresh();
 if(args.length){
  await mkdir(DERIVED);
  for(const [name,value]of Object.entries({'summary.json':pretty(f.summary),'comparison.json':pretty(f.pairs),'review.json':pretty(f.rows),'proofs.json':pretty(f.proofs),
   'report.md':report(f),'participants-reviewed.md':participantReport(f)}))await writeFile(join(DERIVED,name),value,{flag:'wx'});
 }
 console.log(JSON.stringify({state:'offline-relectura',plannedPairs:288,reviewablePairs:f.summary.technical.reviewablePairs,
  decision:f.summary.decision.outcome,paidCalls:0,output:args.length?DERIVED:null}));
}
