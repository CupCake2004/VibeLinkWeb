import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {VERSION,verifyAttributedFactsV2} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-v2.qa.mjs';
import {digest} from '../plan.mjs';
import {exact} from '../correction-memory/extension/guided-batch.mjs';
import {OUT,verifyFormats,scoreFormatsSlot} from './run-attributed-formats-holdout.mjs';
import {matchesFactSchema} from './run-attributed-facts-pair.mjs';
import {source} from './witness-controls.mjs';
import {PROMPT_REVISION,VERDICT_FIRST_INSTRUCTIONS,withV2VerdictFirst} from './attributed-v2-verdict-first.mjs';

const manifestSha='2655ce82fea331972d325dc1be1ecf9f10e1743ee83ba801999f0cb104e2ff13';
const sealSha='d2f6b5bf8300acba9d046a2a4c609f831efd9337df4fa8366dc7abd42938bf36';
const reviewSha='1e8b66105823ea72e085f42467f8adb808f59795d7d1433bdb77770496cf1e4f';
const compiled=verifyFormats(manifestSha);
const untyped=(verdict,abstainReason='none')=>({verdict,abstainReason,relation:'unestablished',facts:[]});
const encode=changes=>JSON.stringify({version:VERSION,observations:Object.fromEntries(SEMANTIC.map(c=>[c,changes[c]??untyped('abstain')]))});
const at=(result,center)=>result.find(c=>c.center===center);
const knowNora=slots=>slots.find(x=>x.slot.id==='FX-EN-LOCKER-2'&&x.slot.arm==='v2');
const score=(q,raw,center)=>at(scoreFormatsSlot(q,raw,'received-schema-valid'),center);

test('verdict-first revision changes only the V2 system instruction, not its schema, rubric or memory',async()=>{
 const {slots}=await compiled, q=knowNora(slots), original=structuredClone(q.body), revised=withV2VerdictFirst(q.body);
 assert.deepEqual(q.body,original);
 assert.deepEqual({...revised,messages:[q.body.messages[0],revised.messages[1]]},q.body);
 assert.equal(PROMPT_REVISION,'qa-attributed-facts-2-verdict-first-1');
 assert(revised.messages[0].content.includes(VERDICT_FIRST_INSTRUCTIONS));
 assert(revised.messages[0].content.indexOf('1. Stabilește')<revised.messages[0].content.indexOf('2. Pentru verdictul'));
 assert(revised.messages[0].content.indexOf('2. Pentru verdictul')<revised.messages[0].content.indexOf('3. Dacă nicio relație'));
 assert(revised.messages[0].content.includes('Lipsa unei relații tipizate nu este dovadă de neclaritate.'));
 assert(!revised.messages[0].content.includes("Nora won't share her locker code."));
 assert(!q.body.messages[0].content.includes(VERDICT_FIRST_INSTRUCTIONS));
 assert.throws(()=>withV2VerdictFirst(slots.find(x=>x.slot.arm==='v1').body),/requires-v2/);
});

test('Nora has a clear report, not a personal choice or limit of the speaker, and an untyped verdict cannot vote',async()=>{
 const q=knowNora((await compiled).slots), b=q.c.target.prefix.at(-1);
 assert.equal(b.parts[0].text,"Nora won't share her locker code.");
 const repaired=encode({clarity:untyped('support'),expression:untyped('abstain',A0)});
 assert(matchesFactSchema(withV2VerdictFirst(q.body).response_format.json_schema.schema,JSON.parse(repaired)));
 for(const center of ['clarity','expression']){
  const r=score(q,repaired,center);
  assert.deepEqual([r.correctVerdict,r.unestablishedWellFormed,r.verifierStatus,r.integral,r.countsAsVote],[true,true,'unestablished',false,false]);
 }
 const cite={messageId:b.id,author:b.author,role:'target',fragment:b.parts[0].text};
 for(const relation of ['states-own-choice','states-own-limit']){
  const r=at(verifyAttributedFactsV2(q.c.plan,q.c.target,encode({expression:{verdict:'support',abstainReason:'none',relation,facts:[cite]}})),'expression');
  assert.notEqual(r.status,'confirmed');assert.equal(r.vote,false);
 }
});

test('an incoherent reply still requires a counter at Clarity, without fabricating a typed proof or a vote',async()=>{
 const {body,slot}=knowNora((await compiled).slots);
 const plan=prepareDirect(source('qa-verdict-first-incoherent-control','en',['Are you willing to share the locker code?',
  'Locker code unless yesterday, the because under.']));
 const target=plan.targets.at(-1), q={body,slot,c:{plan,target,references:[{center:'clarity',verdict:'counter',abstainReason:null,
  why:'There is no intelligible proposition connecting these words.',typed:[]}]}};
 const raw=encode({clarity:untyped('counter')});
 assert(matchesFactSchema(withV2VerdictFirst(body).response_format.json_schema.schema,JSON.parse(raw)));
 const a=score(q,raw,'clarity'),b=score(q,encode({clarity:untyped('support')}),'clarity');
 assert.deepEqual([a.correctVerdict,a.verifierStatus,a.countsAsVote],[true,'unestablished',false]);
 assert.equal(b.correctVerdict,false);
});

test('sealed V2 replay yields the exact same seven approvals and the same per-cell scores',async()=>{
 const {slots,sha}=await compiled, seal=JSON.parse(await exact(OUT,'predictions-seal.json',sealSha));
 const review=JSON.parse(await exact(OUT,'review-result.json',reviewSha));
 assert.equal(seal.manifestSha256,sha);assert.equal(review.manifestSha256,sha);assert.equal(review.sealSha256,sealSha);
 const last=await Promise.all(slots.filter(s=>s.slot.arm==='v2').map(async q=>{
  const f=seal.receipts.find(x=>x.file===`receipt-${q.slot.key}.json`);assert(f);
  const r=JSON.parse(await exact(OUT,f.file,f.sha256));
  assert.equal(r.manifestSha256,sha);assert.equal(r.requestSha256,q.slot.sha256);
  assert(r.schemaValid&&r.complete&&!r.generationTruncated);
  const raw=JSON.parse(r.rawEnvelope).choices[0].message.content;
  return scoreFormatsSlot(q,raw,'received-schema-valid');
 }));
 const rows=last.flat();assert.deepEqual(rows,review.rows.filter(x=>x.arm==='v2'));
 assert.deepEqual(rows.filter(x=>x.integral).map(x=>x.id+':'+x.center),review.gains);
 assert.equal(rows.filter(x=>x.integral).length,7);
 assert.equal(digest(await readFile(new URL('../../../../../../output/private-evaluation/2026-11-23-analysis-v1-attributed-formats-holdout-1/review-result.json',import.meta.url))),reviewSha);
});
