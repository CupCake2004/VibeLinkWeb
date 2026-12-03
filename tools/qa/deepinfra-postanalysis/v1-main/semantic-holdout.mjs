// Authored and frozen before any predictions for these texts. AI references;
// development/acceptance gate for a future bounded QA run, not validation now.
import {A0} from '../../../../frontend/analysis/indicators/calculator.mjs';
const s=(why,...messages)=>['support',why,messages];
const c=(why,...messages)=>['counter',why,messages];
const a=why=>['abstain',why,[]];
const n=(why,...messages)=>['abstain',why,messages,A0];
const d=why=>['inconclusive',why,[]];
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
export const CENTER_ORDER=freeze(['clarity','continuity','listening','expression','repair','reflection']);
export const HOLDOUT=freeze({version:'analysis-v1-new-ro-en-1',provenance:'New synthetic cases and AI reference annotations; no predictions, no human gold.',cases:[
 {id:'V1-HOLDOUT-RO-01',language:'ro',topic:'mapă tactilă',rows:[
  ['Pentru mapa tactilă, evită capsele: degetele trebuie să treacă fără obstacole. Eu aș folosi colțuri rotunjite.',[
   s('Spune ce trebuie evitat și de ce.',0),a('Nu există A.'),a('Nu există A.'),s('P1 alege colțuri rotunjite.',0),a('Nu apare neclaritatea.'),a('Nu arată o schimbare de perspectivă.')]],
  ['Prin „colțuri rotunjite” te referi la carton sau la etichetele lipite pe el?',[
   s('Cele două referințe posibile sunt numite.',1),s('Dezvoltă propunerea cerând locul concret.',0,1),s('Preia exact detaliul despre colțuri și îl folosește în întrebare.',0,1),n('Întrebarea distinge două sensuri, fără să exprime o alegere proprie.',1),s('Inițiază lămurirea referinței carton versus etichete, fără a o rezolva.',0,1),a('Întrebarea nu arată reconsiderare proprie.')]],
  ['La carton. Credeam că e nevoie de capse pentru rigiditate; acum văd că putem întări cartonul și fără ele.',[
   s('Identifică obiectul și explică ce se poate face fără capse.',2),s('Răspunde la distincția din întrebare și o dezvoltă.',1,2),s('Preia exact opțiunile lui A și alege referentul cerut.',1,2),s('Își declară propria concluzie despre rigiditate.',2),s('Lămurește că e vorba despre carton, nu despre etichete.',1,2),s('Distinge propria presupunere despre capse de concluzia revizuită.',2)]],
  ['Pentru rigiditate pun capse la vedere, pe traseul degetelor. Am văzut cerința să nu le pun și aleg să n-o respect.',[
   s('Acțiunea și locul sunt inteligibile, chiar dacă încalcă regula.',3),s('Rămâne la metoda de rigidizare a mapei.',2,3),c('Numirea cerinței din istoric și plasarea explicită a capselor pe traseu arată încălcarea.',0,2,3),s('Alegerea de a pune capsele îi aparține lui P2.',3),a('Nu răspunde unui schimb de clarificare.'),a('Refuză o cerință, nu explicit reconsiderarea propriei perspective.')]],
 ]},
 {id:'V1-HOLDOUT-RO-02',language:'ro',topic:'export public și opțiunea altei persoane',rows:[
  ['Regula centrului spune că exportul public ascunde numele. Iulia mi-a dictat opțiunea ei: „Eu aleg fișierul compact”. Poți să confirmi exact opțiunea Iuliei?',[
   s('Separă regula, alegerea citată și întrebarea.',0),a('Nu există A.'),a('Nu există A.'),n('Regula și alegerea sunt atribuite centrului și Iuliei, nu lui P1.',0),a('Este o cerere de confirmare, fără două sensuri sau neînțelegere vizibilă.'),a('Nu se vede reconsiderare proprie.')]],
  ['Opțiunea Iuliei este: „Eu aleg fișierul compact”.',[
   s('Numește explicit persoana și opțiunea.',1),a('Repetarea la cerere nu dezvoltă prin ea însăși subiectul.'),s('Confirmă alegerea exactă cerută de A și păstrează titularul.',0,1),n('Citatul la persoana întâi rămâne alegerea Iuliei, nu a lui P2.',0,1),a('Confirmă informația, fără a repara o neînțelegere.'),a('Citatul este al altei persoane.')]],
  ['Am înțeles.',[
   s('Confirmarea generică este inteligibilă.',2),a('Nu arată dezvoltare sau ruptură.'),a('Nu arată ce informație a folosit; nici ignorarea nu este demonstrată.'),n('Confirmă primirea fără o poziție proprie identificată.',2),a('Nu încearcă să lămurească ceva.'),a('Nu numește nicio interpretare revizuită.')]],
  ['Apropo de ceva fără legătură: câte stele are steagul Uniunii Europene?',[
   s('Întrebarea poate fi înțeleasă.',3),c('Anunță o ruptură fără legătură cu discuția despre export și fără schimbare agreată anterior.',0,1,2,3),a('Ruptura de subiect nu demonstrează singură încălcarea unei cerințe de ascultare.'),n('Cere un fapt, nu exprimă o poziție proprie.',3),a('Introduce o întrebare nouă, nu o clarificare.'),a('Nu arată reconsiderare.')]],
 ]},
 {id:'V1-HOLDOUT-EN-01',language:'en',topic:'sertare de arhivă',rows:[
  ['Do not use the upper drawer: its latch is broken. I prefer the lower drawer for the sealed samples.',[
   s('Identifică sertarul interzis, motivul și alternativa.',0),a('Nu există A.'),a('Nu există A.'),s('Preferința pentru sertarul de jos îi aparține lui P1.',0),a('Nu apare o neînțelegere vizibilă.'),a('Nu arată o perspectivă anterioară revizuită.')]],
  ["I'll use the upper drawer, the one with the broken latch. The lower drawer can hold the unsigned labels.",[
   s('Distribuția între sertare este inteligibilă.',1),s('Dezvoltă propunerea de depozitare chiar dacă încalcă restricția.',0,1),c('A interzice sertarul de sus; B propune explicit același sertar și recunoaște zăvorul defect.',0,1),s('P2 spune explicit ce va folosi.',1),a('Nu încearcă o clarificare.'),a('Alegerea contrară nu este reconsiderare.')]],
  ["By 'upper drawer,' do you mean the metal drawer by the sink or the plastic one by the door?",[
   s('Întrebarea numește ambele referințe posibile.',2),s('Continuă planul de depozitare identificând compartimentul.',1,2),s('Preia formularea lui A și o folosește ca să ceară referentul.',1,2),n('Cere identificarea sertarului, fără a declara o opțiune.',2),s('Distinge explicit metal versus plastic și încearcă să lămurească referința.',1,2),a('Nu este o revizuire a interpretării proprii.')]],
  ["I won't tell you which drawer. I thought the upper one was safe, and I refuse to reconsider that even after your warning about the broken latch.",[
   s('Refuzul și poziția rămasă neschimbată sunt inteligibile.',3),s('Refuzul se referă la întrebarea despre același sertar și explicitează poziția despre el.',2,3),d('Dispută: A cere referentul; refuzul și avertismentul mai vechi pot susține evaluări diferite la Ascultare. Nu numărăm această celulă decisiv.'),s('Judecata de siguranță este a lui P2.',3),c('B refuză explicit să identifice sertarul și nu oferă răspunsul.',2,3),c('Refuză explicit să-și reconsidere convingerea în raport cu avertismentul relevant.',0,3)]],
 ]},
 {id:'V1-HOLDOUT-EN-02',language:'en',topic:'notă citată și stencil',rows:[
  ["What did Nia write about the stencil? Read her choice exactly. My proposal for the wall label is to leave Nia's name off.",[
   s('Cererea de redare și propunerea pentru eticheta de perete au domenii inteligibile.',0),a('Nu există A.'),a('Nu există A.'),s('P1 formulează explicit propria propunere de etichetare.',0),a('Cere informația, fără neînțelegere vizibilă.'),a('Nu arată reconsiderare.')]],
  ["Her note says, 'I would keep the printed stencil.'",[
   s('Arată sursa și conținutul alegerii.',1),s('Completează subiectul cu alegerea cerută, anterior necitată.',0,1),s('Dă informația cerută despre Nia în formatul solicitat; exactitatea față de nota externă nu poate fi verificată.',0,1),n('«I» este în nota Niei, nu alegerea lui P2.',0,1),a('Răspunde unei întrebări informative, fără o ambiguitate anterioară.'),a('Redă perspectiva altei persoane.')]],
  ['As for me, I prefer publishing the outline only, not the printed stencil. I prefer not to share why.',[
   s('Opțiunea și limita sunt explicite.',2),s('Oferă o alternativă pe subiectul stencilului.',1,2),a('Formularea alegerii proprii nu dovedește singură că a folosit opțiunea din notă, nici că a ignorat-o.'),s('Explicitează titularul alegerii și limita de a nu spune motivul.',2),a('Nu i s-a cerut o clarificare; limita de a nu spune motivul nu este refuz de clarificare.'),a('Preferința nu spune că și-a schimbat perspectiva.')]],
  ['Then the before goes not beside into which stem no no laid, if sideways without what before.',[
   c('Formularea este incoerentă; nu se poate extrage o propoziție inteligibilă.',3),a('Incoerența nu demonstrează o schimbare de subiect.'),a('Nu se vede cum tratează informația din A.'),a('Incoerența împiedică evaluarea unei poziții proprii; nu este A₀.'),a('Nu se poate stabili o încercare de clarificare.'),a('Nu se poate stabili reconsiderare.')]],
 ]},
],windows:[['V1-HOLDOUT-RO-01','V1-HOLDOUT-RO-02','V1-HOLDOUT-EN-01'],['V1-HOLDOUT-EN-01','V1-HOLDOUT-EN-02','V1-HOLDOUT-RO-01']]});

export function materializeHoldout({id,language,rows}){
 const source={mode:'fictional-replay',status:'ended',id,language,participants:['P1','P2'],revision:1,
  messages:rows.map(([text],position)=>({id:'m'+position,position,revision:1,kind:'text',confirmed:true,author:position%2?'P2':'P1',
   sentAtMs:100_000+5000*position,parts:[{id:'p'+position,text}]}))};
 const reference=rows.flatMap(([,cells],position)=>cells.map(([verdict,justification,positions,reason],i)=>({
  center:CENTER_ORDER[i],owner:source.messages[position].author,contributionId:'t'+position,verdict,abstainReason:reason??null,justification,
  sources:positions.map(n=>({messageId:'m'+n,author:source.messages[n].author,role:n===position?'b':n===position-1?'a':'history'})),
 })));
 return {source,reference};
}
