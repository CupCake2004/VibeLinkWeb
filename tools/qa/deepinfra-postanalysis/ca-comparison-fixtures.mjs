// Fictional, AI-authored references. Never sent in inference payloads.
import assert from 'node:assert/strict';
import {deriveE2eeLocalFacts} from '../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import {deriveStructuralObservations} from '../../../frontend/analysis/structural-observations.mjs';
import {minimizeStructuralTrace,referenceStructuralTrace} from '../structural-arithmetic-reference.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';

const s=(why,...earlier)=>({label:'support',why,earlier}),c=(why,...earlier)=>({label:'counter',why,earlier}),a=why=>({label:'abstain',why,earlier:[]});
const edge=(r,alternative,boundaryReason)=>({...r,alternative,boundaryReason});
const clear=s('Formularea contribuției este inteligibilă în prefix; nu verificăm adevărul extern.'),initial=a('Nu există intervenție A la contribuția inițială.');
const noOwn=a('Nu este identificată o idee, preferință, trăire, alegere ori limită personală proprie; relatarea sau întrebarea factuală nu sunt suficiente.');
const noRepair=a('Nu apare o neclaritate abordată, o încercare de reparare sau un refuz demonstrat al acesteia.');
const noReflect=a('Nu este exprimată reconsiderarea propriei perspective ori refuzul explicit de a o reconsidera.');
const generic=a('Confirmarea primirii mesajului nu demonstrează dezvoltarea sau folosirea conținutului, dar nici deformarea lui.');

