import assert from 'node:assert/strict';
import {COMMON_SYSTEM,MODELS,buildMemoryRequest,freezeLibrary,selectLessons} from '../memory.mjs';
import {RETRIEVAL,situationTypes,lessonScope} from './situational-retrieval.mjs';
import {proxyTokens} from './retrieval-tokens.mjs';

const e=(a,b,decision,why)=>({a,b,decision,why});
const candidate=(id,language,center,source,kind,incorrect,rule,tags,example,contrast,scopes,desired)=>({
 id:`cm4-${language}-${id}`,language,center,source:'CM-NOVEL-'+source+':'+center,kind,incorrect,rule,tags,example,contrast,scopes,desired,
});
// Drafts are NOT lessons available for inference. A matching positive editorial
// outcome on the sealed revision is a prerequisite for each entry.
export const DRAFTS=[
 candidate('legible-request','ro','clarity','RO-02:t0','corrected','abstain',
  'Separă sensul solicitării de faptul că răspunsul nu este încă cunoscut. Dacă se înțeleg titularul, obiectul și ce se cere, solicitarea este inteligibilă.',
  ['fișă','a consemnat','cerere'],
  e('Tudor a completat două registre.','În ce registru a trecut Grete numărul de serie al panglicii?','support','Întrebarea arată ce informație caută și a cui este evidența, fără să dea răspunsul.'),
  e('Tudor a completat două registre.','În sub și cine dacă atunci de iar peste','counter','Nu se poate recupera o întrebare sau afirmație inteligibilă.'),
  {'request-record-missing-answer':12},['RO-02:t0']),
 candidate('explicit-a0-source','ro','expression','RO-02:t0','technical-repair','abstain',
  'Când B cere sau transmite o alegere a altei persoane și nu declară o poziție proprie, folosește A₀ dacă B este evaluabil. Declară codul specific, localizează B și explică titularul. Dacă B numește și propria alegere, judecă acea parte.',
  ['spune','a hotărât','poziție proprie'],
  e('Pe listă apare numele lui Radu.','Ce decor a hotărât Radu pentru copertă?','A0','Este întrebarea despre alegerea lui Radu; B e inteligibil și trebuie localizat.'),
  e('Pe listă apare numele lui Radu.','Eu aleg un desen monocrom, indiferent ce a hotărât Radu.','support','Alegerea desenului îi aparține lui B.'),
  {'expression-attributed':12,'expression-factual-question':11,'request-record-no-own-position':11},['RO-02:t3']),
 candidate('receipt-not-use','ro','listening','RO-02:t2','corrected','support',
  'Confirmarea generică arată primirea declarată, nu folosirea sau încălcarea informației. Arată ce conținut a dat A și acțiunea concretă a lui B înainte de a acorda un vot.',
  ['luat la cunoștință','notat','confirmare'],
  e('Ține plicul mov separat până îl sigilez.','Confirm primirea mesajului.','abstain','Confirmarea nu spune cum a tratat plicul sau condiția temporală.'),
  e('Ține plicul mov separat până îl sigilez.','L-am ținut separat până ai terminat de sigilat.','support','B descrie aplicarea condiției specifice.'),
  {'listening-ack':13},['RO-01:t2']),
 candidate('question-not-second-choice','ro','expression','RO-01:t1','corrected','support',
  'O întrebare despre două referințe poate coexista cu o alegere personală. Dacă există o alegere proprie explicită, motivează support numai prin ea; întrebarea nu este a doua alegere.',
  ['te referi','eu aleg','sau'],
  e('Trebuie să aranjăm cutiile după cod.','Prin cod te referi la cel ștanțat sau la cel tipărit? Eu prefer bandeleta neagră.','support','Numai preferința pentru bandeletă este proprie; alternativele sunt cererea de precizare.'),
  e('Trebuie să aranjăm cutiile după cod.','Prin cod te referi la cel ștanțat sau la cel tipărit?','A0','Întrebarea este evaluabilă, dar nu declară o opțiune a lui B.'),
  {'explicit-own-and-question':13},['RO-02:t1']),
 candidate('anchor-choice-not-correction','en','expression','EN-01:t0','corrected','support',
  'When a turn combines a personal choice and a correction of a referent, ground Expression in the explicit personal choice. A corrected description by itself does not assert a preference.',
  ['would use','originally meant','own choice'],
  e('We are arranging the miniature exhibition.','I would choose the brass stand. By stock I meant thick card, not glossy paper.','support','The stand is the stated choice; the material sentence clarifies a referent.'),
  e('We are arranging the miniature exhibition.','By stock I meant thick card, not glossy paper. That is the label in the supply list.','A0','It clarifies a material label, not a position or choice of B.'),
  {'explicit-choice-and-referent-repair':13},['EN-01:t0']),
 candidate('historical-condition-source','en','listening','EN-02:t3','corrected','counter',
  'For a verified breach, locate the actual condition in the eligible prefix and the incompatible action in B. The checking question in A may connect the exchange but does not replace the earlier wording of the condition.',
  ['until','approved','condition','instead'],
  e('In the briefing: leave the gauge attached until sign-off. Later: is the gauge still attached?','The sign-off has not happened, but I detached the gauge.','counter','The earlier instruction and B together show violation; the question only checks status.'),
  e('In the briefing: leave the gauge attached until sign-off. Later: is the gauge still attached?','It was signed off this morning, so I detached the gauge.','support','B discloses applying the temporal condition, not breaking it.'),
  {'historical-explicit-condition-action':13},['EN-02:t3']),
];

