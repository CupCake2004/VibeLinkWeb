import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {entries,FAMILIES} from './cr-development-fixtures.mjs';
import {assemble as baseline,RUN as MINIMAL,assessMinimal} from './probe-minimal-analysis.mjs';
import {TASK} from './probe-free-explanation.mjs';
import {sha} from './prepare-paired-details.mjs';
import {assemble,buildBody,verifyApproval,verifyFrozen,RUN,CLARIFICATION_NOTE,REFLECTION_NOTE} from './probe-cr-development.mjs';

const old=await baseline(),c=await assemble(),m=c.manifest,corpus=entries();

test('only the two owner notes are appended; no old diagnostic cases, examples or expected labels in system',()=>{
  const prior=old.bodies[0].messages[0].content;
  for(const b of c.bodies){
    assert.equal(b.messages[0].content,prior+'\n'+CLARIFICATION_NOTE+'\n'+REFLECTION_NOTE);
    assert(!/\bt7\b|\bF05\b|\b(support|counter|abstain)\b/.test(b.messages[0].content));
    assert(b.messages[1].content.endsWith(TASK));
    assert.deepEqual({...b,messages:old.bodies[0].messages},old.bodies[0]);
  }
  assert(CLARIFICATION_NOTE.includes('Nu este necesară o afirmație falsă anterioară'));
  assert(REFLECTION_NOTE.includes('Nici exprimarea îndoielii nu este obligatorie'));
});

test('24 new fictional targets are 12 grouped RO/EN families, not 24 independent scenarios',()=>{
  assert.equal(FAMILIES.length,12);assert.equal(corpus.length,24);assert.equal(new Set(corpus.map(e=>e.id)).size,24);
  for(const family of FAMILIES){
    const group=corpus.filter(e=>e.family===family.id);assert.deepEqual(group.map(e=>e.language),['ro','en']);
    assert(group.every(e=>e.partition==='development'&&e.outputLanguage==='ro'&&e.provenance.fictional&&!e.provenance.independentHumanValidation));
    assert.equal(group[1].provenance.adaptedFrom,group[0].id);
  }
  assert.equal(m.requestedCalls,24);assert.equal(m.paidCalls,0);assert.equal(m.scope.independentScenarioFamilies,12);
});

test('each request includes one exact source prefix, correct authors and no other target/future/model result',()=>{
  for(const[i,e]of corpus.entries()){
    const b=c.bodies[i],text=b.messages[1].content;
    assert.deepEqual(b,buildBody(old.bodies[0],e));assert.equal(b.messages.length,2);
    assert.deepEqual(e.messages.map(x=>x.id),e.target.eligible_ids);
    assert.equal(e.messages.at(-1).author,e.target.author);
    assert(text.includes('Autorul contribuției B: '+e.target.author));
    for(const msg of e.messages)for(const p of msg.parts)assert(text.includes('['+p.id+'] '+p.text));
    for(const other of corpus)if(other.id!==e.id)assert(!text.includes('Țintă: '+other.id+'\n'));
  }
  assert.deepEqual(new Set(corpus.map(e=>e.target.author)),new Set(['P1','P2']));
});

test('all 48 fixed references and evidence are eligible and remain outside the model payload',()=>{
  assert.equal(c.refs.length,48);
  for(const e of corpus)for(const ref of e.references){
    assert.equal(ref.family,e.family);assert.equal(ref.language,e.language);
    assert(ref.provenance.includes('AI-authored'));assert(ref.provenance.includes('not independent'));
    if(ref.label==='abstain'){assert(ref.missingReason);assert.equal(ref.evidence.length,0);}
    else{assert(ref.evidence.length);assert.equal(ref.missingReason,null);}
    for(const proof of ref.evidence){const message=e.messages.find(m=>m.id===proof.messageId);assert(message);assert(message.parts.some(p=>p.id===proof.segmentId&&p.text.includes(proof.quote)));}
    assert(!c.bodies.some(b=>JSON.stringify(b.messages).includes(ref.rationale)));
  }
});

test('class inventory reflects authored examples, with small explicit negative coverage declared',()=>{
  for(const language of ['ro','en']){
    assert.deepEqual(m.classInventory[language].repair,{support:7,counter:1,abstain:4});
    assert.deepEqual(m.classInventory[language].reflection,{support:2,counter:1,abstain:9});
  }
  assert.equal(corpus.filter(e=>e.constructedChallenge).length,2);
});

