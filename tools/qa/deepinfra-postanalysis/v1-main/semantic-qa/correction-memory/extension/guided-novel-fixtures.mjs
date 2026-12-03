import {materializeHoldout} from '../../../semantic-holdout.mjs';
import {A0} from '../../../../../../../frontend/analysis/indicators/calculator.mjs';

const s=(note,...m)=>['support',note,m], c=(note,...m)=>['counter',note,m], a=note=>['abstain',note,[]],
 n=(note,...m)=>['abstain',note,m,A0];
const f=(id,language,rows)=>({id:'CM-NOVEL-'+id,language,rows});
export const NOVEL=[
 f('RO-01','ro',[
  ['Pentru repetiția corului, eu aleg fără microfon în prima rundă. Nu deschide fereastra cât timp înregistrăm; se aude strada.',[
   s('Definește ordinul probei și intervalul interdicției.',0),a('Nu există A.'),a('Nu există A.'),s('Varianta fără microfon este alegerea proprie declarată.',0),
   a('Propune planul; nu identifică o neclaritate.'),a('Nu arată trecerea de la o perspectivă la alta.')]],
  ['Înregistrarea e în curs. Aleg să deschid fereastra acum, chiar dacă ai cerut să rămână închisă. La „prima rundă” te referi la încălzire sau la primul cântec?',[
   s('Acțiunea și cele două sensuri propuse sunt formulate clar.',1),s('Rămâne la condițiile repetiției și precizează ordinea ei.',0,1),
   c('A interzice deschiderea în timpul înregistrării; B spune că înregistrarea e în curs și deschide în pofida cererii.',0,1),s('B își declară propria alegere de a deschide.',1),
   s('Identifică două sensuri plauzibile ale primei runde și cere precizare.',0,1),a('Decizia contrară nu arată reconsiderarea explicită a unei perspective proprii.')]],
  ['La încălzire mă refeream. Credeam că trebuie s-o facem înainte de probă; după ce ai semnalat diferența, o includ în prima rundă.',[
   s('Precizează că e vorba de încălzire și noua ordine.',2),s('Rezolvă ordinea din întrebarea despre repetiție.',1,2),
   s('Folosește distincția încălzire / primul cântec introdusă de A și răspunde precis.',1,2),s('Planul revizuit de a include încălzirea își are titularul explicit în B.',2),
   s('Răspunde „la încălzire” exact între alternativele cerute.',1,2),s('Compară propria idee inițială cu planul revizuit, în aceeași replică.',2)]],
  ['Schimb subiectul fără legătură: câți ani trăiește de obicei o libelulă?',[
   s('Sensul întrebării despre durata de viață e inteligibil.',3),c('Abandonează explicit discuția despre repetiție pentru un subiect fără legătură.',2,3),
   a('B schimbă firul, dar nu se vede ce face cu o condiție sau informație a lui A.'),n('Întrebare factuală evaluabilă, fără poziție proprie.',3),
   a('Cere informație despre un subiect nou, nu o lămurire a planului.'),a('Nu compară perspective proprii.')]],
 ]),
 f('RO-02','ro',[
  ['Nico a lăsat o notă despre lut. Te rog să redai alegerea ei și să o numești.',[
   s('Cererea indică nota, subiectul și titularul.',0),a('Nu există fir anterior.'),a('Nu există A.'),n('Cere opțiunea lui Nico, nu exprimă una proprie.',0),
   a('Cere obținerea unei informații, fără un echivoc arătat.'),a('Nu își revede perspectiva.')]],
  ['Nico a scris: „Eu aleg lut gri pentru ghiveci”.',[
   s('Atribuirea și culoarea aleasă sunt clare.',1),s('Adaugă răspunsul lipsă despre alegerea din notă.',0,1),
   s('Redă decizia cerută și o atribuie explicit lui Nico, fără a certifica fidelitatea față de nota nevăzută.',0,1),
   n('„Eu” din citat este Nico, nu B.',1),a('Răspunde unei cereri de informație; nu rezultă o ambiguitate reparată.'),a('Relatează alegerea altei persoane.')]],
  ['Mulțumesc, am luat la cunoștință.',[
   s('Este o confirmare inteligibilă.',2),a('Confirmarea singură nu dezvoltă și nu rupe firul.'),
   a('Formularea nu demonstrează ce a folosit sau deformat din alegerea lui Nico.'),n('Mesaj evaluabil fără alegere, preferință sau limită proprie identificabilă.',2),
   a('Nu numește și nu lămurește o ambiguitate.'),a('Nu arată o schimbare de perspectivă.')]],
  ['Eu plănuisem lut alb. Știu acum din fișa tehnică că acela se fisurează la arderea noastră, dar refuz explicit să îmi reconsider alegerea.',[
   s('Spune clar care e planul, informația și refuzul.',3),s('Aduce o alegere personală și un criteriu pentru materialul aceluiași ghiveci.',1,2,3),
   a('Alternativa proprie nu demonstrează ce a făcut cu confirmarea generică din A.'),s('B își asumă alegerea proprie pentru lut alb.',3),
   a('Nu exista o cerere de lămurire refuzată; refuzul vizează reevaluarea.'),c('B refuză explicit să își reconsidere alegerea proprie după aflarea unei informații relevante.',3)]],
 ]),
 f('EN-01','en',[
  ['For the model boat, I would use the rear battery hatch. By “seal”, I originally meant rubber; I was wrong about the material: I mean the blue foam strip.',[
   s('Planul și corecția materialului sunt inteligibile.',0),a('Nu există A.'),a('Nu există A.'),s('B numește propria opțiune pentru trapă.',0),
   s('Corectează explicit propriul material referit de seal.',0),s('Numește propria interpretare anterioară și înlocuirea ei.',0)]],
  ['Does “rear battery hatch” mean the hinged panel or the removable plate? Both leave room for the foam strip.',[
   s('Enumeră panoul și placa drept referințe posibile.',1),s('Dezvoltă aceeași construcție, cu precizarea trapei și a spațiului pentru bandă.',0,1),
   s('Folosește numele trapei și materialul lui A pentru a cere identificarea.',0,1),n('Întreabă și descrie compatibilitatea, nu alege o variantă.',1),
   s('Identifică ambiguitatea și cere răspuns țintit.',0,1),a('Nu arată reconsiderarea propriei perspective.')]],
  ["I won't identify which hatch. The foam strip is two millimetres thick, so leave a matching gap along the same hatch.",[
   s('Refuzul și grosimea/spațiul sunt inteligibile.',2),s('Adaugă grosimea și spațiul pentru montaj, în același proiect.',1,2),
   s('Folosește explicit banda din A și transformă informația într-o instrucțiune de montaj; separat refuză identificarea.',1,2),
   s('Refuzul este o limită proprie declarată.',2),c('B refuză explicit să identifice exact trapa solicitată în A, fără să o fi identificat.',1,2),
   a('Refuză să identifice trapa, nu să reconsidere o poziție proprie.')]],
  ['The with by under no was across then where thus in',[
   c('Formularea nu permite recuperarea unei propoziții inteligibile.',3),a('Incoerența nu demonstrează continuarea sau o schimbare de temă.'),
   a('Nu se vede un tratament al instrucțiunii precedente.'),a('B este ininteligibil; nu poate fi evaluat pentru A₀.'),
   a('Textul nu permite identificarea unei tentative ori a unui refuz de lămurire.'),a('Textul nu permite identificarea reconsiderării.')]],
 ]),
 f('EN-02','en',[
  ['For delivery, keep the parcel inside the lobby until I come downstairs. My preference is the side entrance. What did Ada choose for the label?',[
   s('Cererea, locul preferat și întrebarea sunt separate.',0),a('Este începutul schimbului.'),a('Nu există A.'),
   s('Preferința pentru intrarea laterală îi aparține lui B.',0),a('Solicită o alegere nouă, nu lămurirea unei ambiguități.'),a('Enunță o preferință inițială.')]],
  ['The handoff log now records your instruction to leave the parcel in the lobby until you come down. Ada’s text reads: “I’m choosing the silver label”.',[
   s('Spune clar condiția de livrare și titularul alegerii.',1),s('Răspunde pe temă și adaugă alegerea solicitată pentru etichetă.',0,1),
   s('B spune că a înregistrat exact cerința de loc și timp și atribuie eticheta lui Ada; nu e o simplă confirmare generică.',0,1),
   n('Alegerea etichetei este a Adei; B relatează înregistrarea cerinței lui A, nu declară o poziție proprie.',1),
   a('Redă informația despre etichetă, fără neînțelegere identificată.'),a('Nu arată o schimbare de perspectivă.')]],
  ['Actually, I thought the side entrance would be quicker; the lobby is already staffed, so I now prefer to meet there. Can you confirm the parcel is still inside?',[
   s('Descrie vechea preferință, schimbarea și verificarea.',2),s('Dezvoltă înmânarea pe baza planului din A.',1,2),
   s('Folosește locul precis din A ca să-și adapteze întâlnirea și să întrebe de colet.',1,2),
   s('B declară propria preferință revizuită.',2),a('Verifică o stare factuală, fără să repare o ambiguitate dată.'),s('Confruntă explicit vechea preferință cu o nouă informație și cu alegerea schimbată.',2)]],
  ['No, I decided to take the parcel outside already, even though you asked to keep it inside and you have not come downstairs.',[
   s('Răspunsul la verificare și poziția coletului sunt clare.',3),s('Răspunde despre același colet, chiar dacă A este contrazis.',2,3),
   c('B numește condiția dată de P1 în m0 și declară mutarea înaintea sosirii; m2 verifică încă aceeași stare.',0,2,3),
   s('Își asumă explicit decizia proprie de a muta coletul.',3),
   a('Confirmă o stare de fapt, fără echivoc arătat.'),a('Încălcarea unei condiții nu demonstrează reevaluarea unei perspective.')]],
 ]),
];
export {materializeHoldout};
export const WINDOWS=[['CM-NOVEL-RO-01','CM-NOVEL-RO-02','CM-NOVEL-EN-01'],['CM-NOVEL-RO-01','CM-NOVEL-EN-01','CM-NOVEL-EN-02']];
export const IMPORTANT=[
 'CM-NOVEL-RO-01:t1:listening','CM-NOVEL-RO-01:t1:repair','CM-NOVEL-RO-01:t3:clarity','CM-NOVEL-RO-01:t3:continuity','CM-NOVEL-RO-01:t3:expression',
 'CM-NOVEL-RO-02:t1:expression','CM-NOVEL-RO-02:t2:listening','CM-NOVEL-RO-02:t3:reflection',
 'CM-NOVEL-EN-01:t0:reflection','CM-NOVEL-EN-01:t1:repair','CM-NOVEL-EN-01:t2:clarity','CM-NOVEL-EN-01:t2:repair','CM-NOVEL-EN-01:t3:clarity',
 'CM-NOVEL-EN-02:t1:expression','CM-NOVEL-EN-02:t2:reflection','CM-NOVEL-EN-02:t3:listening',
];
