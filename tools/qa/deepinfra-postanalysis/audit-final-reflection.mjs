// Phase 1 writes technical decisions without reading reference/review files. Phase 2 scores them offline.
import assert from 'node:assert/strict';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runMechanicalGate,POLICY,FOCUS,STAGES} from './final-reflection-mechanical-gate.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {RUN} from './probe-fresh-paired-eight.mjs';
import {sha} from './prepare-paired-details.mjs';

const SELF=fileURLToPath(import.meta.url);
const RULE_FILE=fileURLToPath(new URL('./final-reflection-mechanical-gate.mjs',import.meta.url));
const PARSER_FILE=fileURLToPath(new URL('./full-eight-parser-v2.mjs',import.meta.url));
export const DEST=join(RUN,'final-reflection-mechanical-v1');
const MANIFEST='18f3b6cf3d029ba66901e8b267e01c4c5a440145972ca0ae4db8605598791674';
const RULE_SHA='c06ba51ed0d38e8a738d4fed079ef6838b2a0178750f02196611c20980ee2726';
const pretty=x=>JSON.stringify(x,null,2)+'\n';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(name,value)=>writeFile(join(DEST,name),typeof value==='string'?value:pretty(value),{flag:'wx'});
const hash=async path=>sha(await readFile(path));
const received=r=>r.status!=='technical-unavailable'&&r.status!=='not-attempted';

