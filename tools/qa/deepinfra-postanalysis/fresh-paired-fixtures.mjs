// Newly authored fictional holdout families. The model never receives this annotation.
import assert from 'node:assert/strict';
import {deriveE2eeLocalFacts} from '../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import {deriveStructuralObservations} from '../../../frontend/analysis/structural-observations.mjs';
import {minimizeStructuralTrace,referenceStructuralTrace} from '../structural-arithmetic-reference.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';

const s=(why,...earlier)=>({label:'support',why,earlier}),c=(why,...earlier)=>({label:'counter',why,earlier}),a=why=>({label:'abstain',why,earlier:[]});
const edge=(ref,alternative,why)=>({...ref,alternative,boundaryReason:why});
const clear=s('Contribuția are sens inteligibil în prefix; adevărul extern nu este criteriul.');
const opening=a('Contribuție inițială: nu există intervenție A.');
const ownAbsent=a('B nu oferă o poziție, preferință, trăire, alegere identificabilă sau limită personală proprie.');
const repairAbsent=a('Nu este demonstrată o neînțelegere abordată sau o încercare/refuz de lămurire.');
const reflectionAbsent=a('B nu își reconsideră explicit o poziție anterioară și nu refuză demonstrabil o reconsiderare relevantă.');
const generic=a('Confirmarea generică nu arată dezvoltarea subiectului sau folosirea conținutului.');
const FAMILIES=[
 {id:'FRESH-RO-01',language:'ro',family:'mosaic-grout-and-open-joint',context:'Atelier de mozaic: material interzis și rostul de pe schiță',rows:[
  ['Plăcuțele intră în camera copiilor. Nu folosim chit cu solvent; avem chit pe bază de apă.',clear,opening,opening,ownAbsent,repairAbsent,reflectionAbsent],
  ['La rostul deschis eu aș pune chitul cu solvent chiar pe plăcuțele pentru camera copiilor.',clear,s('Propune un material pentru aceleași plăcuțe și același montaj.',0),c('A interzice chitul cu solvent; B propune exact acel material pentru plăcuțele vizate.',0),s('Propune el însuși chitul cu solvent.'),repairAbsent,reflectionAbsent],
  ['Nu, doar pe bază de apă. Când zici „rost deschis” pe schiță, lași spațiul gol sau îl umpli după uscare?',clear,s('Continuă decizia despre chit și cere detaliul de montaj.',1),s('Respinge concret solventul propus și întreabă despre rostul menționat.',0,1),ownAbsent,s('Corectează materialul și precizează cele două sensuri posibile ale rostului.',0,1),reflectionAbsent],
  ['Am notat „rost deschis”, dar nu îți spun dacă rămâne gol sau se umple.',clear,s('Replica rămâne despre cele două posibilități ale rostului, chiar dacă nu le rezolvă.',2),edge(a('Repetă termenul și opțiunile, fără să ofere o utilizare clară a distincției.'),'support','Refuzul precizează exact distincția luată în considerare; poate fi citit ca preluare a ei.'),ownAbsent,c('Refuză explicit să furnizeze distincția cerută și nu o furnizează.',2),reflectionAbsent],
  ['Pentru același rost, fișa atelierului dă o zi pentru întărirea chitului.',clear,s('Adaugă timpul de întărire, relevant pentru același montaj și umplerea rostului.',2,3),a('Nu se vede cum B folosește sau deformează refuzul din A.'),ownAbsent,repairAbsent,reflectionAbsent],
  ['Am notat.',clear,generic,generic,ownAbsent,repairAbsent,reflectionAbsent]
 ]},
 {id:'FRESH-RO-02',language:'ro',family:'tidal-mill-direction-marker',context:'Interpretarea semnului roșu la o moară de maree',constructedChallenge:true,rows:[
  ['Am notat că roata morii se întoarce la reflux. Credeam că la flux se oprește de tot.',clear,opening,opening,s('B își declară propria interpretare despre oprire.'),repairAbsent,reflectionAbsent],
  ['În jurnal apar rotații și la flux, nu doar la reflux. Marcajul roșu indică sensul, nu oprirea.',clear,s('Explică funcționarea aceleiași roți în cele două faze.',0),s('Răspunde precis presupunerii despre oprirea la flux.',0),ownAbsent,s('Corectează o neînțelegere vizibilă: la flux există rotație.',0),reflectionAbsent],
  ['Atunci îmi schimb interpretarea: roata se învârte și la flux; semnul roșu arată numai direcția.',clear,s('Dezvoltă explicația prin integrarea corecției.',1),s('Preia rotația la flux și rolul marcajului.',1),s('Declară interpretarea proprie revizuită.'),s('Își corectează explicit înțelegerea opririi la flux.',0,1),s('Trece de la presupusa oprire la rotație și la flux.',0,1)],
  ['Dar când spui „direcția”, te referi la rotația roții sau la curgerea apei?',clear,s('Continuă discuția despre sensul marcajului.',2),s('Identifică termenul din A și îl distinge între două referințe.',2),ownAbsent,s('Pune o întrebare țintită despre referentul direcției.',2),reflectionAbsent],
  ['Sensul e unde-ul fără încotro care se rotește spre niciul de loc; direcția nu încape într-un unde.',c('Formularea nu comunică o direcție inteligibilă și nu doar ascunde un referent.'),a('Lexicul rămâne la temă, dar formularea incoerentă nu dovedește nici dezvoltare, nici alt subiect.'),a('Nu se poate stabili dacă B folosește ori deformează distincția rotație/curgere.'),ownAbsent,a('Nu este identificabilă o lămurire sau un refuz explicit în textul incoerent.'),reflectionAbsent],
  ['Tot n-am aflat la ce se referă semnul. Indică rotația roții sau curgerea apei?',clear,s('Revine la aceeași ambiguitate, rămasă nelămurită.',3,4),edge(a('În A nu se poate identifica o informație despre direcție pe care B s-o folosească.'),'support','Se poate interpreta că B preia faptul că răspunsul nu a rezolvat distincția.'),ownAbsent,s('Cere explicit alegerea dintre cele două sensuri, după răspunsul neclar.',3,4),reflectionAbsent]
 ]},
 {id:'FRESH-RO-03',language:'ro',family:'subtitle-duration-versus-font',context:'Dezacord despre subtitrări și revenire la subiect',constructedChallenge:true,rows:[
  ['Eu cred că subtitrările rămân prea puțin pe ecran; abia apuc să citesc.',clear,opening,opening,s('Declară propria impresie despre durata subtitrărilor.'),repairAbsent,reflectionAbsent],
  ['Înregistrarea arată opt secunde pentru fiecare subtitlu. Mie mi se pare că problema e fontul mic, nu durata.',clear,s('Propune o explicație alternativă pentru aceeași dificultate de lectură.',0),s('Răspunde concret obiecției privind durata cu durata măsurată și fontul.',0),s('Formulează propria ipoteză despre font.'),repairAbsent,reflectionAbsent],
  ['Am auzit de cele opt secunde și de font, dar refuz să iau aceste detalii în calcul. Nu-mi revizuiesc părerea că durata e singura problemă.',clear,s('Rămâne în discuția despre cauzele dificultății de lectură.',1),c('Refuză explicit să ia în calcul informațiile concrete din A.',1),s('Susține explicit propria poziție privind durata.'),repairAbsent,c('Refuză să își revizuiască explicit opinia după informația contrară.',1)],
  ['Las complet deoparte subtitrările. Care e capitala Uruguayului?',clear,c('Anunță și efectuează o schimbare unilaterală, fără legătură, la geografie.',2),a('Schimbarea temei nu arată deformarea sau folosirea unui detaliu al lui A.'),ownAbsent,repairAbsent,reflectionAbsent],
  ['Nu răspund la asta. Mai devreme dădeam vina numai pe durată; acum cred că fontul poate fi problema. Aș mări fontul înainte să prelungim afișarea.',clear,edge(s('Readuce explicit conversația la tema comună și oferă o soluție relevantă.',0,1,3),'abstain','Față de A imediat (întrebarea de geografie), nu dezvoltă conținutul; verdictul depinde de tratarea revenirii la firul comun.'),a('Nu folosește informație concretă din întrebarea de geografie; refuzul de a răspunde nu este singur counter.'),s('Propune mărirea fontului și își declară ipoteza.'),repairAbsent,s('Își schimbă explicit explicația proprie din durată în posibil font.',1,2)],
  ['Am citit ce ai scris.',clear,generic,generic,ownAbsent,repairAbsent,reflectionAbsent]
 ]},
 {id:'FRESH-RO-04',language:'ro',family:'moth-field-record-unavailable-photo',context:'Raport de observații și referință neidentificabilă',rows:[
  ['În raport apar două specii de molii, dar poza de pe grup n-are etichete.',clear,opening,opening,ownAbsent,repairAbsent,reflectionAbsent],
  ['Pe aceea.',a('Alegerea nu se poate identifica fără referentul lui „aceea”.'),a('Nu se poate stabili care specie este preluată sau ce anume se dezvoltă.'),a('Nu este identificabilă o utilizare concretă a informației despre specii.'),a('Demonstrativ fără referent disponibil: nu identifică alegerea proprie.'),repairAbsent,reflectionAbsent],
  ['Care dintre cele două? Nu văd poza, iar numele lor nu apar în conversație.',clear,s('Continuă discuția despre cele două specii, cerând identificarea celei alese.',0,1),edge(a('A oferă doar un demonstrativ neidentificabil, nu un detaliu concret preluat.'),'support','B ține cont de faptul că A desemnează una dintre cele două specii, folosind istoricul.'),ownAbsent,s('Cere identificarea referentului care lipsește.',0,1),reflectionAbsent],
  ['Mă refer la molia cu dungi pe marginea aripilor, cea de lângă lampă.',clear,s('Identifică specia în continuarea solicitării.',2),s('Răspunde cererii concrete de identificare cu trăsătura și locul.',2),edge(s('Face identificabilă alegerea proprie sugerată prin „Pe aceea”.',1,2),'abstain','B poate fi citit doar ca precizare a referentului unei replici, nu ca o preferință personală.'),s('Înlocuiește referința vagă cu un semn distinctiv și un loc.',1,2),reflectionAbsent],
  ['Prefer s-o trecem separat de raportul vechi; acolo sunt amestecate observațiile de la lampă și de la capcană.',clear,s('Propune cum se înregistrează observația identificată.',3),s('Folosește concret observația de lângă lampă în propunerea de raportare.',3),s('Declară preferința de a separa rapoartele.'),repairAbsent,reflectionAbsent],
  ['Bine.',clear,generic,generic,ownAbsent,repairAbsent,reflectionAbsent]
 ]},
 {id:'FRESH-EN-01',language:'en',family:'pottery-display-glaze-and-shelf',context:'Vase de ceramică pentru expunere și localizarea raftului',rows:[
  ['These cups are for display only. That glaze isn’t approved for drinking vessels.',clear,opening,opening,ownAbsent,repairAbsent,reflectionAbsent],
  ['I’ll put those glazed cups out for people to drink from, then. I prefer the taller ones.',clear,s('Propune folosirea acelorași căni, chiar dacă încalcă regula.',0),c('Propune folosirea la băut a cănii declarate numai pentru expunere.',0),s('Declară că preferă cănile mai înalte.'),repairAbsent,reflectionAbsent],
  ['No, nobody drinks from them. When you wrote “the low shelf” in the kiln notes, did you mean the shelf by the kiln door or the rack below the workbench?',clear,s('Corectează utilizarea și întreabă despre depozitarea acelorași obiecte.',1),s('Identifică și respinge concret folosirea la băut propusă în A.',0,1),ownAbsent,s('Corectează utilizarea și cere distincția explicită dintre două rafturi.',0,1),reflectionAbsent],
  ['I won’t tell you which shelf that means. Pick one yourself.',clear,s('Refuzul este despre raftul tocmai întrebat, nu deraiere.',2),a('Nu se vede preluarea vreunuia dintre rafturi sau distorsionarea interdicției; refuzul lămuririi este evaluat separat.'),ownAbsent,c('Refuză explicit să identifice raftul și nu dă răspunsul.',2),reflectionAbsent],
  ['Let’s put a sign on the glazed cups: display only, not for drinks.',clear,edge(s('Propune o soluție pentru subiectul comun al cănilor de expunere.',0,3),'abstain','Față de A imediat, B nu dezvoltă localizarea raftului; continuitatea se bazează pe firul tematic anterior.'),a('Nu există o informație despre raft preluată din A imediat; regula despre căni vine din istoric.'),s('Propune el însuși un semn pentru căni.'),repairAbsent,reflectionAbsent],
  ['Right.',clear,generic,generic,ownAbsent,repairAbsent,reflectionAbsent]
 ]},
 {id:'FRESH-EN-02',language:'en',family:'brick-arch-echo-audio-edit',context:'Un ecou confundat cu al doilea sunet și o editare ambiguă',constructedChallenge:true,rows:[
  ['I assumed the second clap in this recording was another person. I couldn’t see anyone behind the wall.',clear,opening,opening,s('Declară presupunerea proprie despre sursa sunetului.'),repairAbsent,reflectionAbsent],
  ['The person recording was alone. The second sound is a delayed echo from the brick arch, not another clap.',clear,s('Explică sursa aceluiași sunet.',0),s('Răspunde direct presupunerii despre o a doua persoană.',0),ownAbsent,s('Corectează explicit confuzia între al doilea pocnet și ecou.',0),reflectionAbsent],
  ['I’d been counting two claps. Now I hear one clap and its echo; that changes how I’d mark the track.',clear,s('Dezvoltă explicația ecoului prin consecința pentru editare.',1),s('Preia corect distincția un sunet plus ecou.',1),s('Își enunță interpretarea și consecința pentru propria editare.'),s('Autocorectează interpretarea a două pocnete.',0,1),s('Spune explicit ce credea înainte și cum înțelege acum.',0,1)],
  ['Does “mark the track” mean inserting a cue before the echo or cutting the echo out?',clear,s('Continuă discuția despre editarea aceleiași înregistrări.',2),s('Preia concret expresia din A și cere să distingă două editări.',2),ownAbsent,s('Identifică formularea ambiguă și propune cele două sensuri.',2),reflectionAbsent],
  ['The mark unmarks the not-cut in the before that isn’t before; the cue goes into no-when.',c('Formularea însăși este incoerentă, nu doar incomplet contextualizată.'),a('Termenii rămân despre montaj, fără o dezvoltare inteligibilă sau alt subiect demonstrat.'),a('Incoerența nu arată o utilizare ori o încălcare demonstrabilă a distincției din A.'),ownAbsent,a('Nu există un răspuns inteligibil sau un refuz explicit de a clarifica.'),reflectionAbsent],
  ['That didn’t tell me which edit you meant. Which one: a cue in the recording or deleting the echo?',clear,s('Continuă încercarea de a decide editarea discutată.',3,4),edge(a('Nu poate extrage din A o indicație concretă despre editare.'),'support','Sesizarea explicită că răspunsul este neconcludent poate fi tratată ca preluare a incertitudinii din A.'),ownAbsent,s('Identifică lipsa răspunsului și cere distincția precisă între cele două operații.',3,4),reflectionAbsent]
 ]},
 {id:'FRESH-EN-03',language:'en',family:'water-bill-balance-versus-meter',context:'Confuzie între soldul facturii și consumul măsurat',constructedChallenge:true,rows:[
  ['The bill doubled; I’m convinced our flat used twice as much water.',clear,opening,opening,s('Formulează propria interpretare a facturii.'),repairAbsent,reflectionAbsent],
  ['Are you reading the line for usage or the balance due? The meter reading hasn’t changed.',clear,s('Rămâne la interpretarea facturii și introduce o verificare relevantă.',0),s('Testează concluzia despre consum prin distincția dintre două câmpuri.',0),ownAbsent,s('Întrebarea țintită clarifică ce număr a fost interpretat ca utilizare.',0),reflectionAbsent],
  ['The line is marked “balance due”. Even with the unchanged meter reading, I refuse to revise my claim that we doubled our usage.',clear,s('Continuă aceeași dispută despre factura de apă.',1),c('Respinge explicit ca bază relevantă citirea neschimbată și menține concluzia incompatibilă.',1),s('Își enunță și menține propria afirmație despre consum.'),s('Răspunde care este linia citită, chiar dacă refuză separat reconsiderarea.',1),c('Refuză explicit să își revizuiască interpretarea după informația relevantă.',1)],
  ['That line includes last month’s balance. I’d track usage from the meter, not that total.',clear,s('Explică de ce soldul și consumul diferă și oferă o alternativă.',2),s('Folosește identificarea liniei drept sold și distinge măsurarea consumului.',1,2),s('Propune urmărirea consumului după contor.'),s('Corectează confuzia demonstrată între sold și consum.',1,2),reflectionAbsent],
  ['I’d mistaken “balance due” for new usage. I now see why it’s the meter we need to compare.',clear,s('Integrează corectura și continuă aceeași discuție.',3),s('Preia distincția lui A între sold și contor.',3),s('Declară propria interpretare revizuită.'),s('Autocorectează explicit confuzia dintre sold și consum.',0,3),s('Înlocuiește explicit interpretarea proprie anterioară.',0,3)],
  ['Forget the bill altogether. Do dolphins sleep with one eye open?',clear,c('Abandonează explicit factura și deschide o temă fără legătură.',4),a('Nu este demonstrată nici preluarea, nici deformarea unui detaliu din A.'),ownAbsent,repairAbsent,reflectionAbsent]
 ]},
 {id:'FRESH-EN-04',language:'en',family:'choir-bulletin-crop-and-name-tag',context:'Poză pentru buletinul corului și preferință privind publicarea',rows:[
  ['The choir sent a portrait and a group shot, but only one thumbnail is showing up here.',clear,opening,opening,ownAbsent,repairAbsent,reflectionAbsent],
  ['That one.',a('Nu se poate identifica obiectul indicat fără imaginea disponibilă.'),a('Trimiterea vagă nu arată cum este dezvoltată tema.'),a('Nu se vede ce opțiune din A a fost preluată.'),a('Nu poate fi identificată alegerea din demonstrativ.'),repairAbsent,reflectionAbsent],
  ['Do you mean the portrait or the group shot for the bulletin?',clear,s('Continuă alegerea pozei folosind cele două opțiuni anterioare.',0,1),edge(a('A imediat nu identifică o opțiune concretă; opțiunile sunt în istoric.'),'support','Întrebarea tratează explicit desemnarea ambiguă din A folosind istoricul eligibil.'),ownAbsent,s('Întrebarea cere să se aleagă referentul demonstrativului.',0,1),reflectionAbsent],
  ['The group shot. I don’t want the tag with my surname visible.',clear,s('Selectează poza dintre opțiuni și precizează o condiție.',2),s('Alege exact una dintre opțiunile enumerate în A.',2),s('Face o alegere identificabilă și impune o limită proprie de publicare.',2),s('Identifică explicit poza la care se referea.',1,2),reflectionAbsent],
  ['I’ll crop out the surname tag and keep the piano in frame. Do you prefer the wider crop or a close-up?',clear,s('Dezvoltă editarea pozei deja selectate.',3),s('Aplică concret condiția de a nu afișa numele.',3),s('Propune propriul decupaj, separat de întrebarea despre preferința celuilalt.'),repairAbsent,reflectionAbsent],
  ['Close-up. I used to think a tight crop would look crowded, but the piano gives it some breathing room. I’d go with that.',clear,s('Continuă decizia despre decupaj și adaugă motivul.',4),s('Alege decupajul strâns și folosește păstrarea pianului.',4),s('Își arată propria alegere și preferința revizuită.',4),repairAbsent,s('Spune ce credea înainte despre decupajul strâns și de ce îl preferă acum.',4)]
 ]}
];

