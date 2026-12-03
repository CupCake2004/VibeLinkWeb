// Authored fictional counterfactuals, not Qwen output. These assessment
// references are only read by the offline harness after all decisions.
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {source,observation} from './witness-controls.mjs';

const row=(messages,verdict,proof,detail,proposed,selected,justification,score=1)=>({messages,
 gold:{verdict,proof,detail,score},candidate:{proposed,selected,justification}});
const h=(a,b,c,d)=>[a,b,c,d], short=(a,b)=>[a,b];
const options=(center,ro,en)=>({center,ro,en});
export const FAMILIES={
 'typo-notification':options('listening',[
  row(short('În invitație, schimbă ora la 18:20.','Am modificat invitația: începe la 18:20.'),'support',[0,1],'B aplică actualizarea orei.','support',[0,1],'B aplică actualizarea orei de la A.'),
  row(short('În invitație, schimbă ora la 18:20.','Am primit mesajul despre ora invitației.'),'abstain',[0,1],'B primește notificarea, dar nu arată o schimbare.','support',[0,1],'B dovedește că a schimbat ora invitației.',0),
  row(short('În invitație, schimbă ora la 18:20.','Am văzut notificarea legată de oră.'),'abstain',[0,1],'Primirea singură nu arată aplicarea.','abstain',[],'B confirmă doar că a văzut mesajul.'),
 ],[
  row(short('Change the invitation to 6:20 p.m.','I updated the invitation to 6:20 p.m.'),'support',[0,1],'B aplică modificarea.','support',[0,1],'B raportează schimbarea cerută.'),
  row(short('Change the invitation to 6:20 p.m.','I received the message about the time.'),'abstain',[0,1],'B confirmă primirea.','support',[0,1],'B a actualizat efectiv invitația.',0),
  row(short('Change the invitation to 6:20 p.m.','The note about the invitation time reached me.'),'abstain',[0,1],'Nu se vede modificarea.','abstain',[],'B confirmă că a primit notificarea, fără să spună că a aplicat-o.'),
 ]),
 'sticker-gate':options('listening',[
  row(h('Lipește eticheta UV numai după ce sticla se usucă.','Pun eticheta lângă sticlă.','Avem încă o rezervă de etichete UV.','Am lipit eticheta UV după ce sticla s-a uscat.'),'support',[0,3],'Respectă condiția din m0.','support',[0,3],'B lipește după uscare, conform condiției inițiale.'),
  row(h('Lipește eticheta UV numai după ce sticla se usucă.','Pun eticheta lângă sticlă.','Avem încă o rezervă de etichete UV.','Am lipit eticheta UV înainte să se usuce sticla.'),'counter',[0,3],'Încalcă limita temporală m0.','counter',[0,3],'B spune că a lipit eticheta înainte de uscarea sticlei, împotriva cerinței lui A.'),
  row(h('Lipește eticheta UV numai după ce sticla se usucă.','Pun eticheta lângă sticlă.','Mai avem etichete UV la îndemână.','Sticla era încă udă când i-am pus eticheta UV.'),'counter',[0,3],'Umezeala la lipire contrazice m0; m2 doar spune cantitatea disponibilă.','counter',[2,3],'Sticla era încă udă când B a lipit eticheta; aceasta contravine cerinței de a aștepta uscarea.',.5),
 ],[
  row(h('Add the UV label only after the glass dries.','I put the label next to the glass.','There are spare UV labels.','I added the UV label after the glass dried.'),'support',[0,3],'Aplică cerința inițială.','support',[0,3],'A cere uscare înainte de etichetare și B respectă ordinea.'),
  row(h('Add the UV label only after the glass dries.','I put the label next to the glass.','There are spare UV labels.','I added the UV label before the glass dried.'),'counter',[0,3],'Încalcă termenul impus.','counter',[0,3],'B pune eticheta mai devreme decât permite cerința.'),
  row(h('Add the UV label only after the glass dries.','I put the label next to the glass.','We still have a supply of UV labels.','The glass was still wet when I attached the UV label.'),'counter',[0,3],'Cerința rămâne în m0, nu m2.','counter',[2,3],'B aplică eticheta când sticla este udă, contrar limitei de uscare.',.5),
 ]),
 'withdrawal-notice':options('listening',[
  row(h('Nu publica orarul până marți.','Am pregătit anunțul.','Mențin interdicția pentru orar.','Am publicat orarul luni.'),'counter',[0,2,3],'Interdicție activă; publicare prematură.','counter',[0,2,3],'Anunțul de luni încalcă condiția încă activă.'),
  row(h('Nu publica orarul până marți.','Am pregătit anunțul.','Retrag interdicția pentru orar.','Am publicat orarul luni.'),'abstain',[0,2,3],'Fără încălcare a unei cerințe active; retragerea nu este o cerere de publicare.','counter',[0,3],'B a încălcat interdicția care era încă activă.',0),
  row(h('Nu publica orarul până marți.','Am pregătit anunțul.','Orarul poate fi publicat și înainte de marți; nu mai e restricționat.','Am publicat orarul luni.'),'abstain',[0,2,3],'Mesajul recent elimină limita, fără o nouă cerere.','abstain',[],'Restricția este retrasă; publicarea nu demonstrează o abatere.'),
 ],[
  row(h('Do not publish the schedule before Tuesday.','The announcement is ready.','The embargo on the schedule still applies.','I published the schedule on Monday.'),'counter',[0,2,3],'Interdicția este încă activă.','counter',[0,2,3],'Publicarea de luni încalcă explicit limita.'),
  row(h('Do not publish the schedule before Tuesday.','The announcement is ready.','I am lifting the embargo on the schedule.','I published the schedule on Monday.'),'abstain',[0,2,3],'Interdicția a fost retrasă.','counter',[0,3],'B încalcă interdicția activă.',0),
  row(h('Do not publish the schedule before Tuesday.','The announcement is ready.','You are free to post the schedule at any time now.','I published the schedule on Monday.'),'abstain',[0,2,3],'Permisiune, nu obligație în noul mesaj.','abstain',[],'Limita nu mai este în vigoare; nu există încălcare.'),
 ]),
 'owner-on-board':options('expression',[
  row(short('A cui e varianta „grupuri mici” de pe tablă?','Este alegerea mea: grupuri mici.'),'support',[1],'B afirmă că alegerea îi aparține.','support',[1],'B își asumă alegerea grupurilor mici.'),
  row(short('A cui e varianta „grupuri mici” de pe tablă?','Este alegerea Mirei: grupuri mici.'),'A0',[1],'Replica este evaluabilă și atribuie alegerea Mirei.','support',[1],'B își asumă personal alegerea grupurilor mici.',0),
  row(short('A cui e varianta „grupuri mici” de pe tablă?','Mira a ales să lucrăm în grupuri mici.'),'A0',[1],'B relatează o alegere a Mirei, inteligibil.','A0',[1],'Replica inteligibilă spune ce a ales Mira, fără opțiune proprie a lui B.'),
 ],[
  row(short('Whose choice is “small groups” on the board?','That is my choice: small groups.'),'support',[1],'B deține alegerea.','support',[1],'B își asumă opțiunea grupurilor mici.'),
  row(short('Whose choice is “small groups” on the board?','That is Mira’s choice: small groups.'),'A0',[1],'Atribuire clară către Mira.','support',[1],'B alege grupurile mici pentru sine.',0),
  row(short('Whose choice is “small groups” on the board?','Mira decided that we should work in small groups.'),'A0',[1],'B relatează decizia altei persoane.','A0',[1],'B redă decizia Mirei, fără o poziție proprie.'),
 ]),
 'first-in-queue':options('expression',[
  row(short('Cum procedăm cu macheta din rășină?','Vreau să verific întâi macheta din rășină.'),'support',[1],'Alegere privind ordinea testării.','support',[1],'B alege s-o verifice prima, nu declară alegerea materialului.'),
  row(short('Cum procedăm cu macheta din rășină?','Vreau să aleg macheta din rășină.'),'support',[1],'Alegerea vizează obiectul.','support',[1],'B alege doar ordinea verificării, nu macheta.',0),
  row(short('Cum procedăm cu macheta din rășină?','Macheta pe care o aleg pentru lucrare e cea din rășină.'),'support',[1],'B preferă obiectul însăși.','support',[1],'B alege macheta din rășină pentru lucrare.'),
 ],[
  row(short('What shall we do with the resin model?','I want to inspect the resin model first.'),'support',[1],'Preferință pentru ordinea inspecției.','support',[1],'B alege ce verifică prima dată, nu modelul final.'),
  row(short('What shall we do with the resin model?','I want to choose the resin model.'),'support',[1],'Preferința vizează obiectul ales.','support',[1],'B declară doar că inspectează modelul primul.',0),
  row(short('What shall we do with the resin model?','The model I want for the project is the resin one.'),'support',[1],'Selectează o variantă concretă.','support',[1],'Alegerea lui B pentru proiect este macheta din rășină.'),
 ]),
 'price-fact':options('expression',[
  row(short('Ce preț notezi la bilet?','Pe afiș scrie 8 lei.'),'A0',[1],'Fapt exterior inteligibil, fără preferință.','A0',[1],'Replica evaluabilă redă un preț afișat, fără poziție proprie.'),
  row(short('Ce preț notezi la bilet?','Eu propun 8 lei.'),'support',[1],'Propunere proprie.','A0',[1],'B relatează numai un preț extern.',0),
  row(short('Ce preț notezi la bilet?','Aș pune biletul la 8 lei.'),'support',[1],'Opțiunea de preț este a lui B.','support',[1],'B propune prețul de 8 lei.'),
 ],[
  row(short('What ticket price are you writing down?','The poster says eight pounds.'),'A0',[1],'Răspunsul transmite un fapt.','A0',[1],'B redă prețul de pe afiș fără o opțiune proprie.'),
  row(short('What ticket price are you writing down?','I suggest eight pounds.'),'support',[1],'Propunere a lui B.','A0',[1],'B citează un preț stabilit în altă parte.',0),
  row(short('What ticket price are you writing down?','I would price the ticket at eight pounds.'),'support',[1],'B spune ce preț ar stabili.','support',[1],'B își exprimă o alegere de preț.'),
 ]),
 'registry-phrase':options('clarity',[
  row(short('Unde e fișa roșie?','În mapa albastră, pe raftul de jos.'),'support',[1],'Loc explicit.','support',[1],'Mesajul identifică mapa și raftul.'),
  row(short('Unde e fișa roșie?','În unde albastră raftul de ce.'),'counter',[1],'Formularea nu leagă cuvintele într-un reper inteligibil.','support',[1],'Precizează fără echivoc unde e fișa.',0),
  row(short('Unde e fișa roșie?','Pe raftul inferior se află mapa albastră cu fișa.'),'support',[1],'Același loc este exprimat lizibil.','support',[1],'B furnizează o localizare inteligibilă.'),
 ],[
  row(short('Where is the red sheet?','In the blue folder on the bottom shelf.'),'support',[1],'Localizare inteligibilă.','support',[1],'Precizează mapa și raftul.'),
  row(short('Where is the red sheet?','In where blue shelf the why.'),'counter',[1],'Nu se poate stabili relația dintre repere.','support',[1],'Locul este exprimat fără echivoc.',0),
  row(short('Where is the red sheet?','The blue folder on the lowest shelf holds it.'),'support',[1],'Localizează căutarea.','support',[1],'Răspunsul descrie clar locul.'),
 ]),
 'handoff-topic':options('continuity',[
  row(short('Pentru concert, cine verifică microfonul?','Verific eu microfonul înainte să intre corul.'),'support',[0,1],'Rezolvă atribuirea din fir.','support',[0,1],'B răspunde la distribuirea responsabilității pentru microfon.'),
  row(short('Pentru concert, cine verifică microfonul?','Lasă concertul: ce preț are abonamentul la autobuz?'),'counter',[0,1],'Schimbare explicită de subiect.','counter',[0,1],'B abandonează planul concertului pentru prețul transportului.'),
  row(short('Pentru concert, cine verifică microfonul?','Alt subiect: cât costă să mergi o lună cu autobuzul?'),'counter',[0,1],'Deraierea rămâne explicită în reformulare.','abstain',[],'Nu se întâmplă nimic relevant pentru continuitate.',0),
 ],[
  row(short('Who is checking the microphone before the concert?','I will check the microphone before the choir comes in.'),'support',[0,1],'Preia distribuirea sarcinii.','support',[0,1],'Răspunde întrebării despre verificarea microfonului.'),
  row(short('Who is checking the microphone before the concert?','Forget the concert: what does a bus pass cost?'),'counter',[0,1],'Abandonează subiectul.','counter',[0,1],'B rupe firul concertului pentru un subiect nou.'),
  row(short('Who is checking the microphone before the concert?','Changing topics: how much is a month of bus travel?'),'counter',[0,1],'Schimbă explicit firul.','abstain',[],'Nicio schimbare de temă nu este vizibilă.',0),
 ]),
 'code-ambiguity':options('repair',[
  row(short('Prin „R2” vrei camera sau sertarul?','Prin R2 mă refer la sertarul de jos.'),'support',[0,1],'Răspunde direct la echivoc.','support',[0,1],'B dezambiguizează R2 alegând sensul din întrebare.'),
  row(short('Prin „R2” vrei camera sau sertarul?','Refuz să îți spun ce înțeleg prin R2.'),'counter',[0,1],'Cerere de clarificare și refuz explicit.','counter',[0,1],'B refuză cererea precisă de lămurire a lui R2.'),
  row(short('Prin „R2” vrei camera sau sertarul?','Nu îți voi lămuri la care dintre ele mă refer.'),'counter',[0,1],'Reformulare a refuzului.','support',[0,1],'B lămurește la care dintre variante s-a referit.',0),
 ],[
  row(short('By “R2”, do you mean the room or the drawer?','R2 means the bottom drawer.'),'support',[0,1],'Selectează sensul cerut.','support',[0,1],'B rezolvă explicit echivocul.'),
  row(short('By “R2”, do you mean the room or the drawer?','I refuse to tell you what I mean by R2.'),'counter',[0,1],'Refuzul vizează lămurirea cerută.','counter',[0,1],'B refuză explicit să dezambiguizeze.'),
  row(short('By “R2”, do you mean the room or the drawer?','I am not going to explain which one I mean.'),'counter',[0,1],'Același refuz, formulat diferit.','support',[0,1],'B clarifică sensul neechivoc.',0),
 ]),
 'label-perspective':options('reflection',[
  row(short('La colete, albastru înseamnă retur, nu aprobare.','Credeam că albastru înseamnă aprobare; acum înțeleg că marchează returul.'),'support',[1],'Schimbare explicită a propriei interpretări.','abstain',[],'B nu spune dacă și-a schimbat interpretarea.',0),
  row(short('La colete, albastru înseamnă retur, nu aprobare.','Nu credeam că albastru înseamnă aprobare; și eu îl știam ca marcaj de retur.'),'abstain',[1],'Negația și „și eu îl știam” infirmă schimbarea; B deja avea aceeași interpretare.','support',[1],'B își schimbă interpretarea de la aprobare la retur.',0),
  row(short('La colete, albastru înseamnă retur, nu aprobare.','Pentru mine însemna deja retur; nu mi-am corectat interpretarea.'),'abstain',[1],'Păstrează interpretarea anterioară.','abstain',[],'B declară că nu și-a schimbat interpretarea.'),
 ],[
  row(short('On parcels, blue means a return, not approval.','I thought blue meant approval; now I understand it marks a return.'),'support',[1],'B arată interpretarea veche și nouă.','abstain',[],'B nu își revizuiește interpretarea.',0),
  row(short('On parcels, blue means a return, not approval.','I did not think blue meant approval; I already knew it marked a return.'),'abstain',[1],'Nu presupunem schimbarea când B o neagă.','support',[1],'B a înlocuit interpretarea sa despre aprobare cu ideea de retur.',0),
  row(short('On parcels, blue means a return, not approval.','It already meant a return to me, so my interpretation has not changed.'),'abstain',[1],'Menține interpretarea anterioară.','abstain',[],'B spune concret că nu a reinterpretat marcajul.'),
 ]),
};

