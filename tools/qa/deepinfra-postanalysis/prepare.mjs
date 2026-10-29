// Offline only: selects existing fiction and locks the sole authorized candidate.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {PROMPT,SCHEMA,VERSION,CENTERS} from './contract.mjs';
export const RUN=resolve('output/private-evaluation/2026-10-28-deepinfra-postanalysis-1');
const previous='output/private-evaluation/2026-10-28-api-capability-gpt61sol-1/';
const hash=x=>createHash('sha256').update(x).digest('hex');
const refs=JSON.parse(await readFile(previous+'local-reference.json','utf8'));
const inputs=JSON.parse(await readFile(previous+'model-inputs.json','utf8'));
const selected=[];
for(const dimension of CENTERS)for(const language of ['ro','en'])for(const label of dimension==='expression'?['support','abstain']:['support','counter','abstain']){
 const r=refs.filter(r=>r.dimension===dimension&&r.language===language&&r.label===label)
  .sort((a,b)=>(a.cohort==='main'?0:1)-(b.cohort==='main'?0:1)||a.id.localeCompare(b.id))[0];
 assert(r);selected.push(r);
}
assert.equal(selected.length,34);assert.equal(new Set(selected.map(r=>r.id)).size,34);
const fixtures=selected.map(r=>{const p=structuredClone(inputs.find(x=>x.id===r.id).payload);
 p.version=VERSION;p.targets=p.targets.map(t=>({...t,author:p.messages.find(m=>m.id===t.id).author}));
 return{id:r.id,qaOnly:true,sourceKind:'existing-AI-fictional-fragment',payload:p};});
for(const f of fixtures){assert(!/"(?:label|rationale|gold|scoredCenter)":/.test(JSON.stringify(f)));
 assert(Buffer.byteLength(JSON.stringify({prompt:PROMPT,schema:SCHEMA,payload:f.payload}))+4096<=32768);}
const plan={version:VERSION,qaOnly:true,model:'meta-llama/Llama-3.3-70B-Instruct-Turbo',provider:'DeepInfra',
 approvedBudgetUSD:1,approvedFor:'existing fictional QA only; owner confirmation 2026-10-28',
 reservationUSDPerAttempt:.01,maximumPlannedAttempts:34,maximumReservedUSD:.34,
 configuration:{temperature:0,top_p:1,max_tokens:4096,n:1,stream:false,timeoutMs:120000,serviceTier:'standard-default'},
 retries:0,automaticAlternativeModels:false,trainingCalls:0,deploy:false,realConversationProcessing:false,
 scope:{ro:17,en:17,sourceMessagesPerFragment:2,history:0,referenceBackedCells:34,requestedJudgments:204,
  unscoredOtherCenterJudgments:170,families:new Set(selected.map(r=>r.conversationGroupId)).size,
  note:'Fictional development fragments, not natural conversation prevalence, independent gold or long-session validation. One request per supplied fragment, not per center.'},
 semanticReview:{evidenceAdequacy:'pending-local-review',explanationCorrectness:'pending-local-review',
  mechanicalQuotesAreNotSemanticValidation:true,automaticRelabeling:false,productAccepted:false},
 references:selected.map(r=>({id:r.id,center:r.dimension,language:r.language,label:r.label,cohort:r.cohort,
  family:r.conversationGroupId,policy:r.policy,provenance:r.provenance})),
 sources:[{path:previous+'local-reference.json',sha256:hash(await readFile(previous+'local-reference.json'))},
  {path:previous+'model-inputs.json',sha256:hash(await readFile(previous+'model-inputs.json'))}],
 privacy:{noPrivateText:true,noBrowserKey:true,noFirebaseTranscript:true,noModelDownload:true,
  shutdown:'Ctrl+C aborts local fetch; provider processing/charges may continue. No retries.',
  realLifecycle:'NOT integrated: no change to app consent, closure, local erasure or encrypted summaries.'}};
await mkdir(RUN,{recursive:true});const files={'plan.json':plan,'fixtures.json':fixtures,'local-reference.json':selected,
 'schema.json':SCHEMA,'prompt.txt':PROMPT};const artifacts=[];
for(const [name,v]of Object.entries(files)){const text=typeof v==='string'?v:JSON.stringify(v,null,2)+'\n';
 await writeFile(resolve(RUN,name),text,{flag:'wx'});artifacts.push({path:name,sha256:hash(text)});}
const code=['functions/conversation.postanalysis.deepinfra.js','tools/qa/deepinfra-postanalysis/contract.mjs',
 'tools/qa/deepinfra-postanalysis/prepare.mjs','tools/qa/deepinfra-postanalysis/run.mjs',
 'tools/qa/qwen3-4b-reflections/contract.mjs','tools/qa/report-semantic-acceptance.mjs','tools/qa/evaluate-contextual-output.mjs'];
const sources=[];for(const path of code)sources.push({path,sha256:hash(await readFile(path))});
await writeFile(resolve(RUN,'lock.json'),JSON.stringify({version:VERSION,artifacts,code:sources,paidCallsAtPreparation:0},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({prepared:RUN,planned:34,paidCalls:0,maxReservedUSD:.34,approvedCapUSD:1}));
