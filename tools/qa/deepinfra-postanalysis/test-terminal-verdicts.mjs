import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {candidateBody,parseTerminal,decodeTerminalReceipt,adaptVotes,calculateModelSubset,BEGIN,END,CENTERS,INSTRUCTION} from './terminal-verdict-contract.mjs';
import {assemble,execute,approval} from './probe-terminal-verdicts.mjs';
import {evaluate} from './terminal-verdict-report.mjs';
import {ORDER} from './terminal-verdict-protocol.mjs';
import {LIMITS,sha} from './prepare-paired-details.mjs';
const key='offline-test-key-never-sent';let c;
const text=(labels={},newline='\n')=>'Claritate: Text de probă.\nContinuitate: Text de probă.\nAscultare: Text de probă.\nExprimare: Text de probă.\nClarificare: Text de probă.\nReflecție: Text de probă.\n'+
 BEGIN+newline+CENTERS.map(k=>k+'='+(labels[k]??'support')).join(newline)+newline+END;
function receipt(b,analysis=text()){return{request:b.request,target:b.key,participant:b.author,conversationId:b.conversationId,requestSha256:b.requestSha256,
 completeReply:true,usableAnalysis:true,analysis,transport:{error:null},usage:{input:100,output:100},providerEstimatedCostUSD:.000042};}
