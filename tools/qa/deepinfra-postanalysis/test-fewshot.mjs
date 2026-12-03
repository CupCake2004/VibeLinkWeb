import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {request,dispatch,inventory,compare,paid,RUN,ROOT} from './compare-fewshot.mjs';
import {buildConversation,schemaFor,validateV3,digest,PROMPT,MODEL,CENTERS} from './contract-v3.mjs';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const source={schemaVersion:1,id:'UNIT',language:'ro',owner:'P1',messages:[
 {id:'m0',author:'P1',text:'Alegem stejar sau frasin pentru cadru?',sentAtMs:1000},
 {id:'m1',author:'P2',text:'Frasin. Mi se pare mai luminos.',sentAtMs:2000}]};
const built=buildConversation(source),payload={messages:built.messages,targets:built.targets,language:'ro'};
const output=()=>({targets:built.targets.map(t=>({id:t.id,centers:Object.fromEntries(CENTERS.map(c=>[c,{decision:'abstain_no_opportunity',reflection:'Nu apare comportamentul.',evidence:[],missing:'Lipsește comportamentul specific.'}]))}))});
const job=(arm='control',prompt=PROMPT)=>{const j={id:'UNIT-'+arm,arm,conversationId:'UNIT',payload,schema:schemaFor(payload),timeoutMs:200,inputUpper:32768,outputMaximum:16384};j.requestDigest=digest(JSON.stringify(request(j,prompt)));return j;};

test('only system demonstration block differs; all other request values equal',async()=>{
 const few=await readFile('output/private-evaluation/2026-10-30-deepinfra-postanalysis-3/fewshot-proposal-1/prompt-candidate.txt','utf8');assert(few.startsWith(PROMPT));
 const a=request(job(),PROMPT),b=request(job('fewshot',few),few);b.messages[0].content=PROMPT;assert.deepEqual(a,b);
 assert.equal(a.max_tokens,16384);assert.equal(a.model,MODEL);assert.equal(a.temperature,0);assert.equal(a.stream,false);
});
test('corpus, source references and preprediction review are complete and uniquely grouped',async()=>{
 const c=await json(ROOT+'corpus-fewshot.json'),r=await json(ROOT+'references-fewshot.json'),v=await json(ROOT+'review-fewshot.json');
 assert.equal(c.conversations.length,12);assert.equal(new Set(c.conversations.map(x=>x.family)).size,12);
 assert.equal(c.conversations.filter(x=>x.language==='ro').length,6);assert.equal(c.conversations.filter(x=>x.cohort==='main').length,8);
 assert.equal(new Set(v.changes.map(x=>x.slice(0,3).join(':'))).size,v.changes.length);
 for(const x of c.conversations){assert.equal(x.rows.length,12);assert.equal(r.rows[x.id].length,12);
  for(const [i,row]of r.rows[x.id].entries()){assert(/^[SCNUGI]{6}$/.test(row[0]));assert.equal(row[1].length,6);
   const expression=v.changes.find(e=>e[0]===x.id&&e[1]===i&&e[2]==='expression')?.[3]??row[0][3];assert.notEqual(expression,'C');}
 }
 assert(v.provenance.includes('not an independent agent'));
});
test('transport preserves raw text, counts cost, never retries or leaks key',async()=>{
 let calls=0;const response=JSON.stringify({model:MODEL,usage:{prompt_tokens:900,completion_tokens:600},choices:[{finish_reason:'stop',message:{content:JSON.stringify(output())}}]});
 const fetchImpl=async(url,options)=>{calls++;assert.equal(url,'https://api.deepinfra.com/v1/openai/chat/completions');assert.equal(options.redirect,'error');return new Response(response);};
 const r=await dispatch(job(),PROMPT,'unit-fake-key',{fetchImpl});assert.equal(calls,1);assert.equal(r.rawEnvelope,response);assert.equal(r.costUSD,.000282);
 assert(!JSON.stringify(r).includes('unit-fake-key'));assert.equal(r.status,'complete');assert.equal(r.timing.firstContentMs,null);
 await assert.rejects(dispatch(job(),PROMPT,null,{fetchImpl}),/setup-blocker/);assert.equal(calls,1);
 await assert.rejects(dispatch(job(),PROMPT,'unit',{fetchImpl:async()=>{calls++;return new Response('do-not-save-http-error-body',{status:402});}}),/provider-http-402/);assert.equal(calls,2);
});
test('model, usage, request digest, incomplete and oversized envelopes have distinct safe outcomes',async()=>{
 const fake=e=>async()=>new Response(JSON.stringify(e));
 await assert.rejects(dispatch(job(),PROMPT,'unit',{fetchImpl:fake({model:'wrong'})}),/provider-model-mismatch/);
 await assert.rejects(dispatch(job(),PROMPT,'unit',{fetchImpl:fake({model:MODEL})}),/provider-usage-unavailable/);
 await assert.rejects(dispatch(job(),PROMPT+'edited','unit',{fetchImpl:fake({})}),/request-integrity/);
 const r=await dispatch(job(),PROMPT,'unit',{fetchImpl:fake({model:MODEL,usage:{prompt_tokens:1,completion_tokens:1},choices:[{finish_reason:'length',message:{content:'{'}}]})});assert.equal(r.status,'incomplete');
 await assert.rejects(dispatch(job(),PROMPT,'unit',{fetchImpl:async()=>new Response('x'.repeat(2097153))}),/provider-response-too-large/);
});
test('incomplete/invalid never become correct abstentions; paired outcomes keep missing arm visible',()=>{
 const refs=built.targets.flatMap(t=>CENTERS.map(dimension=>({conversationId:'UNIT',targetId:t.id,dimension,language:'ro',cohort:'main',label:'abstain',reason:'no_opportunity',opportunity:'absent'})));
 const f={conversations:[{id:'UNIT',source,built,language:'ro',cohort:'main',timestampProvenance:'synthetic'}],references:refs,jobs:[job(),job('fewshot')]};
 const v=validateV3(JSON.stringify(output()),payload,built);v.cells.forEach(c=>{c.complete=true;});
 const r=compare(f,[{id:'UNIT-control',arm:'control',conversationId:'UNIT',validation:v,provider:{status:'complete',costUSD:.001}}],[],{});
 assert.equal(r.arms.control.metricsAll['expression:ro'].justifiedAbstentions,2);
 assert.equal(r.arms.fewshot.metricsAll['expression:ro'].invalidOrUnavailable,2);
 assert.equal(r.paired.filter(p=>p.regression).length,12);assert.equal(r.productAcceptance,false);
 const inv=inventory(refs);assert(inv['expression:ro'].missingClasses.includes('support'));
});
test('missing credential stops before acquiring a lock, reserving budget or dispatching',async()=>{
 await assert.rejects(paid({jobs:[]},null),/setup-blocker-key-missing/);
});