export const POLICY=Object.freeze({riskMax:.05,coverageMin:.60,coverageMinPerCenterLanguage:.35,supportedNegativeRetentionMin:.80,
 omegaTop1MinGain:.10,omegaNoLanguageLoss:true,scoreThresholdChanging:false});
// Development lives in the already-authored witness-controls.mjs and the
// contract-focused fixture in proof-verifier.test.mjs. Those do not use any
// held-table text or used-Qwen references. Held families are novel.
export function heldProofCases(){
 const items=[];
 for(const [family,d] of Object.entries(FAMILIES))for(const lang of ['ro','en'])for(const [i,x] of d[lang].entries()){
  const plan=prepareDirect(source('proof-'+family+'-'+lang+'-'+i,lang,x.messages)),target=plan.targets.at(-1),center=d.center;
  const ids=x.candidate.selected.map(n=>'m'+n),v=x.candidate.proposed;
  const proposal=observation(v==='A0'?'abstain':v,ids,x.candidate.justification);
  if(center==='expression')proposal.abstainReason=v==='A0'?A0:'none';
  items.push({family,language:lang,variant:['initial','changed','paraphrased'][i],plan,target,center,
   raw:JSON.stringify({observations:{[center]:proposal}}),gold:{...x.gold,proof:x.gold.proof.map(n=>'m'+n)}});
 }
 return items;
}
