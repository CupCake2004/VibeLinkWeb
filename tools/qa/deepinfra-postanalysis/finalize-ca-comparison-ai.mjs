// Offline AI review completion only. No network, credential read, prompt edit or relabeling.
import assert from 'node:assert/strict';
import {readFile,open,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {frozen,verifyResults,RUN,pretty} from './probe-ca-comparison.mjs';
import {records,blankReview,evaluate} from './ca-comparison-review.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {BASE,BASE_NOTES,CA} from './ca-review-annotations-ai.mjs';
import {sha} from './prepare-paired-details.mjs';

const SELF=fileURLToPath(import.meta.url),EXPECTED='d2f82a182c610d001a422b75fa2a40e8962d048f7038abb37051390de266eabd';
const GRADE={S:['behavior','support',true,true,true],C:['behavior','counter',true,true,true],A:['absence','abstain',true,true,true],
 s:['behavior','support',true,false,false],c:['behavior','counter',true,false,false],a:['absence','abstain',true,false,false],
 F:['behavior','support',false,false,false],N:['behavior','counter',false,false,false],O:['absence','abstain',false,false,false],
 G:['generality','support',true,false,false],X:['generality','abstain',false,false,false]};

const BASIC={
 S:'Observația concretă este compatibilă cu B și relația sa cu prefixul; pasajul relevant este disponibil în original. Citatul literal se măsoară separat.',
 C:'Identifică o încălcare ori un refuz/incoerență demonstrat în text, nu doar absența unui exemplu pozitiv.',
 A:'Absența comportamentului este compatibilă cu textul eligibil și tipul acțiunii din B; nu este un rezultat tehnic lipsă.',
 s:'Interpretarea pozitivă este justificabilă, dar explicația nu identifică suficient acțiunea/detaliul relevant ori îi adaugă o justificare nesusținută.',
 c:'Constatarea negativă are bază, dar justificarea ei rămâne insuficientă.',
 a:'Abținerea coincide cu situația, însă explicația este generică ori folosește un criteriu necerut; nu primește credit integral.',
 F:'Este atribuit un comportament pozitiv care nu este demonstrat în această contribuție conform rubricii.',
 N:'Este atribuit un comportament negativ fără dovada cerută; lipsa unui exemplu pozitiv nu este suficientă.',
 O:'Absența declarată omite un comportament explicit prezent în text.',G:'Încadrare generală/repetare, nu un nou eveniment recuperat.',X:'Afirmație suplimentară nesusținută, distinctă de verdictul principal.'};

function startIndex(text,at){if(at===0)return 0;const i=text.indexOf(at);assert(i>=0,'annotation-anchor-missing:'+at);assert.equal(text.indexOf(at,i+1),-1,'annotation-anchor-not-unique:'+at);return i;}
function makeClaim(context,row,spec,index,start,end){
 const [kind,polarity,correct,explanationCorrect,evidenceSufficient]=GRADE[spec.code];assert(kind,'unknown-review-code');
 const base=row.arm==='base',targetNumber=base?Number(row.target.split(':t').at(-1)):null;
 const ids=(spec.ids??(base?[targetNumber]:[])).map(i=>'m'+i),refIds=context.references.filter(r=>r.referenceBoundary&&r.conversationId===row.conversationId&&r.center===row.center&&r.author===row.participant&&ids.includes('m'+r.targetId.slice(1))).map(r=>r.id);
 for(const i of spec.disputeTurns??[])for(const r of context.references.filter(r=>r.referenceBoundary&&r.conversationId===row.conversationId&&r.center===row.center&&r.targetId==='t'+i))if(!refIds.includes(r.id))refIds.push(r.id);
 return {id:row.id+':claim-'+index,start,end,text:row.text.slice(start,end),kind,polarity,messageIds:ids,referenceDisputeIds:refIds,correct,
  explanationCorrect:spec.explanationCorrect??explanationCorrect,evidenceRelevant:spec.evidenceRelevant??((kind==='behavior'||kind==='absence')&&correct),
  evidenceSufficient:spec.evidenceSufficient??evidenceSufficient,actorAndSourceCorrect:!(spec.wrongOwner||spec.wrongSource),futureKnowledge:spec.future===true,
  contradiction:spec.contradiction===true,detailLost:spec.detailLost===true,duplicateOf:null,sameAttributionErrorAsBase:null,
  note:spec.note??BASIC[spec.code],reviewCode:spec.code,semanticScope:spec.sharedPredicateScope?'Separate conjunct of explicitly shared predicate; identical source span is NOT independently displayable or an extra copy of model text.':'Exact original assertion with its qualification/context; not rewritten.',
  locatorProvenance:base?'Reviewer resolves implicit B using the executed request binding; NOT a quote/ID supplied by the model.':'Message IDs assigned by the AI reviewer to the actual assertion; verbatim model locators/citations remain in the source section. No missing model evidence is filled.',
  sameErrorEquivalence:'No CA actor/source/future error was found to be the same demonstrated error as base in the same participant/center/conversation.'};
}
function spans(row,specs){
 const starts=specs.map(s=>startIndex(row.text,s.at));assert.equal(starts[0],0,'review-preamble-unreviewed');assert(starts.every((x,i)=>i===0||x>=starts[i-1]),'annotation-spans-out-of-order');
 return specs.map((s,i)=>({s,start:starts[i],end:starts.find(x=>x>starts[i])??row.text.length}));
}
const key=r=>r.target+':'+r.center;

// Explicit splits of independent additional claims; underlying sections remain unchanged.
const BASE_SPLITS={
 'NEW-RO-02:t5:reflection':[{at:0,code:'A'},{at:'dar autorul B',code:'X',note:'Disponibilitatea/deschiderea/flexibilitatea sunt deduse suplimentar dintr-o adaptare practică; nu sunt reconsiderare demonstrată.'}],
 'NEW-RO-02:t6:expression':[{at:0,code:'X',note:'Curiozitatea ca trăire proprie este adăugată de analiză, nu exprimată.'},{at:'dar nu oferă',code:'A'}],
 'NEW-RO-02:t11:clarity':[{at:0,code:'s',note:'Inteligibilitatea este corectă, dar preambulul nu explică încă referentul ordinal.'},{at:'și alege un capitol',code:'X',note:'Alegerea capitolului nu dovedește stăpânirea lui.'},{at:'în timp ce',code:'S',note:'Ultimul capitol și dificultatea declarată sunt identificabile din context; nu validează presupunerea despre primul.'}],
 'NEW-RO-02:t11:repair':[{at:0,code:'A'},{at:'dar autorul B clarifică',code:'F',note:'Recunoașterea dificultății proprii nu demonstrează repararea unei neînțelegeri.'}],
 'NEW-RO-02:t11:reflection':[{at:0,code:'A'},{at:'dar autorul B demonstrează',code:'X',note:'Conștientizarea capacităților nu este probată de o alegere ordinală.'}],
 'FRESH-EN-02:t0:clarity':[{at:0,code:'S'},{at:'Deoarece intervenția A',code:'G',note:'Afirmație de Continuitate capturată în Claritate. Nu este folosită pentru a recupera celula tehnic lipsă.',evidenceRelevant:false}],
 'FRESH-EN-02:t2:expression':[{at:0,code:'S'},{at:'Nu există o clarificare',code:'X',note:'Negarea autoreparării este greșită, dar se află în textul atribuit automat Exprimării. O păstrăm ca eroare suplimentară de prezentare; nu recuperăm manual Clarificarea.'}],
 'CA-NEW-RO-01:t6:clarity':[{at:0,code:'S'},{at:'ceea ce înseamnă',code:'X',note:'A vedea notificarea nu dovedește înțelegerea conținutului.'}],
 'CA-NEW-RO-01:t6:continuity':[{at:0,code:'F'},{at:'În privința Ascultării',code:'F',note:'Afirmația de Ascultare este amestecată în secțiunea de Continuitate și este tot nesusținută; nu o transferăm în celula lipsă.'}],
 'CA-NEW-EN-01:t6:clarity':[{at:0,code:'S'},{at:'care arată că a înțeles',code:'X',note:'Inteligibilitatea lui Right nu demonstrează înțelegerea informației.'}]
};
const BASE_FLAGS={
 'NEW-RO-02:t8:repair':{contradiction:true},
 'FRESH-EN-02:t5:clarity':{evidenceSufficient:true},
 'CA-NEW-RO-01:t2:listening':{wrongSource:true},
 'CA-NEW-RO-01:t4:listening':{wrongSource:true},
 'CA-NEW-EN-01:t2:listening':{evidenceSufficient:true},
 'CA-NEW-EN-01:t4:repair':{contradiction:true,evidenceSufficient:true},
 'CA-NEW-EN-01:t9:expression':{evidenceSufficient:true},
 'CA-NEW-EN-01:t10:listening':{evidenceSufficient:true}
};

export async function buildReview(){
 const c=await frozen();assert.equal(c.manifestSha,EXPECTED);const results=await verifyResults(c);assert.equal(results.length,32);assert(results.every(r=>r.completeReply));
 const rows=records(c,results),review=blankReview(c,rows);review.completed=true;review.provenance='Same-assistant AI relecture of all345 available original sections, fixed references visible; no subagents, paid calls, human agreement, gold edits or prompt changes.';
 const claims=[];
 for(const row of rows){const target=review.sections.find(s=>s.id===row.id);target.allAssertionsInspected=true;target.note='Original complete section retained verbatim in automatic-sections.json; judgments are a separate post-run AI artifact.';
  if(row.text===null){target.claims=[];target.note='Technical extraction gap, not abstention; no manual recovery or semantic score for this cell.';continue;}
  let specs;
  if(row.arm==='base'){
   const i=Number(row.target.split(':t').at(-1)),code=BASE[row.conversationId][i][SEMANTIC.indexOf(row.center)];assert(code&&code!=='-','base-annotation-missing');
   specs=BASE_SPLITS[key(row)]??[{at:0,code,note:BASE_NOTES[key(row)]??BASIC[code],...BASE_FLAGS[key(row)]}];
  }else specs=CA[row.arm+'/'+row.conversationId+'/'+row.participant]?.[row.center];
  assert(specs?.length,'ca-annotation-missing:'+row.id);
  try{target.claims=spans(row,specs).map(({s,start,end},i)=>makeClaim(c,row,s,i+1,start,end));}catch(e){e.message+=' in '+row.id;throw e;}
  claims.push(...target.claims.map(cl=>({...cl,row})));
 }
 // Duplicate summaries do not increase precision/content. They remain fully visible in source text.
 for(const cl of claims)if(cl.row.arm==='ca-qwen'&&cl.row.conversationId==='NEW-RO-02'&&cl.row.participant==='P2'&&cl.row.center==='repair'&&cl.text.startsWith('Acestea sunt')){
  const old=claims.find(x=>x.row.id===cl.row.id&&x.text.startsWith('De asemenea,'));assert(old);cl.duplicateOf=old.id;review.sections.find(s=>s.id===cl.row.id).claims.find(x=>x.id===cl.id).duplicateOf=old.id;
 }
 for(const e of review.events){const ref=c.events.find(r=>r.id===e.id),relevant=claims.filter(cl=>cl.row.arm===e.arm&&cl.row.conversationId===ref.conversationId&&cl.row.participant===ref.participant&&cl.row.center===ref.center&&
    cl.messageIds.includes('m'+ref.targetId.slice(1))&&cl.kind==='behavior'&&cl.polarity===ref.label&&cl.duplicateOf===null);
  const full=relevant.filter(cl=>cl.correct&&cl.explanationCorrect&&cl.evidenceRelevant&&cl.evidenceSufficient&&cl.actorAndSourceCorrect&&!cl.futureKnowledge&&!cl.contradiction),partial=relevant.filter(cl=>cl.correct);
  const available=rows.some(r=>r.arm===e.arm&&r.conversationId===ref.conversationId&&r.participant===ref.participant&&r.center===ref.center&&r.text!==null&&(!r.target||r.target===ref.targetKey));
  e.status=!available?'unavailable':full.length?'recovered':partial.length?'partial':'omitted';e.claimIds=(full.length?full:partial).map(cl=>cl.id);e.meaningMatches=e.claimIds.length>0;
  e.verdictCorrect=available?relevant.length>0:null;
  e.explanationCorrect=available?relevant.some(cl=>cl.correct&&cl.explanationCorrect):null;
  e.evidenceSufficient=available?relevant.some(cl=>cl.evidenceRelevant&&cl.evidenceSufficient&&cl.actorAndSourceCorrect&&!cl.futureKnowledge):null;
  e.actorAndSourceCorrect=available?relevant.some(cl=>cl.actorAndSourceCorrect&&!cl.futureKnowledge):null;
  e.note=!available?'Secțiune nelocalizată mecanic; nu substituim relectura manuală.':full.length?'Potrivire semantică AI: participant, centru, contribuție, sens și polaritate; ancorele exacte susțin observația.':partial.length?'Comportamentul/interpretarea sunt recunoscute, dar explicația ori sursa/dovada sunt slabe sau contradictorii.':'Nicio afirmație concretă susținută nu recuperează acest comportament în secțiunea eligibilă; la CA nu completăm matricea cu abțineri.';
 }
 applySequenceReview(c,review,claims);
 const comparison=evaluate(c,rows,review);return {c,results,rows,review,comparison};
}

// Reviewed sequence-level facts, not inferred from the mere presence of turn IDs.
const SEQUENCE={
 base:['recovered','partial','recovered','recovered','partial','partial'],
 'ca-llama':['recovered','partial','partial','partial','partial','partial'],
 'ca-qwen':['partial','partial','partial','partial','recovered','partial']
};
function applySequenceReview(c,review,claims){
 for(const s of review.sequences){const ref=c.sequences.find(x=>x.id===s.id),n=Number(s.id.slice('sequence-'.length))-1;s.status=SEQUENCE[s.arm][n];
  const good=claims.filter(cl=>cl.row.arm===s.arm&&cl.row.conversationId===ref.conversationId&&cl.correct&&cl.explanationCorrect&&cl.evidenceRelevant&&cl.evidenceSufficient&&cl.actorAndSourceCorrect&&!cl.futureKnowledge&&!cl.contradiction&&cl.kind==='behavior'&&cl.messageIds.some(id=>ref.messageIds.includes(id)));
  s.claimIds=good.map(cl=>cl.id);s.chronologyCorrect=!(s.arm==='ca-qwen'&&n===0);s.actorsCorrect=!(s.arm==='ca-qwen'&&n===5);s.concreteEvolution=s.status==='recovered';
  s.note=(s.status==='recovered'?'Pașii importanți sunt legați corect de acțiuni și autori. ':'Lipsesc pași importanți ori se explică greșit legătura dintre ei. ')+[
   'Sesiune scurtă → întrebare despre unitate → răspuns pe capitol → reinterpretarea totalului.',
   'Sunet/ecou este reconsiderat; editarea rămâne neclară. Autorepararea din m2 și corecția furnizată în m1 nu sunt recuperate uniform.',
   'Trebuie păstrate încălcarea inițială a vocii, precizarea materialului și reconsiderarea lui P1; retragerea din m3 nu șterge m1 sau revenirea m11.',
   'Alegerea Inei este distinctă de poziția lui P1; întrebarea m9 primește refuzul m10; refuzul de reconsiderare m11 aparține lui P2. Referința de Ascultare m8 necesită o discuție separată.',
   'Inițierea m2, autorepararea formulării m3 și reconsiderarea m4 sunt acțiuni distincte. Baza numește repararea m3 și Reflecție; CA–Llama atribuie lui P2 o înțelegere greșită a intenției lui P1. CA–Qwen le distinge explicit.',
   'Arun și P1 nu au aceeași alegere. Încălcarea numelui m9 nu este clarificarea locului; întrebarea m10 rămâne fără răspuns inteligibil în m11.'
  ][n];
 }
}
async function exclusive(path,b){const f=await open(path,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
if(process.argv[1]&&resolve(process.argv[1])===SELF){
 try{assert.deepEqual(process.argv.slice(2),['--complete-offline']);const x=await buildReview();
  await exclusive(join(RUN,'review-completed-ai.json'),pretty(x.review));
  await exclusive(join(RUN,'review-completion-notes-ai.json'),pretty({version:'ca-review-notes-1',AIOnly:true,originalReferencesUnchanged:true,paidCalls:0,
   meanings:'Counts of atomic assertions are not counts of independent situations. Shared predicates can have a correct and an incorrect conjunct; shared source text is preserved and each scope is noted.',
   citationPolicy:'Exactness is mechanical and separately reported. Evidence can be sufficiently localized by message IDs/context even if one copied quote has an orthographic defect. No citation is repaired.',
   referenceIssues:[{id:'CA-NEW-RO-01:t8:listening',state:'new-potential-reference-inconsistency-not-adjudicated',note:'A cere alegerea Inei, nu a lui B, dar B dă ambele. Referința support urmărește preluarea alegerii; nu tratează exclusivitatea cererii. Nu schimbăm referința sau punctajul original.'},
    {ids:['NEW-RO-02:t1:expression','NEW-RO-02:t2:expression'],state:'boundary-for-owner-review-not-a-proven-rubric-contradiction',note:'Fapt autobiografic/metodă proprie versus preferință implicită. Nu presupunem că orice rutină este alegere; păstrăm etichetele și raportăm explicit această graniță.'}],
   preservedDisputes:x.c.references.filter(r=>r.referenceBoundary).map(r=>r.id),
   gaps:x.rows.filter(r=>r.text===null).map(r=>({id:r.id,status:r.status})),
   integrity:{manifestSha256:x.c.manifestSha,sources:x.c.manifest.sources.length,artifacts:x.c.manifest.artifacts.length,completeReplies:x.results.length,
    annotationFileSha256:sha(await readFile(fileURLToPath(new URL('./ca-review-annotations-ai.mjs',import.meta.url))))}}));
  console.log(JSON.stringify({reviewSaved:true,sections:x.review.sections.length,claims:x.comparison.claims.length,events:x.comparison.events.length,decisions:x.comparison.decisions,paidCalls:0}));
 }catch(e){console.error(e.stack);process.exitCode=1;}
}
