import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareDirect} from '../../../../../functions/postanalysis-direct/plan.mjs';
import {PROFILE,SEMANTIC} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {A0} from '../../../../../frontend/analysis/indicators/calculator.mjs';
import {ADAPTER,candidateRequest,decodeObservationReply,SCHEMA} from './adapter.mjs';
import {buildInputs,digest,LIMITS,requestCost} from './plan.mjs';
import {assessWire,executeSerial} from './run.mjs';
import {compare,reviewTemplate,windowImpact} from './review.mjs';

// Separate development examples. The holdout is used below only to verify the frozen manifest contract.
const samples=[['Microfonul de rezervă nu funcționează. Prefer să-l folosim pe cel de pe masă.',
 'Folosesc microfonul de pe masă, cum ai propus.'],['The backup microphone does not work. I prefer the one on the table.',
 'I will use the microphone on the table, as you suggested.']];
function development(id='DEV-HALL-RO',language='ro'){
 return prepareDirect({mode:'fictional-replay',status:'ended',id,revision:1,participants:['P1','P2'],language,
  messages:samples[language==='ro'?0:1].map((text,position)=>({id:'x'+position,position,author:position?'P2':'P1',confirmed:true,kind:'text',
   revision:1,sentAtMs:1000*(position+1),parts:[{id:'s'+position,text}]}))});
}
const missing=()=>({verdict:'abstain',messageIds:[],justification:'Nu există indiciu pentru comportamentul cerut.'});
const wire=(index=1)=>({observations:Object.fromEntries(SEMANTIC.map(center=>[center,{...missing(),...(center==='expression'?{abstainReason:'none'}:{})}]))});
const vote=(verdict='support',messageIds=['x0','x1'])=>({verdict,messageIds,justification:'B preia explicit propunerea de a folosi microfonul de pe masă.'});
const p=development(),target=p.targets[1],decode=(reply,plan=p,i=1)=>decodeObservationReply(plan,plan.targets[i],JSON.stringify(reply));
const cell=(result,center)=>result.cells.find(x=>x.center===center);

test('typed wire keeps the literal rubrics, model, sampling and the same eligible prefix',()=>{
 const base=p.requests[0],q=candidateRequest(base);
 assert.equal(ADAPTER,'qa-llama-v1-observations-1');
 assert.deepEqual(Object.fromEntries(Object.keys(PROFILE.settings).map(k=>[k,q.body[k]])),PROFILE.settings);
 assert.equal(q.body.model,PROFILE.model);assert.equal(q.body.messages[1].content.split('</conversatie>')[0],base.body.messages[1].content.split('</conversatie>')[0]);
 assert(q.body.messages[0].content.endsWith(PROFILE.system.slice(PROFILE.system.indexOf('\nclarity:'))));
 assert(!q.body.messages[1].content.includes(samples[0][1]));
 assert.deepEqual(q.body.response_format.json_schema.schema,SCHEMA);
 const clone=structuredClone(base);clone.body.messages[0].content+='changed';assert.throws(()=>candidateRequest(clone),/base-instructions-changed/);
});

test('the frozen lot and reference counts match; corpora, disputes and expected replies are not injected into requests',()=>{
 const q=buildInputs();assert.equal(q.requests.length,16);assert.equal(q.evaluation.cells.length,96);
 assert.equal(q.evaluation.cells.filter(r=>r.disputed).length,1);
 for(const [i,item] of q.prepared.entries()){
  const text=item.bytes.toString(),wire=JSON.parse(text),{plan,target}=item;
  assert.equal(digest(item.bytes),q.requests[i].sha256);
  assert.equal(wire.max_tokens,2304);
  const user=wire.messages[1].content;
  for(const m of plan.targets.at(-1).prefix){
   assert.equal(user.includes(m.parts[0].text),target.eligibleIds.includes(m.id));
  }
  for(const ref of q.evaluation.cells)assert(!wire.messages.some(m=>m.content.includes(ref.justification)),'reference leaked');
 }
});