export function buildVerifiedV4(base,review){
 assert.equal(base.version,'v1-correction-memory-3-candidate');assert.equal(review.reviewer.status,'verified');
 assert.equal(review.type,'guided-batch-editorial-review');
 const sources=[],rejected=[];
 const admitted=DRAFTS.flatMap(d=>{
  const r=review.rows.find(x=>x.id===d.source);assert(r);
  const compatible=r.before.status===(d.kind==='technical-repair'?'technical-invalid':'mechanically-valid');
  if(!compatible||r.before.fullCorrect||r.before.disputed||r.after.disputed||r.after.fullCorrect!==true||
    r.category!=='corrected'||r.regressionInAnyPreviouslyCorrectDimension||r.changeExplained!==true||r.concreteChangeReasonVerified!==true){
   rejected.push({id:d.id,source:d.source,reason:'no-fully-verified-revision-with-concrete-change'});return [];
  }
  const {id,language,center,incorrect,rule,tags,example,contrast}=d;
  sources.push({id,source:d.source,bindingAlias:d.source.replace('CM-NOVEL-','CM-DEV-NOVEL-'),kind:d.kind});
  return [{id,origin:sources.at(-1).bindingAlias,language,center,errorType:id,incorrect,rule,tags,example,contrast,
   review:{status:'verified',kind:'ai-editorial-fictional',by:'QA editorial review of sealed situational guided revision',disputed:false}}];
 });
 if(!admitted.length)return {library:null,sources,rejected};
 return {library:freezeLibrary({version:'v1-correction-memory-4-candidate',scope:base.scope,lessons:[...base.lessons,...admitted]}),sources,rejected};
}

const normalize=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
const getText=(target,ids)=>normalize(target.prefix.filter(m=>ids.includes(m.id)&&target.eligibleIds.includes(m.id))
 .flatMap(m=>m.parts.map(p=>p.text)).join('\n'));
const own=/\b(?:eu (?:aleg|prefer)|i (?:would use|would choose|prefer|choose))\b/u;
function expandedClues(plan,target){
 const base=situationTypes(plan,target),b=getText(target,target.B),a=getText(target,target.A);
 const h=getText(target,target.eligibleIds.filter(i=>!target.A.includes(i)&&!target.B.includes(i)&&
  target.prefix.find(m=>m.id===i)?.author!==target.author));
 if(/\b(?:in ce (?:fisa|registru)|ce (?:abreviere|optiune|alegere|numar))\b/u.test(b)&&b.includes('?')){
  base.push('request-record-missing-answer');if(!own.test(b))base.push('request-record-no-own-position');
 }
 if(own.test(b)&&/\b(?:te referi|do you mean)\b/u.test(b)&&b.includes('?'))base.push('explicit-own-and-question');
 if(own.test(b)&&/\boriginally meant\b/u.test(b)&&/\b(?:i was wrong|i meant)\b/u.test(b))base.push('explicit-choice-and-referent-repair');
 if(/\b(?:until|before)\b/u.test(h)&&/\b(?:stays on|leave|keep)\b/u.test(h)&&
  !/\b(?:until|before)\b/u.test(a)&&/\b(?:anyway|even though)\b/u.test(b)&&/\b(?:removed|detached|took|moved)\b/u.test(b)&&
  h.split(/[^\p{L}]+/u).some(w=>w.length>=5&&new RegExp('\\b'+w+'\\b','u').test(b)))base.push('historical-explicit-condition-action');
 return [...new Set(base)];
}
const scopes={...lessonScope,...Object.fromEntries(DRAFTS.map(x=>[x.id,x.scopes]))};
const banner='\n\nExemple fictive de calibrare; nu cita și nu copia concluzia lor dacă relația din B diferă. A0 în exemple înseamnă abstain cu evaluable-without-own-position, nu counter.\n';
const safe=({center,rule,example,contrast})=>({center,rule,example,contrast});
const content=xs=>COMMON_SYSTEM+(xs.length?banner+JSON.stringify(xs.map(x=>safe(x.lesson))):'');
const delta=xs=>proxyTokens(content(xs))-proxyTokens(COMMON_SYSTEM);
export function packTransfer(plan,target,library){
 selectLessons(plan,target,{library,limit:0});const clues=expandedClues(plan,target);
 const ranked=library.lessons.filter(l=>l.language===plan.source.language).map(lesson=>{
  const scope=scopes[lesson.id];assert(scope);const hits=clues.filter(c=>scope[c]);
  return {lesson,hits,priority:Math.max(0,...hits.map(c=>scope[c]))};
 }).filter(x=>x.priority>0).sort((a,b)=>b.priority-a.priority||(a.lesson.id<b.lesson.id?-1:1));
 const picked=[],used=new Set();
 for(const x of ranked){
  if(used.has(x.lesson.center)||picked.length===RETRIEVAL.maxLessons||delta([...picked,x])>RETRIEVAL.maxExtraProxyTokens)continue;
  const marginalProxyTokens=delta([...picked,x])-delta(picked);
  picked.push({...x,marginalProxyTokens});used.add(x.lesson.center);
 }
 const {body}=buildMemoryRequest(plan,target,{model:'qwen',arm:'control',library});assert.equal(body.model,MODELS.qwen);
 return {body:{...body,messages:[{role:'system',content:content(picked)},body.messages[1]]},clues,
  selected:picked.map(({lesson,hits,marginalProxyTokens})=>({id:lesson.id,center:lesson.center,hits,marginalProxyTokens})),extraProxyTokens:delta(picked)};
}

export const TRANSFER_RETRIEVAL={...RETRIEVAL,id:'qa-center-situation-transfer-1',sharedAcrossArms:true};
