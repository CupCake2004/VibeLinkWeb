// Offline evaluation and rendering. Reads the frozen simulation before joining historical labels.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {AUDIT,freeze,pretty} from './freeze-claim-display-audit.mjs';
import {collect,participant} from './evaluate-semantic-verifier.mjs';
import {NAMES,SEMANTIC} from './full-eight-presentation.mjs';
import {sha} from './prepare-paired-details.mjs';
import {reread} from './claim-display-audit-reread.mjs';

const HERE=fileURLToPath(import.meta.url),FROZEN='575a39b6ed8eccb52140d62af2c7c7fd02a1f8250168dd660f66701e1831a63f';
const names={S:'Susținută în centru',W:'Verdict plauzibil, legătură slabă',F:'Atribuire falsă/nesusținută',A:'Absență, nu comportament',
 D:'Detaliu sau citat, nu afirmație analitică',X:'Alt centru'};
const gaps={U:'Clauză distinctă neverificată',C:'Atribuire centrală în afara ancorei',J:'Motivare în afara ancorei',Q:'Calificare/legătură în afara ancorei',
 R:'Reiterare sau formulă de încadrare',X:'Conținut de alt centru'};
const outcomes=['well-supported','false','weak-correct','original-abstention'];
const historicalNames={'well-supported':'Bine susținute',false:'False','weak-correct':'Verdict corect, explicație slabă','original-abstention':'Abțineri admise'};
const causes={spill:'Aprobare corectă extinsă la clauză neverificată',wrong:'Aprobare greșită pe o ancoră din centru',abstention:'Abținere tratată ca observație',
 weak:'Verdict corect, explicație slabă (istoric)',mixed:'Secțiune cu două centre',gapRisk:'Clauză problematică neancorată'};
const count=(xs,f)=>xs.filter(f).length;