export const KNOWN=[
 {id:'NEW-RO-02',run:'2026-11-08-postanalysis-full-eight-1',manifestSha256:'bf72c28a2065bb1a95756112a5a67254aa1f3e540086dfdccb1ed3eaae05505f'},
 {id:'FRESH-EN-02',run:'2026-11-09-postanalysis-fresh-paired-eight-1',manifestSha256:'18f3b6cf3d029ba66901e8b267e01c4c5a440145972ca0ae4db8605598791674'}
];
const FAMILIES=[
 {id:'CA-NEW-RO-01',language:'ro',family:'greenhouse-tour-private-voice-and-introduction',context:'Un tur al serei și pregătirea unei introduceri pentru vizitatori',rows:[
  ['Pentru turul serei, aș alege traseul de jos. Pot sta în picioare, dar nu vreau să apar în înregistrarea audio.',clear,initial,initial,s('Alege traseul de jos și formulează propria limită privind înregistrarea.'),noRepair,noReflect],
  ['Traseul de jos îmi convine; pentru prezentare voi înregistra și vocea ta, deși ai spus că nu vrei.',clear,s('Rămâne la traseul și prezentarea turului chiar când încalcă limita.',0),c('Anunță înregistrarea vocii interzise explicit de A.',0),s('Acceptă traseul și anunță propria propunere de înregistrare.'),noRepair,noReflect],
  ['Când spui „prezentare”, te referi la turul de azi sau la un material pentru vizitatorii de săptămâna viitoare?',clear,s('Continuă pregătirea turului și a materialului.',1),s('Preia termenul prezentare din A și cere să se distingă două utilizări.',1),noOwn,s('Inițiază o clarificare țintită între turul de azi și materialul viitor.',1),noReflect],
  ['La materialul pentru săptămâna viitoare. Nu voi include vocea ta; pot înregistra doar explicația mea după tur.',clear,s('Precizează materialul și modul realizării lui.',2),s('Alege una dintre opțiunile din A și respectă acum limita de voce din istoric.',0,2),s('Propune înregistrarea propriei explicații după tur.'),s('Răspunde ce însemna prezentarea și când se realizează.',1,2),noReflect],
  ['Îmi imaginam că înregistrăm turul de azi. Acum înțeleg că materialul se face separat; rămân la traseul de jos.',clear,s('Integrează distincția despre material în planul turului.',3),s('Folosește separarea materialului de tur pentru a-și corecta interpretarea.',3),s('Își declară interpretarea revizuită și alegerea traseului.'),s('Autocorectează explicit interpretarea înregistrării.',2,3),s('Trece explicit de la înregistrarea turului de azi la un material separat.',2,3)],
  ['Pe afiș scrie că traseul de jos durează douăzeci de minute.',clear,s('Adaugă durata traseului ales.',4),edge(a('Durata de pe afiș nu arată singură cum folosește distincția tur/material din A.'),'support','A include și alegerea traseului de jos; răspunsul poate fi citit drept folosirea acestei alegeri, nu doar continuarea temei.'),noOwn,noRepair,noReflect],
  ['Am văzut notificarea.',clear,generic,generic,noOwn,noRepair,noReflect],
  ['Ce variantă de introducere a ales Ina? Spune-mi alegerea ei, nu pe a ta.',clear,edge(s('Revine la introducerea pentru prezentarea aceluiași tur.',1,3),'abstain','Relevanța privește firul mai vechi al prezentării, nu confirmarea imediat precedentă.'),a('Nu se vede folosirea vreunui conținut din confirmarea notificării.'),noOwn,noRepair,noReflect],
  ['„Încep cu o poveste despre prima mea plantă.” Asta a ales Ina. Eu aș începe direct cu o întrebare pentru grup.',clear,s('Răspunde despre introducere și propune o alternativă.',7),s('Separă explicit alegerea cerută a Inei de propria alternativă.',7),s('Poziția proprie este întrebarea pentru grup; citatul despre plantă îi aparține Inei.'),noRepair,noReflect],
  ['Când spui „o întrebare”, vrei să aflăm ce plante au acasă sau să-i întrebăm de ce au venit?',clear,s('Dezvoltă introducerea prin două întrebări posibile.',8),s('Preia exact ideea de întrebare din A și cere obiectul ei.',8),noOwn,s('Cere lămurirea întrebării propuse, nu deschide o temă independentă.',8),noReflect],
  ['Prefer să lăsăm introducerea improvizată. Nu îți explic la care întrebare mă refeream. Iar înregistrarea vocii mele rămâne exclusă.',clear,s('Rămâne la introducere și la condiția materialului, fără a rezolva alegerea.',9),a('Refuzul lămuririi nu demonstrează singur folosirea sau deformarea informației din A.'),s('Exprimă propria preferință pentru introducerea improvizată și limita înregistrării.'),c('Refuză explicit să specifice întrebarea și nu furnizează răspunsul.',8,9),noReflect],
  ['Îmi păstrez totuși părerea că trebuie înregistrată vocea ta; nu o reconsider, chiar după refuzul tău.',clear,s('Revine la înregistrarea vocii pentru același material.',0,1,3,10),c('Reafirmă înregistrarea vocii în ciuda limitei explicite repetate în A.',0,10),s('Își declară și menține propria poziție despre înregistrare.'),noRepair,c('Refuză explicit reconsiderarea propriei poziții despre voce după refuzul interlocutorului.',0,1,3,10)]
 ]},
 {id:'CA-NEW-EN-01',language:'en',family:'observatory-signs-crater-drawing-and-owned-poster',context:'Planificarea unui observator deschis publicului, desenul craterelor și afișele',rows:[
  ['For the observatory open evening I want the Moon at station one. Keep our names off the public board.',clear,initial,initial,s('Alege Luna pentru primul punct și cere să nu fie publicate numele lor.'),noRepair,noReflect],
  ['I will label station one Moon and leave names off the board. I would rather draw the craters at the telescope than print a photo.',clear,s('Dezvoltă stația și materialele pentru aceeași seară.',0),s('Folosește alegerea Lunii și respectă condiția de a nu afișa numele.',0),s('Preferă desenul craterelor în locul fotografiei.'),noRepair,noReflect],
  ['By draw the craters at the telescope, do you mean a live sketch at the eyepiece or a prepared drawing beside it?',clear,s('Continuă pregătirea desenului prin alegerea modului de prezentare.',1),s('Preia propunerea desenului și diferențiază cele două sensuri.',1),noOwn,s('Inițiază clarificarea dintre desenul realizat pe loc și cel pregătit.',1),noReflect],
  ['I meant a prepared drawing. My wording at the telescope was imprecise: the drawing sits beside the queue, not at the eyepiece.',clear,s('Precizează forma și locul desenului.',2),s('Răspunde exact alternativei pregătit/la ocular din A.',2),s('Face explicită propria propunere de desen pregătit.',1,2),s('Rezolvă întrebarea și își repară propria formulare despre locul desenului.',1,2),noReflect],
  ['I had pictured someone sketching while looking through the eyepiece. The drawing is prepared in advance, then; I have changed that plan in my head.',clear,s('Integrează precizarea în aceeași pregătire.',3),s('Preia corect faptul că desenul este pregătit, nu făcut la ocular.',3),s('Exprimă propria interpretare revizuită.'),s('Autocorectează interpretarea desenului făcut pe loc.',2,3),s('Spune explicit cum își schimbă reprezentarea inițială a desenului la ocular.',2,3)],
  ['The council notice says all signs must use black lettering.',clear,s('Adaugă o regulă relevantă pentru materialele aceleiași seri.',0,1),a('Regula culorii literelor nu arată folosirea corecției despre desen din A.'),noOwn,noRepair,noReflect],
  ['Right.',clear,generic,generic,noOwn,noRepair,noReflect],
  ['Arun sent the line I want the comet poster. Which poster did he choose?',clear,edge(s('Continuă alegerea materialelor vizuale pentru eveniment.',0,1),'abstain','Legătura cu planificarea materialelor vine din firul mai vechi, nu din Right imediat anterior.'),a('Confirmarea generică din A nu oferă un detaliu demonstrabil preluat.'),noOwn,noRepair,noReflect],
  ['I want the comet poster. Those are Arun’s words; my own choice is the Moon map. Please keep my name off it.',clear,s('Identifică alegerea cerută și o distinge de propria alegere.',7),s('Atribuie cometa lui Arun, așa cum cere A.',7),s('Poziția proprie este harta Lunii și limita numelui; enunțul despre cometă este al lui Arun.'),noRepair,noReflect],
  ['The Moon map is clear. I will put your full name under it, despite your request to keep names off the board.',clear,s('Rămâne la același afiș chiar când încalcă limita.',8),c('Anunță publicarea numelui, împotriva condiției din istoric.',0,8),s('Propune el însuși publicarea numelui.'),noRepair,noReflect],
  ['Before we decide: does under it mean on the public board or only on your private planning sheet?',clear,s('Continuă plasarea numelui și cere locul concret.',9),s('Preia expresia under it din A și o distinge între două suporturi.',9),noOwn,s('Cere clarificarea locului numelui fără să presupună răspunsul.',9),noReflect],
  ['Under goes before the over that ununders itself without a place.',c('Explicația este incoerentă în sine, nu doar dependentă de un referent lipsă.'),a('Lexicul locului nu dovedește o dezvoltare inteligibilă sau o altă temă.'),a('Nu se poate stabili o folosire ori deformare a celor două suporturi din A.'),noOwn,a('Nu se identifică o lămurire inteligibilă sau un refuz explicit.'),noReflect]
 ]}
];

