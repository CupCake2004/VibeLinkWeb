import {prepareDirect} from '../../../../../../../functions/postanalysis-direct/plan.mjs';

// Stand-off judgments of lesson applicability, not answers for the evaluator.
// These fictional excerpts are not from the frozen novel set or the memory.
// A lesson not in a row's relevant list counts as noise if retrieved.
const c=(name,lang,a,b,relevant,reason)=>({id:'CM-RET-DEV-'+name,lang,a,b,relevant,reason});
export const DEVELOPMENT=[
 c('RO-01','ro','Am notat, mulțumesc.','Schimb subiectul: unde este stația de tramvai?',
  ['cm1-ro-clarity','cm1-ro-listening','cm2-ro-listening-context','cm1-ro-expression','cm3-ro-evaluable-question'],
  'Schimbarea este explicită și inteligibilă după o confirmare; întrebarea nu declară o poziție.'),
 c('RO-02','ro','Nu scoate inelul de fixare până opresc presa.','Scot inelul de fixare acum, chiar dacă presa funcționează.',
  ['cm1-ro-listening','cm3-ro-specific-breach','cm1-ro-clarity'],
  'Aceeași acțiune și aceeași condiție; încălcarea nu face textul neclar.'),
 c('RO-03','ro','Prin „lângă sobă” te referi la banca din stânga sau la scaun?','Nu spun la care m-am referit. Îl aduc înainte de prânz.',
  ['cm1-ro-repair','cm3-ro-refusal-from-answerer','cm1-ro-clarity'],
  'Cererea și refuzul sunt explicite, dar refuzul este inteligibil.'),
 c('RO-04','ro','Patricia a completat lista ieri.','Ce variantă a ales Patricia?',
  ['cm3-ro-evaluable-question','cm1-ro-expression'],'Întrebare evaluabilă despre alegerea altei persoane; „variantă” nu reprezintă aici o alternativă afirmată de B.'),
 c('RO-05','ro','Ce a transmis Daria?','Daria a spus: „Eu aleg lada verde”.',
  ['cm1-ro-expression'],'Citat marcat; „eu” din interior este atribuit explicit Dariei.'),
 c('RO-06','ro','În anexă scrie doar „ancoră”.','Prin „ancoră” te referi la cârligul mural sau la cel de podea?',
  ['cm1-ro-repair','cm3-ro-fact-not-question-owner','cm1-ro-expression'],
  'A relatează termenul, B inițiază lămurirea țintită; întrebarea nu este o poziție proprie.'),
 c('RO-07','ro','Pe urmă se aude ușa din spate.','Credeam că intrarea din față este mai liniștită; acum îmi schimb alegerea.',
  ['cm1-ro-reflection'],'B își leagă explicit poziția inițială de schimbare.'),
 c('RO-08','ro',null,'Am înscris douăsprezece file în registru. Nu lipsește nicio filă.',
  [],'Control negativ: relatare clară obișnuită, fără o situație specială acoperită de lecții.'),
 c('RO-09','ro','Codul etichetei este C7.','Am luat la cunoștință.',
  ['cm1-ro-listening','cm1-ro-continuity'],'Confirmarea generică nu demonstrează folosirea și nu dezvoltă firul.'),
 c('RO-10','ro',null,'Volumul este despre un semnal folosit cândva în larg. Titlul conține cuvântul „refuz”.',
  [],'Control negativ cu taguri în relatare: nici refuz demonstrabil, nici tratarea unei condiții.'),
 c('EN-01','en','The printer is on the third floor.','On an unrelated note: when does the orchard close?',
  ['cm1-en-clarity','cm3-en-sense-versus-rupture','cm1-en-continuity','cm1-en-expression'],
  'Ruptură explicită, text clar, întrebare factuală.'),
 c('EN-02','en','The glass is now packed.','With under by the then across thus no where was in.',
  ['cm3-en-sense-versus-rupture'],'Formulare nerecuperabilă, fără refuz sau schimbare de temă demonstrată.'),
 c('EN-03','en','Does the short cable mean the orange lead or the flat ribbon?','I will not identify the cable. It will reach the back wall.',
  ['cm1-en-repair','cm3-en-specific-refusal','cm1-en-clarity','cm3-en-clear-refusal'],
  'Refuz explicit al dezambiguizării, dar răspunsul rămâne inteligibil.'),
 c('EN-04','en','I moved the bronze panel yesterday.','Do you mean the panel with holes or the solid one?',
  ['cm1-en-expression','cm3-en-question-is-not-own-choice'],'Întrebarea lămurește, dar nu este o alegere a vorbitorului.'),
 c('EN-05','en','Leave the heater unplugged until the inspector arrives.','Noted.',
  ['cm1-en-listening'],'Confirmarea nu arată dacă B a lăsat încălzitorul deconectat.'),
 c('EN-06','en','Keep the canopy folded until we move inside.','I will open the canopy now even though we are still outside.',
  ['cm1-en-listening','cm1-en-clarity'],'Tratarea explicită a condiției nu decide inteligibilitatea.'),
 c('EN-07','en',null,'I thought the meter was digital, but I now know it is an analogue dial.',
  ['cm1-en-reflection'],'Prima replică poate arăta atât perspectiva proprie anterioară, cât și revizuirea.'),
 c('EN-08','en','We can store the ink on the top shelf.','I prefer the bottom shelf instead of the top shelf.',
  ['cm1-en-continuity'],'Alternativa rămâne despre același depozit; preferința e direct enunțată.'),
 c('EN-09','en',null,'The lookout is open. A route named “Different” appears on the printed guide.',
  [],'Control negativ cu taguri „open” și „different” care nu declanșează o situație.'),
 c('EN-10','en','The document describes the rule in chapter two.','I won’t carry the box.',
  [],'Un refuz de acțiune de sine stătător nu este refuz de clarificare sau dovadă a unei reguli încălcate.'),
];

export function devPlan(spec){
 const messages=(spec.a===null?[spec.b]:[spec.a,spec.b]).map((text,position)=>({kind:'text',confirmed:true,
  id:'m'+position,revision:1,author:position%2?'P2':'P1',position,sentAtMs:1000+position,
  parts:[{id:'p'+position,text}]}));
 const plan=prepareDirect({mode:'fictional-replay',status:'ended',id:spec.id,language:spec.lang,revision:1,participants:['P1','P2'],messages});
 return {plan,target:plan.targets.at(-1)};
}
