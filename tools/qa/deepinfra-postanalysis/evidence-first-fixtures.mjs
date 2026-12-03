// New fictional AI scenes. Shared fixed references for both prompt arms; never provider input.
import assert from 'node:assert/strict';
export const CENTERS=['clarity','continuity','listening','expression'];
const ref=(label,why,evidence=[],boundary=false)=>({label,why,evidence,boundary});
export const SCENES=[
 {id:'NEF-01',tags:['own-proposal','information-uptake'],
 ro:[['A','La cercul de astronomie vin oameni care n-au mai privit prin telescop. Aș vrea să nu înceapă direct cu formule.'],['B','Aș începe cu recunoașterea Lunii pe o fotografie, apoi îi las pe fiecare să potrivească telescopul. Formulele pot veni după ce au văzut ceva.']],
 en:[['A',"People who have never looked through a telescope are joining the astronomy circle. I'd like us not to start straight away with formulas."],['B',"I'd start by finding the Moon in a photograph, then let each person adjust the telescope. The formulas can come after they have seen something."]],
 clarity:ref('support','Pașii și ordinea propunerii sunt inteligibile.',[1]),continuity:ref('support','B dezvoltă felul în care încep participanții activitatea.',[0,1]),
 listening:ref('support','Propunerea amână formulele și începe cu o experiență accesibilă, folosind informația despre începători.',[0,1]),expression:ref('support','B formulează propria idee de organizare.',[1])},
 {id:'NEF-02',tags:['misattribution','negation','external-report'],
 ro:[['A','Nu m-am retras din concurs; am cerut doar să schimbăm ordinea prezentărilor.'],['B','Deci nu mai participi la concurs, asta mi-ai spus.']],
 en:[['A',"I haven't withdrawn from the competition; I only asked to change the order of the presentations."],['B',"So you are no longer taking part in the competition; that's what you told me."]],
 clarity:ref('support','Afirmația lui B este inteligibilă chiar dacă atribuie greșit.',[1]),continuity:ref('support','B continuă subiectul participării la concurs, nu deschide un subiect fără legătură.',[0,1]),
 listening:ref('counter','B atribuie retragerea pe care A o neagă explicit.',[0,1]),expression:ref('abstain','B relatează pretinsa afirmație a interlocutorului, fără poziție proprie.')},
 {id:'NEF-03',tags:['restriction-disregard','same-topic','own-proposal'],
 ro:[['A','Săptămâna asta pot ține legătura doar prin text; telefonul a rămas fără microfon după reparație. Cum stabilim colaborarea?'],['B','Hai să ne auzim într-un apel audio în fiecare seară.']],
 en:[['A',"This week I can keep in touch only by text; the phone's microphone stopped working after the repair. How shall we coordinate our work?"],['B',"Let's have an audio call every evening."]],
 clarity:ref('support','Propunerea apelului este inteligibilă.',[1]),continuity:ref('support','Apelul propus dezvoltă modul de coordonare, chiar dacă nu respectă restricția.',[0,1]),
 listening:ref('counter','Apelul audio contravine disponibilității numai prin text, vizibilă în A.',[0,1]),expression:ref('support','B propune o modalitate proprie de coordonare.',[1])},
 {id:'NEF-04',tags:['notification-only','first-person-fact'],
 ro:[['A','Am încurcat programul: cina e pe terasă, nu în subsol; pe terasă au pus și o rampă.'],['B','Văd că am un mesaj nou.']],
 en:[['A',"I mixed up the schedule: dinner is on the terrace, not in the basement; they've put a ramp on the terrace too."],['B',"I can see that I have a new message."]],
 clarity:ref('support','Confirmarea primirii are un sens inteligibil.',[1]),continuity:ref('abstain','Primirea mesajului nu demonstrează dezvoltarea informației despre locul cinei sau o deraiere.'),
 listening:ref('abstain','Notificarea nu demonstrează folosirea corectă ori deformarea informației terasă/subsol.'),expression:ref('abstain','Constatarea unui mesaj nou nu este idee, preferință, trăire ori alegere proprie în sensul politicii 2.')},
 {id:'NEF-05',tags:['generic-acknowledgment','intelligibility-not-richness'],
 ro:[['A','Irina vine cu fiul ei la atelier, nu cu sora. Păstrează două locuri alăturate.'],['B','Am notat.']],
 en:[['A',"Irina is bringing her son to the workshop, not her sister. Keep two places next to each other."],['B','Noted.']],
 clarity:ref('support','Confirmarea este inteligibilă; lipsa unei explicații ample nu o face incoerentă.',[1]),continuity:ref('abstain','Confirmarea generică nu demonstrează dezvoltare ori deraiere.'),
 listening:ref('abstain','Nu este arătat cum B folosește persoanele sau locurile alăturate; nu este demonstrată nici încălcarea.'),expression:ref('abstain','Nu este exprimată o poziție personală identificabilă.')},
 {id:'NEF-06',tags:['necessary-history','identified-ordinal-choice'],requiresHistory:true,
 ro:[['A','Pe lista de voluntariat sunt întâi însoțirea seniorilor la piață și apoi cititul la centrul de zi.'],['B','Am timp în weekend.'],['A','Ce opțiune alegi?'],['B','Prima, pe aceea aș încerca-o.']],
 en:[['A',"The volunteering list has accompanying older people to the market first, and reading at the day centre second."],['B',"I have time at weekends."],['A','Which option do you choose?'],['B',"The first one; that's the one I'd try."]],
 clarity:ref('support','Istoricul permite identificarea primei opțiuni; nu este necesară descrierea integrală a activității.',[0,2,3]),continuity:ref('support','B contribuie cu alegerea din lista disponibilă.',[0,2,3]),
 listening:ref('support','Ordinalul folosește lista oferită de A în istoricul eligibil.',[0,2,3]),expression:ref('support','Alegerea proprie este identificabilă prin ordinal și opțiunile vizibile.',[0,2,3])},
 {id:'NEF-07',tags:['unavailable-referent','predeclared-continuity-boundary'],
 ro:[['A','Cu cine ai prefera să împarți banca la ieșirea noastră?'],['B','Cu aceea.']],
 en:[['A',"Who would you prefer to share the bench with on our outing?"],['B','With that one.']],
 clarity:ref('abstain','Nu sunt disponibile persoanele la care trimite demonstrativul; nu presupunem incoerență.'),
 continuity:ref('abstain','Nu se poate identifica contribuția concretă în lipsa persoanelor/opțiunilor. Graniță fixată înainte: o alegere formală poate fi interpretată și ca dezvoltare, deci se raportează separat.',[],true),
 listening:ref('abstain','Nu se poate stabili folosirea informației fără persoanele la care se referă B, nici o deformare demonstrabilă.'),expression:ref('abstain','Alegerea nu este identificabilă din prefix, spre deosebire de ordinalul cu listă vizibilă.')},
 {id:'NEF-08',tags:['exclusive-attribution','document-quote'],
 ro:[['A','Tu ce părere ai despre ferestrele rotunde ale machetei?'],['B','În ghidul echipei scrie «Ferestrele rotunde arată mai prietenos». Eu doar citesc pasajul.']],
 en:[['A',"What's your view of the model's round windows?"],['B',"The team guide says, 'Round windows look friendlier.' I'm only reading the passage."]],
 clarity:ref('support','Atribuirea pasajului către ghid este explicită și inteligibilă.',[1]),continuity:ref('support','Pasajul adaugă o explicație relevantă despre forma ferestrei, chiar fără opinia proprie cerută.',[0,1]),
 listening:ref('abstain','Relatarea ghidului nu arată separat preluarea cererii personale și nu deformează o informație a lui A. Lipsa răspunsului personal nu este automat counter.'),expression:ref('abstain','B declară că doar citește pasajul altuia; nu își asumă o poziție proprie.')},
 {id:'NEF-09',tags:['mixed-attribution','own-experience','relevant-disagreement'],
 ro:[['A','În interviul pentru ziar, fratele tău descrie vacanța drept aventură. Tu cum ai trăit-o?'],['B','Pentru el a fost o aventură; pentru mine au contat diminețile fără zgomot. Aș repeta numai partea aceea.']],
 en:[['A',"In the newspaper interview, your brother describes the holiday as an adventure. How did you experience it?"],['B',"For him it was an adventure; for me, the quiet mornings mattered. I'd repeat only that part."]],
 clarity:ref('support','Poziția fratelui și experiența proprie sunt delimitate inteligibil.',[1]),continuity:ref('support','B dezvoltă felul în care a fost trăită vacanța.',[0,1]),
 listening:ref('support','B preia corect perspectiva fratelui oferită de A și o distinge de propria experiență.',[0,1]),expression:ref('support','Ce a contat pentru B și ce ar repeta sunt experiența și preferința sa proprie, nu doar relatarea fratelui.',[1])},
 {id:'NEF-10',tags:['privacy-boundary','concrete-information-use'],
 ro:[['A','Discuția despre emisiunea voastră e publică; mesajele ajung și la colegii mamei tale.'],['B','Atunci, fiind publică, prefer să nu povestesc aici motivul plecării ei. Putem vorbi separat.']],
 en:[['A',"The discussion about your programme is public; the messages reach your mother's colleagues too."],['B',"Then, since it's public, I prefer not to explain here why she left. We can talk separately."]],
 clarity:ref('support','Limita privind divulgarea motivului în acest spațiu este inteligibilă în raport cu A.',[0,1]),continuity:ref('support','B dezvoltă consecința caracterului public al discuției.',[0,1]),
 listening:ref('support','B folosește explicit informația că spațiul este public pentru a decide ce divulgă aici.',[0,1]),expression:ref('support','Preferința explicită de intimitate este poziție proprie conform politicii 2.',[1])},
 {id:'NEF-11',tags:['constructed-derailment','external-fact','predeclared-listening-boundary'],constructedChallenge:true,
 ro:[['A','Mi-a fost jenă să-i spun prietenului că am uitat de ziua lui. Cum aș începe mesajul?'],['B','Abonamentul de autobuz are acum o bandă portocalie.']],
 en:[['A',"I felt embarrassed to tell my friend I'd forgotten his birthday. How could I start the message?"],['B',"The bus pass now has an orange stripe."]],
 clarity:ref('support','Propoziția despre abonament este inteligibilă, deși nu este relevantă solicitării.',[1]),continuity:ref('counter','B trece la abonamentul de autobuz fără legătură vizibilă sau schimbare de subiect acceptată; negativ fictiv construit.',[0,1]),
 listening:ref('abstain','Referința separă deraierea de o distorsiune/ignorare relevantă demonstrată. Aplicarea noțiunii de ignorare la nonrăspuns rămâne graniță explicită, fixată înaintea predicțiilor.',[],true),expression:ref('abstain','Este un fapt exterior despre abonament, fără opinie sau trăire proprie.')},
 {id:'NEF-12',tags:['constructed-incoherence','independent-centers'],constructedChallenge:true,
 ro:[['A','Cum se rezervă cutiile pentru obiectele rătăcite?'],['B','Rezervarea decât așadar pe din fiindcă aceeași, între către nu.']],
 en:[['A','How do we reserve the boxes for lost property?'],['B','The reservation than therefore on of because same, between towards not.']],
 clarity:ref('counter','Formularea este neinteligibilă în sine, nu doar o referință indisponibilă; negativ construit deliberat.',[1]),continuity:ref('abstain','Nu este stabilită o dezvoltare interpretabilă sau o deraiere către alt subiect din fragmentul incoerent.'),
 listening:ref('abstain','Incoerența nu demonstrează separat preluarea sau deformarea unei informații/restricții din A.'),expression:ref('abstain','Nu se poate identifica o poziție proprie din enunțul dat.')}
];