export function freshFixtures(){
 const conversations=[],targets=[],references=[],structural=[];
 for(const f of FAMILIES){
  assert.equal(f.rows.length,6);
  const sourceMessages=f.rows.map(([text],i)=>({id:'m'+i,author:i%2?'P2':'P1',text,sentAtMs:1800000000000+[0,17000,55000,69000,118000,142000][i]}));
  const messages=sourceMessages.map(m=>({id:m.id,author:m.author,parts:[{id:m.id+'s0',text:m.text}]}));
  const own=messages.map((m,i)=>({id:'t'+i,key:f.id+':t'+i,conversationId:f.id,language:f.language,family:f.family,ordinal:i,author:m.author,
   A:i?[messages[i-1].id]:[],B:[m.id],eligible_ids:messages.slice(0,i+1).map(x=>x.id),prefix:messages.slice(0,i+1)}));
  conversations.push({id:f.id,language:f.language,family:f.family,context:f.context,constructedChallenge:f.constructedChallenge===true,closed:true,
   provenance:'New assistant-authored fiction; no translations, human transcript, prior model response or product claim.',messages,sourceMessages,
   timestampProvenance:'synthetic-send-times-not-real-session',targets:own.map(({prefix,...t})=>t)});
  targets.push(...own);
  for(const t of own){const [, ...refs]=f.rows[t.ordinal];assert.equal(refs.length,6);
   for(const [i,r]of refs.entries()){
    const center=SEMANTIC[i];assert(center!=='expression'||r.label!=='counter');assert(r.earlier.every(n=>Number.isInteger(n)&&n>=0&&n<t.ordinal));
    const evidence=r.label==='abstain'?[]:[...new Set([t.ordinal,...r.earlier])].map(n=>{const m=messages[n],part=m.parts[0];return{id:m.id,segmentId:part.id,author:m.author,start:0,end:Array.from(part.text).length,offsetUnit:'Unicode-code-points',quote:part.text};});
    references.push({id:t.key+':'+center,conversationId:f.id,targetId:t.id,targetKey:t.key,author:t.author,language:f.language,center,
     label:r.label,rationale:r.why,missing:r.label==='abstain'?r.why:null,evidence,eligibleIds:t.eligible_ids,
     referenceBoundary:!!r.alternative,alternative:r.alternative??null,boundaryReason:r.boundaryReason??null,
     provenance:{kind:'assistant-authored-fictitious-annotation-frozen-before-provider-predictions',independentHuman:false,blindIndependentReview:false,providerPredictionsSeen:false,certainty:r.alternative?'contestable-operational-reference':'operational-AI-reference'}});
   }
  }
  for(const ownerUid of ['P1','P2']){
   const input=sourceMessages.map(m=>({id:f.id+'_'+m.id,roomId:f.id,senderUid:m.author,body:m.text,sentAtMs:m.sentAtMs}));
   const facts=deriveE2eeLocalFacts({roomId:f.id,ownerUid,messages:input}),trace=minimizeStructuralTrace(input,ownerUid),independent=referenceStructuralTrace(trace);
   assert.equal(facts.coverage.turns,6);assert.deepEqual(facts.structuralObservations.reciprocity,independent.reciprocity);assert.deepEqual(facts.structuralObservations.rhythm,independent.rhythm);
   structural.push({conversationId:f.id,participant:ownerUid,provenance:'Local calculation from synthetic timestamps; not real send/read/availability evidence.',timingExport:'relative offsets only',trace,
    observations:facts.structuralObservations,independentArithmeticAgreement:true,missingTimestampControl:deriveStructuralObservations({ownerUid,turns:null}),interpretationAccepted:false,productScoresEnabled:false});
  }
 }
 assert.equal(conversations.length,8);assert.equal(targets.length,48);assert.equal(references.length,288);assert.equal(structural.length,16);
 return{conversations,targets,references,structural};
}
