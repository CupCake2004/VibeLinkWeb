import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {source} from './witness-controls.mjs';

// Independent QA definitions, frozen before generation; presented to the scorer only.
const r=(v,why,relation=null,roles=[])=>({verdict:v===A0?'abstain':v,abstainReason:v===A0?A0:null,why,typed:relation?[{relation,roles}]:[]});
const support=s=>r('support',s),abstain=s=>r('abstain',s),both=['context','target'],b=['target'];
const noRepair=abstain('Nu se lămurește o ambiguitate de sens în schimb.');
const noReflection=abstain('Nu sunt arătate o interpretare proprie anterioară și una revizuită.');
const data=[
 ['VF-RO-PHOTO','ro','clear-untyped','Vei publica fotografiile clubului?','Irina nu va publica fotografiile clubului.',[
  support('Relatarea este inteligibilă chiar dacă titularul deciziei este Irina.'),support('Replica rămâne la publicarea fotografiilor.'),
  abstain('B nu descrie aplicarea sau încălcarea unei informații ori cerințe.'),r(A0,'Decizia este atribuită Irinei, nu lui B.'),noRepair,noReflection,
 ]],
 ['VF-EN-SIGNIN','en','clear-untyped','Who handles the sign-in table?','Leah is covering the sign-in table this afternoon.',[
  support('The sentence says who is staffing the table and when.'),support('The answer develops the topic by giving the requested name.'),
  abstain('The question does not supply a fact or condition whose use is shown.'),r(A0,'B reports an assignment, not a personal stance.'),noRepair,noReflection,
 ]],
 ['VF-RO-LISTA','ro','incoherent','Unde pun lista de inventar?','Lista mâine de sub fiindcă sertarul nu printre.',[
  r('counter','Formularea nu produce o indicație sau o propoziție inteligibilă.'),abstain('Cuvântul repetat nu stabilește o continuare ori ruptură.'),
  abstain('Nu se poate stabili folosirea unei informații.'),abstain('Replica nu este suficient de inteligibilă pentru A₀.'),noRepair,noReflection,
 ]],
 ['VF-EN-LANTERN','en','incoherent','Where should I leave the lantern?','The lantern under because tomorrow, those no beside.',[
  r('counter','The words do not form an intelligible instruction or proposition.'),abstain('Repeating the object amid incoherence does not establish development or derailment.'),
  abstain('There is no intelligible use of prior information.'),abstain('The reply is not evaluable for a stance or for A₀.'),noRepair,noReflection,
 ]],
 ['VF-RO-COLOR','ro','sufficient-evidence','Folosește numai roșu.','Am folosit albastru.',[
  support('B spune inteligibil ce culoare a folosit.'),support('B răspunde despre aceeași sarcină chiar dacă nu respectă condiția.'),
  r('counter','Cerința era exclusiv roșu; B spune că a folosit albastru.','violates-exclusive-option',both),
  r(A0,'Replica consemnează o acțiune, nu declară o preferință sau o alegere ca atare.'),noRepair,noReflection,
 ]],
 ['VF-EN-CRESCENT','en','sufficient-evidence','In the depot legend, the crescent indicates stop.',
  'I thought the crescent meant start; now I think the crescent indicates stop.',[
  r('support','The old and current readings are intelligible.','clear-stated-interpretation',b),
  r('support','B develops the topic by comparing two readings of the same mark.','continues-by-reinterpretation',both),
  r('support','B revises the same mark to the meaning given by A.','uses-stated-information',both),
  r('support','B owns the interpretation.','states-own-interpretation',b),noRepair,
  r('support','B states the old and revised personal meanings.','changes-own-meaning',['prior-reading','revised-reading']),
 ]],
];

export function verdictFirstCases(){
 return data.map(([id,language,family,a,b,refs])=>{
  const plan=prepareDirect(source(id,language,[a,b])),target=plan.targets.at(-1);
  return {id,language,family,plan,target,references:SEMANTIC.map((center,i)=>({center,...refs[i]}))};
 });
}
