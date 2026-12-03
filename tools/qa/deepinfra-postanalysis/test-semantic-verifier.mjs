import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {assemble,execute,verifyApproval} from './probe-semantic-verifier.mjs';
import {RUN as BASE} from './probe-fresh-paired-eight.mjs';
import {DEST as MECHANICAL} from './audit-final-reflection.mjs';
import {schemaFor,validateVerification} from './semantic-verifier-contract.mjs';
import {score,participant} from './evaluate-semantic-verifier.mjs';
import {sha} from './prepare-paired-details.mjs';

const c=await assemble(),m=c.manifest;
const noBehavior={state:'no_behavior',reason:'Nu atribuie un comportament.',claims:[]};
const a={id:'a',author:'P2',text:'Nu folosi recipientul fisurat.'},b={id:'b',author:'P1',text:'Îl las deoparte și iau altul.'};
const t={author:'P1',A:'a',B:'b',prefix:[a,b],sections:{listening:'B respectă restricția și nu folosește recipientul fisurat.'}};
const supported={listening:{state:'has_claims',reason:'Evaluează o afirmație existentă.',
 claims:[{claim:'B respectă restricția',judgment:'supported',why:'A interzice recipientul, B îl lasă deoparte.',evidence:[{id:'a',quote:a.text},{id:'b',quote:b.text}]}]}};
const check=(x,i=t)=>validateVerification(JSON.stringify(x),i);