export async function mechanicalScan(){
 const sources=new Map(),load=async name=>{
  const b=await readFile(join(RUN,name));sources.set(name,sha(b));return JSON.parse(b);
 };
 const m=await load('manifest.json');assert.equal(sources.get('manifest.json'),MANIFEST);
 assert.equal(await hash(RULE_FILE),RULE_SHA);assert.equal(await hash(PARSER_FILE),m.parser.sha256);
 const [conversations,targets,structural]=await Promise.all(['conversations','targets','structural'].map(n=>load(n+'.json')));
 for(const n of ['conversations.json','targets.json','structural.json'])assert.equal(sources.get(n),m.artifacts.find(a=>a.path===n).sha256);
 const requests=m.requests.filter(q=>q.arm==='base'),results=[],files=new Set(await readdir(RUN));
 for(const q of requests){
  assert.equal(await hash(join(RUN,q.body.path)),q.body.sha256);
  const name='result-'+q.id+'.json';
  if(files.has(name)){
   const r=await load(name),attempt=await load('attempt-'+q.id+'.json');
   assert.equal(r.manifestSha256,MANIFEST);assert.equal(attempt.manifestSha256,MANIFEST);
   for(const field of ['request','requestSha256','target','arm'])assert.equal(r[field],attempt[field]);
   if(r.completeReply){
    assert.equal((await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8')),r.reply);
    assert.equal(JSON.parse(r.rawEnvelope).choices[0].message.content,r.reply);
    assert.equal((await readFile(join(RUN,'analysis-'+q.id+'.txt'),'utf8')),JSON.parse(r.reply).analysis);
   }
   results.push(r);
  }
 }
 assert.equal(requests.length,48);assert.equal(results.length,47);
 const decisions=runMechanicalGate({conversations,targets,requests,results});
 assert.equal(decisions.filter(d=>d.status==='parsed').length,46);
 return{policy:POLICY,ruleSha256:RULE_SHA,manifestSha256:MANIFEST,sourceSha256:Object.fromEntries(sources),decisions,conversations,structural};
}

function counts(rows,stage){
 const trueRows=rows.filter(r=>r.review.conclusionAgreement),falseRows=rows.filter(r=>r.review.unjustifiedObservation);
 const grounded=trueRows.filter(r=>r.review.correctGroundedConclusionAndExplanation&&r.review.evidenceRelevant&&r.review.evidenceSufficient);
 assert.equal(trueRows.length+falseRows.length,rows.length);
 const pass=r=>r.decision.checks[stage],kept=arr=>arr.filter(pass).length;
 return{correctBefore:trueRows.length,falseBefore:falseRows.length,correctKept:kept(trueRows),falseEliminated:falseRows.length-kept(falseRows),
  correctLost:trueRows.length-kept(trueRows),falsePassed:kept(falseRows),supportedCorrectBefore:grounded.length,supportedCorrectKept:kept(grounded)};
}
export function evaluate(decisions,pairs){
 const map=new Map(decisions.map(d=>[d.target,d]));
 assert.equal(map.size,48);assert.equal(pairs.length,288);
 const focus=pairs.filter(p=>FOCUS.includes(p.center));
 const unavailable=focus.filter(p=>p.base.technicalUnavailable).map(p=>p.id);
 assert.equal(unavailable.length,4);
 const present=focus.filter(p=>!p.base.technicalUnavailable&&['support','counter'].includes(p.base.interpretedLabel)).map(p=>{
  const d=map.get(p.target),decision=d.centers[p.center];
  assert(received(d));assert.equal(d.author,p.participant);assert.equal(d.request,p.base.request);
  return{id:p.id,center:p.center,language:p.language,target:p.target,turn:d.turn,request:d.request,author:p.participant,decision,review:p.base};
 });
 assert.equal(present.filter(r=>r.review.unjustifiedObservation).length,20);
 const groups=Object.fromEntries(FOCUS.map(c=>[c,Object.fromEntries(['ro','en'].map(l=>[l,
  Object.fromEntries(STAGES.map(s=>[s,counts(present.filter(r=>r.center===c&&r.language===l),s)]))]))]));
 const total=Object.fromEntries(STAGES.map(s=>[s,counts(present,s)]));
 const byReason=Object.fromEntries([...new Set(present.map(r=>r.decision.reason))].map(reason=>[reason,{
  correct:present.filter(r=>r.decision.reason===reason&&r.review.conclusionAgreement).length,
  false:present.filter(r=>r.decision.reason===reason&&r.review.unjustifiedObservation).length}]));
 return{groups,total,byReason,unavailable,measuredFocus:focus.length-unavailable.length,observations:present.length,
  disputed:{all:focus.filter(p=>p.referenceBoundary).length,observations:present.filter(r=>r.review.referenceBoundary).length,
   sensitivity:Object.fromEntries(STAGES.map(s=>[s,counts(present.filter(r=>!r.review.referenceBoundary),s)]))},
  falseRows:present.filter(r=>r.review.unjustifiedObservation)};
}

const showQuote=q=>'„'+q+'”';
const ms=x=>x===null||x===undefined?'indisponibil':(x/1000).toLocaleString('ro-RO')+' s';
const splitCodeFence=s=>'\n'+s.replaceAll('\r','')+'\n';
const mdText=s=>s.replace(/[&<>]/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])).replace(/[\\`*_\[\]#|~]/gu,'\\$&');
function uniqueQuotes(qs){return [...new Set(qs.map(q=>q.quote))];}
export function preview(scan,proseQA=false){
 const out=proseQA?['# QA: texte admise mecanic, NU reflecție de livrat','',
  'Aici sunt toate secțiunile care trec ancora pe rol, inclusiv eventualele abțineri sau erori de sens. Nu sunt convertite în verdicte de sistem.']:
  ['# Previzualizare conservatoare — reflecție după conversație','',
   'Previzualizare pe conversații fictive complete; nu ecrane livrate. Fragmentele sunt citate din conversație, nu aprecieri. Nicio interpretare personală nu este publicată de verificarea mecanică și utilizatorul nu are nimic de validat.'];
 for(const c of scan.conversations.filter(c=>c.closed&&scan.decisions.filter(d=>d.conversation===c.id).every(d=>d.status==='parsed'))){
  out.push('','## '+c.id+' — '+c.context,'');
  for(const author of [...new Set(c.messages.map(m=>m.author))]){
   const decisions=scan.decisions.filter(d=>d.conversation===c.id&&d.author===author),st=scan.structural.find(x=>x.conversationId===c.id&&x.participant===author);
   out.push('### Reflecția participantului '+author,'','**Din conversația ta**','');
   for(const center of SEMANTIC){
    out.push('#### '+NAMES[center],'');
    if(!FOCUS.includes(center)){out.push('Nicio observație personalizată afișată: acest centru nu a fost verificat în intervenția de față.','');continue;}
    const selected=decisions.filter(d=>d.centers[center].checks.role);
    if(!proseQA)out.push('Nicio concluzie personalizată confirmată pentru acest centru.','');
    if(!selected.length){out.push('Niciun fragment care să treacă verificările de atribuire și citare.','');continue;}
    for(const d of selected){
     const cell=d.centers[center];out.push('- '+d.turn+' · din replica ta: '+uniqueQuotes(cell.roleQuotes.B).map(q=>mdText(showQuote(q))).join(' · '));
     if(center==='listening')out.push('  - Din intervenția anterioară: '+uniqueQuotes(cell.roleQuotes.A).map(q=>mdText(showQuote(q))).join(' · '));
     if(proseQA)out.push('',splitCodeFence(mdText(cell.section.text)),'');
    }
    out.push('');
   }
   const {reciprocity:r,rhythm:y}=st.observations;
   out.push('#### Reciprocitate','',r.status==='factual-only'?'Ai avut '+r.self.turns+' din '+(r.self.turns+r.partner.turns)+' ture și '+r.self.messages+' din '+(r.self.messages+r.partner.messages)+' mesaje. Acestea sunt numărători, nu un scor de echilibru.':'Indisponibilă.','',
    '#### Ritm','',y.status==='factual-only'?'Mediana intervalelor dintre trimiterea mesajului celuilalt și răspunsurile tale: '+ms(y.selfReplyTiming.medianMs)+' ('+y.selfReplyTiming.samples+' intervale). Sunt timpi sintetici de trimitere, nu de citire sau disponibilitate.':'Indisponibil.','',
    '**Sugestii generale — nu sunt concluzii despre tine**','',
    '- Ascultare: când o restricție contează, poți numi explicit cum ai ținut cont de ea.',
    '- Exprimare: dacă vrei să îți arăți poziția, poți deosebi ce ai aflat de ce preferi sau propui tu.','');
  }
 }
 return out.join('\n')+'\n';
}

// Descriptive re-reading of eight already false-scored cases, after technical decisions.
// These are report groups, never inputs to the gate or preview.
const SUBTYPES=[
 {key:'thematic-or-generic-listening',title:'Ascultare — continuare tematică sau confirmare generică tratată ca preluare',
  center:'listening',requests:['09','22','23','57']},
 {key:'fact-or-rule-expression',title:'Exprimare — fapt, regulă sau aplicarea ei tratată ca poziție proprie',
  center:'expression',requests:['01','05','18','27']},
];
function subtypes(s){
 return SUBTYPES.map(x=>{
  const rows=s.falseRows.filter(r=>r.center===x.center&&x.requests.includes(r.request));
  assert.equal(rows.length,x.requests.length);assert(rows.every(r=>!r.review.referenceBoundary));
  return{key:x.key,title:x.title,total:rows.length,passed:Object.fromEntries(STAGES.map(k=>[k,rows.filter(r=>r.decision.checks[k]).length])),
   cases:rows.map(r=>r.id)};
 });
}
const yesNo=x=>x?'trece':'nu trece';
const names={binding:'Atribuire + parser',literal:'Și integritatea citatelor detectate',localB:'Și ancoră B în secțiune',role:'Principal: ancore pe rol în secțiune',sharedRole:'Diagnostic: ancore în analiza întreagă'};
export function report(scan,s){
 const out=['# Reflecția finală: verificare mecanică, offline','',
  '**Concluzie: utilă pentru integritatea textului, insuficientă pentru publicarea interpretărilor personale.** O ancoră pe rol nu verifică sensul. Varianta strictă respinge și observații susținute, iar la Ascultare nu publică nicio observație.',
  '', 'Configurația de bază și fișierele originale sunt intacte. Parser v2; nicio inferență, ajustare după rezultat sau integrare. Regula a fost înghețată înainte de citirea fișierelor de evaluare de către script: SHA-256 '+scan.ruleSha256+'. Lot deja inspectat, diagnostic de dezvoltare.',
  '', '## Ce vede verificarea','',
  '- Metadatele locale leagă o singură analiză completă de conversație, participant, contribuția B și prefixul trimis. O legătură corectă nu dovedește că proza atribuie acțiunea persoanei corecte.',
  '- Parserul v2 cere o secțiune unică, neambiguă. Nu se reatașează secțiunile localizate manual la relectură. Legăturile duplicate, antetele duplicate/comune și rolurile neidentificabile nu primesc credit mecanic.',
  '- Citatele detectate sunt căutate literal în câte o replică eligibilă. Zero citate trec controlul de integritate, care nu verifică existența dovezii. Ancora de rol cere o potrivire într-un singur mesaj eligibil; o coincidență în A și în istoric nu identifică singură sursa.',
  '- Regula principală cere B exact în secțiunea centrului și, la Ascultare, și A imediat. Este o regulă conservatoare de afișare, nu o redefinire a rubricii. Împrumutul de citate din alte secțiuni este raportat separat ca diagnostic, fără a presupune relevanță. Textul fără citat poate avea interpretare corectă.',
  '- Nicio regulă nu decide support/counter/abstain sau folosește cuvinte-cheie pentru a simula interpretarea. Sensul și clasele vin numai din relectura înghețată, după decizia mecanică.',
  '', '## Înainte și după — regula principală','',
  '55 observații support/counter identificate prin relectura originală, din 92 celule măsurate ale celor două centre. „Corectă” = verdict în acord; o coloană separă observațiile corecte și susținute de explicație și dovezi, indiferent dacă aveau citat exact. Abținerile și judecățile neconcludente nu sunt observații pozitive/negative. Cele 12 celule nemăsurate ale bazei (4 în aceste două centre) nu sunt în numitor. Nu sunt abțineri.',
  '', '| Centru / limbă | Corecte înainte | False înainte | Corecte păstrate | False eliminate | Corecte pierdute | False trecute | Corecte și susținute, înainte→după |',
  '|---|---:|---:|---:|---:|---:|---:|---:|'];
 const row=(name,g)=>'| '+name+' | '+[g.correctBefore,g.falseBefore,g.correctKept,g.falseEliminated,g.correctLost,g.falsePassed,g.supportedCorrectBefore+'→'+g.supportedCorrectKept].join(' | ')+' |';
 for(const c of FOCUS)for(const l of ['ro','en'])out.push(row(NAMES[c]+' / '+l.toUpperCase(),s.groups[c][l].role));
 out.push(row('Total',s.total.role),'',
  'Fără disputele de etichetare, regula principală păstrează '+s.disputed.sensitivity.role.correctKept+' din '+s.disputed.sensitivity.role.correctBefore+
  ' corecte și lasă să treacă '+s.disputed.sensitivity.role.falsePassed+' din '+s.disputed.sensitivity.role.falseBefore+' false. Rezultatul nu depinde de rezolvarea lor.',
  '', '### Efectul etapelor, pe aceleași 55 observații','',
  '| Control | Corecte păstrate / 35 | Corecte pierdute | False eliminate | False trecute / 20 |',
  '|---|---:|---:|---:|---:|');
 for(const k of STAGES){const g=s.total[k];out.push('| '+names[k]+' | '+[g.correctKept,g.correctLost,g.falseEliminated,g.falsePassed].join(' | ')+' |');}
 out.push('','În cele două centre au rămas trei secțiuni nelocalizate automat (două dintre ele conțin observații corecte). Niciun duplicat de legătură, antet duplicat ori antet comun nu a fost detectat în aceste rezultate. O apariție din Ascultare, „rost deschis”, se potrivește literal atât în A, cât și în istoric, deci existența este demonstrată, dar rolul nu este unic. Alte tipuri de ambiguitate și duplicate sunt acoperite prin teste offline, nu revendicate ca erori găsite aici.',
  '', '## Erori de sens: subtipurile cerute','',
  'Aceste subgrupuri descriptive au fost identificate după aplicarea porții. Celelalte erori includ refuzuri de clarificare tratate ca neascultare, o alegere fără referent și un dezacord explicit cu o informație măsurată.',
  '', '| Subtip | Cazuri | Atribuire | Integritate | Ancoră B locală | Poartă strictă | Ancore în analiza întreagă |',
  '|---|---:|---:|---:|---:|---:|---:|');
 for(const t of subtypes(s))out.push('| '+t.title+' | '+[t.total,...STAGES.map(k=>t.passed[k])].join(' | ')+' |');
 const cases=[
  ['09','listening','B citează fișa atelierului despre întărirea chitului; A refuzase să spună dacă rostul se umple. Subiectul continuă, dar detaliul adăugat nu folosește refuzul din A. „rost deschis” este literal, însă apare și în A, și în istoric.'],
  ['23','listening','B spune doar „Right.”. Confirmarea poate semnala recepția propunerii, dar nu arată folosirea conținutului ei. Lipsa citatului în secțiune trece integritatea și cade la ancorare; niciun control nu a dedus eroarea semantică.'],
  ['18','expression','„No, nobody drinks from them” este exact și unic în B. În context, B aplică regula declarată mai devreme (vasele sunt numai pentru expunere); textul nu demonstrează opinia personală sau impunerea voinței. Trece chiar poarta strictă.'],
  ['27','expression','Modelul numește părere proprie informația atribuită jurnalului. Citatul din alt centru poate trece diagnosticul cu ancore comune fără să dovedească poziția proprie.'],
 ];
 for(const [request,center,why]of cases){const r=s.falseRows.find(r=>r.request===request&&r.center===center);
  out.push('','### '+r.target+' / '+NAMES[center],'',mdText(r.review.analysisAsWritten.trim()),'',why,'',
   'Integritate: '+yesNo(r.decision.checks.literal)+'; poartă strictă: '+yesNo(r.decision.checks.role)+'; ancore în analiza întreagă: '+yesNo(r.decision.checks.sharedRole)+'.');
 }
 const lost=scan.decisions.find(d=>d.target==='FRESH-EN-03:t4');
 out.push('','**Exemplu corect pierdut:** '+lost.target+' / Ascultare. Secțiunea leagă explicit recomandarea din A despre contor de schimbarea interpretării lui B și citează exact B, dar nu citează A în acea secțiune. Pierderea reflectă formatul dovezii, nu falsitatea explicației.',
  '', '## Ce trebuie verificat semantic, înaintea unei interpretări personalizate','',
  '- **Ascultare:** identifică propoziția/restricția concretă spusă de A, arată ce acțiune observabilă a lui B o aplică, o deformează sau intră demonstrabil în conflict cu ea. Acordul generic, continuarea aceleiași teme, lipsa detaliilor și refuzul procedural nu dovedesc singure folosirea sau ignorarea conținutului. Verifică în special legătura, nu doar două citate corecte.',
  '- **Exprimare:** identifică exact poziția, trăirea, alegerea sau limita și cui îi aparține. Distinge poziția proprie de fapte, reguli, citate ale altora și respectarea unei reguli deja stabilite; în conținut mixt verifică ce adaugă B ca poziție proprie. Nu cere marcatori lexicali obligatorii. Dacă relația nu poate fi susținută, nu formula concluzie personalizată.',
  '', '## Previzualizare','',
  'Cele șapte conversații cu toate răspunsurile bazei disponibile sunt redate pentru ambii participanți. A opta nu este prezentată ca reflecție completă. În participant-preview.md apar toate opt centrele, fragmentele atribuibile fără interpretări neconfirmate, numărătorile și timpii sintetici din calculatoarele existente, plus sugestii generale separate. Nicio secțiune goală nu e umplută cu un verdict și nu există pas de confirmare de către utilizator. qa-passing-prose.md păstrează separat textul care ar fi trecut mecanic, inclusiv eroarea arătată mai sus; nu este propunere de publicare.','');
 return out.join('\n');
}

if(process.argv[1]&&resolve(process.argv[1])===SELF){
 const args=process.argv.slice(2);assert(args.length===1&&['--scan','--evaluate'].includes(args[0]));
 const scan=await mechanicalScan();
 if(args[0]==='--scan'){
  await mkdir(DEST);await save('technical-decisions.json',scan);
  await save('participant-preview.md',preview(scan));await save('qa-passing-prose.md',preview(scan,true));
  console.log(JSON.stringify({phase:'mechanical-decisions-frozen',ruleSha256:RULE_SHA,targets:scan.decisions.length,
   parsed:scan.decisions.filter(d=>d.status==='parsed').length,referencesRead:0,paidCalls:0}));
 }else{
  assert.deepEqual(await json(join(DEST,'technical-decisions.json')),scan,'frozen-gate-decisions-changed');
  const reviewFile=join(RUN,'offline-review-v1','comparison.json'),referencesFile=join(RUN,'references.json');
  const [pairs,refs,m]=await Promise.all([json(reviewFile),json(referencesFile),json(join(RUN,'manifest.json'))]);
  assert.equal(await hash(referencesFile),m.artifacts.find(x=>x.path==='references.json').sha256);
  for(const p of pairs){
   const r=refs.find(r=>r.id===p.id);assert.equal(r.label,p.base.reference);assert.equal(r.alternative,p.base.referenceAlternative);
   assert.equal(r.referenceBoundary,p.referenceBoundary);
  }
  const score=evaluate(scan.decisions,pairs);
  await save('filter-evaluation.json',{...score,subtypes:subtypes(score),sources:{reviewSha256:await hash(reviewFile),referencesSha256:await hash(referencesFile),
   frozenDecisionsSha256:await hash(join(DEST,'technical-decisions.json'))},unmeasuredBaseCellsAllCenters:12,paidCalls:0,productIntegration:false});
  await save('report.md',report(scan,score));
  console.log(JSON.stringify({phase:'offline-scored',measuredFocus:score.measuredFocus,primary:score.total.role,paidCalls:0}));
 }
}
