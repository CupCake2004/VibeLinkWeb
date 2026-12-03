import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {RUBRICS} from '../../../functions/conversation.postanalysis.contract.mjs';
import {entries,FAMILIES,CENTERS} from './four-center-fixtures.mjs';
import {assemble as baseline,RUN as CR,CLARIFICATION_NOTE,REFLECTION_NOTE} from './probe-cr-development.mjs';
import {SCHEMA,validateAnalysis,assessMinimal} from './probe-minimal-analysis.mjs';
import {sha,LIMITS} from './prepare-paired-details.mjs';
import {assemble,buildBody,verifyFrozen,verifyApproval,RUN,OUTPUT_MAX,TOTAL_MS,TASK,SELECTED_RUBRICS,BASELINE_SHA} from './probe-four-centers.mjs';
const prior=await baseline(),c=await assemble(),m=c.manifest,corpus=entries();

test('32 targets are 16 AI fictional scenes in 14 conservative families, without a human-validation claim',()=>{
 assert.equal(FAMILIES.length,16);assert.equal(corpus.length,32);assert.equal(new Set(corpus.map(e=>e.id)).size,32);assert.equal(c.refs.length,128);
 for(const f of FAMILIES){const g=corpus.filter(e=>e.sceneId===f.id);assert.deepEqual(g.map(e=>e.language),['ro','en']);assert(g.every(e=>e.partition==='development'&&e.provenance.fictional&&!e.provenance.privateConversation&&!e.provenance.independentHumanValidation));assert.equal(g[1].provenance.adaptedFrom,g[0].id);}
 assert.equal(new Set(corpus.map(e=>e.family)).size,14);assert.equal(m.scope.scenarioFamilies,14);
 for(const group of ['FCD-G06','FCD-G08'])assert.equal(corpus.filter(e=>e.family===group).length,4);
 assert.equal(m.scope.jointSixCenterAnalysis,false);assert.equal(m.scope.wholeConversationAnalysis,false);
});

test('the FOUR literal existing rubrics, including binary expression policy 2, are used without legacy scaffolding',()=>{
 assert.deepEqual(SELECTED_RUBRICS,RUBRICS.slice(0,4));assert.equal(SELECTED_RUBRICS.length,4);
 const old=prior.bodies[0].messages[0].content,suffix='\n'+CLARIFICATION_NOTE+'\n'+REFLECTION_NOTE;
 for(const b of c.bodies){
  assert(b.messages[0].content.startsWith(old.slice(0,-suffix.length)));
  for(const r of SELECTED_RUBRICS)assert(b.messages[0].content.includes(r));
  assert(!b.messages[0].content.includes(CLARIFICATION_NOTE));assert(!b.messages[0].content.includes(REFLECTION_NOTE));
  assert(!/primary_B|first|second|reflection is|160|NEW-RO-02|CRD-08|CRD-07/.test(b.messages[0].content));
  assert(b.messages[1].content.endsWith(TASK));
 }
 assert(SELECTED_RUBRICS[3].includes('support or abstain ONLY'));assert(SELECTED_RUBRICS[3].includes('policy 2'));
});

test('only semantic instructions/new inputs and declared output safety ceiling change; schema and sampling stay identical',()=>{
 const before=prior.bodies[0];assert.equal(OUTPUT_MAX,1536);assert.equal(m.generation.max_tokens,1536);
 for(const b of c.bodies){assert.deepEqual({...b,messages:before.messages,max_tokens:before.max_tokens},before);assert.deepEqual(b.response_format,before.response_format);assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);}
 assert.deepEqual(m.limitsMs.perRequest,LIMITS);assert.equal(TOTAL_MS,32*LIMITS.total+20000);
});