test('all measured cells inventoried; parser gaps and missing data never dispatched',()=>{
 assert.deepEqual(m.scope,{measured:92,submitted:89,parserGaps:3,baseUnmeasuredExcluded:4});
 assert.equal(m.requests.length,46);assert.equal(m.requests.filter(q=>q.centers.length===2).length,43);
 assert.equal(new Set(m.requests.map(q=>q.target)).size,46);
 assert.equal(c.inventory.filter(i=>i.status==='parser-gap').length,3);
 assert.equal(m.sources.some(a=>/(references|offline-review|filter-evaluation)\.json/u.test(a.path)||a.path.includes('offline-review')),false);
});
test('verifier sends exact causal prefix and exact automatic sections without prior reviews',async()=>{
 const t=JSON.parse(await readFile(join(BASE,'targets.json'),'utf8')),s=JSON.parse(await readFile(join(MECHANICAL,'technical-decisions.json'),'utf8'));
 for(const q of m.requests){
  const b=c.files[q.body.path],body=JSON.parse(b),p=JSON.parse(body.messages[1].content),source=t.find(t=>t.key===q.target),auto=s.decisions.find(d=>d.target===q.target);
  assert.deepEqual(Object.keys(p),['turn','author','A','B','prefix','sections','rubrics']);
  assert.equal(p.turn,source.id);assert.equal(p.author,source.author);assert.deepEqual(p.prefix.map(x=>x.id),source.eligible_ids);
  assert.equal(p.prefix.at(-1).id,source.B[0]);assert.deepEqual(Object.keys(p.sections),q.centers);
  for(const center of q.centers)assert.equal(p.sections[center],auto.centers[center].section.text);
  assert.deepEqual(body.response_format.json_schema.schema,schemaFor(q.centers,source.eligible_ids));
  assert.equal(sha(b),q.body.sha256);assert.equal(q.inputGuard,b.length+4096);
 }
});
test('supported claims require literal A and B (original prose need not have cited either)',()=>{
 const y=check(supported);assert.equal(y.status,'valid');assert(y.cells.listening.publish);
 const without=structuredClone(supported);without.listening.claims[0].evidence.shift();
 assert(check(without).cells.listening.errors.includes('support-role-evidence-missing'));
 assert(!check(supported,{...t,A:null}).cells.listening.publish);
 const future=structuredClone(supported);future.listening.claims[0].evidence[0].id='future';
 assert(check(future).cells.listening.errors.includes('evidence-not-literal-in-eligible-message'));
 const modified=structuredClone(supported);modified.listening.claims[0].claim='B ar fi respectat regula';
 assert(check(modified).cells.listening.errors.includes('claim-not-in-original-section'));
});
test('expression needs B and no_behavior is explicitly valid but cannot publish',()=>{
 const data={...t,sections:{expression:'B își exprimă alegerea de a lua alt recipient.'}};
 const v={expression:{...supported.listening,claims:[{...supported.listening.claims[0],claim:'B își exprimă alegerea de a lua alt recipient',evidence:[{id:'b',quote:b.text}]}]}};
 assert(check(v,data).cells.expression.publish);
 const n=check({expression:noBehavior},data);assert.equal(n.status,'valid');assert.equal(n.cells.expression.publish,false);
 v.expression.state='no_behavior';assert(check(v,data).cells.expression.errors.includes('state-claims-mismatch'));
});
test('one insufficient or contradicted claim blocks the entire original section',()=>{
 for(const judgment of ['contradicted','insufficient']){
  const x=structuredClone(supported);x.listening.claims.push({claim:'nu folosește recipientul fisurat',judgment,why:'Dovada nu stabilește asta.',evidence:[{id:'b',quote:b.text}]});
  const y=check(x);assert.equal(y.status,'valid');assert.equal(y.cells.listening.publish,false);
 }
});
test('known budget cap, exact request reservation and owner approval flags',()=>{
 const budget=m.budgetMicroUSD;assert.equal(budget.priorReserved,1690239);assert.equal(budget.currentAvailable,0);
 assert.equal(budget.requestedReservation,m.requests.reduce((s,q)=>s+Math.ceil((q.inputGuard*10+1536*32)*125/10000),0));
 const args=['--paid-qa','--manifest-sha256=exact','--approved-cap-micro-usd='+budget.requestedCumulativeCap];
 verifyApproval(args,m,'exact');assert.throws(()=>verifyApproval(args,m,'altered'));assert.throws(()=>verifyApproval([...args,'--retry'],m,'exact'));
});
const reply=(content,usage={prompt_tokens:2200,completion_tokens:150})=>({raw:JSON.stringify({model:m.model,choices:[{finish_reason:'stop',message:{content}}],usage}),error:null,httpStatus:200});
test('46 serial requests in mock, one attempt each; complete invalid reply retained without repair',async()=>{
 let i=0;const attempts=[],results=[];
 const r=await execute(c,'mock-key-not-real',{deadline:Infinity,attempt:async q=>attempts.push(q.id),result:async r=>results.push(r.id),send:async bytes=>{
  const q=m.requests[i++];assert.deepEqual(bytes,c.files[q.body.path]);
  return reply(i===1?'not json':JSON.stringify(Object.fromEntries(q.centers.map(k=>[k,noBehavior]))));
 }});
 assert.equal(i,46);assert.deepEqual(attempts,results);assert.equal(r.stopped,null);assert.equal(r.results[0].validation.status,'invalid-json');
 assert(r.results.slice(1).every(r=>r.validation.status==='valid'));
});
test('fatal transport or missing usage stops before second dispatch and keeps receipt',async()=>{
 for(const outcome of [{raw:null,error:'headers-timeout',httpStatus:null},reply('{}',null),reply('{}',{prompt_tokens:200000,completion_tokens:1})]){
  let sent=0,saved=0;const x=await execute(c,'mock-key-not-real',{deadline:Infinity,attempt:async()=>{},result:async()=>saved++,send:async()=>{sent++;return outcome;}});
  assert.equal(sent,1);assert.equal(saved,1);assert(x.stopped);
 }
});
test('offline evaluation preserves frozen denominators, missing sections, abstentions and participant example',async()=>{
 const pairs=JSON.parse(await readFile(join(BASE,'offline-review-v1','comparison.json'),'utf8')),s=JSON.parse(await readFile(join(MECHANICAL,'technical-decisions.json'),'utf8'));
 const none=score(c.inventory,pairs,s,[]);assert.equal(none.total.measured,92);assert.equal(none.total.parserGaps,3);
 assert.equal(none.total.mechanical.wellSupportedKept,7);assert.equal(none.total.mechanical.falsePassed,1);
 assert.equal(none.total.notAttempted,89);assert.equal(none.decision,'inconclusive-technical');
 const results=m.requests.map(q=>({target:q.target,completeReply:true,validation:{cells:Object.fromEntries(q.centers.map(k=>[k,{valid:true,publish:false,state:'no_behavior',value:noBehavior}]))}}));
 const x=score(c.inventory,pairs,s,results);assert.equal(x.total.valid,89);assert.equal(x.decision,'does-not-advance');
 const p=c.inventory.find(i=>i.status==='send'&&pairs.find(x=>x.id===i.id).base.interpretedLabel==='abstain');
 const bad=results.find(r=>r.target===p.target).validation.cells[p.center];bad.state='has_claims';bad.publish=true;
 const y=score(c.inventory,pairs,s,results);assert.equal(y.total.originalAbstentionAttributedAsBehavior,1);assert.equal(y.total.verifier.abstentionPublished,1);
 const md=participant({...none,scan:s});assert.match(md,/FRESH-RO-02 \/ P1/u);assert.match(md,/Sugestii generale/u);assert(!md.includes('**t2**'));
});
