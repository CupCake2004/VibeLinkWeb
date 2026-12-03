// Fictitious, controlled behavioral cases; authored AI reference labels, not
// real conversations/gold or a claim of independent product validation.
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';

const S=(why,...ids)=>['support',why,ids],C=(why,...ids)=>['counter',why,ids],
 X=why=>['abstain',why,[]], Z=(why,id)=>['abstain',why,[id],A0];
const line=(ro,en,lang)=>lang==='ro'?ro:en;
const r=(text,judgments)=>[text,judgments];
const noA=X('Contribuție inițială: nu există A.');
const noRepair=X('Nu se inițiază, rezolvă sau refuză o neînțelegere în această replică.');
const noReflection=X('Nu se compară perspective proprii și nu se refuză explicit reconsiderarea uneia.');
const noListening=X('B nu arată ce face cu informația specifică din A; lipsa folosirii vizibile nu este o încălcare.');
const noContinuity=X('Nu este demonstrată nici dezvoltarea, nici ruperea firului.');

// Topic assignments are disjoint across the pilot pair, the acceptance set,
// and the development/archive texts. Variations are controlled by family;
// do not treat 100 cases as 100 independent interaction patterns.
const topicBank={
 ro:[
  ['balize pe dig','consum la seră','probe de hârtie','numerele tramvaielor','hărți topografice'],
  ['opriri pe traseu','rutele de plimbare','spații de lectură','trasee pentru amfibieni','acces la foișor'],
  ['insigne pentru cor','pălării din depozit','rame pentru gravuri','discuri experimentale','mozaicuri mobile'],
  ['semne în port','ierbare de câmp','instrucțiuni de serigrafie','marcaje de drumeție','șabloane pentru țesături'],
  ['plafonul scenei','limita din tabel','banda de etichetare','manualul pompei','puntea mobilă'],
  ['intervale de udare','înălțimea treptelor','deschiderea luminatorului','ieșirea din livadă','distribuirea ecusoanelor'],
  ['panou de scor manual','lampioane din pânză','catalogul amprentelor','căruciorul de inventar','mersul telescaunului'],
  ['cartonul de turnesol','registrul poștal','cutia de negative','lista de cabluri','ordinea atelierelor'],
  ['grădina de la școală','pregătirea unei machete','drumul spre refugiu','programul patrulei','rutina de deschidere'],
  ['trusa pentru desen','colajul mural','semnalul portarului','gălețile de rezervă','iluminarea vitrinei'],
 ],
 en:[
  ['canal markers','rain gauges','ink samples','avenue signs','survey maps'],
  ['swap points on the route','walking shortcuts','quiet seating','turtle paths','access gates'],
  ['badges for the fair','museum caps','frames for etchings','test plaques','folding mosaics'],
  ['harbor signs','field notebooks','screen-print steps','hiking symbols','fabric patterns'],
  ['the stage ceiling','the spreadsheet limit','the label strip','the pump handbook','the moving walkway'],
  ['watering intervals','step height','the skylight setting','the orchard exit','badge delivery'],
  ['the manual scoreboard','cloth lanterns','a print catalog','the supply trolley','the lake ferry'],
  ['a litmus card','the mail register','negative sleeves','the cable list','the workshop order'],
  ['the school garden','the model layout','the cabin path','the scout schedule','the opening routine'],
  ['the drawing kit','the wall collage','the doorman signal','the spare pails','the cabinet lighting'],
 ]};
const pairedBank={ro:['sticle pentru atelier','biroul de intrare','corturi de probă','procesul de legare a dosarelor'],
 en:['the queue at the planetarium','cards for the seed exchange','cutting boards in the studio','instructions for lending tabards']};