const bind={key:'c:t1',conversationId:'c',turnId:'t1',request:'01',requestSha256:'hash',author:'P1',language:'ro'};
test.before(async()=>{c=await assemble();c.manifestSha=sha(Buffer.from(JSON.stringify(c.manifest,null,2)+'\n'));});
test('valid block yields exact six explicit values and source offsets, preserving original prose',()=>{
 const a=text({listening:'counter',expression:'abstain',reflection:'inconclusive'}),p=parseTerminal(a);assert.equal(p.status,'valid');assert.equal(p.votes.length,6);
 assert.equal(p.votes.find(v=>v.center==='listening').label,'counter');assert.equal(p.votes.find(v=>v.center==='reflection').label,'inconclusive');
 assert.equal(p.prose.text+p.block.text+p.trailingWhitespace,a);for(const v of p.votes){assert.equal(a.slice(v.start,v.end),v.rawLine);assert.equal(a.slice(v.valueStart,v.valueEnd),v.label);}
});
test('CRLF, optional horizontal whitespace and key order are grammar, not output repair',()=>{
 const a=text({},'\r\n').replace('clarity=support','\tclarity = support\t').replace('continuity=support\r\nlistening=support','listening=support\r\ncontinuity=support')+'\r\n';
 const p=parseTerminal(a);assert.equal(p.status,'valid');for(const v of p.votes)assert.equal(a.slice(v.valueStart,v.valueEnd),v.label);assert.equal(p.prose.text+p.block.text+p.trailingWhitespace,a);
});
test('absence, duplicate/multiple markers, reversed order and nonterminal text are rejected without salvage',()=>{
 for(const a of [text().replace(BEGIN,''),text().replace(END,''),text()+'\n'+BEGIN+'\n'+END,BEGIN+'\n'+text(),text()+'\nAlt text',text().replace(BEGIN,'TEMP_BEGIN').replace(END,BEGIN).replace('TEMP_BEGIN',END),text().replace('\n'+BEGIN,' '+BEGIN)])assert.equal(parseTerminal(a).status,'invalid');
});
test('missing, duplicate, unknown keys or lines and invalid enum never manufacture votes',()=>{
 for(const a of [text().replace('repair=support\n',''),text().replace('repair=support','clarity=support'),text().replace('repair=support','other=support'),
  text().replace('repair=support','repair=neutral'),text().replace('repair=support','repair=Support'),text().replace('repair=support','repair=<verdict>'),
  text().replace('repair=support','repair=support\n'),text().replace('repair=support','repair=support ; note')]){
  const p=parseTerminal(a);assert.equal(p.status,'invalid');assert.equal(p.votes,null);
 }
});
test('Expression counter invalidates the whole block, not only a silently repaired cell',()=>{
 const p=parseTerminal(text({expression:'counter'}));assert.equal(p.status,'invalid');assert.deepEqual(p.errors,['class-not-permitted']);assert.equal(p.votes,null);
});
test('quoted or repeated marker in prose remains ambiguous, not interpreted as a valid block',()=>{
 assert.equal(parseTerminal('Citat „'+BEGIN+'”.\n'+text()).status,'invalid');assert.equal(parseTerminal(text()+'\n```').status,'invalid');
 assert.equal(parseTerminal(BEGIN+'\n'+CENTERS.map(k=>k+'=support').join('\n')+'\n'+END).status,'invalid');
});
test('parser ignores prose wording and never decides internal semantic consistency',()=>{
 const a='Proza spune că nu există Ascultare și că support ar fi greșit.\n'+text();const p=parseTerminal(a);assert.equal(p.status,'valid');assert.equal(p.votes.find(v=>v.center==='listening').label,'support');assert.equal(p.semanticConsistency,'not-inferred');
});
test('technical invalid/incomplete, invalid block, valid abstain and inconclusive are distinct',()=>{
 assert.equal(decodeTerminalReceipt({...receipt(bind),completeReply:false}).status,'technical-unavailable');assert.equal(decodeTerminalReceipt({...receipt(bind),usableAnalysis:false}).status,'technical-unavailable');
 assert.equal(decodeTerminalReceipt(receipt(bind,'Proză fără bloc')).status,'invalid');
 const p=decodeTerminalReceipt(receipt(bind,text({listening:'abstain',repair:'inconclusive'})));assert.equal(p.status,'valid');assert.equal(p.votes.find(v=>v.center==='listening').label,'abstain');assert.equal(p.votes.find(v=>v.center==='repair').label,'inconclusive');
});
test('model-only adapter and v2 arithmetic work with no references/review and never read poison QA fields',()=>{
 const r=receipt(bind,text({expression:'inconclusive',listening:'counter'}));Object.defineProperty(r,'references',{get(){throw Error('forbidden-QA-access');}});
 const votes=adaptVotes([bind],[r]);for(const v of votes)Object.defineProperty(v,'referenceLabel',{get(){throw Error('forbidden-reference-access');}});
 const stats=calculateModelSubset(votes),listen=stats.find(s=>s.center==='listening'),expr=stats.find(s=>s.center==='expression');
 assert.equal(listen.raw.percentage,0);assert.equal(listen.counts.counter,1);assert.equal(listen.betaUniform.percentage,100/3);assert.equal(listen.referencesUsed,false);
 assert.equal(expr.counts.inconclusive,1);assert.equal(expr.counts.abstain,0);assert.equal(expr.percentage,null);assert(!('betaUniform'in expr));
});
test('invalid blocks and missing replies are unavailable, not abstain or inconclusive votes',()=>{
 for(const receipts of [[],[receipt(bind,'prose only')],[{...receipt(bind),completeReply:false}]]){const v=adaptVotes([bind],receipts);assert(v.every(v=>!v.voteAvailable&&v.terminalLabel===null));
  const st=calculateModelSubset(v);assert(st.every(s=>s.counts.abstain===0&&s.counts.inconclusive===0&&s.validVotes===0));assert(st.filter(s=>s.center!=='expression').every(s=>s.raw.percentage===null&&s.betaUniform.percentage===null));}
});
test('valid abstain and inconclusive are measured outcomes but never fabricate an S/C denominator',()=>{
 const labels=Object.fromEntries(CENTERS.map(center=>[center,center==='repair'?'inconclusive':'abstain'])),v=adaptVotes([bind],[receipt(bind,text(labels))]),s=calculateModelSubset(v);
 assert(s.every(g=>g.validVotes===1&&g.unavailable===0));assert.equal(s.find(g=>g.center==='repair').counts.inconclusive,1);assert.equal(s.find(g=>g.center==='repair').counts.abstain,0);
 assert(s.filter(g=>g.center!=='expression').every(g=>g.raw.percentage===null&&g.betaUniform.percentage===null&&g.wilson95.intervalPercent===null));
 assert.equal(s.find(g=>g.center==='expression').identifiedOwnContributions,0);
});
test('duplicates and foreign request/participant/conversation/hash bindings fail closed',()=>{
 assert.throws(()=>adaptVotes([bind,bind],[]));assert.throws(()=>adaptVotes([bind],[receipt(bind),receipt(bind)]));
 assert.throws(()=>adaptVotes([bind,{...bind,key:'c:t2',turnId:'t2'}],[]));
 for(const extra of [{target:'other:t1'},{participant:'P2'},{conversationId:'other'},{requestSha256:'different'}])assert.throws(()=>adaptVotes([bind],[{...receipt(bind),...extra}]));
 const rows=adaptVotes([bind],[receipt(bind)]);assert.throws(()=>calculateModelSubset([...rows,rows[0]]));assert.throws(()=>calculateModelSubset([...rows,{...rows[0],id:'different'}]));
});
test('selection is exactly twelve existing independent target prefixes, six per language',()=>{
 assert.deepEqual(c.targets.map(t=>t.key),ORDER);assert.equal(c.targets.length,12);assert.equal(c.targets.filter(t=>t.language==='ro').length,6);assert.equal(c.references.length,72);
 assert.equal(c.manifest.scope.selectedParticipants,7);assert.equal(c.manifest.scope.partialConversationSubset,true);assert.equal(c.manifest.scope.originalBaseReexecutions,0);
 assert(c.manifest.scope.historicalInconclusiveCells.length>=1);assert.equal(c.manifest.scope.disputedCells.length,2);
});
test('only one scoped system append differs; model/user/schema/output/transport are exactly the base',async()=>{
 for(const q of c.manifest.requests){const old=JSON.parse(await readFile(q.historical.sourceDirectory+'/request-'+q.historical.request+'.json','utf8')),body=JSON.parse(c.files[q.body.path]);assert.deepEqual(body,candidateBody(old));
  const back=structuredClone(body);back.messages[0].content=back.messages[0].content.slice(0,-INSTRUCTION.length);assert.deepEqual(back,old);assert.equal(body.max_tokens,2304);assert.deepEqual(c.manifest.limitsMs.perRequest,LIMITS);
  assert.equal(q.body.sha256,sha(c.files[q.body.path]));const t=c.targets.find(t=>t.key===q.target);assert.deepEqual(q.visibleMessages,t.prefix.map(m=>m.id));assert.deepEqual(t.prefix.at(-1).id,t.B[0]);
 }
 assert(INSTRUCTION.includes('singura excepție'));assert(!INSTRUCTION.includes('NEW-'));assert(!INSTRUCTION.includes('FRESH-'));
});
test('no reference or historical response is inserted into provider body; fixed references remain outside',()=>{
 for(const q of c.manifest.requests){const b=JSON.parse(c.files[q.body.path]);assert.equal(b.messages.length,2);assert(!Object.hasOwn(b,'references'));assert(!b.messages[1].content.includes('sourceReferenceFile'));}
 const blank=JSON.parse(c.files['review-blank.json']);assert.equal(blank.rows.length,72);assert(blank.rows.every(r=>r.terminalVsProse===null&&r.explanationSupported===null&&r.sourceSpans===null));
});
test('size planning retains 2304 and records a conservative terminal allowance, not guaranteed completion',()=>{
 for(const q of c.manifest.requests){assert.equal(q.inputGuard,q.body.bytes+4096);assert(q.outputPlanning.oldActualOutputPlusGuard<=2304);assert.equal(q.outputPlanning.completionGuarantee,false);assert.equal(q.outputPlanning.tokenizerMeasurement,false);}
});
test('new approval covers exact manifest and extra reservation, not old cap or account balance',()=>{
 const m=c.manifest,b=m.budgetMicroUSD;assert.equal(b.priorReserved,2010130);assert.equal(b.unallocatedWithinApprovedCap,0);assert.equal(b.requestedReservation,m.requests.reduce((s,q)=>s+q.reservationMicroUSD,0));assert.equal(b.requestedCumulativeCap,2010130+b.requestedReservation);
 approval(['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd='+b.requestedCumulativeCap],m,c.manifestSha);
 assert.throws(()=>approval(['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd=2010130'],m,c.manifestSha));
});
const outcome=(content,{finish='stop',usage=true,model='meta-llama/Llama-3.3-70B-Instruct-Turbo'}={})=>({error:null,stage:'body-complete',httpStatus:200,timing:{elapsedMs:1},raw:JSON.stringify({model,choices:[{finish_reason:finish,message:{content}}],...(usage?{usage:{prompt_tokens:100,completion_tokens:100,estimated_cost:.000042}}:{})})});
async function simulate(send){const saved=[],attempts=[];const result=await execute(c,key,{send,deadline:performance.now()+c.manifest.limitsMs.total,saveAttempt:async q=>attempts.push(q.id),saveResult:async r=>saved.push(r)});return{...result,saved,attempts};}
test('twelve serial one-shot mock calls retain raw text, complete blocks and all 72 votes',async()=>{
 let inflight=0,max=0;const hashes=[];const r=await simulate(async bytes=>{inflight++;max=Math.max(max,inflight);hashes.push(sha(bytes));await Promise.resolve();inflight--;return outcome(JSON.stringify({analysis:text()}));});
 assert.equal(max,1);assert.equal(r.results.length,12);assert.equal(r.stopped,null);assert.deepEqual(hashes,c.manifest.requests.map(q=>q.body.sha256));
 assert(r.results.every(r=>r.terminal.status==='valid'));const x=evaluate(c,r.results);assert.equal(x.mechanics.availableVotes,72);assert.equal(x.modelOnlyIndicators.length,42);assert.equal(x.decision.advance,null);assert.equal(x.overall.semanticReview,null);
});
test('complete invalid terminal blocks and JSON are failures but do not stop the serial batch',async()=>{
 for(const content of [JSON.stringify({analysis:'Proză fără bloc'}),'not-json']){const r=await simulate(async()=>outcome(content));assert.equal(r.results.length,12);assert.equal(r.stopped,null);assert(r.results.every(r=>r.providerEstimatedCostUSD===.000042));
  const x=evaluate(c,r.results);assert.equal(x.mechanics.availableVotes,0);assert(x.modelVotes.every(v=>v.terminalLabel===null&&!v.voteAvailable));assert.equal(x.overall.abstain,0);}
});
test('timeout, incomplete response, unknown usage and model mismatch stop once without retry',async()=>{
 for(const send of [async()=>({raw:null,error:'headers-timeout',stage:'awaiting-headers',timing:{elapsedMs:240000}}),async()=>outcome('{"analysis":"partial"}',{finish:'length'}),
  async()=>outcome(JSON.stringify({analysis:text()}),{usage:false}),async()=>outcome(JSON.stringify({analysis:text()}),{model:'other'})]){
  const r=await simulate(send);assert.equal(r.results.length,1);assert.equal(r.saved.length,1);assert.equal(r.attempts.length,1);assert(r.stopped);
 }
});
test('attempted transport failure is not a received reply, and incomplete cells never become abstentions',async()=>{
 const r=await simulate(async()=>({raw:null,error:'headers-timeout',stage:'awaiting-headers',timing:{elapsedMs:240000}})),x=evaluate(c,r.results);
 assert.equal(x.mechanics.attempted,1);assert.equal(x.mechanics.received,0);assert.equal(x.mechanics.complete,0);assert.equal(x.mechanics.jsonValid,0);assert.equal(x.overall.technicalUnavailableCells,72);assert.equal(x.overall.invalidBlockCells,0);assert.equal(x.overall.abstain,0);
});
test('candidate statistics are independent of reference substitutions and QA review quality',async()=>{
 const r=await simulate(async()=>outcome(JSON.stringify({analysis:text()}))),x=evaluate(c,r.results),changed={...c,references:c.references.map(r=>({...r,label:r.label==='support'?'abstain':'support'}))};
 assert.deepEqual(evaluate(changed,r.results).modelOnlyIndicators,x.modelOnlyIndicators);assert.deepEqual(evaluate(changed,r.results).modelVotes,x.modelVotes);
});
test('semantic review is explicit separate data, never inferred from valid codes or populated as default',async()=>{
 const run=await simulate(async()=>outcome(JSON.stringify({analysis:text()}))),before=evaluate(c,run.results),review=JSON.parse(c.files['review-blank.json']);
 review.provenance='Artificial test annotations only, not a real semantic evaluation';
 for(const j of review.rows){const r=before.rows.find(r=>r.id===j.id);Object.assign(j,{terminalVsProse:'generic-insufficient',proseContradictory:false,explanationSupported:false,evidenceRelevant:false,evidenceSufficient:false,languageCorrect:true,verifiedRelevantBQuoteInProse:false,
  realLackForAbstain:null,unjustifiedObservation:false,supportBehaviorOmitted:false,counterBehaviorOmitted:false,sourceSpans:[{start:0,end:r.prose.length,text:r.prose}],relevantMessageIds:[],note:'Fixture annotation, not a claim about the source conversation.'});}
 const after=evaluate(c,run.results,review);assert.equal(after.overall.semanticReview.genericInsufficient,72);assert.equal(after.decision.advance,false);assert.deepEqual(after.modelOnlyIndicators,before.modelOnlyIndicators);
 const future=structuredClone(review);future.rows[0].relevantMessageIds=['m9999'];assert.throws(()=>evaluate(c,run.results,future),/review-cites-future-or-foreign-message/);
 const changed=structuredClone(review);changed.rows[0].sourceSpans[0].text+=' invented';assert.throws(()=>evaluate(c,run.results,changed),/review-text-not-exact/);
 const inventedQuote=structuredClone(review);inventedQuote.rows[0].verifiedRelevantBQuoteInProse=true;assert.throws(()=>evaluate(c,run.results,inventedQuote),/review-claims-nonexistent-exact-B-quote/);
});
test('all frozen source bytes remain intact and preparation is reproducible',async()=>{
 for(const s of c.manifest.sources)assert.equal(sha(await readFile(s.path)),s.sha256);const again=await assemble();assert.deepEqual(again.manifest,c.manifest);for(const k of Object.keys(c.files))assert.deepEqual(again.files[k],c.files[k]);
});
