// Completes the already approved offline review. No inference or network API,
// no credential access, no alteration of frozen source/evaluation artifacts.
import assert from 'node:assert/strict';
import {readFile,open,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {frozen,verifyReceipt,RUN,pretty} from './probe-qwen-contribution-base.mjs';
import {sections,reviewBlank,evaluate} from './qwen-contribution-report.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {GRADES,ANCHORS,NOTES,SPLITS,FLAGS,CONFLICTING,SEQUENCES} from './qwen-contribution-annotations-ai.mjs';
import {sha} from './prepare-paired-details.mjs';
const EXPECTED='daa3cbf892eb593512da2d44963847a0db7d9a4796137d9012e2de6e800118ae';
const SCALE={S:['behavior','support',true,true,true],C:['behavior','counter',true,true,true],A:['absence','abstain',true,true,true],s:['behavior','support',true,false,false],c:['behavior','counter',true,false,false],a:['absence','abstain',true,false,false],F:['behavior','support',false,false,false],N:['behavior','counter',false,false,false],O:['absence','abstain',false,false,false],G:['generality','support',true,false,false],X:['generality','abstain',false,false,false]};
const sufficient=cl=>cl.correct&&cl.explanationCorrect&&cl.evidenceRelevant&&cl.evidenceSufficient&&cl.actorAndSourceCorrect&&!cl.futureKnowledge&&!cl.contradiction;
function at(text,anchor){if(anchor===0)return 0;const n=text.indexOf(anchor);assert(n>=0,'missing-editorial-anchor:'+anchor);assert.equal(text.indexOf(anchor,n+1),-1,'nonunique-editorial-anchor:'+anchor);return n;}
export async function load(){
 const c=await frozen();assert.equal(c.manifestSha,EXPECTED);const results=[];
 for(const q of c.manifest.requests){const r=JSON.parse(await readFile(join(RUN,'result-'+q.id+'.json'),'utf8'));verifyReceipt(c,q,r);assert.equal(await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8'),r.reply);assert.equal(await readFile(join(RUN,'analysis-'+q.id+'.txt'),'utf8'),r.analysis);results.push(r);}
 assert.equal(results.length,42);return {...c,results};
}
export function editorialCells(c){
 const cells=[];
 for(const q of c.manifest.requests){const r=c.results.find(r=>r.request===q.id),t=c.targets.find(t=>t.key===q.target),anchors=ANCHORS[q.conversationId][q.ordinal],codes=GRADES[q.conversationId][q.ordinal];
  assert.equal(anchors.length,6);assert.equal(codes.length,6);const starts=anchors.map(a=>at(r.analysis,a));assert.equal(starts[0],0);assert(starts.every((s,i)=>!i||s>starts[i-1]));
  const group=SEMANTIC.map((center,i)=>{const key=t.key+':'+center,start=starts[i],end=starts[i+1]??r.analysis.length,text=r.analysis.slice(start,end),specs=SPLITS[key]??[{at:0,code:codes[i],note:NOTES[key],...FLAGS[key]}];
   const ss=specs.map(s=>at(text,s.at));assert.equal(ss[0],0);assert(ss.every((n,i)=>!i||n>ss[i-1]));
   const claims=specs.map((s,j)=>{const d=SCALE[s.code];assert(d);return {code:s.code,kind:d[0],polarity:d[1],correct:d[2],explanationCorrect:d[3],evidenceSufficient:s.evidenceSufficient??d[4],evidenceRelevant:d[2],actorAndSourceCorrect:!(s.wrongSource||s.wrongOwner),futureKnowledge:false,contradiction:s.contradiction===true,
    start:start+ss[j],end:start+(ss[j+1]??text.length),note:s.note??NOTES[key]??(d[2]?'Constatarea concretă și atribuirea sunt susținute de contribuția B și prefixul eligibil; citarea se măsoară separat.':'Comportamentul atribuit nu este demonstrat în contribuția B conform rubricii fixate.')};});
   const ref=c.references.find(ref=>ref.id===key);assert(ref);const modelPolarity=CONFLICTING.includes(key)?'conflicting-support-and-abstain':SCALE[codes[i]][1];
   return {id:key,conversationId:q.conversationId,cohort:q.cohort,language:q.inputLanguage,participant:q.author,target:q.target,center,start,end,text,analysisSha256:sha(r.analysis),code:codes[i],modelPolarity,
    referenceLabel:ref.label,referenceDisputed:ref.referenceBoundary===true,verdictAgrees:modelPolarity===ref.label,mainExplanationCorrect:SCALE[codes[i]][3]&&!CONFLICTING.includes(key),
    claims,automaticStatus:r.parsed.sections[center].status,manualOnly:r.parsed.sections[center].status!=='available',note:NOTES[key]??null,citationAudit:auditLiteralCitations(text,t.prefix),
    scope:'Editorial AI inspection only; never fed back into parser-v2, prediction, runtime availability or the advancement decision.'};
  });
  assert.equal(group.map(g=>g.text).join(''),r.analysis,'editorial-span-partition-changed-source');cells.push(...group);
 }assert.equal(cells.length,252);return cells;
}
export function build(c){
 const rows=sections(c,c.results),manual=editorialCells(c),review=reviewBlank(c,rows);review.completed=true;
 review.provenance='Same-assistant AI relecture, all42 raw responses and all211 automatically available Qwen sections read with fixed references visible; baseline review copied unchanged. Editorial inspection of252 source spans is separate, NOT automatic recovery. No human agreement, relabeling, API call or output repair.';
 review.referenceIssueDependency={depends:false,note:'Neavansarea tehnică există independent de cele7 dispute și de Ascultare t8 RO:211/252 secțiuni automate. Există și omisiuni/erori necontestate, inclusiv autorepararea ecoului și atribuirea poziției lui Arun. Referințele nu au fost modificate.'};
 const claims=[];
 for(const row of rows.filter(r=>r.arm==='qwen')){
  const out=review.sections.find(s=>s.id===row.id);out.allAssertionsInspected=true;
  if(row.text===null){out.claims=[];out.note='Secțiune nelocalizată automat; textul a fost inspectat editorial separat, dar NU este recuperat în metricile mecanice sau semantice operaționale.';continue;}
  assert.equal(row.fragments.length,1);const f=row.fragments[0],raw=c.results.find(r=>r.target===row.target).analysis;assert.equal(raw.slice(f.start,f.end),row.text);
  const spans=manual.filter(m=>m.target===row.target).flatMap(m=>m.claims.map(cl=>({...cl,semanticCenter:m.center,cell:m}))).filter(cl=>cl.end>f.start&&cl.start<f.end);
  out.claims=spans.map((cl,i)=>{const own=cl.semanticCenter===row.center,start=Math.max(cl.start,f.start)-f.start,end=Math.min(cl.end,f.end)-f.start,reference=c.references.find(r=>r.id===row.target+':'+row.center);
   assert(end>start);const text=row.text.slice(start,end),sameError=null;
   return {id:row.id+':claim-'+(i+1),start,end,text,kind:own?cl.kind:'generality',polarity:own?cl.polarity:'abstain',messageIds:[c.targets.find(t=>t.key===row.target).B[0]],referenceDisputeIds:reference.referenceBoundary?[reference.id]:[],
    correct:cl.correct,explanationCorrect:own&&cl.explanationCorrect,evidenceRelevant:own&&cl.evidenceRelevant,evidenceSufficient:own&&cl.evidenceSufficient,actorAndSourceCorrect:cl.actorAndSourceCorrect,futureKnowledge:cl.futureKnowledge,contradiction:cl.contradiction,detailLost:false,duplicateOf:null,sameAttributionErrorAsBase:sameError,
    note:(own?'':'Text al altui centru capturat în această secțiune; nu recuperează o celulă lipsă și nu este creditat centrului container. ')+cl.note,reviewCode:own?cl.code:cl.correct?'G':'X',semanticCenter:cl.semanticCenter,
    semanticScope:own?'Exact assertion about this center.':'Original text belongs semantically to '+cl.semanticCenter+'; parser-v2 assigned it to '+row.center+'.',
    locatorProvenance:'AI reviewer resolves the evaluated B from the frozen request binding. These reviewer IDs are NOT model locators and do not add missing model citations.',clippedByAutomaticBoundary:cl.start<f.start||cl.end>f.end};
  });
  assert.equal(out.claims.map(cl=>cl.text).join(''),row.text,'automatic-row-not-fully-inspected');out.note='All original text retained verbatim; mixed-center tails reviewed without transferring them into missing cells.';
  claims.push(...out.claims.map(cl=>({...cl,row})));
 }
 for(const e of review.events.filter(e=>e.arm==='qwen')){
  const ref=c.events.find(r=>r.id===e.id),row=rows.find(r=>r.arm==='qwen'&&r.target===ref.targetKey&&r.center===ref.center),cs=claims.filter(cl=>cl.row.id===row.id&&cl.semanticCenter===ref.center&&cl.kind==='behavior'&&cl.polarity===ref.label);
  const full=cs.filter(sufficient),partial=cs.filter(cl=>cl.correct);e.status=row.text===null?'unavailable':full.length?'recovered':partial.length?'partial':'omitted';e.claimIds=(full.length?full:partial).map(cl=>cl.id);e.meaningMatches=e.claimIds.length>0;
  e.verdictCorrect=row.text===null?null:cs.length>0;e.explanationCorrect=row.text===null?null:cs.some(cl=>cl.correct&&cl.explanationCorrect);e.evidenceSufficient=row.text===null?null:cs.some(cl=>cl.evidenceRelevant&&cl.evidenceSufficient&&cl.actorAndSourceCorrect);e.actorAndSourceCorrect=row.text===null?null:cs.some(cl=>cl.actorAndSourceCorrect);
  e.note=row.text===null?'Lipsă tehnică, nu abținere; relectura editorială nu completează celula.':(NOTES[e.id]??(full.length?'Comportament concret recuperat cu explicație și dovezi suficiente în textul original.':partial.length?'Sensul este recunoscut, dar explicația/dovada ori concluzia sunt slabe sau contradictorii.':'Comportament din referință omis sau negat în secțiunea disponibilă.'));
 }
 for(const s of review.sequences.filter(s=>s.arm==='qwen')){
  const i=Number(s.id.slice(9))-1,ref=c.sequences.find(r=>r.id===s.id);s.status=SEQUENCES[i];s.chronologyCorrect=true;s.actorsCorrect=i!==5;s.concreteEvolution=s.status==='recovered';
  s.claimIds=claims.filter(cl=>cl.row.conversationId===ref.conversationId&&cl.kind==='behavior'&&sufficient(cl)&&cl.messageIds.some(id=>ref.messageIds.includes(id))).map(cl=>cl.id);
  s.note=[
   'Întrebarea unității, răspunsul pe capitol și reconsiderarea sunt recunoscute și atribuite corect; preferința lui P2 rămâne distinctă de reconsiderarea lui P1.',
   'Ecoul este explicat și reconsiderat, iar editarea rămâne neclară; negarea autoreparării m2 și falsa preferință din m5 împiedică o explicație integrală a schimbului.',
   'Încălcarea inițială m1, respectarea limitei și precizarea materialului din m3, respectiv reconsiderarea P1 din m4 sunt păstrate distinct.',
   'Distinge în proză Ina/P1 și identifică întrebarea și refuzul, dar explicația refuzului neagă oportunitatea. Poziția proprie din m8 nu este disponibilă automat la Exprimare.',
   'Recunoaște întrebarea, autorepararea m3 și reconsiderarea m4, dar atribuie greșit Reflecție și reparării formulării lui P2, apoi exclude autorepararea P1 din Clarificare.',
   'm8 distinge Arun/P1, m9 încalcă numele și m10 cere locul, însă m7 atribuie alegerea lui Arun autorului B. Răspunsul m11 nu rezolvă locul.'
  ][i];
 }
 const comparison=evaluate(c,rows,review);return {c,rows,manual,review,comparison};
}
export function supplement(x){
 const counts=arm=>{const es=x.comparison.events.filter(e=>e.arm===arm),cs=x.comparison.claims.filter(cl=>cl.arm===arm&&cl.duplicateOf===null);return {plannedCells:252,automaticCells:x.rows.filter(r=>r.arm===arm&&r.text!==null).length,plannedEvents:147,recovered:es.filter(e=>e.status==='recovered').length,partial:es.filter(e=>e.status==='partial').length,omitted:es.filter(e=>e.status==='omitted').length,unavailable:es.filter(e=>e.status==='unavailable').length,importantRecovered:es.filter(e=>e.important&&e.status==='recovered').length,importantPlanned:36,assertions:cs.length,falseAssertions:cs.filter(cl=>!cl.correct).length,falseBehavior:cs.filter(cl=>!cl.correct&&cl.kind==='behavior').length,falseAbsence:cs.filter(cl=>!cl.correct&&cl.kind==='absence').length,extraUnjustified:cs.filter(cl=>!cl.correct&&cl.kind==='generality').length,weakButCorrect:cs.filter(cl=>cl.correct&&!sufficient(cl)&&cl.kind!=='generality').length,attributionErrors:cs.filter(cl=>!cl.actorAndSourceCorrect).length};};
 const manual=x.manual.filter(m=>m.manualOnly);assert.equal(manual.length,41);
 const citations=['base','qwen'].map(arm=>{const rs=arm==='base'?x.c.baseline:x.c.results;const audits=rs.map(r=>auditLiteralCitations(r.analysis,x.c.targets.find(t=>t.key===r.target).prefix));return {arm,responses:audits.length,totalQuoteOccurrences:audits.reduce((n,a)=>n+a.total,0),exactQuoteOccurrences:audits.reduce((n,a)=>n+a.exact,0),responsesWithoutRecognizedQuotes:audits.filter(a=>a.noQuotedText).length,semanticRelevanceNotInferred:true};});
 const availability=['base','qwen'].flatMap(arm=>x.c.conversations.flatMap(cv=>SEMANTIC.map(center=>({arm,conversationId:cv.id,language:cv.language,cohort:cv.cohort,center,planned:cv.targets.length,available:x.rows.filter(r=>r.arm===arm&&r.conversationId===cv.id&&r.center===center&&r.text!==null).length}))));
 const participants=x.c.conversations.flatMap(cv=>['P1','P2'].flatMap(participant=>['base','qwen'].map(arm=>{const es=x.comparison.events.filter(e=>e.arm===arm&&e.conversationId===cv.id&&e.participant===participant),cs=x.comparison.claims.filter(cl=>cl.arm===arm&&cl.conversationId===cv.id&&cl.participant===participant&&cl.duplicateOf===null);return {conversationId:cv.id,language:cv.language,cohort:cv.cohort,participant,arm,planned:es.length,recovered:es.filter(e=>e.status==='recovered').length,important:es.filter(e=>e.important).length,importantRecovered:es.filter(e=>e.important&&e.status==='recovered').length,unavailable:es.filter(e=>e.status==='unavailable').length,falseAssertions:cs.filter(cl=>!cl.correct).length};})));
 return {version:'qwen-contribution-reviewed-supplement-1',paidCalls:0,provenance:x.review.provenance,base:counts('base'),qwen:counts('qwen'),availability,citations,participants,
  manualInspection:{rawResponsesInspected:42,editorialSpans:252,automaticallyMissingButPresentInRaw:41,absentInRaw:0,automaticCountUnchanged:211,notOperationalRecovery:true,rows:manual.map(m=>({id:m.id,start:m.start,end:m.end,sourceAnalysisSha256:m.analysisSha256,verdictAgrees:m.verdictAgrees,explanationCorrect:m.mainExplanationCorrect,note:m.note,text:m.text}))},
  mixedCenterTails:x.comparison.claims.filter(cl=>cl.arm==='qwen'&&cl.semanticCenter!==cl.center).map(cl=>({sectionId:cl.sectionId,actualSemanticCenter:cl.semanticCenter,text:cl.text,correct:cl.correct})),
  conflicts:CONFLICTING,referenceIssuesUnchanged:JSON.parse(x.c.files['reference-issue-notes.json']),
  pairwise:x.c.events.map(e=>({id:e.id,important:e.important,referenceDisputed:e.referenceBoundary===true,base:x.comparison.events.find(r=>r.arm==='base'&&r.id===e.id).status,qwen:x.comparison.events.find(r=>r.arm==='qwen'&&r.id===e.id).status}))};
}
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const SELF=fileURLToPath(import.meta.url);
if(process.argv[1]&&resolve(process.argv[1])===SELF)try{
 assert.deepEqual(process.argv.slice(2),['--complete-offline']);const x=build(await load()),s=supplement(x);
 await exclusive(join(RUN,'review-completed-ai.json'),pretty(x.review));await exclusive(join(RUN,'editorial-review-all252-ai.json'),pretty({scope:'Manual AI QA only, not parser output; original text preserved.',cells:x.manual}));
 await exclusive(join(RUN,'reviewed-supplement.json'),pretty(s));await exclusive(join(RUN,'review-integrity.json'),pretty({manifestSha256:x.c.manifestSha,reviewSha256:sha(pretty(x.review)),annotationsSha256:sha(await readFile(fileURLToPath(new URL('./qwen-contribution-annotations-ai.mjs',import.meta.url)))),finalizerSha256:sha(await readFile(SELF)),verifiedReceipts:42,sourceFilesUnchanged:true,APIcalls:0}));
 console.log(JSON.stringify({base:s.base,qwen:s.qwen,manual:s.manualInspection.automaticallyMissingButPresentInRaw,decision:x.comparison.decision,paidCalls:0}));
}catch(e){console.error(e.stack);process.exitCode=1;}
