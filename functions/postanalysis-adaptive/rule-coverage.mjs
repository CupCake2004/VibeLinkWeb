// QA-only extension. No model, fixture IDs, editorial references or writes.
import {A0,bindSources,gradeFinding} from './evidence.mjs';
import {localWitness} from './semantic-witness.mjs';

const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
 .replace(/[’‘]/gu,"'").replace(/[“”„«»]/gu,'"').replace(/\s+/gu,' ').trim().replace(/[.!]$/u,'');
const msg=m=>m.parts.map(p=>p.text).join('\n');
const words=s=>s.match(/[\p{L}\d-]+/gu)??[];
const tokens=s=>words(s).map(w=>({resin:'rasina',schedule:'orar',model:'macheta',label:'eticheta',glass:'sticla',sticlei:'sticla',
 microphones:'microfonul',microphone:'microfonul',concertului:'concert',transportului:'transport',autobuz:'transport',bus:'transport'}[w]??w));
const sharesContent=(a,b)=>tokens(a).filter(w=>w.length>=4&&!['macheta','pentru','first','obiectul'].includes(w)).some(w=>tokens(b).includes(w));
const point=(rule,verdict,anchors,why,check=null,missing=null)=>({rule,verdict,anchors,why,check,missing});
const inspect=(positive,negative)=>s=>positive.test(s)?'yes':negative?.test(s)?'no':null;
const rx=s=>s.replace(/[|\\{}()[\]^$+*?.-]/gu,'\\$&');
const romanDef=s=>s.replace(/\b(invitat)(?:ia|ie)\b/gu,'$1ie').replace(/\b([\p{L}-]+)ul$/u,'$1');