test('schema conformance, known IDs and semantic approval remain separate',()=>{
 for(const lang of ['ro','en']){
  const result=wire();result.observations.listening=vote();
  const d=decode(result,development('DEV-HALL-'+lang.toUpperCase(),lang));
  assert.equal(d.schemaValid,true);const listening=cell(d,'listening');
  assert.deepEqual(listening.observation.sources,[{messageId:'x0',author:'P1',role:'a'},{messageId:'x1',author:'P2',role:'b'}]);
  assert.equal(listening.shadowOutcome,'support');assert.equal(listening.withoutSemanticApproval,'inconclusive');
 }
 for(const [ids,reason] of [[['other','x1'],'outside-eligible-prefix'],[['x0','x0','x1'],'invalid-or-duplicate-source'],
   [['x1'],'required-role-missing'],[[],'required-role-missing']]){
  const result=wire();result.observations.listening=vote('counter',ids);
  const d=decode(result),x=cell(d,'listening');assert(d.schemaValid);assert.equal(x.status,'technical-invalid');assert.equal(x.reason,reason);
 }
 const initial=wire();initial.observations.clarity=vote('support',['x1']);
 assert.equal(cell(decode(initial,p,0),'clarity').reason,'outside-eligible-prefix');
 const withoutCenter=wire();delete withoutCenter.observations.repair;
 assert.equal(cell(decode(withoutCenter),'repair').status,'technical-missing');
 assert.equal(cell(decode(withoutCenter),'listening').status,'mechanically-valid');
 assert.equal(decodeObservationReply(p,target,'{ broken').cells[0].status,'technical-invalid');
 assert.equal(decodeObservationReply(p,target,null).cells[0].status,'technical-missing');
});

test('no generic abstention becomes A₀, no unsupported A₀ is accepted by the unguided gate',()=>{
 const result=wire(),get=()=>cell(decode(result),'expression');
 assert.equal(get().shadowAbstainReason,null);assert.equal(get().withoutSemanticApproval,'abstain');
 result.observations.expression.abstainReason=A0;
 assert.equal(get().status,'technical-invalid');
 result.observations.expression.messageIds=['x1'];
 assert.equal(get().shadowAbstainReason,A0);assert.equal(get().withoutSemanticApproval,'inconclusive');
 result.observations.expression.verdict='counter';
 assert.equal(get().status,'technical-invalid');
});

const bytes=Buffer.from(JSON.stringify(candidateRequest(p.requests[1]).body)),secret='synthetic-key-not-real-qa-0123';
const slot={id:'dev-1',sha256:digest(bytes),...requestCost(bytes.length)};
const envelope=(reply=JSON.stringify(wire()),opts={})=>JSON.stringify({model:PROFILE.model,
 choices:[{finish_reason:'stop',message:{content:reply}}],usage:{prompt_tokens:100,completion_tokens:200},...opts});
test('raw predictions and known usage survive a technical rejection; credential echoes are withheld',()=>{
 const r=assessWire({raw:envelope('{bad')},slot,{plan:p,target},secret);
 assert.equal(r.complete,true);assert.equal(r.schemaValid,false);assert.equal(r.cells[0].status,'technical-invalid');assert(r.rawEnvelope);
 assert(r.estimatedCostMicroUSD>0);
 const unknown=assessWire({raw:envelope(undefined,{usage:null})},slot,{plan:p,target},secret);
 assert.equal(unknown.stopReason,'unknown-usage');assert.equal(unknown.estimatedCostMicroUSD,null);assert(unknown.rawEnvelope);
 const reject=assessWire({raw:envelope(),error:'provider-http-400'},slot,{plan:p,target},secret);
 assert.equal(reject.stopReason,'provider-http-400');assert(reject.estimatedCostMicroUSD>0);assert(reject.rawEnvelope);
 assert.equal(assessWire({raw:envelope(JSON.stringify({secret}))},slot,{plan:p,target},secret).rawEnvelope,null);
});