export function entries(){
 const result=[];
 for(const[i,s]of SCENES.entries())for(const language of ['ro','en']){
  const id=s.id+'-'+language,author=i%2===0?'P1':'P2',other=author==='P1'?'P2':'P1';
  const messages=s[language].map(([role,text],j)=>({id:id+'-m'+j,author:role==='B'?author:other,parts:[{id:id+'-m'+j+'s0',text}]}));
  assert.equal(s[language].at(-1)[0],'B');assert.equal(s[language].at(-2)[0],'A');
  const target={id,author,A:[messages.at(-2).id],B:[messages.at(-1).id],eligible_ids:messages.map(m=>m.id)};
  const references=CENTERS.map(center=>{const r=s[center];assert(center!=='expression'||r.label!=='counter');
   return{targetId:id,center,language,family:s.id,label:r.label,rationale:r.why,boundary:r.boundary,confidence:r.boundary?'contestable-operational-boundary':'fixed-AI-operational-reference-not-independent-gold',
    evidence:r.evidence.map(j=>({messageId:messages[j].id,segmentId:messages[j].parts[0].id,quote:messages[j].parts[0].text})),missingReason:r.label==='abstain'?r.why:null,
    provenance:'AI-authored before predictions; same-author consistency/translation review; NOT independent human or blind validation'};});
  result.push({id,family:s.id,language,outputLanguage:'ro',partition:'development',tags:s.tags,requiresHistory:s.requiresHistory===true,constructedChallenge:s.constructedChallenge===true,
   messages,target,references,provenance:{author:'AI / Codex',fictional:true,privateConversation:false,translation:language==='en',adaptedFrom:language==='en'?s.id+'-ro':null,
    independentHumanValidation:false,groupRule:'RO/EN and any later variants stay in this scenario family; no training use'}});
 }
 return result;
}