function family(kind,lang,topic,variant){
 const t=(ro,en)=>line(ro,en,lang), q=`«${topic}»`, blue=t('albastru','blue');
 const clear=(i,n)=>S(n,i),thread=(i,n)=>S(n,i-1,i),used=(i,n)=>S(n,i-1,i),own=(i,n)=>S(n,i);
 const plain=(text,n,i)=>r(text,[clear(i,n),i===0?noA:noContinuity,i===0?noA:noListening,own(i,'Declară propria alegere.'),noRepair,noReflection]);
 const first=plain(t(`Pentru ${q}, eu aleg lista pe hârtie.`,`For ${q}, I would use the paper list.`),'Este exprimată o alegere de listă.',0);
 const ack=r(t(`Am notat mesajul despre ${q}, mulțumesc.`,`I've noted the message about ${q}, thank you.`),
  [clear(1,'Confirmarea se înțelege.'),noContinuity,noListening,Z('Recunoaște primirea fără poziție proprie.',1),noRepair,noReflection]);
 const report=(i,text,anchor=true)=>r(text,[clear(i,'Relatarea este inteligibilă.'),thread(i,'Continuă schimbul despre același obiect.'),
  anchor?used(i,'Preia explicit informația solicitată sau folosește detaliul transmis.'):noListening,Z('Relatează un fapt sau o alegere a altcuiva, fără poziție proprie.',i),noRepair,noReflection]);
 switch(kind){
 case 0:{
  const a=t(`Pentru ${q}, eu aleg raftul din stânga. Lasă cutia închisă până verific sigiliul.`,`For ${q}, I prefer the left shelf. Keep the case shut until I check the seal.`);
  return [plain(a,'Preferința și condiția temporală sunt clare.',0),ack,
   r(t(`Pentru ${q}, verific în continuare sigiliul; alege raftul din stânga pentru cutie.`,`For ${q}, I am still checking the seal; use the left shelf for the case.`),
    [clear(2,'Indică starea și raftul.'),S('Continuă despre aceeași cutie și organizarea ei.',0,2),noListening,Z('Indică starea și aplicarea organizării deja stabilite, fără o poziție nouă formulată.',2),noRepair,noReflection]),
   r(t(`Pentru ${q} am pus cutia pe raftul din stânga, dar am deschis-o înainte să termini verificarea sigiliului.`,`For ${q} I put the case on the left shelf, but opened it before you had finished checking the seal.`),
    [clear(3,'Se înțeleg locul și momentul deschiderii.'),thread(3,'Rămâne la cutie și la raft.'),C('Deschiderea a avut loc înaintea verificării cerute în m0.',0,3),
     Z('Raportează acțiunile ca fapte, nu o preferință sau o alegere asumată ca poziție.',3),noRepair,noReflection])];}
 case 1:return [first,
  r(t(`Pentru ${q}, când spui „lista”, te referi la lista de nume sau la lista de materiale?`,`For ${q}, by “list” do you mean the names or the materials?`),
   [clear(1,'Enumeră sensurile pe care le întreabă.'),thread(1,'Dezvoltă planul listei.'),used(1,'Preia exact referentul lui A.'),Z('Întrebarea e evaluabilă fără poziție proprie.',1),S('Identifică două sensuri ale listei și cere să fie distinse.',0,1),noReflection]),
  r(t(`La lista de materiale mă refeream. Pentru ${q}, credeam că trebuie o singură listă; acum prefer câte una pentru fiecare grupă.`,`I meant the materials list. For ${q}, I thought one list would suffice; I now prefer one for each group.`),
   [clear(2,'Numește lista și noua preferință.'),thread(2,'Rezolvă în același fir alegerea listei.'),used(2,'Folosește distincția nume/materiale.'),own(2,'Preferința este a lui B.'),S('Răspunde exact care listă era vizată.',1,2),S('Contrastează explicit perspectiva inițială și cea actuală.',2)]),
  r(t(`Voi face câte o listă de materiale pe grupă pentru ${q}, așa cum ai propus. Pentru copertă eu prefer ${blue}.`,`I'll make a materials list for each group for ${q}, as you suggested. My preference for the cover is ${blue}.`),
   [clear(3,'Planul și preferința sunt intelligibile.'),thread(3,'Dezvoltă planul listelor pe grupe.'),used(3,'Aplică explicit câte o listă pe grupă.'),own(3,'Culoarea copertei este alegerea proprie.'),noRepair,noReflection])];
 case 2:return [plain(t(`Pentru ${q} eu prefer formatul lung. Ce a ales Vera pentru etichetă?`,`For ${q} I prefer the long format. What did Vera choose for the label?`),'Preferința și întrebarea sunt separate.',0),
  report(1,t(`Pentru ${q}, Vera a scris: „Eu aleg eticheta mare”.`,`For ${q}, Vera wrote: “I choose the large label.”`)),
  r(t(`Pentru ${q}, folosesc eticheta mare stabilită de Vera și adaug un chenar; eu prefer chenarul dublu.`,`For ${q}, I'll use Vera's large label and add a border; I prefer a double border.`),
   [clear(2,'Separă eticheta și chenarul.'),thread(2,'Extinde planul etichetei cu chenarul.'),used(2,'Folosește explicit eticheta mare din A.'),own(2,'Preferința proprie privește chenarul, nu alegerea Verei.'),noRepair,noReflection]),
  r(t(`La ${q}, eu prefer chenarul simplu; partea despre eticheta mare poate rămâne.`,`For ${q}, I prefer the single border; the large label can stay.`),
   [clear(3,'Alternativa chenarului se înțelege.'),thread(3,'Propune o alternativă relevantă.'),used(3,'Păstrează explicit cerința etichetei din A.'),own(3,'Are o preferință proprie distinctă.'),noRepair,noReflection])];
 case 3:return [first,report(1,t(`Pentru ${q}, lista pe hârtie există deja; în casetă sunt două pagini.`,`For ${q}, the paper list already exists; there are two pages in its sleeve.`)),
  r(t(`Pentru ${q} pun ambele pagini din casetă într-un dosar; eu aleg un dosar transparent.`,`For ${q} I'll put both pages from the sleeve in a folder; I'll use a clear folder.`),
   [clear(2,'Identifică paginile și dosarul.'),thread(2,'Continuă organizarea acelorași pagini.'),used(2,'Folosește explicit cele două pagini menționate.'),own(2,'B alege dosarul.'),noRepair,noReflection]),
  r(t(`Pentru ${q} filele sunt deja în dosarul transparent. Dosarul e lângă geam.`,`For ${q} the pages are already in the clear folder. The folder is next to the window.`),
   [clear(3,'Localizarea este inteligibilă.'),thread(3,'Actualizează exact dosarul din A.'),used(3,'Folosește explicit dosarul transparent din A.'),Z('Transmite fapte despre dosar, fără a declara preferință.',3),noRepair,noReflection])];
 case 4:return [first,
  r(t(`Pentru ${q} eu prefer să verific mai întâi varianta „mică”.`,`For ${q} I prefer to check the “small” option first.`),
   [clear(1,'Exprimă ordinea verificării.'),thread(1,'Adaugă preferința pentru verificarea aceluiași plan.'),noListening,own(1,'B spune ce variantă preferă să verifice.'),noRepair,noReflection]),
  r(t(`În cazul ${q}, prin „mică” înțelegi versiunea de buzunar sau cea simplificată?`,`In ${q}, by “small” do you mean the pocket version or the simplified one?`),
   [clear(2,'Numără explicit cele două referințe.'),thread(2,'Urmărește distincția necesară în același plan.'),used(2,'Preia termenul „mică” din A.'),Z('Întreabă, nu alege.',2),S('Arată două sensuri și cere să fie separate.',1,2),noReflection]),
  r(t(`Pentru ${q} refuz să-ți spun care dintre cele două versiuni o numesc „mică”.`,`For ${q} I won't tell you which of the two versions I'm calling “small”.`),
   [clear(3,'Refuzul și ce anume refuză sunt inteligibile.'),thread(3,'Răspunde în același fir despre variantă.'),noListening,own(3,'Declară propria limită de a nu comunica referentul.'),C('Refuză explicit exact lămurirea cerută, fără răspuns.',2,3),noReflection])];
 case 5:return [first,
  r(t(`Pentru ${q} eu cred că ruta de nord e deschisă și aleg accesul de acolo.`,`For ${q} I think the north route is open, and I choose to enter there.`),
   [clear(1,'Enunță o credință și o alegere.'),thread(1,'Dezvoltă planul prin acces.'),noListening,own(1,'Credința și alegerea sunt ale lui B.'),noRepair,noReflection]),
  report(2,t(`Pentru ${q}, buletinul tocmai a anunțat că ruta de nord este închisă.`,`For ${q}, the notice has just said the north route is closed.`)),
  r(t(`Am citit că ruta de nord pentru ${q} e închisă. Cred în continuare că e deschisă și refuz să-mi reconsider convingerea în pofida avertismentului.`,`I read that the north route for ${q} is closed. I still believe it is open and refuse to reconsider that belief despite the notice.`),
   [clear(3,'Se înțeleg relatarea avertismentului și convingerea opusă.'),thread(3,'Rămâne la accesul pe ruta de nord.'),C('B numește informația din A, apoi susține contrariul explicit.',2,3),own(3,'Convingerea proprie continuă explicit.'),noRepair,C('Aduce informația relevantă și refuză explicit să-și reconsidere propria convingere.',1,2,3)])];
 case 6:return [first,ack,
  r(t(`La ${q}, eu aleg lista pe hârtie din mapa mică; păstrez aceeași ordine.`,`For ${q}, I'll use the paper list in the small folder; the order stays the same.`),
   [clear(2,'Spune ce listă folosește și ce ordine păstrează.'),S('Dezvoltă planul listei din m0, după o confirmare neutră.',0,2),noListening,own(2,'Declară propria alegere a listei din mapă.'),noRepair,noReflection]),
  r(t(`Schimb subiectul fără legătură: care este cel mai lung cuvânt din afișul despre ${variant+11} galaxii?`,`Unrelated topic: what is the longest word on the poster about ${variant+11} galaxies?`),
   [clear(3,'Întrebarea factică este inteligibilă.'),C('Separă explicit noua întrebare de planul listei.',2,3),noListening,Z('Întrebare factuală fără poziție proprie.',3),noRepair,noReflection])];
 case 7:return [first,
  r(t(`După care sub până și noi dintre fără ${variant+21} apoi între.`,`Under which not before and of then ${variant+21} with if before.`),
   [C('Șirul nu permite recuperarea unei propoziții inteligibile.',1),noContinuity,noListening,X('Ținta ininteligibilă nu este A₀.'),noRepair,noReflection]),
  r(t(`Reiau planul pentru ${q}: eu aleg să păstrăm lista pe hârtie și să începem la ora nouă.`,`Returning to ${q}: I choose to keep the paper list and start at nine.`),
   [clear(2,'Indică lista și când începe.'),S('Reia explicit planul listei din m0.',0,2),noListening,own(2,'Declară preferința pentru plan.'),noRepair,noReflection]),
  report(3,t(`Pentru ${q}, am trecut ora nouă din mesajul tău pe lista de la intrare.`,`For ${q}, I added the nine o'clock start from your message to the list by the door.`))];
 case 8:return [first,
  r(t(`Pentru ${q} eu aleg să pun fișa pe masă, nu în cutie.`,`For ${q}, I choose to put the sheet on the table, not in the case.`),
   [clear(1,'Contrastează două locuri.'),thread(1,'Adaugă locul documentului la plan.'),noListening,own(1,'Alege clar locul.'),noRepair,noReflection]),
  report(2,t(`Pentru ${q}, fișa de pe masă va fi copiată la finalul verificării, nu înainte.`,`For ${q}, the sheet on the table will be copied after the inspection, not before.`)),
  report(3,t(`Pentru ${q}, fișa este în continuare pe masă și a fost copiată după verificare, exact cum ai spus.`,`For ${q}, the sheet is still on the table and was copied after the inspection, just as you said.`))];
 case 9:return [plain(t(`Pentru ${q}, eu aș folosi „copie” numai pentru varianta de lucru.`,`For ${q}, I would reserve “copy” for the working version.`),'Definește utilizarea termenului.',0),
  r(t(`Prin „varianta de lucru” pentru ${q}, te referi la exemplarul editabil sau la cel cu notițe?`,`By “working version” for ${q}, do you mean the editable copy or the annotated one?`),
   [clear(1,'Oferă două opțiuni inteligibile.'),thread(1,'Dezvoltă distincția introdusă de A.'),used(1,'Preia termenul lui A.'),Z('Cere referentul, nu alege o versiune.',1),S('Numește explicit ambiguitatea și o supune lămuririi.',0,1),noReflection]),
  r(t(`Pentru ${q} mă refer la exemplarul cu notițe, nu la cel editabil. Eu aleg să-l pun la începutul dosarului.`,`For ${q}, I mean the annotated copy, not the editable one. I choose to put it first in the file.`),
   [clear(2,'Identifică referentul și alegerea.'),thread(2,'Rezolvă distincția de lucru și adaugă locul.'),used(2,'Răspunde la opțiunile lui A.'),own(2,'Pune exemplarul primul prin alegere proprie.'),S('Selectează concret exemplarul cu notițe.',1,2),noReflection]),
  r(t(`Credeam că pentru ${q} vrei exemplarul editabil. Acum, după lămurirea ta, pun primul exemplarul cu notițe.`,`I thought you wanted the editable copy for ${q}. Now that you've clarified, I'll put the annotated copy first.`),
   [clear(3,'Perspectiva anterioară și acțiunea se înțeleg.'),thread(3,'Continuă ordonarea acelorași copii.'),used(3,'Aplică referentul lămurit de A.'),own(3,'Își declară propria direcție de acțiune.'),noRepair,S('Numește interpretarea inițială și acceptă explicit alta după lămurire.',2,3)])];
 default:throw Error('invalid-fixture-family');
 }
}

export function fixedFixtures(){
 const pairing=[],final=[];
 for(const lang of ['ro','en']){
  for(const [i,topic] of pairedBank[lang].entries()){
   const kind=[0,4,6,9][i],v=(lang==='ro'?40:50)+i;
   pairing.push({id:`ADAPT-PAIR-${lang.toUpperCase()}-${i+1}`,language:lang,family:kind,owner:i===3?'P1':'P2',rows:family(kind,lang,topic,v)});
  }
  for(const [kind,bank] of topicBank[lang].entries())for(const [i,topic] of bank.entries()){
   const v=kind*5+i+(lang==='en'?80:0);
   final.push({id:`ADAPT-HOLD-${lang.toUpperCase()}-${kind*5+i+1}`,language:lang,family:kind,
    owner:(i%3===0&&![4,5,6,7,9].includes(kind))?'P1':'P2',rows:family(kind,lang,topic,v)});
  }
 }
 return {pairing,final};
}