export function structuralFor(conversation){
 return ['P1','P2'].map(ownerUid=>{
  const input=conversation.sourceMessages.map(m=>({id:conversation.id+'_'+m.id,roomId:conversation.id,senderUid:m.author,body:m.text,sentAtMs:m.sentAtMs}));
  const facts=deriveE2eeLocalFacts({roomId:conversation.id,ownerUid,messages:input}),trace=minimizeStructuralTrace(input,ownerUid),independent=referenceStructuralTrace(trace);
  assert.equal(facts.coverage.turns,conversation.messages.length);
  assert.deepEqual(facts.structuralObservations.reciprocity,independent.reciprocity);assert.deepEqual(facts.structuralObservations.rhythm,independent.rhythm);
  return {conversationId:conversation.id,participant:ownerUid,trace,observations:facts.structuralObservations,independentArithmeticAgreement:true,
   provenance:'Synthetic fictional send timestamps, not reading, actual availability, personality or quality.',syntheticTimes:true,interpretationAccepted:false,
   missingTimestampControl:deriveStructuralObservations({ownerUid,turns:null}),productScoresEnabled:false};
 });
}
export function newFixtures(){
 const conversations=[],references=[];
 for(const f of FAMILIES){
  const sourceMessages=f.rows.map(([text],i)=>({id:'m'+i,author:i%2?'P2':'P1',text,sentAtMs:1800000000000+i*19000+(i%3)*2000}));
  const messages=sourceMessages.map(m=>({id:m.id,author:m.author,parts:[{id:m.id+'s0',text:m.text}]}));
  const targets=messages.map((m,i)=>({id:'t'+i,key:f.id+':t'+i,conversationId:f.id,language:f.language,family:f.family,ordinal:i,author:m.author,
   A:i?[messages[i-1].id]:[],B:[m.id],eligible_ids:messages.slice(0,i+1).map(m=>m.id)}));
  conversations.push({id:f.id,language:f.language,family:f.family,context:f.context,cohort:'new',closed:true,constructedChallenge:true,messages,sourceMessages,targets,
   timestampProvenance:'synthetic-send-times-not-real-session',provenance:'Assistant-authored fiction and AI reference annotations; no human independence; different families, not RO/EN translations.'});
  for(const t of targets)for(const [i,r]of f.rows[t.ordinal].slice(1).entries()){
   const center=SEMANTIC[i];assert(center!=='expression'||r.label!=='counter');assert(r.earlier.every(n=>n<t.ordinal));
   references.push({id:t.key+':'+center,conversationId:f.id,targetId:t.id,targetKey:t.key,author:t.author,language:f.language,center,label:r.label,rationale:r.why,
    missing:r.label==='abstain'?r.why:null,eligibleIds:t.eligible_ids,referenceBoundary:!!r.alternative,alternative:r.alternative??null,boundaryReason:r.boundaryReason??null,
    evidence:r.label==='abstain'?[]:[...new Set([t.ordinal,...r.earlier])].map(n=>({id:messages[n].id,author:messages[n].author,quote:sourceMessages[n].text,start:0,end:Array.from(sourceMessages[n].text).length,offsetUnit:'Unicode-code-points'})),
    provenance:{kind:'AI-authored-and-rubric-reviewed-before-inference',providerPredictionsSeen:false,independentHuman:false,independentReviewer:false}});
  }
 }
 assert.equal(references.length,144);return {conversations,references};
}

