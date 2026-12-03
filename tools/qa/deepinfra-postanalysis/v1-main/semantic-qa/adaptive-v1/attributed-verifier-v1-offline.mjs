import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {verifyAttributedV1,verifyAttributedRoomV1,eligibleAttributedV1} from '../../../../../../functions/postanalysis-adaptive/attributed-verifier-v1.qa.mjs';
import {verifyFactResponse} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {A0,SEMANTIC} from '../../../../../../frontend/analysis/indicators/calculator.mjs';
import {calculateVerifiedCoverageV1,presentVerifiedCoverageV1,V1_QA_MIN_COVERAGE} from '../../../../../../frontend/analysis/indicators/verified-coverage-v1.mjs';
import {indicatorNode} from '../../../../../../frontend/analysis/indicators/synapse.mjs';
import {digest} from '../plan.mjs';
import {OUT,verifyLocators} from './run-attributed-facts-locators.mjs';
import {OUT as EARLIER_OUT} from './run-attributed-facts-main.mjs';
import {factResponse,f,row} from './attributed-facts-cases.mjs';
import {source} from './witness-controls.mjs';

const manifestHash='ab7af8ee8e2f59f4801f20d55a36822ecd249d0785fc974088bb9cb3835192a0';
const sealHash='a91185a634b261cf0f4ed7af0f4f0bbf261ab21611c3087aed385ea4cff3fde7';
const editorialHash='ce83d0da9812010fd32cfd306cc5428400c3953e37de368e83387401bc9d3365';
const histogram=rows=>rows.reduce((s,c)=>({...s,[c.status]:(s[c.status]??0)+1}),{});
const targetRow=(rows,center)=>rows.find(r=>r.center===center);

async function storedRaw(out,s,slot){
  const entry=s.receipts.find(x=>x.file===`receipt-${slot.key}.json`);assert(entry);
  const bytes=await readFile(join(out,entry.file));assert.equal(digest(bytes),entry.sha256);
  const receipt=JSON.parse(bytes);
  assert.equal(receipt.manifestSha256,s.manifestSha256);assert.equal(receipt.requestSha256,slot.sha256);
  assert.equal(receipt.slotKey,slot.key);assert.equal(receipt.schemaValid,true);assert.equal(receipt.complete,true);
  return JSON.parse(receipt.rawEnvelope).choices[0].message.content;
}

async function archiveInputs(){
 const p=await verifyLocators(manifestHash),sealed=await readFile(join(OUT,'predictions-seal.json'));
 assert.equal(digest(sealed),sealHash);
 const s=JSON.parse(sealed);assert.equal(s.manifestSha256,p.sha);assert.equal(s.receipts.length,4);
 const cases=await Promise.all(p.slots.map(async ({slot,c})=>({slot,c,raw:await storedRaw(OUT,s,slot)})));
 return {p,cases};
}

const issueStatus=x=>x.status==='missing-evidence'?(x.proof?.relation?'proof-not-selected':'declared-evidence-missing'):x.status;
const score=(result,exactEvidenceAndMeaning)=>{
 const approved=result.status==='confirmed';
 const verdict=result.verdict??result.observation?.verdict??null;
 const abstainReason=result.abstainReason??result.observation?.abstainReason??null;
 return {status:issueStatus(result),reason:result.reason,approved,correct:approved?exactEvidenceAndMeaning:null,
  votes:approved&&(verdict==='support'||verdict==='counter'||abstainReason===A0),
  factualWithoutVote:result.nonVotingFacts??[],...(result.sourceOrder?{sourceOrder:result.sourceOrder}:{}),
  ...(result.fragmentTolerance?{fragmentTolerance:result.fragmentTolerance}:{})};
};

function counts(rows,stage){
 const values=rows.map(x=>x[stage]),verified=values.filter(x=>x.approved).length;
 return {eligible:rows.length,verified,coverage:rows.length?verified/rows.length:null,
  correctApprovals:values.filter(x=>x.correct===true).length,falseApprovals:values.filter(x=>x.correct===false).length,
  approvedWithoutVote:values.filter(x=>x.approved&&!x.votes).length,acknowledgmentFacts:values.filter(x=>x.factualWithoutVote.length).length,
  technicalInvalid:values.filter(x=>x.status==='technical-invalid').length,missingResponse:values.filter(x=>x.status==='technical-missing').length,
  cannotDecide:values.filter(x=>x.status==='not-evaluable-by-rules').length,statuses:histogram(values)};
}

