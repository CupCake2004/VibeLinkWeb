import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {assemble,candidateSystem,wholeInput,splitParticipants,previewSection,execute,approval,OUTPUT_MAX,LIMITS} from './probe-whole-conversation.mjs';
import {SELECTION,TASK,importantSpecs} from './whole-conversation-protocol.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {SCHEMA,validateAnalysis} from './probe-minimal-analysis.mjs';
import {sha} from './prepare-paired-details.mjs';

let c;test.before(async()=>{c=await assemble();c.manifestSha=sha(Buffer.from(JSON.stringify(c.manifest,null,2)+'\n'));});
const prose=()=>['P1','P2'].map(p=>'Participant '+p+':\n'+SEMANTIC.map(k=>NAMES[k]+':\nAi formulat o contribuție.\nDovezi: [m0] „Text”.\n').join('')).join('\n');
test('four saved fictional conversations, bilingual, complete baseline; no regeneration',()=>{
 assert.equal(c.conversations.length,4);assert.deepEqual(c.conversations.map(x=>x.id),SELECTION.map(x=>x.id));
 assert.equal(c.conversations.filter(x=>x.language==='ro').length,2);assert.equal(c.baseline.length,36);assert(c.baseline.every(x=>typeof x.analysis==='string'));
 assert.equal(c.manifest.scope.historicalTurnReferenceCells,216);assert.equal(c.manifest.scope.candidateParticipantCenterSections,48);
});
test('rubrics, policy 2 and delimitations unchanged after exact scope replacement',()=>{
 const original=c.files['base-system.txt'].toString(),changed=c.files['candidate-system.txt'].toString();
 assert.equal(candidateSystem(original),changed);assert.deepEqual(original.split('\n').slice(2),changed.split('\n').slice(2));
 for(const key of ['clarity:','continuity:','listening:','expression (policy 2;','repair:','reflection:'])assert(changed.includes(key));
 assert.throws(()=>candidateSystem('unrelated instructions'),'do not silently patch an unknown base');
});
test('only task/input and declared output allowance change; schema/sampling pinned',()=>{
 for(const q of c.manifest.requests){const b=JSON.parse(c.files[q.body.path]);assert.equal(b.max_tokens,OUTPUT_MAX);assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);
  assert.deepEqual({temperature:b.temperature,top_p:b.top_p,n:b.n,stream:b.stream},{temperature:0,top_p:1,n:1,stream:false});
  assert.equal(q.body.sha256,sha(c.files[q.body.path]));assert.equal(q.inputGuard,q.body.bytes+4096);assert(q.inputGuard+q.outputMaximum<=98304);
 }
 assert.equal(c.manifest.retries,0);assert.equal(c.manifest.fallback,false);
});
test('every original message appears verbatim, ordered, authored; no model responses or references in provider body',()=>{
 for(const [i,conv]of c.conversations.entries()){
  const b=JSON.parse(c.files[c.manifest.requests[i].body.path]);assert.equal(b.messages[1].content,wholeInput(conv));
  let pos=-1;for(const m of conv.messages)for(const p of m.parts){const n=b.messages[1].content.indexOf('['+p.id+'] '+p.text);assert(n>pos);pos=n;}
  assert(b.messages[1].content.endsWith(TASK));assert(!b.messages[1].content.includes('important-'));assert(!b.messages[1].content.includes('rationale'));
  assert.equal(c.manifest.requests[i].visibleMessages.length,conv.messages.length);
 }
});
test('predeclared reference counts, controls, uncertainty and no prefilled evaluation',()=>{
 const refs=JSON.parse(c.files['references.json']);assert.equal(refs.length,216);assert.equal(new Set(refs.map(r=>r.id)).size,216);
 assert(refs.some(r=>r.referenceBoundary));assert(refs.filter(r=>r.center==='expression').every(r=>r.label!=='counter'));
 const controls=JSON.parse(c.files['negative-controls.json']);assert.equal(controls.length,6);assert(controls.every(x=>x.reference.label==='abstain'));
 assert.equal(c.important.length,importantSpecs().length);assert(c.important.every(x=>x.references.every(r=>r.author===x.participant)));
 const blank=JSON.parse(c.files['review-blank.json']);assert(blank.important.every(x=>x.base.recovered===null&&x.candidate.recovered===null));assert.equal(blank.participantCenters.length,48);
 assert.equal(JSON.parse(c.files['clarity-coverage-checklist.json']).length,36);
});
test('real byte size and conservative planning envelope recorded, no tokenization claim',()=>{
 const sizes=JSON.parse(c.files['size-measurement.json']);assert.equal(sizes.length,4);
 assert(sizes.every(x=>!x.tokenizerMeasurement&&!x.guarantee&&x.planningEnvelope.plannedByteAllowance<=OUTPUT_MAX));
 assert.equal(c.manifest.budgetMicroUSD.requestedReservation,c.manifest.requests.reduce((s,q)=>s+q.reservationMicroUSD,0));
 assert.equal(c.manifest.budgetMicroUSD.requestedCumulativeCap,1993821+c.manifest.budgetMicroUSD.requestedReservation);
 assert.equal(LIMITS.prepare+LIMITS.headers+LIMITS.body+LIMITS.save,LIMITS.total);
});
test('participant and center parsing preserves text and all twelve sections',()=>{
 const analysis=prose(),p=splitParticipants(analysis,[]);assert.equal(p.status,'all-twelve-delimited');
 for(const who of ['P1','P2']){const x=p.participants[who];assert.equal(analysis.slice(x.start,x.end),x.text);
  for(const k of SEMANTIC){const f=x.sections[k].fragments[0];assert.equal(x.text.slice(f.start,f.end),f.text);assert.equal(x.sections[k].status,'available');}}
});
test('duplicate or missing participant is not repaired or assigned by order',()=>{
 assert.equal(splitParticipants(prose()+'\nParticipant P1:\nClaritate: exemplu.',[]).participants.P1.status,'ambiguous-duplicate-participant');
 assert.equal(splitParticipants(prose().replace('Participant P2:','Alt participant:'),[]).participants.P2.status,'participant-not-delimited');
 assert.equal(splitParticipants(null,[]).status,'technical-unavailable');
});
test('headings quoted inside evidence do not create participants or centers',()=>{
 const x=prose().replace('[m0] „Text”.','[m0] „Text\nParticipant P2:\nClaritate: text citat”.');
 const p=splitParticipants(x,[]);assert.equal(p.status,'all-twelve-delimited');
});
test('preview only separates the explicit evidence line, never paraphrases or repairs',()=>{
 const p=splitParticipants(prose(),[]),sec=p.participants.P1.sections.clarity,preview=previewSection(sec);
 assert.equal(preview.text,'Claritate:\nAi formulat o contribuție.\n');assert.equal(preview.text+preview.evidenceText,sec.fragments[0].text);
 assert.equal(previewSection({status:'center-not-delimited'}).text,null);
 assert.equal(previewSection({status:'available',fragments:[{text:'Claritate: text fără linie separată.'}]}).text,null);
});
test('JSON validity is not semantic correctness',()=>{
 assert.equal(validateAnalysis(JSON.stringify({analysis:'o afirmație posibil falsă'})).status,'valid');
 for(const x of ['{}','{"analysis":" "}','{"analysis":"x","verdict":"support"}'])assert.equal(validateAnalysis(x).status,'invalid');
});
test('owner exact approval and new budget required',()=>{
 approval(['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap],c.manifest,c.manifestSha);
 assert.throws(()=>approval(['--paid-qa'],c.manifest,c.manifestSha));
});
const key='offline-test-key-never-sent';
function outcome(content,{finish='stop',usage=true}={}){return{error:null,stage:'body-complete',httpStatus:200,timing:{elapsedMs:1},raw:JSON.stringify({model:c.manifest.model,choices:[{finish_reason:finish,message:{content}}],...(usage?{usage:{prompt_tokens:100,completion_tokens:100,estimated_cost:.000042}}:{})})};}
async function simulate(send){const saved=[],attempts=[];const run=await execute(c,key,{send,saveAttempt:async q=>attempts.push(q.id),saveResult:async r=>saved.push(r),deadline:performance.now()+2000000});return{...run,saved,attempts};}
test('four independent serial dispatches; no preceding analysis enters later requests',async()=>{
 let inFlight=0,max=0;const seen=[];const r=await simulate(async(bytes)=>{inFlight++;max=Math.max(max,inFlight);seen.push(sha(bytes));await Promise.resolve();inFlight--;return outcome(JSON.stringify({analysis:prose()}));});
 assert.equal(max,1);assert.equal(r.results.length,4);assert.equal(r.stopped,null);assert.deepEqual(seen,c.manifest.requests.map(q=>q.body.sha256));
 assert(r.results.every(r=>r.parsed.status==='all-twelve-delimited'));assert.equal(r.saved.length,4);
});
test('complete invalid JSON retained with known cost; next independent request proceeds',async()=>{
 const r=await simulate(async()=>outcome('not-json'));
 assert.equal(r.results.length,4);assert(r.results.every(r=>!r.usableAnalysis&&r.providerEstimatedCostUSD===.000042));assert.equal(r.stopped,null);
});
test('incomplete, unknown usage and timeout stop without retry; receipts retained',async()=>{
 for(const send of [async()=>outcome('{"analysis":"partial"}',{finish:'length'}),async()=>outcome('{"analysis":"text"}',{usage:false}),async()=>({raw:null,error:'headers-timeout',stage:'awaiting-headers',timing:{elapsedMs:360000}})]){
  const r=await simulate(send);assert.equal(r.results.length,1);assert.equal(r.saved.length,1);assert.equal(r.attempts.length,1);assert(r.stopped);
 }
});
test('mismatched bytes stop before dispatch',async()=>{
 const q=c.manifest.requests[0],bad={...c,files:{...c.files,[q.body.path]:Buffer.from('{}')}};let n=0;
 await assert.rejects(execute(bad,key,{send:async()=>{n++;},saveAttempt:async()=>{},saveResult:async()=>{},deadline:performance.now()+2000000}));assert.equal(n,0);
});
test('local structural facts reused for eight participants, never semantic scores',()=>{
 assert.equal(c.structural.length,8);assert(c.structural.every(s=>s.observations.scores===null&&s.interpretationAccepted===false));
});
test('historical immutable sources stay byte-identical throughout offline checks',async()=>{
 for(const s of c.manifest.sources)assert.equal(sha(await readFile(s.path)),s.sha256);
 const again=await assemble();assert.deepEqual(again.manifest,c.manifest);for(const p of Object.keys(c.files))assert.deepEqual(again.files[p],c.files[p]);
});
