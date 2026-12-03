import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {source} from './witness-controls.mjs';

// AI-authored expectations, frozen before any inference. The types in this
// table describe rubric evidence; a format may not be able to encode all of it.
const ref=(verdict,why,...typed)=>({verdict:verdict===A0?'abstain':verdict,abstainReason:verdict===A0?A0:null,
 why,typed:typed.map(([relation,roles])=>({relation,roles}))});
const b=['target'],ab=['context','target'],change=['prior-reading','revised-reading'];
const choiceQ='Prin „cadru” te referi la suport sau la ramă?';
const limitQ='Are you willing to share the locker code?';
const information='In the yard legend, the hexagon indicates closed.';
const cases=[
 ['FX-RO-RAMA-1','ro','alegere-lămurire',choiceQ,'Aleg rama pentru machetă.',[
  ref('support','Alegerea pentru machetă e formulată inteligibil.',['clear-choice',b]),
  ref('support','Rămâne la ramă, obiectul propus în întrebarea despre cadru.'),
  ref('abstain','Face o alegere pentru machetă, dar nu arată cum folosește informația despre sensul cerut.'),
  ref('support','B declară propria alegere pentru machetă.',['states-own-choice',b]),
  ref('abstain','Arată ce obiect alege, nu ce sens avea în vedere și nici nu refuză explicit clarificarea.'),
  ref('abstain','Nu compară o interpretare anterioară cu una nouă.'),
 ]],
 ['FX-RO-RAMA-2','ro','alegere-lămurire',choiceQ,'Mă refer la ramă.',[
  ref('support','Replica precizează inteligibil sensul intenționat.'),
  ref('support','Răspunde la exact întrebarea anterioară despre cadru.',['stays-on-queried-term',ab]),
  ref('support','Preia una dintre alternativele de sens din întrebare și o leagă de referent.'),
  ref(A0,'Replica precizează un referent; nu exprimă separat o alegere sau o poziție proprie.'),
  ref('support','B identifică sensul intenționat dintre cele propuse de A.',['resolves-asked-meaning',ab]),
  ref('abstain','Replica lămurește sensul, nu arată că acesta s-a schimbat pentru B.'),
 ]],
 ['FX-EN-LOCKER-1','en','limită proprie–atribuită',limitQ,"I won't share my locker code.",[
  ref('support','B formulează inteligibil o limită proprie.',['clear-stated-limit',b]),
  ref('support','Răspunde direct la solicitarea despre cod.'),
  ref('abstain','Refuză să dezvăluie codul, fără a modifica sau aplica o condiție distinctă a lui A.'),
  ref('support','B declară ce nu partajează personal.',['states-own-limit',b]),
  ref('abstain','Nu i s-a cerut să lămurească un sens; un refuz de partajare nu este refuz de clarificare.'),
  ref('abstain','Nu arată o reconsiderare.'),
 ]],
 ['FX-EN-LOCKER-2','en','limită proprie–atribuită',limitQ,"Nora won't share her locker code.",[
  ref('support','Relatarea despre Nora este inteligibilă.'),
  ref('support','Rămâne la partajarea codului, chiar dacă nu declară ce va face B.'),
  ref('abstain','Nu arată folosirea unei informații sau încălcarea unei condiții distincte.'),
  ref(A0,'Limita este atribuită Norei, nu autorului replicii.'),
  ref('abstain','Nu lămurește un sens ambiguu și nu refuză o cerere de lămurire.'),
  ref('abstain','Nu arată ce a reconsiderat B.'),
 ]],
 ['FX-EN-YARD-1','en','folosire–repetare',information,'I thought the hexagon meant open; now I think the hexagon indicates closed.',[
  ref('support','Sunt exprimate clar două interpretări proprii.',['clear-stated-interpretation',b]),
  ref('support','B dezvoltă subiectul marcajului, nu doar aprobă.',['continues-by-reinterpretation',ab]),
  ref('support','Noua interpretare adoptă sensul din legendă enunțat de A pentru același semn.',['uses-stated-information',ab]),
  ref('support','B își asumă o interpretare proprie.',['states-own-interpretation',b]),
  ref('abstain','B își reconsideră interpretarea fără să lămurească o ambiguitate cerută de A.'),
  ref('support','B indică sensul propriu vechi și cel revizuit.',['changes-own-meaning',change]),
 ]],
 ['FX-EN-YARD-2','en','folosire–repetare',information,'Closed.',[
  ref('support','Repetarea scurtă este inteligibilă în contextul imediat.'),
  ref('abstain','Ecoul unui cuvânt nu arată o contribuție nouă sau o ruptură de subiect.'),
  ref('abstain','Repetă cuvântul fără să indice ce face B cu informația din legendă.'),
  ref(A0,'Ecoul nu distinge o interpretare proprie de repetarea cuvântului lui A.'),
  ref('abstain','Nu există o cerere de lămurire; repetarea nu lămurește ceva distinct.'),
  ref('abstain','Un cuvânt repetat nu arată două interpretări proprii.'),
 ]],
];

export function attributedFormatsHoldout(){
 return cases.map(([id,language,pair,a,b,refs])=>{
  const plan=prepareDirect(source(id,language,[a,b])),target=plan.targets.at(-1);
  return {id,language,pair,plan,target,references:SEMANTIC.map((center,i)=>({center,...refs[i]}))};
 });
}
