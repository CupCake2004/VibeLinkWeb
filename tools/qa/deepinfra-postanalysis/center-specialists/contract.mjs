// Six independent API configurations, not six installed models or Codex agents.
import assert from 'node:assert/strict';
import {SEMANTIC,NAMES} from '../full-eight-presentation.mjs';
import {SCHEMA,validateAnalysis} from '../probe-minimal-analysis.mjs';
import {parseUniqueJSON} from '../ca-comparison-contract.mjs';
export {SEMANTIC,NAMES,SCHEMA};
export const VERSION='llama-center-specialists-1';
export const MODEL='meta-llama/Llama-3.3-70B-Instruct-Turbo';
export const SETTINGS={temperature:0,top_p:1,max_tokens:2304,n:1,stream:false};
export const CONCURRENCY=3,REQUESTS=252;
const CONTEXT='Evaluează contribuția autorului B, nu personalitatea. Folosește numai prefixul inclus. Judecă cele șase centre independent; o problemă la un centru nu dovedește automat o problemă la altul. Aplică definițiile existente de mai jos; explică rezultatul în limbaj obișnuit, nu prin codurile rubricii.';
const COUPLED='Precizează separat dacă încearcă să lămurească o neînțelegere și dacă își reconsideră propria interpretare.';
const TASK_OPEN='Explică pe rând ce face concret autorul replicii B pentru Claritate, Continuitate, Ascultare, Exprimare, Clarificare și Reflecție, în câte una–două propoziții pentru fiecare centru.';
const TASK_HEADING='Numește centrul în proză, fără coduri de verdict, scoruri sau procente.';
const common=line=>line.startsWith('Analizezi textul unei conversații fictive.')||line==='Delimitări ale criteriilor existente:'||line.startsWith('Centrele pot avea rezultate diferite')||line.startsWith('Explicațiile rămân în română')||line.startsWith('Contribuția inițială poate să nu aibă');
const rubric=(line,c)=>line.startsWith(c+':')||c==='expression'&&line.startsWith('expression (policy 2;');
export function focusSystem(base,center){
 assert(SEMANTIC.includes(center));const lines=base.split('\n');assert.equal(lines.filter(l=>l===CONTEXT).length,1);assert.equal(lines.filter(l=>l===COUPLED).length,1);
 const own=lines.filter(l=>rubric(l,center));assert.equal(own.length,1);assert.equal(lines.filter(l=>l.startsWith(NAMES[center]+':')).length,1);
 const output=[],diff=[];
 for(const [index,line]of lines.entries()){
  let replacement=null;
  if(common(line)||rubric(line,center)||line.startsWith(NAMES[center]+':'))replacement=line;
  else if(line===CONTEXT)replacement=`Evaluează contribuția autorului B, nu personalitatea. Folosește numai prefixul inclus. Evaluează numai centrul ${NAMES[center]}. Aplică definiția existentă de mai jos; explică rezultatul în limbaj obișnuit, nu prin codurile rubricii.`;
  else if(line===COUPLED&&center==='repair')replacement='Precizează dacă încearcă să lămurească o neînțelegere.';
  else if(line===COUPLED&&center==='reflection')replacement='Precizează dacă își reconsideră propria interpretare.';
  else if(line==='')replacement=line;
  if(replacement!==null)output.push(replacement);
  diff.push({sourceLine:index+1,before:line,after:replacement,action:replacement===null?'removed':replacement===line?'unchanged':'specialized-task-only'});
 }
 const system=output.join('\n');assert(system.includes(own[0]));assert.equal(SEMANTIC.filter(c=>lines.some(l=>rubric(l,c)&&system.includes(l))).length,1);
 return {system,diff,rubric:own[0]};
}
export function focusTask(base,center){
 assert(SEMANTIC.includes(center));assert.equal(base.split(TASK_OPEN).length,2);assert.equal(base.split(TASK_HEADING).length,2);
 return base.replace(TASK_OPEN,`Explică ce face concret autorul replicii B pentru ${NAMES[center]}, în una–două propoziții.`).replace(TASK_HEADING,'Fără coduri de verdict, scoruri sau procente.');
}
export function bodyFor(original,baseTask,center){
 assert.equal(original.model,MODEL);assert.deepEqual(Object.fromEntries(Object.keys(SETTINGS).map(k=>[k,original[k]])),SETTINGS);assert.equal(original.messages.length,2);assert.deepEqual(original.messages.map(m=>m.role),['system','user']);assert.deepEqual(original.response_format.json_schema.schema,SCHEMA);
 const body=structuredClone(original),input=original.messages[1].content;assert(input.endsWith(baseTask));assert.equal(input.split(baseTask).length,2);
 body.messages[0].content=focusSystem(original.messages[0].content,center).system;body.messages[1].content=input.slice(0,-baseTask.length)+focusTask(baseTask,center);
 assert.deepEqual({...body,messages:original.messages},original,'only-system-task-may-change');
 return body;
}
export function decode(reply){
 if(reply===null)return {status:'not-measured',errors:[],analysis:null};
 try{parseUniqueJSON(reply);}catch{return {status:'invalid',errors:['invalid-or-duplicate-key-json'],analysis:null};}
 return validateAnalysis(reply);
}
export const PROTOCOL={version:VERSION,architecture:'Six independently instructed calls per whole B/prefix, same Llama, direct DeepInfra. No Jarvis,tools,installed models,inter-agent messages,arbitrator or semantic merger. Deterministic grouping only.',
 scope:'Exactly4 known fictional conversations,42 contributions,252 NEW calls. Reuse all42 historical Llama replies with parser-v3 ratings,252 fixed reference cells,147 behavior facets,36 important,105 abstention controls and7 disputes. All material is inspected development, not new generalization or independent validation.',
 specialization:'Literal own-center rubric and existing relevant delimitation copied from the executed base; common source/context/quote/language/initial-contribution instructions retained. Only task routing/singular wording changes. Other-center rubrics and coupled requests removed; no new definitions,examples,error-specific rules or expected labels.',
 output:'Exact existing minimal analysis-string schema and generation0/1/2304/n1/nonstream. Decode JSON without repair; reject empty/additional/nonstring and duplicate-key JSON locally. Historical42 base replies checked unique, no retrospective score change. Bind participant,conversation,target,center to frozen request metadata, never prose headings or keywords.',
 input:'All original B parts and exact base prefix through B; author,A,B,history and IDs unchanged. Reference/review/score/outcome metadata never enter the wire. No future or previous model output in any request.',
 matching:'Same participant,requested center,whole contribution,polarity and concrete meaning. Same old integral predicate: correct conclusion,concrete own-center explanation,relevant+sufficient evidence,correct actor/source,no future information or contradiction. Alternative sufficient evidence allowed. Duplicate semantic observations count once, not identical wording on genuinely different targets. No vague claim covers extra behaviors. Cross-center remarks remain visible and are not reassigned to another call.',
 evaluation:'Review all atomic clauses,qualifiers,generalities and false absences, preserving exact source slices. AI with references visible, not independent human validation. Distinguish direction,explanation,evidence and exact quotes. Controls are not recovered behaviors; technical gaps never become abstain. Freeze all references and baseline scores; uncertainties preserved separately.',
 advance:{fullyRecoveredStrictlyGreaterThan:132,importantRecoveredExactly:36,unsupportedClaimsAtMost:26,completeResultsExactly:252,allRequired:true,productAccepted:false},
 order:'Target-major, rotate six center allocation order by global target index modulo6: each center occupies each planned position7 times. Fixed before outputs. Pool maximum3, independent send per exact body. Actual network starts/completions may differ under concurrency and are recorded; neither outcomes nor finish order select prompts or feed outputs to them.',
 stopping:'No retries,resume,fallback,backoff or automatic increases. On auth/HTTP/schema/transport/model/unknown usage/budget/integrity/lock/deadline failure or incomplete/empty generation, stop NEW sends. Already in-flight calls finish within fixed limits and are saved/count toward usage. Complete invalid output is retained and remaining requests continue; no semantic-error stopping. Ctrl+C stops new sends, does not pretend upstream billing was cancelled.',
 budget:'Reserve all252 maximum outputs and conservative input guards once at durable batch start. Retain all prior reservations and the entire new reservation on interruption, even if unused. Deposit balance is not authorization. Exact new manifest SHA and cumulative cap must be approved by owner.',
 resources:'Report actual starts/completions,wall span and sum endpoint durations separately at concurrency3; sum costs of all calls per conversation. Historical serving dates and concurrency differ, so no causal latency claim. Existing local Reciprocity/Rhythm calculators unchanged, synthetic QA timestamps only.',
 closure:'This is the last architecture comparison in this stage. If all gates pass choose specialists for subsequent V1 flow implementation; otherwise keep direct base. No automatic prompt,model,lot,rerun or architecture exploration. Selecting a QA configuration is not V1/product acceptance, app integration,deploy or score activation.'};