export async function compareArchivedVerifierV1(){
 const {p,cases}=await archiveInputs(),cells=[];
 // Verify the same bytes before opening the frozen editorial review.
 for(const {slot,c:{plan,target,references},raw} of cases){
  const eligible=eligibleAttributedV1(plan,target.author);
  const legacy=verifyFactResponse(plan,target,raw);
  const before=verifyAttributedV1(plan,target,raw,{canonicalOrder:false,allowReflectionPeriodOmission:false});
  const afterOrder=verifyAttributedV1(plan,target,raw,{allowReflectionPeriodOmission:false}),after=verifyAttributedV1(plan,target,raw);
  for(const center of SEMANTIC)if(eligible[center].includes(target.id))cells.push({id:slot.id,key:`${slot.key}:${center}`,center,
   language:slot.language,reference:targetRow(references,center),raw:JSON.parse(raw).observations[center],legacy:targetRow(legacy,center),
   before:targetRow(before,center),afterOrder:targetRow(afterOrder,center),after:targetRow(after,center)});
 }
 const editorialBytes=await readFile(join(OUT,'editorial-review.json'));assert.equal(digest(editorialBytes),editorialHash);
 const editorial=JSON.parse(editorialBytes);assert.equal(editorial.manifestSha256,manifestHash);assert.equal(editorial.sealSha256,sealHash);
 const byKey=new Map(editorial.rows.map(r=>[r.key,r.editorial]));assert.equal(byKey.size,cells.length);
 const rows=cells.map(x=>{
  const r=byKey.get(x.key);assert(r);
  const agreement=x.raw.verdict===x.reference.verdict&&(x.raw.abstainReason===A0)===(x.reference.abstainReason===A0);
  // The frozen review already measured meaning independent of list order.
  // `integral` is historical, so do not reuse or change it after the order correction.
  const correct=agreement&&r.relationSupported===true&&r.authorCorrect===true&&r.fragmentRelevant===true&&
   x.after.checks.quote==='valid'&&x.after.checks.author==='valid';
  return {id:x.id,center:x.center,language:x.language,verdict:x.raw.verdict,relation:x.raw.relation,archivedReview:r,
   legacy:score(x.legacy,correct),before:score(x.before,correct),afterOrder:score(x.afterOrder,correct),after:score(x.after,correct)};
 });
 const stages=['legacy','before','afterOrder','after'],summary=x=>Object.fromEntries(stages.map(k=>[k,counts(x,k)]));
 // A real archived sole acknowledgment, outside the 24-cell matched set.
 const past=p.previous, priorSeal=await readFile(join(EARLIER_OUT,'predictions-seal.json'));
 assert.equal(digest(priorSeal),p.m.parentSealSha256);
 const earlier=past.slots.find(x=>x.slot.id==='RO-DOAR'&&x.slot.arm==='facts');assert(earlier);
 const raw=await storedRaw(EARLIER_OUT,JSON.parse(priorSeal),earlier.slot);
 const ack=targetRow(verifyAttributedV1(earlier.c.plan,earlier.c.target,raw),'listening');
 return {providerCalls:0,manifestHash,sealHash,editorialHash,threshold:V1_QA_MIN_COVERAGE,total:summary(rows),
  byCenter:Object.fromEntries(SEMANTIC.map(c=>[c,summary(rows.filter(r=>r.center===c))])),rows,
  acknowledgmentControl:{includedIn24:false,caseId:'RO-DOAR',declared:JSON.parse(raw).observations.listening,result:ack},
  recovered:rows.filter(r=>!r.before.approved&&r.afterOrder.approved).map(({id,center,afterOrder})=>({id,center,...afterOrder})),
  reflectionRecovered:rows.filter(r=>!r.afterOrder.approved&&r.after.approved).map(({id,center,after})=>({id,center,...after})),
  orderControls:compareOrderControls()};
}