test('serial batch reserves time before send, journals first, and never retries or falls back on failure',async()=>{
 const v={manifest:{requests:Array.from({length:16},(_,i)=>({...slot,id:'dev-'+i}))},prepared:Array.from({length:16},()=>({bytes,plan:p,target}))};
 const trace=[];const run=await executeSerial(v,{secret,load:async()=>bytes,dispatch:async q=>trace.push('mark-'+q.id),
  send:async()=>{trace.push('send');return {raw:null,error:'headers-timeout'};},save:async q=>trace.push('save-'+q.id)});
 assert.deepEqual(trace,['mark-dev-0','send','save-dev-0']);assert.equal(run.attempted,1);assert.equal(run.notSent.length,15);
 assert.equal(run.stop,'headers-timeout');
 let now=0;
 const guard=await executeSerial(v,{secret,clock:()=>now,load:async()=>bytes,
  dispatch:async()=>{now=LIMITS.runMs;},send:async()=>assert.fail('late send'),save:async(_q,r)=>r});
 assert.equal(guard.attempted,0);assert.equal(guard.receipts[0].notSent,true);assert.equal(guard.notSent.length,16);
});

test('on separate mock rooms, sealed observations feed both windows, without silently replacing mistakes by the reference',()=>{
 const rooms=[development('DEV-SOUND-1'),development('DEV-SOUND-2','en'),development('DEV-SOUND-3')];
 const requests=[],prepared=[],cells=[],predictions=new Map(),reviews=new Map();
 for(const plan of rooms)for(const [i,t] of plan.targets.entries()){
  const reply=wire();if(i===1)reply.observations.listening=vote();
  const b={roomId:plan.source.id,contribution:t.id,owner:t.author,language:plan.source.language,A:t.A,B:t.B};
  requests.push({binding:b});prepared.push({plan,target:t});
  for(const c of decode(reply,plan,i).cells){
   const id=[b.roomId,b.contribution,c.center].join(':'),supported=c.shadowOutcome==='support';
   cells.push({...c.observation,roomId:b.roomId,language:b.language,disputed:false});predictions.set(id,c);
   reviews.set(id,{attributionCorrect:true,evidence:supported?'sufficient':'not-applicable',justificationCorrect:true,
    counterDemonstrated:null,absenceOrUncertaintyReal:supported?null:true,notes:'Writers’ mock for offline testing.'});
  }
 }
 const roomIds=rooms.map(x=>x.source.id),v={prepared,requests,evaluation:{cells,windows:[roomIds,[...roomIds].reverse()]}};
 assert.equal(compare(v,predictions,reviews).blockers.length,0);
 const template=reviewTemplate(v,{predictions,sealSha256:'mock'});
 assert(!Object.hasOwn(template.targets[0].cells[0],'reference'));
 const id='DEV-SOUND-1:t1:listening',prior=predictions.get(id);
 predictions.set(id,{...prior,observation:{...prior.observation,verdict:'counter'},shadowOutcome:'counter'});
 reviews.set(id,{...reviews.get(id),attributionCorrect:false,evidence:'irrelevant',counterDemonstrated:false,justificationCorrect:false});
 const failed=compare(v,predictions,reviews);
 assert.equal(failed.decisive.countersWithoutEvidence,1);assert.equal(failed.decisive.omissions,1);
 assert.equal(failed.decisive.wrongSourceOrPerson,1);assert.equal(failed.decisive.unsupportedVotes,1);assert.equal(failed.blockers.length,2);
 const score=r=>r.window===1&&r.owner==='P2'&&r.center==='listening';
 assert.deepEqual(failed.impact.decisive.filter(score).map(x=>[x.referenceBar,x.predictionBar,x.deltaPP,x.textChanged]),[[80,60,-20,true]]);
 predictions.set(id,{status:'technical-invalid',reason:'invalid-source'});reviews.delete(id);
 const missing=compare(v,predictions,reviews);assert.equal(missing.decisive.omissions,0);assert.equal(missing.decisive.behaviorUnmeasured,1);
 assert.equal(windowImpact(v,predictions).decisive.find(score).visibility,'disappears');
});
