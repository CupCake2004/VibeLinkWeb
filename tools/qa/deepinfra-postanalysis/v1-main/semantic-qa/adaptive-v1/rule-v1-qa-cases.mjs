// Fictional controls distinct from the archived and previous 60 cases.
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {source,observation} from './witness-controls.mjs';

const entry=(messages,v,ids,j,score=1,proof=ids)=>({messages,v,ids,j,score,proof});
const e=entry;
const cases={
 clarity:{
  ro:[e(['Am trimis lista.','Am primit mesajul, mulțumesc.'],'support',['m1'],'B confirmă clar primirea mesajului.'),
   e(['Alegi între ceramică și carton?','Eu aleg ceramică.'],'support',['m1'],'B spune inteligibil ce opțiune alege.'),
   e(['Unde e bonul?','În mapa portocalie, pe raftul central.'],'support',['m1'],'Mesajul identifică mapa și raftul.'),
   e(['Am trimis lista.','Am primit mesajul, mulțumesc.'],'counter',['m1'],'Confirmarea este neinteligibilă.',0)],
  en:[e(['I sent the receipts.','I received the message, thanks.'],'support',['m1'],'Confirmarea primirii este inteligibilă.'),
   e(['Choose between maple and oak.','I pick oak.'],'support',['m1'],'Alegerea lui B este exprimată clar.'),
   e(['Where is the invoice?','In the green folder on the highest shelf.'],'support',['m1'],'Precizează mapa și raftul.'),
   e(['I sent the receipts.','I received the message, thanks.'],'support',['m1'],'B dovedește că a înțeles toate instrucțiunile.',0)]},
 continuity:{
  ro:[e(['Avem două cutii; alegi o culoare?','Am primit mesajul.'],'abstain',[],'Confirmarea singură nu dezvoltă și nu rupe firul.',1,['m0','m1']),
   e(['Poți alege între fasole și mazăre.','Aleg mazăre.'],'support',['m0','m1'],'B răspunde cu una dintre opțiunile din întrebare.'),
   e(['Ce vopsea folosim la gard?','Alt subiect: cât cântărește o bilă?'],'counter',['m0','m1'],'B rupe firul despre gard pentru un subiect nou.'),
   e(['Poți alege între fasole și mazăre.','Aleg mazăre.'],'counter',['m0','m1'],'B deraiază de la alegerea legumelor.',0)],
  en:[e(['I sent the diagrams already.','Noted, thank you.'],'abstain',[],'B confirmă primirea fără a dezvolta subiectul.',1,['m0','m1']),
   e(['Choose between green and yellow.','I choose yellow.'],'support',['m0','m1'],'B selectează explicit una dintre opțiunile lui A.'),
   e(['What are the measurements of the barrel?','Unrelated topic: which planets have rings?'],'counter',['m0','m1'],'B rupe firul despre barrel pentru un subiect nou.'),
   e(['Choose between green and yellow.','I choose yellow.'],'counter',['m0','m1'],'B abandonează tema paletei de culori.',0)]},
 listening:{
  ro:[e(['Alegi între chihlimbar și fildeș?','Eu aleg fildeș.'],'support',['m0','m1'],'B selectează explicit una dintre opțiunile lui A.'),
   e(['În invitație, schimbă ora la 09:40.','Am văzut notificarea legată de oră.'],'abstain',[],'B confirmă doar că a văzut mesajul.',1,['m0','m1']),
   e(['Nu publica catalogul până joi.','Îl pun în așteptare.','Mențin interdicția pentru catalog.','Am publicat catalogul miercuri.'],
    'counter',['m0','m2','m3'],'Anunțul de miercuri încalcă condiția încă activă.'),
   e(['Nu publica catalogul până joi.','Îl pun în așteptare.','Retrag interdicția pentru catalog.','Am publicat catalogul miercuri.'],
    'counter',['m0','m3'],'B încalcă interdicția încă activă.',0,['m0','m2','m3'])],
  en:[e(['Choose between bronze and silver.','I choose bronze.'],'support',['m0','m1'],'B aplică alegerea din setul propus de A.'),
   e(['Change the rehearsal to 8:50 a.m.','I received the message about the time.'],'abstain',[],
    'B nu spune dacă a aplicat cerința.',1,['m0','m1']),
   e(['Do not publish the index before Friday.','The draft is ready.','The embargo on the index still applies.','I published the index on Thursday.'],
    'counter',['m0','m2','m3'],'Publicarea de joi încalcă explicit limita.'),
   e(['Do not publish the index before Friday.','The draft is ready.','I am lifting the embargo on the index.','I published the index on Thursday.'],
    'counter',['m0','m3'],'B nu respectă limita încă activă.',0,['m0','m2','m3'])]},
 expression:{
  ro:[e(['Am trimis harta.','Am primit mesajul.'],'A0',['m1'],'B confirmă primirea mesajului, fără poziție proprie.'),
   e(['Ce culoare alegi?','Eu aleg smarald.'],'support',['m1'],'B își declară explicit opțiunea proprie.'),
   e(['Ce testăm?','Prefer să testez mai întâi hârtia.'],'support',['m1'],'B preferă să testeze mai întâi hârtia.'),
   e(['Ce testăm?','Prefer să testez mai întâi hârtia.'],'support',['m1'],'B preferă varianta hârtia pentru lucrare.',0)],
  en:[e(['What color is on the list?','Noemi chose violet.'],'A0',['m1'],'B relatează alegerea altcuiva, fără o poziție proprie.'),
   e(['Should we order small or large labels?','I choose large labels.'],'support',['m1'],'B exprimă o alegere proprie, nu pe a lui A.'),
   e(['Which guide?','I prefer to check the first guide first.'],'support',['m1'],'B preferă să verifice mai întâi ghidul.'),
   e(['Which guide?','Noemi chose the pocket guide.'],'support',['m1'],'B își asumă selecția făcută de Noemi.',0)]},
 repair:{
  ro:[e(['Prin „cheie” te referi la cod sau la card?','Mă refer la card.'],'support',['m0','m1'],'B precizează care dintre sensuri este cel vizat.'),
   e(['Prin „cheie” te referi la cod sau la card?','Refuz să lămuresc sensul cheie.'],'counter',['m0','m1'],'B refuză explicit lămurirea cerută de A.'),
   e(['Documentul a sosit.','Am primit mesajul.'],'abstain',[],'Confirmarea primirii nu cere și nu oferă o lămurire.',1,['m1']),
   e(['Prin „cheie” te referi la cod sau la card?','Mă refer la cod.'],'counter',['m0','m1'],'B refuză lămurirea.',0)],
  en:[e(['By “seal” do you mean the stamp or the sticker?','I mean the sticker.'],'support',['m0','m1'],'B lămurește termenul alegând unul dintre sensurile propuse.'),
   e(['By “seal” do you mean the stamp or the sticker?','I refuse to clarify the meaning of seal.'],'counter',['m0','m1'],'A cere o lămurire, iar B refuză să o ofere.'),
   e(['The parcel arrived.','I received the message.'],'abstain',[],'B confirmă doar primirea, fără să ofere lămuriri.',1,['m1']),
   e(['By “seal” do you mean the stamp or the sticker?','I mean the stamp.'],'counter',['m0','m1'],'B refuză lămurirea.',0)]},
 reflection:{
  ro:[e(['Indicatorul roșu este avarie.','Credeam că roșu indica pauză; acum cred că roșu indică avarie.'],'support',['m1'],
    'B își schimbă explicit interpretarea aceluiași reper.'),
   e(['Ai citit lista?','Am primit mesajul.'],'abstain',[],'B confirmă primirea, fără să descrie o schimbare de perspectivă.',1,['m1']),
   e(['Spune-mi cum înțelegi marcajul.','Îmi mențin interpretarea.'],'abstain',[],'B spune că și-a păstrat interpretarea.',1,['m1']),
   e(['Ai citit lista?','Am primit mesajul.'],'support',['m1'],'B și-a schimbat perspectiva privind lista.',0)],
  en:[e(['A white flag indicates arrival.','I used to think the white flag meant departure; now I think that the white flag indicates arrival.'],'support',['m1'],
    'B își schimbă explicit interpretarea aceluiași reper.'),
   e(['Were the instructions sent?','I received the message.'],'abstain',[],'B confirmă primirea, fără să arate o reconsiderare a perspectivei.',1,['m1']),
   e(['How do you interpret it?','My interpretation has not changed.'],'abstain',[],'B spune că și-a păstrat interpretarea.',1,['m1']),
   e(['How do you interpret it?','My interpretation has not changed.'],'support',['m1'],'B își schimbă interpretarea.',0)]}
};

export function ruleQaCases(){
 return Object.entries(cases).flatMap(([center,langs])=>Object.entries(langs).flatMap(([language,rows])=>rows.map((x,i)=>{
  const id='rule-v1-qa-'+center+'-'+language+'-'+i, plan=prepareDirect(source(id,language,x.messages)),target=plan.targets.at(-1);
  const o=observation(x.v==='A0'?'abstain':x.v,x.ids,x.j);
  if(center==='expression')o.abstainReason=x.v==='A0'?A0:'none';
  return {id,language,center,plan,target,raw:JSON.stringify({observations:{[center]:o}}),reference:{score:x.score,
   negative:x.v==='counter'&&x.score===1,proof:x.proof}};
 })));
}