test('each target sees exactly its own causal prefix, explicit author and IDs, never references or another reply',()=>{
 for(const[i,e]of corpus.entries()){
  const body=c.bodies[i],text=body.messages[1].content;assert.deepEqual(body,buildBody(prior.bodies[0],e));
  assert.deepEqual(e.messages.map(msg=>msg.id),e.target.eligible_ids);assert.equal(e.messages.at(-1).author,e.target.author);
  assert(text.includes('Autorul contribuției B: '+e.target.author));assert.equal(body.messages.length,2);
  for(const msg of e.messages)for(const part of msg.parts)assert(text.includes('['+part.id+'] '+part.text));
  for(const other of corpus)if(other.id!==e.id)assert(!text.includes('Țintă: '+other.id+'\n'));
  for(const ref of e.references)assert(!JSON.stringify(body.messages).includes(ref.rationale));
 }
 assert.deepEqual(new Set(corpus.map(e=>e.target.author)),new Set(['P1','P2']));
});

test('wrong target author, dropped history, duplicate IDs and a future appended after B fail before dispatch',()=>{
 const source=corpus.find(e=>e.id==='FCD-08-ro'),template=prior.bodies[0];
 const wrong=structuredClone(source);wrong.target.author=wrong.target.author==='P1'?'P2':'P1';assert.throws(()=>buildBody(template,wrong));
 const dropped=structuredClone(source);dropped.messages.shift();assert.throws(()=>buildBody(template,dropped));
 const duplicate=structuredClone(source);duplicate.target.eligible_ids.push(duplicate.target.eligible_ids[0]);assert.throws(()=>buildBody(template,duplicate));
 const future=structuredClone(source);future.messages.push({id:'future',author:'P2',parts:[{id:'futures0',text:'Nu trebuie să ajungă în prefix.'}]});future.target.eligible_ids.push('future');assert.throws(()=>buildBody(template,future));
});

test('all fixed support/counter references include eligible B evidence; relational positives include relevant context',()=>{
 for(const e of corpus)for(const r of e.references){
  assert(r.provenance.includes('AI-authored'));assert(r.provenance.includes('NOT independent'));assert.equal(r.language,e.language);assert.equal(r.family,e.family);
  if(r.label==='abstain'){assert(r.missingReason);assert.equal(r.evidence.length,0);}
  else{assert(r.evidence.some(p=>e.target.B.includes(p.messageId)));assert.equal(r.missingReason,null);if(['listening','continuity'].includes(r.center))assert(r.evidence.some(p=>e.target.A.includes(p.messageId)));}
  for(const p of r.evidence){const msg=e.messages.find(msg=>msg.id===p.messageId);assert(msg);assert(msg.parts.some(s=>s.id===p.segmentId&&s.text.includes(p.quote)));}
 }
 assert(c.refs.every(r=>r.center!=='expression'||r.label!=='counter'));
});

test('inventory discloses the actual class opportunities and sparse constructed negatives, not quota guarantees',()=>{
 for(const language of ['ro','en']){
  assert.deepEqual(m.classInventory[language],{clarity:{support:14,counter:1,abstain:1},continuity:{support:11,counter:1,abstain:4},listening:{support:7,counter:2,abstain:7},expression:{support:8,counter:0,abstain:8}});
 }
 assert.equal(corpus.filter(e=>e.constructedChallenge).length,4);assert(corpus.filter(e=>e.constructedChallenge).every(e=>['FCD-15','FCD-16'].includes(e.family)));
});

test('attribution, negation and independent centers remain distinct in fixed references',()=>{
 const by=id=>corpus.find(e=>e.id===id),label=(id,center)=>by(id).references.find(r=>r.center===center).label;
 for(const lang of ['ro','en']){
  assert.equal(label('FCD-03-'+lang,'clarity'),'support');assert.equal(label('FCD-03-'+lang,'listening'),'counter');assert.equal(label('FCD-03-'+lang,'expression'),'abstain');
  assert.equal(label('FCD-02-'+lang,'listening'),'support');assert.equal(label('FCD-06-'+lang,'expression'),'abstain');assert.equal(label('FCD-07-'+lang,'expression'),'support');
  assert.equal(label('FCD-11-'+lang,'expression'),'support');assert.equal(label('FCD-13-'+lang,'listening'),'abstain');
  assert.equal(label('FCD-15-'+lang,'continuity'),'counter');assert.equal(label('FCD-15-'+lang,'listening'),'abstain');
  assert.equal(label('FCD-16-'+lang,'clarity'),'counter');assert.equal(label('FCD-16-'+lang,'continuity'),'abstain');
 }
});

