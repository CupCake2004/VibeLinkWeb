// Adapter over existing rubrics/schema/mechanical validation, not a new evaluator.
import {SYSTEM,OUTPUT_SCHEMA,TEXTUAL,validateOutput} from '../qwen3-4b-reflections/contract.mjs';
export const CENTERS=TEXTUAL;
export const VERSION='deepinfra-postconversation-six-centers-qa-1';
export const SCHEMA={type:'object',properties:{targets:structuredClone(OUTPUT_SCHEMA.properties.targets)},
  required:['targets'],additionalProperties:false};
export const PROMPT=SYSTEM.slice(0,SYSTEM.indexOf('The two structural centers are FACTUAL ONLY:'))+`
This is one request after the supplied conversation/fragment has ended, not a live chat response. Analyse the entire supplied input once. targets lists the replies eligible for judgment; each gives A, B, author and available_ids. Do not use later messages as evidence for an earlier target. Do not invent absent history. A two-message fragment is only a two-message fragment, not a complete long-session assessment.
Return the JSON schema with targets in the supplied order. Each id must match the target B id exactly; its author is fixed by that message. Each center has label, reason, reflection (a brief explanation for THAT center), evidence and missing. For support/counter: reason observed, missing empty, evidence as exact id/quote pairs including B; relational centers also need A/available earlier context. For abstain: evidence empty, missing a concrete explanation, reason no_opportunity/unresolved_reference/generic_reply/insufficient_evidence as appropriate. Explain in the supplied language.
Do not copy placeholders (MISSING EVIDENCE, TODO, N/A or ellipsis). Do not output numeric quality scores or traits. Reciprocity/rhythm remain existing deterministic calculations outside this model output. The supplied input contains no expected verdicts, private Discovery profile or hidden game answers.
`;
export function checkSemanticOutput(text,payload){
 let parsed;try{parsed=JSON.parse(text);}catch{return{valid:false,errors:['invalid-json'],value:null};}
 if (!parsed||Object.keys(parsed).length!==1||!Array.isArray(parsed.targets))return{valid:false,errors:['root-shape'],value:parsed};
 // Reuse the old semantic checks. The deliberately absent structural branch is
 // outside this adapter's scope, never fabricated as an accepted factual result.
 const checked=validateOutput(JSON.stringify({targets:parsed.targets,structural:{}}),{payload});
 const errors=checked.errors.filter(e=>e!=='structural-shape');
 if(JSON.stringify(parsed.targets.map(t=>t.id))!==JSON.stringify(payload.targets.map(t=>t.id)))errors.push('target-order');
 for(const t of parsed.targets)for(const c of Object.values(t.centers??{})){
  if([c.reflection,c.missing].some(s=>typeof s==='string'&&/^(?:MISSING EVIDENCE|TODO|N\/A|\.{3}|…)$/i.test(s.trim())))errors.push('copied-placeholder');
 }
 return{valid:!errors.length,errors:[...new Set(errors)],value:parsed};
}