export function evaluateAudit(frozen,hist){
 const lookup=new Map(reread.map(([q,c,claims,notes={},mix=[]])=>[q+':'+c,{claims,notes,mix}]));
 assert.equal(lookup.size,41);
 const accepted=hist.rows.filter(r=>r.accepted),rows=frozen.rows.map(r=>{
  const old=accepted.find(x=>x.id===r.id),a=lookup.get(r.request+':'+r.center);
  assert(old&&a);assert.equal(old.original,r.original);
  assert.deepEqual(old.claims,r.claims.map(({claim,judgment,why,evidence})=>({claim,judgment,why,evidence})));
  assert.equal(a.claims.length,r.claims.length);
  const claims=r.claims.map((cl,i)=>{
   const [quality,note]=a.claims[i];assert(quality in names);
   return{...cl,quality,note};
  });
  const unanchored=r.unanchored.map(g=>{
   const [code,note]=a.notes[g.n]??['','Numai formulă introductivă, punctuație sau legătură sintactică; nicio afirmație separată.'];
   return{...g,kind:code?gaps[code[0]]:'Încadrare/sintaxă',problematic:code.endsWith('!'),note};
  });
  assert(Object.keys(a.notes).every(n=>unanchored.some(g=>g.n===Number(n))));
  const visible=claims.filter(c=>c.eligible);
  assert.deepEqual(r.simulation,visible.map(c=>({n:c.n,text:c.claim})));
  const flags={spill:claims.some(c=>c.quality==='S')&&unanchored.some(g=>g.problematic),wrong:claims.some(c=>c.quality==='F'),
   abstention:old.kind==='original-abstention',weak:old.kind==='weak-correct',mixed:a.mix.length>0,gapRisk:unanchored.some(g=>g.problematic)};
  return{...r,claims,unanchored,historicalKind:old.kind,referenceBoundary:old.referenceBoundary,otherCenters:a.mix,flags};
 });
 const byHistorical=Object.fromEntries(outcomes.map(k=>{
  const rs=rows.filter(r=>r.historicalKind===k),kept=rs.filter(r=>r.simulation.length);
  return[k,{original:rs.length,shown:kept.length,notShown:rs.length-kept.length,
   qualityShown:Object.fromEntries(Object.keys(names).map(s=>[s,count(kept.flatMap(r=>r.claims),c=>c.eligible&&c.quality===s)]))}];
 }));
 assert.deepEqual(outcomes.map(k=>byHistorical[k].original),[19,10,5,7]);
 const flags=Object.keys(causes),causeCounts=Object.fromEntries(flags.map(f=>[f,count(rows,r=>r.flags[f])]));
 const overlaps=Object.fromEntries(flags.flatMap((f,i)=>flags.slice(i+1).map(g=>[f+'+'+g,count(rows,r=>r.flags[f]&&r.flags[g])])));
 const claims=rows.flatMap(r=>r.claims),shown=claims.filter(c=>c.eligible);
 const sameCenterWrong=claims.filter(c=>c.quality==='F');
 const gapCount=rows.flatMap(r=>r.unanchored).filter(g=>g.problematic).length;
 const byCenter=Object.fromEntries(['listening','expression'].map(k=>{const rs=rows.filter(r=>r.center===k),c=rs.flatMap(r=>r.claims.filter(c=>c.eligible));
  return[k,{original:rs.length,shown:count(rs,r=>r.simulation.length>0),quality:Object.fromEntries(Object.keys(names).map(s=>[s,count(c,x=>x.quality===s)]))}];}));
 return{rows,summary:{sections:rows.length,anchors:claims.length,displayedAnchors:shown.length,displayedSections:count(rows,r=>r.simulation.length>0),
  byHistorical,byCenter,causeCounts,overlaps,problematicUnanchoredSpans:gapCount,problematicUnanchoredSpansRemoved:gapCount,
  distinctSameCenterWrongAnchors:sameCenterWrong.length,wrongAnchorsRemaining:count(shown,c=>c.quality==='F'),
  shownByQuality:Object.fromEntries(Object.keys(names).map(s=>[s,count(shown,c=>c.quality===s)])),
  hiddenByUnit:Object.fromEntries(['F','Q','M','X'].map(code=>[code,count(claims,c=>!c.eligible&&c.unitCode===code)])),
  offCenterAnchors:count(claims,c=>c.quality==='X'),disputedShown:count(rows,r=>r.referenceBoundary&&r.simulation.length>0),
  status:'closed-verifier-does-not-advance',paidCalls:0,ruleSimulationOnly:true}};
}
const esc=s=>s.replace(/[&<>]/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])).replace(/[\\`*_\[\]#|~]/gu,'\\$&').replaceAll('\n','<br>');
const span=s=>s?'['+s.start+', '+s.end+')':'ambiguu';
const unit={K:'Afișată',F:'Fragment dependent',Q:'Citat de probă, nu observație',M:'Pierde context/calificare',X:'În afara centrului'};
export function fullReport(s){
 const out=['# Audit comparativ: 41 de secțiuni și 46 de ancore','',
  'Textele sunt originale. Coloana „regula actuală” reprezintă afișarea efectivă a prozei după trim-ul utilizat deja, nu ceea ce verificatorul a ancorat. Coloana simulată folosește exclusiv subșiruri exacte, fără completări. Offseturile sunt UTF-16 în secțiunea originală, capătul final exclus. JSON-ul păstrează și spațiile terminale.',
  '', 'Relectură AI de diagnostic, după înghețarea eligibilității. Nicio reclasificare istorică. Golurile de mai jos separă afirmații și motive de punctuație sau introduceri.',''];
 for(const r of s.rows){
  out.push('## '+r.id+' — '+r.author+' / '+r.language.toUpperCase(),'',
   'Istoric: '+historicalNames[r.historicalKind]+(r.referenceBoundary?' (disputată)':'')+'. Verificator: '+r.verifierState+' — '+esc(r.verifierReason)+'.'+
    (r.otherCenters.length?' Centru suplimentar în aceeași secțiune: '+r.otherCenters.map(c=>NAMES[c]).join(', ')+'.':''),
   '', '| Originalul complet | Regula actuală: ce ar afișa | Simularea: numai afirmația completă |','|---|---|---|',
   '| '+esc(r.original)+' | '+esc(r.originalDisplay)+' | '+(r.simulation.length?r.simulation.map(c=>esc(c.text)).join('<br>'):'Nimic.')+' |',
   '', '### Ce a verificat','');
  for(const c of r.claims){
   out.push('- Ancora '+c.n+' '+span(c.locator)+': „'+esc(c.claim)+'”.','  - Verdict brut: **'+c.judgment+'**. Motiv brut: '+esc(c.why));
   for(const e of c.evidence){
    const m=r.prefix.find(m=>m.id===e.id),role=e.id===r.A?'A':e.id===r.B?'B':'istoric';
    out.push('  - Dovadă brută '+e.id+' / '+role+' / '+m.author+': „'+esc(e.quote)+'”.');
   }
   out.push('  - Unitate: '+unit[c.unitCode]+'. '+esc(c.unitReason),'  - Relectură: '+names[c.quality]+'. '+esc(c.note));
  }
  out.push('','### Ce nu a fost ancorat','');
  if(!r.unanchored.length)out.push('Niciun interval.');
  for(const g of r.unanchored)out.push('- '+span(g)+' '+(g.problematic?'**Problemă:** ':'')+g.kind+' — '+esc(g.note),'','    '+esc(JSON.stringify(g.text)),'');
  const tags=Object.keys(causes).filter(k=>r.flags[k]).map(k=>causes[k]);
  if(tags.length)out.push('Cauze (se pot suprapune): '+tags.join('; ')+'.','');
 }
 return out.join('\n');
}
export function brief({summary:s}){
 const out=['# Concluzie: unitatea de afișare limitează extinderea, nu verifică sensul','',
  '**Verificatorul nu avansează.** Din 41 de secțiuni și 46 de ancore, simularea afișează '+s.displayedAnchors+' ancore autonome, din '+s.displayedSections+' secțiuni. Nu extindem, nu combinăm și nu corectăm fragmente.',
  '', '| Categorie istorică a secțiunii | Înainte | Mai apare ceva | Nu mai apare nimic |','|---|---:|---:|---:|'];
 for(const k of outcomes){const g=s.byHistorical[k];out.push('| '+historicalNames[k]+' | '+g.original+' | '+g.shown+' | '+g.notShown+' |');}
 out.push('','**Pe afirmațiile efectiv afișate**, relectura separă '+s.shownByQuality.S+' susținute, '+s.shownByQuality.F+' atribuiri false/nesusținute, '+s.shownByQuality.W+
  ' cu legătură slabă și '+s.shownByQuality.A+' absențe afișate nepotrivit. Cele 16 susținute includ 15 din secțiunile bine susținute inițial și o afirmație îngustată dintr-o secțiune cu explicație slabă; motivul verificatorului rămâne greșit la aceasta. Din cele 8 atribuiri rămase, șase vin din secțiunile false istoric, iar două din explicațiile slabe cu verdict de secțiune corect. Nu sunt 8 noi erori și nu schimbăm punctajele originale.',
  '', 'Din cele 16 ancore neafișate: '+s.hiddenByUnit.F+' fragmente, '+s.hiddenByUnit.Q+' citate de probă, '+s.hiddenByUnit.M+' dependente de context sau calificare și '+s.hiddenByUnit.X+' din alt centru.',
  '', '| Cauză, cu suprapuneri | Secțiuni |','|---|---:|');
 for(const [k,label]of Object.entries(causes))out.push('| '+label+' | '+s.causeCounts[k]+' |');
 out.push('','Suprapuneri nenule (aceeași secțiune poate fi în mai multe perechi):','');
 for(const [k,n]of Object.entries(s.overlaps).filter(([,n])=>n>0)){
  const [a,b]=k.split('+');out.push('- '+causes[a]+' × '+causes[b]+': '+n+'.');
 }
 out.push('','Cele '+s.problematicUnanchoredSpans+' intervale problematice neancorate sunt eliminate din afișare, inclusiv cazurile de extindere din tabel. Un interval poate conține mai multe clauze. Două dintre cele patru secțiuni mixte mai afișează afirmația din centrul lor; niciuna nu mai afișează afirmația de Clarificare. Eliminarea unui interval nu înseamnă corectarea sensului.',
  '', '## Exemple', '',
  '- **Ascultare, FRESH-RO-01:t1:** propunerea solventului contrazice restricția; ancora autonomă rămâne. Coada originală „demonstrând astfel o distorsionare a informației” nu mai apare. A fost probată acțiunea incompatibilă, nu o deformare separată a formulării.',
  '- **Ascultare, FRESH-RO-04:t4:** „molia cu dungi pe marginea aripilor” trece și în simulare. În B se folosește reperul lămpii, nu dungile. Verdictul support de secțiune rămâne cel vechi, dar afirmația verificată numește detaliul greșit.',
  '- **Exprimare, FRESH-RO-02:t0:** rămâne afirmația despre opinia proprie; nu mai apare extensia despre „o alegere identificabilă și o trăire proprie”. Nici motivul eronat al verificatorului nu se afișează.',
  '- **Exprimare, FRESH-EN-01:t2:** clauza despre impunerea voinței dispare; afirmația că „No, nobody drinks from them” ar fi opinie proprie rămâne falsă, deoarece aplică regula deja stabilită.',
  '- **Exprimare, FRESH-EN-02:t2:** afirmația despre schimbarea propriei perspective rămâne; concluzia despre Clarificare, admisă anterior în aceeași secțiune, nu mai apare.',
  '', '**Recomandare:** merită ca o eventuală afișare să lege aprobarea de afirmația completă, nu de containerul ei. Nu merită activată pe baza acestui verificator: rămân afirmații greșite cu dovezi literale, absențe clasate ca observații și motive prea slabe. Nu alegem ex post numai ancorele reușite și nu propunem rerulare.',
  '', 'Vezi [cele 41 de comparații](41-sections.md), [previzualizarea QA](participant-preview.md) și auditul JSON. Aceasta este relectură AI pe lot inspectat, fără apeluri sau modificări ale punctajelor.','');
 return out.join('\n');
}
export function preview({rows},hist){
 const conversation='FRESH-RO-02',author='P1',st=hist.scan.structural.find(x=>x.conversationId===conversation&&x.participant===author).observations;
 const out=['# Previzualizare de diagnostic — '+conversation+' / '+author,'',
  'Comparație a ceea ce ar vedea participantul în QA. Nu se arată justificarea verificatorului și nu se cere confirmare. Un fragment prezent aici a trecut doar simularea, nu este aprobat pentru produs.',
  '', '## Din conversația ta',''];
 for(const center of SEMANTIC){
  out.push('### '+NAMES[center],'');
  const selected=rows.filter(r=>r.center===center&&r.target.startsWith(conversation+':')&&r.author===author);
  if(!selected.length){out.push(['listening','expression'].includes(center)?'Nicio secțiune admisă.':'Centru în afara auditului.','');continue;}
  for(const r of selected)out.push('**'+r.target.split(':').at(-1)+'**','','| Regula actuală | Numai afirmația completă |','|---|---|',
   '| '+esc(r.originalDisplay)+' | '+(r.simulation.length?r.simulation.map(c=>esc(c.text)).join('<br>'):'Nimic.')+' |','');
 }
 const {reciprocity:r,rhythm:y}=st;
 out.push('### Reciprocitate','',r.self.turns+' din '+(r.self.turns+r.partner.turns)+' ture ale tale. Numărătoare, nu scor.','',
  '### Ritm','',y.selfReplyTiming.medianMs===null?'Indisponibil.':(y.selfReplyTiming.medianMs/1000).toLocaleString('ro-RO')+' s mediană ('+y.selfReplyTiming.samples+' intervale).',
  'Timestampuri sintetice, timp de trimitere, nu citire.','',
  '**Sugestii generale, nu concluzii despre tine**','',
  '- Când o restricție contează, poți spune concret cum ai ținut cont de ea.',
  '- Dacă vrei să exprimi o poziție, poți distinge ce ai aflat de ce preferi sau propui.','');
 return out.join('\n');
}
export async function runAudit(){
 const fb=await readFile(join(AUDIT,'unscored-simulation.json'));assert.equal(sha(fb),FROZEN);
 const frozen=JSON.parse(fb);assert.deepEqual(await freeze(),frozen);
 const hist=await collect(),a=evaluateAudit(frozen,hist);
 assert.equal(await readFile(join(AUDIT,'..','offline-review-v1','participant-example.md'),'utf8'),participant(hist));
 assert.equal(hist.decision,'inconclusive-technical');
 assert.equal(hist.total.verifier.wellSupportedKept,19);assert.equal(hist.total.verifier.falsePassed,10);
 return{...a,hist,frozenSimulationSha256:FROZEN};
}
if(process.argv[1]&&resolve(process.argv[1])===HERE){
 const args=process.argv.slice(2);assert(args.length===0||(args.length===1&&args[0]==='--save'));
 const a=await runAudit(),save=(p,b)=>writeFile(join(AUDIT,p),b,{flag:'wx'});
 if(args.length){
  await save('summary.json',pretty({...a.summary,frozenSimulationSha256:a.frozenSimulationSha256}));
  await save('41-sections.json',pretty(a.rows));await save('41-sections.md',fullReport(a));
  await save('report.md',brief(a));await save('participant-preview.md',preview(a,a.hist));
 }
 console.log(pretty(a.summary));
}