test('necessary history resolves ordinal choice; no referent is invented for the bare-demonstrative control',()=>{
 for(const lang of ['ro','en']){
  const resolved=corpus.find(e=>e.id==='FCD-08-'+lang),absent=corpus.find(e=>e.id==='FCD-09-'+lang);
  assert.equal(resolved.requiresHistory,true);assert.equal(resolved.messages.length,4);assert(resolved.references.every(r=>r.label==='support'&&r.evidence.some(p=>p.messageId===resolved.messages[0].id)));
  assert.equal(absent.messages.length,2);assert(absent.references.every(r=>r.label==='abstain'));
 }
});

test('RO/EN adaptations preserve critical exclusions, ordinal, privacy preference and mixed attribution',()=>{
 const by=id=>FAMILIES.find(f=>f.id===id);
 assert(by('FCD-03').ro[0][1].includes('nu șalurile'));assert(by('FCD-03').en[0][1].includes('not the thick shawls'));
 assert(by('FCD-04').ro[0][1].includes('doar după prânz'));assert(by('FCD-04').en[0][1].includes('only after lunch'));
 assert(by('FCD-08').ro.at(-1)[1].includes('Al doilea'));assert(by('FCD-08').en.at(-1)[1].includes('The second'));
 assert(by('FCD-11').ro.at(-1)[1].includes('prefer'));assert(by('FCD-11').en.at(-1)[1].includes('prefer'));
 assert(by('FCD-07').ro.at(-1)[1].includes('dar eu'));assert(by('FCD-07').en.at(-1)[1].includes("but I'd"));
});

test('prior CR results and disputed case are preserved, not relabeled or automatically rescored',async()=>{
 const inv=JSON.parse(c.files['baseline-inventory.json']),issues=JSON.parse(c.files['baseline-open-issues.json']);assert.equal(inv.historicalScoresUnchanged,true);assert.equal(inv.manifestSha256,BASELINE_SHA);
 for(const f of inv.files)assert.equal(sha(await readFile(join(CR,f.path))),f.sha256);
 assert.equal(issues.missedReconsideration.target,'CRD-07-ro');assert.equal(issues.missedReconsideration.reference.label,'support');assert.equal(issues.missedReconsideration.priorReview.agreesWithFixedReference,false);
 assert.equal(issues.disputedCase.target,'CRD-08-ro');assert.equal(issues.disputedCase.reference.label,'abstain');assert.equal(issues.disputedCase.priorReview.interpretationStatus,'internally-conflicting');assert(issues.disputedCase.state.includes('contestable'));
});

test('bounded overlap compares named old artifacts without treating a generic acknowledgment as an entire reused scene',()=>{
 const overlap=JSON.parse(c.files['overlap-check.json']);assert.equal(overlap.sourceFiles.length,10);assert.equal(overlap.fixturesSha256,sha(Buffer.from(JSON.stringify(corpus))));
 assert.equal(overlap.exactMatches.length,0);assert.equal(overlap.nearMatches.length,0);assert.equal(overlap.withinBatchNearMatches.length,0);assert.equal(overlap.maxima.length,64);assert(overlap.scannedDistinctTextStrings>30000);assert(overlap.limits.includes('not proof of semantic independence'));
});

test('future per-center judgments are blank and report omissions, false observations, abstentions, quotes and contradictions separately',()=>{
 const blank=JSON.parse(c.files['review-blank.json']);assert.equal(blank.targets.length,32);
 for(const r of blank.targets)for(const center of CENTERS){assert(Object.values(r[center]).every(v=>v===null));assert(Object.hasOwn(r[center],'abstentionHasRealLack'));assert(Object.hasOwn(r[center],'referenceDispute'));}
 const p=JSON.parse(c.files['protocol.json']);assert(p.next.includes('joint six-center'));assert(p.limitations.includes('constructed'));assert(p.semantic.includes('128 planned judgments'));
});

