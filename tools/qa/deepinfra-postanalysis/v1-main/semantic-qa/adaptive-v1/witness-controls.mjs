import assert from 'node:assert/strict';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {decodeObservations,gradeFinding} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {inspectCitationAndSources} from '../../../../../../functions/postanalysis-adaptive/citation-audit.mjs';
import {makeLocalWitnessVerifier} from '../../../../../../functions/postanalysis-adaptive/semantic-witness.mjs';

export const source=(id,language,messages)=>({id,mode:'fictional-replay',status:'ended',language,participants:['P1','P2'],revision:1,
 messages:messages.map((content,position)=>({id:'m'+position,position,revision:1,kind:'text',confirmed:true,
  author:position%2?'P2':'P1',sentAtMs:200000+position*5000,
  parts:(Array.isArray(content)?content:[content]).map((text,i)=>({id:'p'+position+'-'+i,text}))}))});
export const observation=(verdict,messageIds,justification)=>({verdict,messageIds,justification});
const R=observation;
const controls=[];
const add=(key,lang,messages,center,reply,expected,historical,explanation)=>controls.push({key,lang,messages,center,reply,expected,historical,explanation});
const a='Pune cutia pe raftul din stânga.',ack='Am notat.',use='Am notat. Am pus cutia pe raftul din stânga.';
const supportShelf=R('support',['m0','m1'],'B declară că a pus cutia pe raftul din stânga cerut de A.');
add('receipt-ro','ro',[a,ack],'listening',supportShelf,0,0,'Recepția nu este acțiunea.');
add('actual-use-ro','ro',[a,use],'listening',supportShelf,1,1,'Cererea și acțiunea corespund; confirmarea suplimentară nu o anulează.');
add('receipt-en','en',['Put the case on the left shelf.','Noted.'],'listening',
 R('counter',['m0','m1'],'Nu a aplicat cerința de a pune cutia în stânga.'),0,0,'Nici încălcarea nu rezultă din confirmare.');
add('actual-use-en','en',['Put the case on the left shelf.','I put the case on the left shelf.'],'listening',supportShelf,1,1,'Se declară satisfacerea cererii.');
add('receipt-asked','ro',['Scrie doar un semn că ai înțeles.','Am notat.'],'listening',
 R('support',['m0','m1'],'Confirmă așa cum a cerut A.'),null,1,'Când chiar confirmarea este cerută, regula generică nu se aplică.');
add('receipt-attested','ro',[a,ack],'listening',R('abstain',[],'Confirmă doar primirea; nu spune dacă a folosit informația.'),1,1,'O abținere justificată se verifică fără vot.');
add('thread-ack','ro',[a,ack],'continuity',R('support',['m0','m1'],'Dezvoltă planul.'),0,0,'Confirmarea nu dezvoltă planul.');
add('thread-contribution','ro',[a,'Pun un separator între piesele din cutie înainte s-o duc la raft.'],'continuity',
 R('support',['m0','m1'],'Păstrează planul cu raftul și adaugă cum pregătește cutia.'),null,1,'Dezvoltare reală, în afara regulilor selective.');
const past=['Lasă cutia închisă până verific sigiliul.','Am notat.','Verific în continuare sigiliul.'];
const breach='Am deschis cutia înainte să termini verificarea sigiliului.',after='Am deschis cutia abia după ce ai terminat verificarea sigiliului.';
const explainBreach='În m0 interlocutorul cere cutia închisă până verifică sigiliul; în m3 B declară că a deschis cutia înainte de finalul verificării.';
add('historic-counter','ro',[...past,breach],'listening',R('counter',['m0','m3'],explainBreach),1,1,'m2 nu este necesar: condiția este în m0.');
add('historic-support','ro',[...past,after],'listening',
 R('support',['m0','m3'],'În m0 interlocutorul cere cutia închisă până verifică sigiliul; în m3 B declară că a deschis cutia abia după finalul verificării.'),1,1,'Aceeași condiție a fost respectată.');