export function compareOrderControls(){
 const a='Choose between green and blue.';
 return ['I choose green.','I choose red.'].map(b=>{
  const p=prepareDirect(source('attributed-order-control','en',[a,b])),t=p.targets.at(-1);
  const raw=factResponse({listening:row('uses-offered-choice','support',[f(1,b),f(0,a,'context')])});
  return {context:a,target:b,before:targetRow(verifyAttributedV1(p,t,raw,{canonicalOrder:false}),'listening'),
   after:targetRow(verifyAttributedV1(p,t,raw),'listening')};
 });
}

export function runCoverageControl(){
 const a='Poți alege între verde și albastru.', required='Folosește numai verde.', ack='Am primit mesajul.';
 const turns=[
  ['choice',a,'Eu aleg verde.'],['choice',ack,'Aleg albastru.'],['choice',ack,'Eu optez pentru verde.'],['choice',ack,'Aleg verde.'],
  ['verified-negative',required,'Am folosit roșu.'],
  ['receipt-only',ack,'Am primit mesajul.'],['receipt-only',ack,'Confirm primirea.'],['receipt-only',ack,'Am notat mesajul.'],
  ['conditional',ack,'Aș alege verde dacă primim acordul.'],['conditional',ack,'Poate aleg verde.'],['conditional',ack,'Verde, dacă încape.'],
  ['third-party',ack,'Dana a ales verde.'],['third-party',ack,'Verdele este alegerea lui Radu.'],['third-party',ack,'Ei au ales verde.'],
  ['different-action',ack,'Am verificat verdele mai întâi.'],['different-action',ack,'Am pus eticheta la loc.'],['different-action',ack,'Nu am deschis cutia.'],
  ['bad-quote',ack,'Nu am ales verde.'],['wrong-author',ack,'Am cerut o mostră verde.'],['missing-response',ack,'Revin mâine.'],
 ];
 const plan=prepareDirect(source('coverage-v1-control','ro',turns.flatMap(([,a,b])=>[a,b])));
 const feed=verifyAttributedRoomV1(plan,'P2',target=>{
  const pos=Number(target.B[0].slice(1)),[family,,b]=turns[(pos-1)/2];
  if(family==='missing-response')return null;
  const facts=[f(0,a,'context'),f(pos,b)];
  if(family==='verified-negative')return factResponse({listening:row('violates-exclusive-option','counter',[f(8,required,'context'),f(pos,b)])});
  if(family==='bad-quote')facts[1]=f(pos,'Am ales albastru.');
  if(family==='wrong-author')facts[1]=f(pos,b,'target','P1');
  return factResponse({listening:row('uses-offered-choice','support',facts)});
 });
 const {result,audit}=calculateVerifiedCoverageV1(feed),center=result.centers.listening;
 const cases=feed.checks.filter(x=>x.center==='listening').map((c,i)=>({...c,family:turns[i][0]}));
 return {center,userCard:presentVerifiedCoverageV1(center),userNode:indicatorNode(center),audit,
  cases,unverified:cases.filter(c=>c.status!=='confirmed')};
}

export async function demonstrateVerifierV1(){
 const {cases}=await archiveInputs();
 const replay=cases.map(({slot,c,raw})=>({id:slot.id,language:slot.language,cells:verifyAttributedV1(c.plan,c.target,raw)}));
 const meaning=targetRow(replay.find(x=>x.id==='EN-SLEEVE').cells,'expression');
 const ask='By “sleeve” do you mean the cover or the pocket?', b='I choose the cover.';
 const p=prepareDirect(source('qa-verifier-v1-choice-contrast','en',[ask,b]));
 const contrast=targetRow(verifyAttributedV1(p,p.targets[1],factResponse({expression:row('states-own-choice','support',[f(1,b)])})),'expression');
 const coverageControl=runCoverageControl();
 return {providerCalls:0,archived:{manifestHash,sealHash,summary:histogram(replay.flatMap(x=>x.cells)),replay},
  contrast:{archivedMeaning:meaning,syntheticChoice:contrast},coverageControl};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const run=process.argv[2]==='--compare-archived'?compareArchivedVerifierV1:demonstrateVerifierV1;
 console.log(JSON.stringify(await run(),null,2));
}
