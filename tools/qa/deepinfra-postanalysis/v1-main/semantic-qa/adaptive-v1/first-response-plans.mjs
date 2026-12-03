import assert from 'node:assert/strict';
import {prepareDirect,hash} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {decodeObservations,A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {ESSENTIAL_BLOCK,QWEN,scopedBody} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';
import {HOLDOUT,materializeHoldout} from '../../semantic-holdout.mjs';
import {protocolInputs} from '../correction-memory/extension/situational-transfer.mjs';
import {packTransfer,TRANSFER_RETRIEVAL} from '../correction-memory/extension/situational-transfer-lessons.mjs';
import {LIMITS,ENDPOINT,reserve} from '../correction-memory/extension/guided-batch.mjs';
import {fixedFixtures} from './holdouts.mjs';
import {CATALOGUE,DEMO_CASES} from './demo.mjs';

const normalize=x=>x.normalize('NFC').replace(/\s+/gu,' ').trim().toLowerCase();
const rowKey=(contribution,center)=>`${contribution}:${center}`;
const important=(family,r)=>r.verdict==='counter'||r.abstainReason===A0||r.verdict==='support'&&
 ['clarity','continuity','listening','expression','repair','reflection'].includes(r.center)&&
 ({0:['clarity','listening'],1:['repair','reflection'],2:['expression'],3:['listening'],4:['repair'],5:['reflection','listening'],
  6:['clarity','continuity'],7:['clarity'],8:['listening','continuity'],9:['repair','reflection']}[family]).includes(r.center);
export const PROTOCOL_RULES={unit:'one enrolled participant and all its eligible contributions in one fictional conversation',
 complete:'Each planned contribution has exactly six technically valid observations. Separately, two structural modules return the original factual statuses.',
 integral:'Complete and every semantic grade is 1 from separate evidence review; factual structural results match fixed turn/timing expectations. A 0.5, 0, invalid, missing or unverified cell cannot count.',
 acceptanceMinIntegral:95,acceptanceDenominator:100,importantCells:'Every predeclared important cell must be fully correct; no technical or semantic omission is hidden.',
 inference:'First response only; no revisions, feedback, library update or answer key in either trial.',
 contrasts:'The paired trial isolates the essential checklist on top of the existing six definitions. The historically overstrict role rule is corrected identically in both arms.',
 decision:'A passed frozen batch can be presented for product review, not automatic activation. Adaptive 100-user pilot is a different report.'};

function evaluateUnit(f){
 const {source,reference}=materializeHoldout(f),plan=prepareDirect(source);
 const targets=plan.targets.filter(t=>t.author===f.owner),expected=targets.flatMap(t=>reference.filter(r=>r.contributionId===t.id));
 assert.equal(targets.length,2);assert.equal(expected.length,12);
 // Validate references structurally under the same candidate evidence contract.
 for(const t of targets){
  const e=Object.fromEntries(expected.filter(r=>r.contributionId===t.id).map(r=>[r.center,{verdict:r.verdict,
   messageIds:r.sources.map(s=>s.messageId),justification:r.justification,...(r.center==='expression'?{abstainReason:r.abstainReason??'none'}:{})}]));
  const errors=decodeObservations(plan,t,JSON.stringify({observations:e})).filter(x=>x.status!=='mechanically-valid');
  assert.deepEqual(errors,[],'invalid-reference-contract:'+t.key);
 }
 const fact={turns:4,ownTurns:2,reciprocityShare:0.5,replySamples:f.owner==='P1'?1:2,medianReplyMs:5000,timesSynthetic:true};
 const evaluation={analysisId:f.id,owner:f.owner,language:f.language,family:f.family,
  contributions:targets.map(t=>t.id),references:expected.map(r=>({...r,important:important(f.family,r)})),structuralExpectation:fact};
 return {plan,targets,evaluation};
}

export async function buildFirstResponsePlans(){
 const {base,prepared}=await protocolInputs(),f=fixedFixtures();
 const disallowed=new Set([...HOLDOUT.cases.flatMap(c=>c.rows.map(([msg])=>msg)),...DEMO_CASES.flatMap(s=>s.messages.map(r=>r.parts[0].text)),
  ...prepared.flatMap(p=>p.target.prefix.flatMap(m=>m.parts.map(x=>x.text))),
  ...[...base.lessons,...CATALOGUE].flatMap(l=>[l.example.a,l.example.b,l.contrast.a,l.contrast.b])].map(normalize));
 const seen=new Set();
 const check=f=>{
  const m=f.rows.map(([x])=>normalize(x));assert(m.every(x=>!disallowed.has(x)&&!seen.has(x)),'reused-holdout-or-development-message');
  for(const x of m)seen.add(x);return evaluateUnit(f);
 };
 const build=(units,kind)=>{
  const requests=[];
  for(const [i,{plan,targets,evaluation}] of units.entries())for(const t of targets){
   const prior=packTransfer(plan,t,base),mem={lessonIds:prior.selected.map(s=>s.id),contextProxyTokens:prior.extraProxyTokens};
   const variants=kind==='paired'?(i%2?['essential','current']:['current','essential']):['essential'];
   for(const arm of variants){
    const body=scopedBody(prior.body,{essential:arm==='essential'}),wire=JSON.stringify(body),guard=Buffer.byteLength(wire)+4096;
    assert(guard<=LIMITS.inputGuardLimit&&body.messages.length===2&&body.model===QWEN);
    assert(evaluation.references.every(r=>r.justification.length<24||body.messages.every(m=>!m.content.includes(r.justification))),'reference-leaked-into-request');
    requests.push({key:`${evaluation.analysisId}-${t.id}-${arm}`,analysisId:evaluation.analysisId,contributionId:t.id,owner:t.author,
     arm,language:evaluation.language,reqSha256:hash(wire),wire,guard,reserveMicroUSD:reserve(guard,body.max_tokens),memory:mem});
   }
   if(kind==='paired'){
    const [x,y]=requests.slice(-2).toSorted((a,b)=>a.arm.localeCompare(b.arm));
    const a=JSON.parse(x.wire),b=JSON.parse(y.wire);assert.equal(y.arm,'essential');
    assert(b.messages[0].content.endsWith(ESSENTIAL_BLOCK));b.messages[0].content=b.messages[0].content.slice(0,-ESSENTIAL_BLOCK.length);
    assert.deepEqual(a,b);assert.deepEqual(x.memory,y.memory);
   }
  }
  const evaluation=units.map(x=>x.evaluation),reserveMicroUSD=requests.reduce((s,r)=>s+r.reserveMicroUSD,0);
  const manifest={schema:'analysis-v1-first-response-plan-1',kind,state:'offline-plan-only-no-dispatcher',dispatchApproved:false,
   model:QWEN,endpoint:ENDPOINT,firstOnly:true,feedback:false,updateMemory:false,omega:false,retry:false,fallback:false,
   memoryVersion:base.version,memorySha256:hash(base),retrieval:TRANSFER_RETRIEVAL,limits:LIMITS,rules:PROTOCOL_RULES,
   analyses:units.length,analysesPerLanguage:Object.fromEntries(['ro','en'].map(l=>[l,evaluation.filter(r=>r.language===l).length])),
   contributionsPerArm:units.length*2,semanticJudgmentsPerArm:units.length*12,plannedCalls:requests.length,
   importantJudgments:evaluation.flatMap(e=>e.references).filter(r=>r.important).length,
   reserveEstimateMicroUSD:reserveMicroUSD,reserveIsHistoricalTariffIllustrationOnly:true,cumulativeCapApproved:null,
   evaluationSha256:hash(evaluation),requestsSha256:hash(requests),requestIndex:requests.map(({wire:_wire,...x})=>x)};
  return {manifest,evaluation,requests};
 };
 const pairedUnits=f.pairing.map(check),finalUnits=f.final.map(check);
 assert.equal(pairedUnits.length,8);assert.equal(finalUnits.length,100);
 const paired=build(pairedUnits,'paired'),final=build(finalUnits,'frozen-100');
 assert.equal(paired.requests.length,32);assert.equal(final.requests.length,200);
 for(const center of SEMANTIC)assert(final.evaluation.some(u=>u.references.some(r=>r.center===center&&r.important)),`no-important-${center}`);
 return {paired,final};
}

// Used for the future held comparison after independent review. The frozen
// evaluation, not the set of responses, owns the denominator and cell IDs.
export function scoreFrozenHundred(evaluation,reports){
 if(evaluation.length!==100||new Set(evaluation.map(x=>x.analysisId)).size!==100)throw Error('holdout-denominator-changed');
 const expected=new Map(evaluation.map(e=>[e.analysisId,e])),received=new Map();
 for(const r of reports){if(!expected.has(r.analysisId)||received.has(r.analysisId))throw Error('foreign-or-duplicate-holdout-result');received.set(r.analysisId,r);}
 const missingImportant=[],missingAnalyses=[],incomplete=[],perfect=[];
 for(const e of evaluation){
  const row=received.get(e.analysisId);if(!row)missingAnalyses.push(e.analysisId);
  const refs=new Set(e.references.map(r=>rowKey(r.contributionId,r.center))),cells=new Map();
  for(const c of row?.cells??[]){const id=rowKey(c.contributionId,c.center);if(!refs.has(id)||cells.has(id))throw Error('invalid-holdout-cell');cells.set(id,c);}
  for(const r of e.references.filter(r=>r.important))if(cells.get(rowKey(r.contributionId,r.center))?.score!==1||
    cells.get(rowKey(r.contributionId,r.center))?.technical!=='mechanically-valid')missingImportant.push(`${e.analysisId}:${rowKey(r.contributionId,r.center)}`);
  if(cells.size!==e.references.length||[...cells.values()].some(c=>c.technical!=='mechanically-valid')||row?.structuralChecked!==true)incomplete.push(e.analysisId);
  else if([...cells.values()].every(c=>c.score===1))perfect.push(e.analysisId);
 }
 return {planned:100,integral:perfect.length,missingAnalyses,incomplete,missingImportant,
  passes:perfect.length>=95&&missingImportant.length===0,activation:false};
}