test('critical negations, intent and attribution are retained in the EN adaptations, without proving translation independently',()=>{
  const by=id=>FAMILIES.find(f=>f.id===id);
  assert(by('CRD-03').ro.at(-1)[1].includes('nu păstrăm'));assert(by('CRD-03').en.at(-1)[1].includes('do not keep'));
  assert(by('CRD-05').ro.at(-1)[1].includes('de la început, nu Sorin'));assert(by('CRD-05').en.at(-1)[1].includes('from the start, not Sorin'));
  assert(by('CRD-07').ro.at(-1)[1].includes('nu o mai văd ca pe o obligație'));assert(by('CRD-07').en.at(-1)[1].includes('no longer see it as an obligation'));
  assert(by('CRD-09').ro.at(-1)[1].includes('Nu vreau să precizez'));assert(by('CRD-09').en.at(-1)[1].includes("don't want to specify"));
  assert(by('CRD-10').ro.at(-1)[1].includes('nici nu vreau să o reanalizez'));assert(by('CRD-10').en.at(-1)[1].includes("don't even want to reconsider"));
  assert(by('CRD-12').en[0][1].includes('Iulia wrote'));assert(by('CRD-12').en[1][1].includes('her message'));
});

test('bounded overlap snapshot matches the exact dataset and discloses its limits',()=>{
  const overlap=JSON.parse(c.files['overlap-check.json']);
  assert.equal(overlap.fixturesSha256,sha(Buffer.from(JSON.stringify(corpus))));
  assert.equal(overlap.sourceFiles.length,9);assert(overlap.scannedDistinctTextStrings>16000);
  assert.equal(overlap.exactMatches.length,0);assert.equal(overlap.nearMatches.length,0);
  assert(overlap.limits.includes('not proof of semantic independence'));
});

test('unchanged minimal schema, generation and no old detail/character constraints',()=>{
  assert.deepEqual(m.generation,old.manifest.generation);assert.deepEqual(m.schema,old.manifest.schema);
  for(const b of c.bodies){assert.deepEqual(b.response_format,old.bodies[0].response_format);assert.equal(b.max_tokens,768);assert(!JSON.stringify(b.response_format).includes('minLength'));}
});

test('historical model results and scores are protected through an inventory, with blank future review',async()=>{
  const inv=JSON.parse(c.files['baseline-inventory.json']);assert.equal(inv.historicalScoresUnchanged,true);
  for(const a of inv.files)assert.equal(sha(await readFile(join(MINIMAL,a.path))),a.sha256);
  const sheet=JSON.parse(c.files['review-blank.json']);assert.equal(sheet.targets.length,24);
  for(const e of sheet.targets)for(const center of ['repair','reflection'])assert(Object.values(e[center]).every(v=>v===null));
});

test('budget authorization freezes 24 one-shot bodies without double reservation or unapproved cap',()=>{
  const b=m.budgetMicroUSD;assert.equal(b.priorReserved,1109738);assert.equal(b.retainAllPreviousReservations,true);
  assert.equal(b.requestedReservation,m.requests.reduce((s,q)=>s+Math.ceil((q.inputGuard*10+q.outputMaximum*32)*125/10000),0));
  assert.equal(b.requestedCumulativeCap,b.priorReserved+b.requestedReservation);
  const hash='a'.repeat(64),args=['--paid-qa','--manifest-sha256='+hash,'--cap-micro-usd='+b.requestedCumulativeCap];
  verifyApproval(args,m,hash);assert.throws(()=>verifyApproval(args,m,'b'.repeat(64)));assert.throws(()=>verifyApproval(args.slice(0,2),m,hash));
});

test('same validator separates unusable JSON, contradictions and metering from semantic acceptance',()=>{
  const raw=JSON.stringify({model:m.model,choices:[{finish_reason:'stop',message:{content:'{"analysis":"Text contradictoriu de test."}'}}],usage:{prompt_tokens:100,completion_tokens:30}});
  const r=assessMinimal({raw,httpStatus:200,error:null},m.requests[0],m.model,'offline-not-secret');
  assert.equal(r.usableAnalysis,true);assert.equal(r.semanticReview,'pending-not-automatically-scored');assert(!('prediction'in r));
  const missing=assessMinimal({raw:null,httpStatus:null,error:'headers-timeout'},m.requests[0],m.model,'offline-not-secret');
  assert.equal(missing.usableAnalysis,false);assert.equal(missing.conservativeCostMicroUSD,null);
});

test('frozen batch verifies offline or refuses an already attempted batch without inference',async()=>{
  const attempted=await access(join(RUN,'attempt.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
  if(attempted)await assert.rejects(verifyFrozen(),/batch-already-attempted/);
  else{const checked=await verifyFrozen();assert.deepEqual(checked.manifest,m);}
});
