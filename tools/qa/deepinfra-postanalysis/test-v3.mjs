import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {CENTERS,PROMPT,MODEL,buildConversation,schemaFor,validateV3,resolveEvidence,presentation,digest} from './contract-v3.mjs';
import {reserveUSD,bodyFor,dispatch,report} from './batch-v3.mjs';
const source={schemaVersion:1,id:'UNIT',language:'ro',owner:'P1',messages:[
 {id:'m0',author:'P1',text:'Ce alegi: roșu sau verde?',sentAtMs:1000},
 {id:'m1',author:'P2',text:'Verde. 🙂 Așa prefer eu.',sentAtMs:2000},
 {id:'m2',author:'P1',text:'Apoi am ales altceva.',sentAtMs:3000}]};
const conv=buildConversation(source),payload={language:'ro',messages:conv.messages,targets:conv.targets};
const output=()=>({targets:payload.targets.map(t=>({id:t.id,centers:Object.fromEntries(CENTERS.map(c=>[c,{decision:'abstain_insufficient_evidence',reflection:'Nu este demonstrat aici.',evidence:[],missing:'Lipsește comportamentul specific.'}]))}))});
test('lossless Unicode segment ranges; messages and authors are preserved',()=>{
 for(const m of source.messages){const seg=conv.segments.filter(s=>s.messageId===m.id);assert.equal(seg.map(s=>s.text).join(''),m.text);
  for(const s of seg)assert.equal(Array.from(m.text).slice(s.start,s.end).join(''),s.text);}
 assert.equal(conv.targets.length,3);assert.deepEqual(conv.targets[0].A,[]);assert.equal(conv.targets[1].author,'P2');
});
test('six rubrics retained, old unconditional clarity requirement absent',()=>{
 assert(PROMPT.includes('expression (policy 2'));assert(PROMPT.includes('clarity: support'));
 assert(!PROMPT.includes('For clarity, continuity, listening and repair also quote'));
 const schema=schemaFor(payload);assert(!schema.properties.targets.items.properties.centers.properties.expression.properties.decision.enum.includes('counter_observed'));
});
test('self-contained clarity can use B; relational claims require A',()=>{
 const raw=output(),c=raw.targets[1].centers.clarity;
 Object.assign(c,{decision:'support_observed',reflection:'Alegere inteligibilă.',evidence:['m1s0'],missing:''});
 let v=validateV3(JSON.stringify(raw),payload,conv);assert(v.valid);
 Object.assign(raw.targets[1].centers.listening,c);v=validateV3(JSON.stringify(raw),payload,conv);
 assert(v.cells.find(c=>c.targetId==='t1'&&c.center==='listening').errors.includes('missing-A'));
 raw.targets[1].centers.listening.evidence=['m0s0','m1s0'];assert(validateV3(JSON.stringify(raw),payload,conv).valid);
});
test('future, foreign and duplicate evidence rejected; source edits cannot reuse locators',()=>{
 assert.throws(()=>resolveEvidence(['m2s0'],conv,conv.targets[1]),/future/);
 assert.throws(()=>resolveEvidence(['unknown'],conv,conv.targets[1]),/unknown/);
 assert.throws(()=>resolveEvidence(['m1s0','m1s0'],conv,conv.targets[1]),/duplicate/);
 const changed=structuredClone(conv);changed.normalized.conversation.messages[1].text='Changed';
 assert.throws(()=>resolveEvidence(['m1s0'],changed,changed.targets[1]),/source-changed/);
 const range=structuredClone(conv);range.segments[0].start=-1;assert.throws(()=>resolveEvidence(['m0s0'],range,range.targets[1]),/invalid-range/);
});
test('binary expression, malformed output, placeholders and role swaps fail without repair',()=>{
 for(const raw of ['null','not JSON','{}','{"targets":[null]}'])assert(!validateV3(raw,payload,conv).valid);
 const r=output();r.targets[0].centers.expression.decision='counter_observed';assert(!validateV3(JSON.stringify(r),payload,conv).valid);
 r.targets[0].centers.expression.decision='support_observed';r.targets[0].centers.expression.reflection='TODO';assert(!validateV3(JSON.stringify(r),payload,conv).valid);
});
test('presentation is participant-specific, preserves uncertainty and does not output scores',()=>{
 const v=validateV3(JSON.stringify(output()),payload,conv),p=presentation(conv,v.cells);
 assert.equal(p.participants.P1.clarity.planned,2);assert.equal(p.participants.P2.clarity.planned,1);
 assert.equal(p.participants.P1.clarity.abstain,2);assert.equal(p.productScoresEnabled,false);
 assert.equal(presentation(conv,[]).participants.P1.clarity.technicalUnavailable,2);
});
test('reservation varies with actual input guard/output cap, not old fixed cents',()=>{
 assert.equal(reserveUSD(12000,4096),.003139);assert.equal(reserveUSD(24000,8192),.006277);
 assert(reserveUSD(10000,8192)>reserveUSD(10000,4096));assert.throws(()=>reserveUSD(-1,4096));
});
const job=()=>{const j={id:'UNIT-whole',conversationId:'UNIT',payload,schema:schemaFor(payload),outputMaximum:8192,inputUpper:30000,timeoutMs:2000};j.requestDigest=digest(JSON.stringify(bodyFor(j)));return j;};
test('transport fixed model/settings; no key leak, no retry, safe HTTP errors',async()=>{
 let calls=0;const j=job(),fetchImpl=async(url,o)=>{calls++;const b=JSON.parse(o.body);assert.equal(b.model,MODEL);assert.equal(b.max_tokens,8192);assert.equal(b.messages[0].content,PROMPT);
  return new Response(JSON.stringify({model:MODEL,choices:[{finish_reason:'stop',message:{content:JSON.stringify(output())}}],usage:{prompt_tokens:100,completion_tokens:100}}));};
 const r=await dispatch(j,'fake-unit-secret',{fetchImpl});assert.equal(calls,1);assert.equal(r.status,'complete');assert(!JSON.stringify(r).includes('fake-unit-secret'));
 await assert.rejects(dispatch(j,'fake',{fetchImpl:async()=>{calls++;return new Response('secret-body',{status:402});}}),/^Error: provider-http-402$/);assert.equal(calls,2);
 await assert.rejects(dispatch(j,null,{fetchImpl}),/setup-blocker/);assert.equal(calls,2);
});
test('incomplete output remains distinct; foreign model and missing usage are fatal',async()=>{
 const fetchImpl=async()=>new Response(JSON.stringify({model:MODEL,choices:[{finish_reason:'length',message:{content:'{'} }],usage:{prompt_tokens:1,completion_tokens:1}}));
 assert.equal((await dispatch(job(),'fake',{fetchImpl})).status,'incomplete');
 for(const envelope of [{model:'wrong'}, {model:MODEL}])await assert.rejects(dispatch(job(),'fake',{fetchImpl:async()=>new Response(JSON.stringify(envelope))}),/provider-/);
});
test('actual fictional data: 12 independent families, 120 turns, annotations never in payload',async()=>{
 const corpus=JSON.parse(await readFile('tools/qa/deepinfra-postanalysis/corpus-v3.json','utf8'));
 assert.equal(corpus.conversations.length,12);assert.equal(new Set(corpus.conversations.map(c=>c.id)).size,12);
 assert.equal(corpus.conversations.filter(c=>c.language==='ro').length,6);
 for(const c of corpus.conversations)for(const r of c.rows){assert(/^[SCNUGI]{6}$/.test(r[1]));assert.notEqual(r[1][3],'C');assert.equal(r[2].length,6);}
 assert(!bodyFor(job()).messages[1].content.includes('rationale'));
});
test('report keeps missing and incomplete outcomes; duplicate rows cannot inflate coverage',()=>{
 const c={id:'UNIT',language:'ro',cohort:'main',source,built:conv,timestampProvenance:'synthetic'};
 const references=conv.targets.flatMap(t=>CENTERS.map(center=>({conversationId:'UNIT',targetId:t.id,dimension:center,language:'ro',cohort:'main',label:'abstain'})));
 const frozen={conversations:[c],jobs:[job()],references},v=validateV3(JSON.stringify(output()),payload,conv);
 v.cells.forEach(c=>c.complete=true);
 let r=report(frozen,[],[],{});assert.equal(r.byConversation[0].mechanicallyValidCells,0);
 const record={id:job().id,conversationId:'UNIT',provider:{status:'complete',costUSD:.001},validation:v};
 r=report(frozen,[record],[{id:record.id,conversationId:'UNIT'}],{});assert.equal(r.byConversation[0].mechanicallyValidCells,18);
 assert.equal(r.metrics['expression:ro:main'].rawLabelMatches,3);
 assert.throws(()=>report(frozen,[record,record],[],{}),/duplicate-assessment/);
});