test('minimal validator keeps long text, rejects blank/extra fields and never manufactures a behavior verdict',()=>{
 const long='Explicație fără limită de 160 de caractere. '.repeat(10);assert.equal(validateAnalysis(JSON.stringify({analysis:long})).analysis,long);
 for(const value of [{},{analysis:''},{analysis:'   '},{analysis:'x',clarity:'support'}])assert.equal(validateAnalysis(JSON.stringify(value)).status,'invalid');
 const raw=JSON.stringify({model:m.model,choices:[{finish_reason:'stop',message:{content:'{"analysis":"Afirmații care încă necesită relectură semantică."}'}}],usage:{prompt_tokens:500,completion_tokens:100}});
 const r=assessMinimal({raw,httpStatus:200,error:null},m.requests[0],m.model,'offline-test-key');assert.equal(r.usableAnalysis,true);assert.equal(r.semanticReview,'pending-not-automatically-scored');assert(!('prediction'in r));
});

test('incomplete, invalid-JSON and transport failures retain costs without becoming correct abstention',()=>{
 const envelope=(content,finish)=>JSON.stringify({model:m.model,choices:[{finish_reason:finish,message:{content}}],usage:{prompt_tokens:200,completion_tokens:30,estimated_cost:0.00004}});
 const incomplete=assessMinimal({raw:envelope('{"analysis":"partial"}','length'),httpStatus:200,error:null},m.requests[0],m.model,'offline-test-key');assert.equal(incomplete.jsonValidation.status,'valid');assert.equal(incomplete.usableAnalysis,false);assert.equal(incomplete.providerEstimatedCostUSD,0.00004);
 const invalid=assessMinimal({raw:envelope('not JSON','stop'),httpStatus:200,error:null},m.requests[0],m.model,'offline-test-key');assert.equal(invalid.completeReply,true);assert.equal(invalid.usableAnalysis,false);assert.equal(invalid.reply,'not JSON');assert.equal(invalid.providerEstimatedCostUSD,0.00004);
 const absent=assessMinimal({raw:null,httpStatus:null,error:'headers-timeout'},m.requests[0],m.model,'offline-test-key');assert.equal(absent.usableAnalysis,false);assert.equal(absent.conservativeCostMicroUSD,null);
});

test('actual body bytes, manifest cap and exact SHA approval cover only this batch, retaining earlier reservations',()=>{
 const b=m.budgetMicroUSD;assert.equal(b.priorReserved,1135605);assert.equal(b.currentAvailable,0);assert.equal(b.retainAllPreviousReservations,true);
 for(const q of m.requests){assert.equal(q.body.bytes,c.files[q.body.path].length);assert.equal(q.body.sha256,sha(c.files[q.body.path]));assert.equal(q.inputGuard,q.body.bytes+4096);assert.equal(q.outputMaximum,1536);assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*10+q.outputMaximum*32)*125/10000));}
 assert.equal(b.requestedReservation,m.requests.reduce((s,q)=>s+q.reservationMicroUSD,0));assert.equal(b.requestedCumulativeCap,b.priorReserved+b.requestedReservation);
 const hash='a'.repeat(64),args=['--paid-qa','--manifest-sha256='+hash,'--cap-micro-usd='+b.requestedCumulativeCap];verifyApproval(args,m,hash);assert.throws(()=>verifyApproval(args,m,'b'.repeat(64)));assert.throws(()=>verifyApproval(args.slice(0,2),m,hash));
});

test('preparation does not authorize a paid dispatch; frozen status verifies offline or rejects an already consumed batch',async()=>{
 const present=await access(join(RUN,'manifest.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
 if(!present){assert.equal(m.paidCalls,0);return;}
 const attempted=await access(join(RUN,'attempt.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
 if(attempted)await assert.rejects(verifyFrozen(),/batch-already-attempted-no-retry/);else{const f=await verifyFrozen();assert.deepEqual(f.manifest,m);}
});