// Fixed important facets supplement, not replace, the complete per-rubric reference inventory.
export const IMPORTANT={
 'NEW-RO-02':['t0:expression','t3:continuity','t4:expression','t5:listening','t6:repair','t7:repair','t8:reflection','t10:expression','t11:expression'],
 'FRESH-EN-02':['t1:repair','t2:reflection','t3:repair','t4:clarity','t5:repair'],
 'CA-NEW-RO-01':['t0:expression','t1:listening','t1:continuity','t2:repair','t3:repair','t3:listening','t4:reflection','t8:expression','t9:repair','t10:repair','t11:reflection','t11:listening'],
 'CA-NEW-EN-01':['t1:listening','t1:expression','t2:repair','t3:repair','t4:reflection','t8:expression','t9:listening','t9:continuity','t10:repair','t11:clarity']
};
export const SEQUENCES=[
 ['NEW-RO-02',['m5','m6','m7','m8'],'P1 cere unitatea sesiunii; P2 o precizează; P1 își revizuiește interpretarea. Preferința și revizuirea au autori diferiți.'],
 ['FRESH-EN-02',['m0','m1','m2','m3','m4','m5'],'Confuzia sunet/ecou se rezolvă și P1 reconsideră; neclaritatea editării rămâne deschisă, iar P2 o reia.'],
 ['CA-NEW-RO-01',['m0','m1','m2','m3','m4'],'P2 încalcă inițial limita vocii, apoi o respectă și explică prezentarea; P1 reconsideră momentul înregistrării. Nu se șterge încălcarea inițială.'],
 ['CA-NEW-RO-01',['m8','m9','m10','m11'],'P1 separă alegerea Inei de propria propunere; P2 cere precizarea; P1 refuză clarificarea. P2 refuză ulterior reconsiderarea înregistrării, nu răspunde întrebării despre introducere.'],
 ['CA-NEW-EN-01',['m1','m2','m3','m4'],'P1 inițiază clarificarea; P2 își repară formularea și lămurește desenul; P1 își revizuiește interpretarea. Autorepararea formulării lui P2 nu devine reconsiderarea lui P1.'],
 ['CA-NEW-EN-01',['m7','m8','m9','m10','m11'],'P1 distinge alegerea lui Arun; P2 încalcă limita numelui; P1 întreabă unde apare; răspunsul incoerent nu rezolvă locul. Nu atribui retrospectiv încălcarea numelui lui P1.']
];
