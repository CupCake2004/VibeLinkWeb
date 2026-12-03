// Evaluation after the paid run only. No dispatch or reference access by the verifier.
import assert from 'node:assert/strict';
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN,RULE} from './probe-semantic-verifier.mjs';
import {RUN as BASE} from './probe-fresh-paired-eight.mjs';
import {DEST as MECHANICAL} from './audit-final-reflection.mjs';
import {CENTERS,validateVerification} from './semantic-verifier-contract.mjs';
import {NAMES,SEMANTIC} from './full-eight-presentation.mjs';
import {sha} from './prepare-paired-details.mjs';

const json=async p=>JSON.parse(await readFile(p,'utf8'));
const pretty=x=>JSON.stringify(x,null,2)+'\n';
const count=(rows,fn)=>rows.filter(fn).length;
const grounded=r=>r.conclusionAgreement&&r.correctGroundedConclusionAndExplanation&&r.evidenceRelevant&&r.evidenceSufficient;
const pos=r=>['support','counter'].includes(r.interpretedLabel);

function metrics(rows){
 const supported=rows.filter(x=>x.kind==='well-supported'),weak=rows.filter(x=>x.kind==='weak-correct'),bad=rows.filter(x=>x.kind==='false');
 const byGate=k=>({wellSupportedKept:count(supported,x=>x[k]),wellSupportedLost:count(supported,x=>!x[k]),falsePassed:count(bad,x=>x[k]),
  weakCorrectKept:count(weak,x=>x[k]),abstentionPublished:count(rows,x=>x.kind==='original-abstention'&&x[k]),
  inconclusivePublished:count(rows,x=>x.kind==='original-inconclusive'&&x[k])});
 return{measured:rows.length,wellSupportedBefore:supported.length,falseBefore:bad.length,weakCorrectBefore:weak.length,
  originalAbstentions:count(rows,x=>x.kind==='original-abstention'),originalInconclusive:count(rows,x=>x.kind==='original-inconclusive'),
  parserGaps:count(rows,x=>x.status==='parser-gap'),notAttempted:count(rows,x=>x.status==='not-attempted'),
  invalidOrIncomplete:count(rows,x=>['invalid','incomplete'].includes(x.status)),valid:count(rows,x=>x.status==='valid'),
  originalAbstentionAttributedAsBehavior:count(rows,x=>x.kind==='original-abstention'&&x.status==='valid'&&x.verifierState==='has_claims'),
  claimJudgments:Object.fromEntries(['supported','contradicted','insufficient'].map(j=>[j,rows.flatMap(r=>r.claims).filter(c=>c.judgment===j).length])),
  mechanical:byGate('mechanical'),verifier:byGate('accepted')};
}
export function score(inventory,pairs,scan,results){
 const pMap=new Map(pairs.map(p=>[p.id,p])),mMap=new Map(scan.decisions.map(d=>[d.target,d]));
 const rMap=new Map(results.map(r=>[r.target,r]));assert.equal(rMap.size,results.length);
 const rows=inventory.filter(i=>i.status!=='base-unmeasured').map(i=>{
  const p=pMap.get(i.id).base,r=rMap.get(i.target),v=r?.validation.cells[i.center];
  assert(!p.technicalUnavailable);
  const status=i.status==='parser-gap'?'parser-gap':!r?'not-attempted':!r.completeReply?'incomplete':!v?.valid?'invalid':'valid';
  const kind=pos(p)?p.unjustifiedObservation?'false':grounded(p)?'well-supported':'weak-correct':
   p.interpretedLabel==='abstain'?'original-abstention':'original-inconclusive';
  assert(['well-supported','weak-correct','false','original-abstention','original-inconclusive'].includes(kind));
  const mechanical=pos(p)&&mMap.get(i.target).centers[i.center].checks.role;
  return{...i,status,kind,referenceBoundary:p.referenceBoundary,mechanical,accepted:status==='valid'&&v.publish,
   original:mMap.get(i.target).centers[i.center].section?.text??null,verifierState:status==='valid'?v.state:null,reason:v?.value?.reason??null,claims:status==='valid'?v.value.claims:[],errors:v?.errors??[]};
 });
 const byCenterLanguage=Object.fromEntries(CENTERS.map(c=>[c,Object.fromEntries(['ro','en'].map(l=>[l,metrics(rows.filter(r=>r.center===c&&r.language===l))]))]));
 const total=metrics(rows);
 assert.equal(total.measured,92);assert.equal(total.wellSupportedBefore,29);assert.equal(total.falseBefore,20);
 assert.equal(total.mechanical.wellSupportedKept,7);assert.equal(total.mechanical.falsePassed,1);assert.equal(total.parserGaps,3);
 const allGroups=Object.values(byCenterLanguage).flatMap(Object.values);
 const advance=total.valid===89&&total.verifier.wellSupportedKept>7&&total.originalAbstentionAttributedAsBehavior===0&&
  total.verifier.inconclusivePublished===0&&allGroups.every(g=>g.verifier.wellSupportedKept>=g.mechanical.wellSupportedKept&&g.verifier.falsePassed<=g.mechanical.falsePassed);
 return{rows,total,byCenterLanguage,undisputed:metrics(rows.filter(r=>!r.referenceBoundary)),criterion:RULE,
  decision:total.valid!==89?'inconclusive-technical':advance?'passes-numeric-development-gate-pending-claim-audit':'does-not-advance',
  manualSemanticClaimAudit:'required before final decision; match all original clauses, assess reasons, meaning, and exact evidence relevance; no reference edits',
  productAccepted:false,automaticNextRun:false};
}
export async function collect(){
 const mBytes=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mBytes),manifestSha256=sha(mBytes);
 for(const f of [...m.artifacts.map(a=>({...a,path:join(RUN,a.path)})),...m.sources]){
  const b=await readFile(f.path);assert.equal(sha(b),f.sha256);
 }
 const attempt=await json(join(RUN,'attempt.json')),done=await json(join(RUN,'completion.json'));
 assert.equal(attempt.manifestSha256,manifestSha256);assert.equal(attempt.capMicroUSD,m.budgetMicroUSD.requestedCumulativeCap);
 const inventory=await json(join(RUN,'inventory.json')),inputs=await json(join(RUN,'inputs.json')),names=await readdir(RUN),results=[];
 for(const q of m.requests){
  const p='result-'+q.id+'.json';if(!names.includes(p))continue;
  const r=await json(join(RUN,p)),a=await json(join(RUN,'attempt-'+q.id+'.json'));
  for(const x of [r,a]){assert.equal(x.manifestSha256,manifestSha256);assert.equal(x.requestSha256,q.body.sha256);assert.equal(x.target,q.target);assert(x.noRetry);}
  assert.equal(r.id,q.id);assert.equal(a.request,q.id);assert.deepEqual(r.centers,q.centers);assert.equal(r.author,q.author);
  if(r.completeReply){
   assert.equal(JSON.parse(r.rawEnvelope).choices[0].message.content,r.reply);
   assert.deepEqual(validateVerification(r.reply,inputs[q.id]),r.validation);
  }
  results.push(r);
 }
 assert.equal(results.length,done.attempted);assert.equal(names.filter(n=>/^attempt-\d+\.json$/u.test(n)).length,results.length);
 // Evaluation-only reference and baseline reviews are loaded after frozen results and validation.
 const baselineManifest=await json(join(BASE,'manifest.json')),rb=await readFile(join(BASE,'references.json'));
 assert.equal(sha(rb),baselineManifest.artifacts.find(a=>a.path==='references.json').sha256);
 const comparison=await readFile(join(BASE,'offline-review-v1','comparison.json'));
 const mechanical=await json(join(MECHANICAL,'filter-evaluation.json'));
 assert.equal(sha(comparison),mechanical.sources.reviewSha256);assert.equal(sha(rb),mechanical.sources.referencesSha256);
 const scan=await json(join(MECHANICAL,'technical-decisions.json')),pairs=JSON.parse(comparison);
 return{...score(inventory,pairs,scan,results),scan,transport:done,manifestSha256};
}
const header='| Centru / limbă | Susținute înainte | Mecanice păstrate / pierdute | Verificator păstrate / pierdute | False trecute M/V | Verdict corect slab păstrat M/V | Abțineri promovate |';
export function report(s){
 const lines=['# Verificator semantic: evaluare offline', '', 'Decizie numerică: '+s.decision+'. Relectura completitudinii afirmațiilor și relevanței motivelor rămâne distinctă.', '',
  'Cele 3 goluri de parser nu sunt completate manual. Cele 4 celule nemăsurate anterior nu intră în numitor; secțiunile netrimise/indisponibile nu devin abțineri.',
  '',header,'|---|---:|---:|---:|---:|---:|---:|'];
 const row=(name,g)=>'| '+name+' | '+[g.wellSupportedBefore,g.mechanical.wellSupportedKept+' / '+g.mechanical.wellSupportedLost,g.verifier.wellSupportedKept+' / '+g.verifier.wellSupportedLost,
  g.mechanical.falsePassed+' / '+g.verifier.falsePassed,g.mechanical.weakCorrectKept+' / '+g.verifier.weakCorrectKept,g.verifier.abstentionPublished].join(' | ')+' |';
 for(const c of CENTERS)for(const l of ['ro','en'])lines.push(row(NAMES[c]+' / '+l.toUpperCase(),s.byCenterLanguage[c][l]));
 lines.push(row('Total',s.total),'','Abțineri originale interpretate drept comportament chiar dacă blocate: '+s.total.originalAbstentionAttributedAsBehavior+'.',
  'Rezultate valide: '+s.total.valid+'/89. Invalide/incomplete: '+s.total.invalidOrIncomplete+'; netrimise după oprire: '+s.total.notAttempted+'.',
  'Sensibilitate fără referințele disputate: susținute păstrate '+s.undisputed.verifier.wellSupportedKept+'; false trecute '+s.undisputed.verifier.falsePassed+'.',
  'Vezi per-cell.json pentru toate deciziile, explicațiile și locatorii. Comparație de dezvoltare pe aceleași scene, nu validare independentă.','');
 return lines.join('\n');
}
const safe=s=>s.replace(/[&<>]/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])).replace(/[\\`*_\[\]#|~]/gu,'\\$&');
export function participant(s){
 const conversation='FRESH-RO-02',author='P1';
 const rows=s.rows.filter(r=>r.target.startsWith(conversation+':')&&r.author===author),st=s.scan.structural.find(x=>x.conversationId===conversation&&x.participant===author);
 const out=['# Reflecție QA — '+conversation+' / '+author,'',
  'Exemplu fixat înainte de răspunsuri, nu rezultat de produs. Se afișează doar secțiunile originale admise de verificator; textele sale nu adaugă observații. Nicio confirmare din partea participantului.','',
  '## Din conversația ta',''];
 for(const c of SEMANTIC){
  out.push('### '+NAMES[c],'');
  const chosen=rows.filter(r=>r.center===c&&r.accepted);
  if(!chosen.length)out.push(CENTERS.includes(c)?'Nu avem o observație verificată de afișat.':'Nu face parte din proba de verificare semantică.','');
  for(const r of chosen)out.push('**'+r.target.split(':').at(-1)+'**','',safe(r.original.trim()),'');
 }
 const {reciprocity:r,rhythm:y}=st.observations;
 out.push('### Reciprocitate','',r.self.turns+' din '+(r.self.turns+r.partner.turns)+' ture ale tale; numărătoare, nu scor de echilibru.','',
  '### Ritm','',y.selfReplyTiming.medianMs===null?'Intervalele lipsesc.':'Mediana intervalelor tale de răspuns: '+(y.selfReplyTiming.medianMs/1000).toLocaleString('ro-RO')+' s ('+y.selfReplyTiming.samples+' intervale).','',
  'Timpi de trimitere sintetici în QA, nu de citire.','', '## Sugestii generale (nu concluzii despre tine)','',
  'Când o condiție contează, poți spune explicit cum ai ținut cont de ea. Dacă vrei să îți arăți poziția, distinge ce ai aflat de ce preferi sau propui.','');
 return out.join('\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.deepEqual(process.argv.slice(2),['--save']);
 const s=await collect(),dir=join(RUN,'offline-review-v1');await mkdir(dir);
 const {scan,rows,...summary}=s;
 for(const [name,b]of Object.entries({'summary.json':pretty(summary),'per-cell.json':pretty(rows),'report.md':report(s),'participant-example.md':participant(s)}))
  await writeFile(join(dir,name),b,{flag:'wx'});
 console.log(JSON.stringify({decision:s.decision,output:dir,paidCalls:0}));
}