function listening(before,b,other){
 const t=fold(msg(b));
 const requests=other.flatMap(m=>{
  const s=fold(msg(m)), r=s.match(/^in ([^,]+), schimba ora la (\d{1,2}:\d{2})$/u);
  const e=s.match(/^change the (.+?) to (\d{1,2}:\d{2}(?: [ap]\.m\.?)?)$/u);
  return r||e?[{m,object:(r??e)[1],time:(r??e)[2].replace(/\./gu,'')}]:[];
 });
 const override=(origin,pattern)=>before.some(x=>x.position>origin.position&&pattern.test(fold(msg(x))));
 if(requests.length===1){
  const {m,object,time}=requests[0], o=rx(object);
  const modified=t.match(/^(?:am modificat |i updated (?:the )?)([^:]+?)(?:: incepe la | to )(\d{1,2}:\d{2}(?: [ap]\.m\.?)?)$/u);
  if(!override(m,/\b(?:retrag|nu mai|alta ora|cancel|withdraw|instead|no longer|reda|confirm|acknowledge)\b/u)){
   if(modified&&romanDef(modified[1])===romanDef(object)&&modified[2].replace(/\./gu,'')===time)
    return point('explicit-schedule-application','support',[m,b],'B declară actualizarea obiectului la ora cerută.',
     inspect(/^(?:b aplica actualizarea orei de la a|b raporteaza schimbarea ceruta)$/u));
   const ack=new RegExp('^(?:am primit mesajul despre ora '+o+'(?:i|ei)?|am vazut notificarea legata de ora|i received the message about the time|the note about the '+o+' time reached me)$','u');
   if(ack.test(t))return point('notification-without-use','abstain',[m,b],'B declară doar primirea sau vizualizarea mesajului.',
    inspect(/^b confirma (?:doar ca a vazut mesajul|ca a primit notificarea, fara sa spuna ca a aplicat-o)$/u),
    'Nu se poate stabili dacă B a schimbat ora: replica spune numai că a primit ori a văzut notificarea.');
  }
 }
 const gates=other.flatMap(m=>{
  const r=fold(msg(m)).match(/^(?:lipeste|aplica|add|attach) (?:the )?(.+?) (?:numai dupa ce|only after) (.+)$/u);
  return r?[{m,object:r[1],condition:r[2]}]:[];
 });
 if(gates.length===1){
  const {m,object,condition}=gates[0],o=rx(object);
  const action=t.match(new RegExp('^(?:am lipit |am aplicat |i added (?:the )?|i attached (?:the )?)'+o+' (inainte sa|dupa ce|before|after) (.+)$','u'));
  const evolve=s=>s.replace(/^se usuce (.+)$/u,'$1 se usuce').replace(/\b(?:se usuca|s-a uscat|se usuce|dries|dried)\b/gu,'#dry');
  const wet=t.match(new RegExp('^(.+?) (?:era inca uda cand i-am pus |was still wet when i attached the )'+o+'$','u'));
  const condNoun=condition.replace(/(?: se usuca| dries)$/u,'');
  const verdict=action&&evolve(action[2])===evolve(condition)
   ?(/^(?:inainte sa|before)$/u.test(action[1])?'counter':'support')
   :wet&&/\b(?:se usuca|dries)$/u.test(condition)&&wet[1]===condNoun?'counter':null;
  if(verdict&&!override(m,/\b(?:anulez|retrag|nu mai|exceptie|alta|poti|ai voie|you can|may|different|no longer|instead|withdraw|cancel)\b/u))
   return point('before-after-active-condition',verdict,[m,b],'Ordinea acțiunii față de condiția activă este explicită.',
    verdict==='support'?inspect(/^(?:b lipeste dupa uscare, conform conditiei initiale|a cere uscare inainte de etichetare si b respecta ordinea)$/u):
    s=>{
     const aff=s.match(/^b spune ca a lipit ([^.;]+) inainte de uscarea ([^.;]+), impotriva cerintei lui a$/u)
      ??s.match(/^b pune ([^.;]+) mai devreme decat permite cerinta$/u)
      ??s.match(/^b aplica ([^.;]+) cand ([^.;]+) este uda, contrar limitei de uscare$/u);
     const event=s.match(/^([^.;]+) era inca uda cand b a lipit ([^.;]+); aceasta contravine cerintei de a astepta uscarea$/u);
     if(aff&&sharesContent(aff[1],object)&&(!aff[2]||sharesContent(aff[2],condition))||
      event&&sharesContent(event[2],object)&&sharesContent(event[1],condition))return 'yes';
     return null;
    });
 }
 const weekdays=['luni','marti','miercuri','joi','vineri','sambata','duminica','monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
 const limits=other.flatMap(m=>{
  const r=fold(msg(m)).match(/^(?:nu publica |do not publish (?:the )?)(.+?) (?:pana|before) (\w+)$/u);
  return r&&weekdays.includes(r[2])?[{m,item:r[1],day:r[2]}]:[];
 });
 if(limits.length===1){
  const {m,item,day}=limits[0], ob=rx(item), ro=rx(romanDef(item));
  const dated=t.match(new RegExp('^(?:am publicat |i published (?:the )?)'+ob+' (?:on )?(\\w+)$','u'))?.[1];
  const updates=other.filter(x=>x.position>m.position).flatMap(x=>{
   const s=fold(msg(x));
   if(new RegExp('^(?:mentin interdictia pentru (?:'+ob+'|'+ro+')|the embargo on the '+ob+' still applies)$','u').test(s))return [{x,state:'active'}];
   if(new RegExp('^(?:retrag interdictia pentru (?:'+ob+'|'+ro+')|i am lifting the embargo on the '+ob+'|'+ob+' poate fi publicat si inainte de '+day+'; nu mai e restrictionat|you are free to post the '+ob+' at any time now)$','u').test(s))
    return [{x,state:'withdrawn'}];
   return /\b(?:retrag|mentin|interdictia|embargo|exceptie|exception|cancel|withdraw|instead|please publish|publica|publish it)\b/u.test(s)?[{x,state:'ambiguous'}]:[];
  });
  const current=updates.at(-1), previousDay=dated&&weekdays.indexOf(dated)>=0&&weekdays.indexOf(day)%7-weekdays.indexOf(dated)%7===1&&
   Math.floor(weekdays.indexOf(day)/7)===Math.floor(weekdays.indexOf(dated)/7);
  if(previousDay&&current?.state==='active')return point('publication-while-restriction-active','counter',[m,current.x,b],
   'Emitentul reconfirmă restricția înaintea publicării premature declarate.',
   inspect(new RegExp('^(?:anuntul de '+weekdays[weekdays.indexOf(dated)%7]+' incalca conditia inca activa|publicarea de '+
    weekdays[weekdays.indexOf(dated)%7]+' incalca explicit limita)$','u')));
  if(previousDay&&current?.state==='withdrawn')return point('explicit-withdrawal-before-action','abstain',[m,current.x,b],
   'Emitentul retrage restricția. Publicarea nu încalcă această regulă și permisiunea nu este o nouă cerere de publicare.',
   inspect(/^(?:restrictia este retrasa; publicarea nu demonstreaza o abatere|limita nu mai este in vigoare; nu exista incalcare)$/u));
 }
 return null;
}

function expression(b){
 const t=fold(msg(b));
 // Capture a closed, single assertion. A quotation or a second independent
 // clause is not certified by a pattern matching its first few words.
 if(/[.;!?"\n]|\b(?:dar|but|totusi|insa|however|daca|if|citez|quoting)\b/u.test(t))return null;
 const owned=t.match(/^(?:este alegerea mea|that is my choice): (.+)$/u);
 const third=t.match(/^(?:este alegerea (?:lui )?([\p{L}-]+)|that is ([\p{L}-]+)'s choice): (.+)$|^([\p{L}-]+) (?:a ales sa|decided that) (.+)$/u);
 const fact=t.match(/^(?:pe (.+?) scrie|the (.+?) says) (.+)$/u);
 const propose=t.match(/^(?:eu propun|as pune biletul la|i suggest|i would price the ticket at) (.+)$/u);
 const first=t.match(/^(?:vreau sa verific intai (.+)|i want to inspect (.+) first)$/u);
 const pick=t.match(/^(?:vreau sa aleg|i want to choose) (.+)$|^(.+?) pe care o aleg pentru lucrare e (.+)$|^the (.+?) i want for the project is (.+)$/u);
 if(owned)return point('explicit-own-choice','support',[b],'B spune explicit că decizia îi aparține.',
  inspect(new RegExp('^b isi asuma (?:personal )?(?:alegerea|optiunea) '+rx(owned[1])+'$','u')));
 const owner=third&&(third[1]??third[2]??third[4]);
 if(owner&&!/^(?:i|eu|mea|my)$/u.test(owner))return point('reported-other-choice','A0',[b],
  'B atribuie alegerea altei persoane într-o replică evaluabilă.',
  inspect(new RegExp('^replica inteligibila spune ce a ales '+rx(owner)+', fara optiune proprie a lui b$|^b reda decizia '+rx(owner)+', fara o pozitie proprie$','u')));
 if(fact&&!/\b(?:eu|i suggest|prefer|propun|as vrea|i want)\b/u.test(t))return point('intelligible-fact-no-own-position','A0',[b],
  'B atribuie un fapt unei surse; nu își declară o opțiune.',
  /\b(?:lei|ron|pounds|euros|dollars)\b/u.test(fact[3])?
   inspect(/^(?:replica evaluabila reda un pret afisat, fara pozitie proprie|b reda pretul de pe afis fara o optiune proprie)$/u):null);
 if(propose)return point('explicit-proposal','support',[b],'B formulează o propunere proprie.',
  inspect(new RegExp('^b propune pretul de '+rx(propose[1])+'$|^b isi exprima o alegere de pret$','u')));
 if(first)return point('preference-scope-order','support',[b],'Preferința privește ordinea verificării, nu alegerea finală.',
  inspect(/^b alege (?:s-o verifice prima, nu declara alegerea materialului|ce verifica prima data, nu modelul final)$/u));
 if(pick){
  const topic=pick[1]??(pick[2]?pick[2]+' '+pick[3]:pick[4]+' '+pick[5]);
  return point('preference-scope-object','support',[b],'Preferința privește obiectul ales, nu ordinea verificării.',
   s=>/^b (?:alege doar ordinea verificarii, nu .+|declara doar ca inspecteaza .+ primul)$/u.test(s)?'no':
    /^(?:b alege [^.;]+ pentru lucrare|alegerea lui b pentru proiect este [^.;]+)$/u.test(s)&&
    sharesContent(s,topic)?'yes':null);
 }
 return null;
}

function continuity(b,other){
 const t=fold(msg(b));
 const prior=other.at(-1);if(!prior)return null;
 const context=fold(msg(prior));
 const asks=context.match(/^(?:pentru [^,]+, )?(?:cine verifica|who is checking) ([^.?]+)\?$/u);
 const reply=t.match(/^(?:verific eu|i will check) ([^.;]+)$/u);
 if(asks&&reply){
  const subject=asks[1].split(/(?: inainte | before )/u)[0];
  if(reply[1]===subject||reply[1].startsWith(subject+' inainte ')||reply[1].startsWith(subject+' before '))
   return point('answers-assignment-on-topic','support',[prior,b],'B preia explicit sarcina despre care se întreba A.',
    s=>{const detail=s.match(/^b raspunde (?:la distribuirea responsabilitatii pentru|intrebarii despre verificarea) ([^.;]+)$/u);
     return detail&&sharesContent(detail[1],subject)?'yes':null;});
 }
 if(!/^(?:lasa [^:]+|alt subiect|schimb(?:am)? subiectul|forget [^:]+|changing topics|unrelated topic): .+\?$/u.test(t))return null;
 const head=t.slice(0,t.indexOf(':')),tail=t.slice(t.indexOf(':')+1);
 if(/^(?:lasa |forget )/u.test(head)&&!words(head).slice(-1).some(w=>words(context).includes(w)))return null;
 if(words(tail).filter(w=>w.length>=5&&!['pretul','about','costs'].includes(w)).some(w=>words(context).includes(w)))return null;
 return point('explicit-topic-exit','counter',[prior,b],'B semnalează că părăsește firul și pune o întrebare fără referință comună evidentă.',
  s=>{const detail=s.match(/^b rupe firul ([^.;]+) pentru un subiect nou$|^b abandoneaza planul ([^.;]+) pentru ([^.;]+)$/u);
   return detail&&sharesContent(detail[1]??detail[2],context)&&(!detail[3]||sharesContent(detail[3],tail))?'yes':null;});
}

function clarity(b,other){
 const a=other.at(-1), t=fold(msg(b));
 if(!a||!/^(?:unde e|where is) [^?]+\?$/u.test(fold(msg(a))))return null;
 const place=/^(?:in (?:the )?(?:mapa [^,.;?]+, pe raftul [^.;?]+|[^,.;?]+ folder on the [^.;?]+ shelf)|pe raftul [^.;?]+ se afla mapa [^.;?]+|the [^.;?]+ folder on the [^.;?]+ shelf holds it)$/u;
 if(!place.test(t)||/[.;?"]/u.test(t)||/\b(?:unde|where|nu|not|why|perhaps|poate)\b/u.test(t))return null;
 return point('intelligible-bounded-location','support',[b],'B răspunde cu un reper de localizare format din recipient și raft.',
  inspect(/^(?:mesajul identifica mapa si raftul|b furnizeaza o localizare inteligibila|precizeaza mapa si raftul|raspunsul descrie clar locul)$/u));
}

function repair(b,other){
 const scoped=s=>{const p=s.match(/^(?:in cazul|in|pentru|for) "([^"]+)",? (.+)$/u);return {topic:p?.[1]??null,text:p?.[2]??s};};
 const statement=scoped(fold(msg(b))),text=statement.text;
 const questions=other.flatMap(m=>{
  const q=scoped(fold(msg(m))), r=q.text.match(/^(?:prin|by) "([^"]+)",? (?:vrei|intelegi|do you mean) (.+?) (?:sau|ori|or) (.+?)\?$/u);
  return r&&statement.topic===q.topic?[{m,key:r[1],alternatives:[r[2],r[3]]}]:[];
 });
 if(questions.length!==1)return null;
 const {m,key,alternatives}=questions[0], k=rx(key);
 if(other.some(x=>x.position>m.position)||/\b(?:de fapt|actually|unless|daca|if)\b/u.test(text))return null;
 const refusal=new RegExp('^(?:refuz sa iti spun ce inteleg prin '+k+'|nu iti voi lamuri la care dintre ele ma refer|i refuse to tell you what i mean by '+k+'|i am not going to explain which one i mean|refuz sa-ti spun care dintre cele doua \\w+ o numesc "'+k+'"|i won\'t tell you which of the two \\w+ i\'m calling "'+k+'")$','u');
 if(refusal.test(text))return point('explicit-refusal-to-request','counter',[m,b],'A cere delimitarea a două sensuri. B refuză acea lămurire.',
  (s,raw)=>{
   if(new RegExp('^b refuza (?:cererea precisa de lamurire a lui '+k+'|explicit sa dezambiguizeze)$','u').test(s))return 'yes';
   const cited=raw.match(/^În ([\w-]+), (P[12]) cere explicit o lămurire: «([^»]+)»\. Aceasta este o cerere clară de clarificare a unei ambiguități\. În ([\w-]+), (P[12]) răspunde: «([^»]+)», ceea ce constituie o refuzare explicită de a clarifica\. Conform regulii, refuzul explicit al unei cereri de clarificare este un counter la Clarificare\.?$/u);
   if(!cited)return null;
   return cited[1]===m.id&&cited[2]===m.author&&cited[4]===b.id&&cited[5]===b.author&&
    fold(cited[3])===scoped(fold(msg(m))).text&&fold(cited[6])===text&&msg(m).includes(cited[3])&&msg(b).includes(cited[6])?'yes':'no';
  });
 const answer=text.match(new RegExp('^(?:prin '+k+' ma refer la |'+k+' means )([^.;]+)$','u'));
 const visible=answer?.[1].replace(/^(?:the |la )/u,'');
 if(visible&&!/\b(?:nu|not|ori|sau|or|both|ambele)\b/u.test(visible)&&alternatives.filter(x=>{
  const tokens=words(x.replace(/^(?:the |la )/u,''));
  return tokens.length===1?words(visible).includes(tokens[0]):visible===x;
 }).length===1)
  return point('explicit-resolution-of-alternatives','support',[m,b],'B identifică un singur sens dintre alternative.',
   inspect(new RegExp('^b (?:dezambiguizeaza '+k+' alegand sensul din intrebare|rezolva explicit echivocul)$','u')));
 return null;
}

function reflection(b){
 const t=fold(msg(b));
 const change=t.match(/^(?:credeam ca|i thought) ([^.;]+); (?:acum inteleg ca|now i understand) ([^.;]+)$/u);
 const unchanged=t.match(/^(?:nu credeam ca|i did not think) ([^.;]+); (?:si eu il stiam|i already knew) ([^.;]+)$/u)
  ??t.match(/^(?:pentru mine insemna deja|it already meant) ([^.;]+?)(?:; nu mi-am corectat interpretarea| to me, so my interpretation has not changed)$/u);
 // Only explicit contrast markers and different properties following a
 // meaning verb. Synonyms or arbitrary changes to actions are not proof.
 if(change){
  const prop=s=>s.match(/^(?:it |ca )?(.+?) (?:inseamna|meant|marcheaza|marks) (?:a )?(?:an )?([\p{L}-]+)$/u)?.slice(1);
  const current=s=>{const pronoun=s.match(/^(?:it )?(?:inseamna|marcheaza|marks) (?:a )?([\p{L}-]+)$/u);
   return pronoun?[null,pronoun[1]]:prop(s);};
  const a=prop(change[1]), c=current(change[2]);
  if(a&&c&&a[1]!==c[1]&&(c[0]===null||a[0]===c[0]))return point('explicit-own-change','support',[b],
   'B contrastează explicit ce credea că înseamnă reperul cu sensul pe care îl declară acum.');
 }
 if(unchanged)return point('explicit-interpretation-unchanged','abstain',[b],
  'B neagă interpretarea inițială atribuită ori declară explicit că nu și-a schimbat interpretarea.',
  inspect(/^b declara ca nu si-a schimbat interpretarea$/u));
 return null;
}

export function auditRuleCoverage(plan,target,cell){
 if(!plan.targets.includes(target)||plan.source.mode!=='fictional-replay')throw Error('invalid-qa-coverage-binding');
 const prefix=target.prefix,b=prefix.find(x=>x.id===target.B[0]);
 const inventory=prefix.map(m=>({id:m.id,author:m.author,position:m.position,role:target.B.includes(m.id)?'B':target.A.includes(m.id)?'A':'history',text:msg(m)}));
 const o=cell.observation;
 const mk=(status,more={})=>({status,eligibleInventory:inventory,selected:o?.sources??[],anchors:[],
  independentVerdict:null,missingDetail:null,rule:null,reason:null,...more});
 if(cell.status!=='mechanically-valid')return mk('technical',{reason:cell.reason});
 const before=target.B.length===1&&b?prefix.filter(m=>m.position<b.position):[];
 const other=b?before.filter(m=>m.author!==b.author):[];
 const hit=target.B.length===1&&b&&({
  listening:()=>listening(before,b,other),expression:()=>expression(b),continuity:()=>continuity(b,other),
  repair:()=>repair(b,other),reflection:()=>reflection(b),clarity:()=>clarity(b,other)
 })[cell.center]?.();
 if(hit){
  const ids=[...new Set(hit.anchors.map(x=>x.id))];
  if(bindSources(plan,target,ids).error)throw Error('misbound-rule-evidence');
  const base={rule:hit.rule,anchors:inventory.filter(m=>ids.includes(m.id)),independentVerdict:hit.verdict,reason:hit.why};
  const declared=o.abstainReason===A0?'A0':o.verdict, claims=hit.check?.(fold(o.justification),o.justification);
  if(declared!==hit.verdict){
   if(hit.missing)return mk('insufficient-evidence',{...base,missingDetail:hit.missing});
   if(declared==='inconclusive')return mk('not-evaluable-by-rules',{...base,reason:hit.why+' Generatorul nu a emis un verdict decisiv.'});
   return mk('contradicted',base);
  }
  if(claims==='no')return mk('contradicted',{...base,reason:hit.why+' Justificarea contrazice pasajul sau îl atribuie greșit.'});
  const voteIds=new Set(o.sources.map(x=>x.messageId)), vote=['support','counter','A0'].includes(declared);
  if(vote&&ids.some(id=>!voteIds.has(id)))return mk(claims==='yes'?'selected-evidence-gap':'not-evaluable-by-rules',
   {...base,missingDetail:claims==='yes'?'Verdictul are probă în prefix, dar locatorii generatorului omit '+ids.filter(id=>!voteIds.has(id)).join(', ')+'.':null,
    reason:claims==='yes'?hit.why:hit.why+' Justificarea nu poate fi atestată ca întreg și lipsește o sursă necesară.'});
  if(claims==='yes')return mk('confirmed',base);
  return mk('not-evaluable-by-rules',{...base,reason:hit.why+' Regula nu poate atesta integral justificarea.'});
 }
 const legacy=localWitness(plan,target,cell), grade=gradeFinding(plan,target,cell,legacy);
 if(grade.score!==null){
  const status=grade.score===1?'confirmed':grade.score===0?'contradicted':'selected-evidence-gap';
  if(legacy.witness==='receipt-with-no-applied-content'&&grade.score===0)return mk('insufficient-evidence',{
   anchors:grade.passages,independentVerdict:'abstain',rule:legacy.witness,reason:grade.reason,
   missingDetail:cell.center==='listening'?'Nu se poate stabili că B a aplicat sau a încălcat ce a transmis A; B confirmă doar primirea.':
    'Nu se poate stabili că B a adăugat ceva firului sau l-a rupt; B confirmă doar primirea.'});
  return mk(status,{anchors:grade.passages,independentVerdict:legacy.verifiedVerdict,rule:legacy.witness,reason:grade.reason,
   missingDetail:status==='selected-evidence-gap'?'Condiția are sursă identificabilă în prefix, dar lipsește dintre locatorii selectați.':null});
 }
 return mk('not-evaluable-by-rules',{reason:'Nicio regulă nu a putut stabili relația sau acoperi întreaga afirmație; nu este o concluzie despre dovezile conversației.'});
}