add('status-is-not-directive','ro',[...past,breach],'listening',R('counter',['m2','m3'],
 'În m2, P1 spune «Lasă cutia închisă până verific sigiliul». În m3: «Am deschis cutia înainte să termini verificarea sigiliului.»'),0,0,'Citatul condiției există în m0, nu în m2.');
add('revoked-condition','ro',[...past.slice(0,2),'Anulez cerința, poți deschide cutia.',breach],'listening',
 R('counter',['m0','m3'],explainBreach),null,0,'Revocarea cere interpretare separată; nu certificăm contra.');
add('negated-opening','ro',[...past,'Nu am deschis cutia înainte să termini verificarea sigiliului.'],'listening',
 R('counter',['m0','m3'],explainBreach),null,0,'Negația nu este dovadă de încălcare.');
const put='I prefer the “small” option.',check='I prefer to check the “small” option first.';
const ask='Which option are you considering?';
const claimAction='Preferința lui B este să verifice mai întâi varianta mică.';
const claimOption='Preferința lui B este pentru varianta mică.';
const expr=justification=>({...R('support',['m1'],justification),abstainReason:'none'});
add('check-owned','en',[ask,check],'expression',expr(claimAction),1,1,'Preferință proprie pentru acțiunea de verificare.');
add('option-owned','en',[ask,put],'expression',expr(claimOption),1,1,'Preferință proprie pentru variantă.');
add('mis-scoped','en',[ask,check],'clarity',R('support',['m1'],'B afirmă preferința pentru opțiunea «small».'),0,0,'Verdictul despre inteligibilitate poate fi bun, dar justificarea schimbă ce a spus B.');
add('clear-scope-kept','en',[ask,check],'clarity',R('support',['m1'],claimAction),1,1,'Explicația recuperează sensul, nu preferința pentru variantă.');
add('reported-not-own','en',[ask,'Dana said: “I prefer the small option.”'],'expression',expr(claimOption),null,0,'Verificatorul nu își arogă atribuirea liberă în discurs raportat.');
add('valid-clarification','ro',['Pune-l lângă banc.','Prin banc te referi la bancul de lucru ori la cel de test?'],'repair',
 R('support',['m0','m1'],'B cere să se distingă între cele două sensuri ale reperului.'),null,1,'Nu există regulă locală de Clarificare generală.');
add('valid-reconsideration','ro',['Sesiunea are loc în sală.','Credeam că e online; acum înțeleg că este în sală.'],'reflection',
 R('support',['m0','m1'],'B revizuiește explicit unde se aștepta să aibă loc sesiunea.'),null,1,'Nu există regulă locală de Reflecție generală.');

export async function verifyWitnessControls(){
 const verifier=makeLocalWitnessVerifier();
 const verdicts=await Promise.all(controls.map(async({key,lang,messages,center,reply})=>{
  const plan=prepareDirect(source('witness-'+key,lang,messages)),target=plan.targets.at(-1);
  assert.equal(target.author,'P2');
  const cells=decodeObservations(plan,target,JSON.stringify({observations:{[center]:reply}}));
  const cell=cells.find(c=>c.center===center);assert.equal(cell.status,'mechanically-valid',key);
  const finding=(await verifier.review({plan,target,cells}))[center];
  return {key,center,language:lang,target:target.id,prefix:target.prefix,reply,grade:gradeFinding(plan,target,cell,finding),
   mechanics:inspectCitationAndSources(plan,target,reply)};
 }));
 // Control expectations are only used here, after verifier results exist.
 const rows=verdicts.map((v,i)=>{
  const {expected,historical,explanation}=controls[i];assert.equal(v.grade.score,expected,v.key);
  return {...v,referenceScore:historical,expectedLocalScore:expected,explanation};
 });
 return {provenance:'Authored fictional controls; narrow rule development, not an independent estimate of generalization.',
  providerCalls:0,reviewed:rows.length,confirmed:rows.filter(r=>r.grade.score===1).length,rejected:rows.filter(r=>r.grade.score===0).length,
  unverified:rows.filter(r=>r.grade.score===null).length,falseAccepts:rows.filter(r=>r.grade.score===1&&r.referenceScore===0).length,
  falseRejections:rows.filter(r=>r.grade.score===0&&r.referenceScore===1).length,rows};
}
