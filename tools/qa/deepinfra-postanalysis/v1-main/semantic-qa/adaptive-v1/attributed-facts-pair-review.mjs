// Offline review only, after seal. No model, retries, repair or inference.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {digest} from '../plan.mjs';
import {exact,writeJson} from '../correction-memory/extension/guided-batch.mjs';
import {decodeObservations,A0,VERDICTS} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {auditExpandedRules} from '../../../../../../functions/postanalysis-adaptive/rule-verifier-v1-qa.mjs';
import {verifyFactResponse} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {inspectCitationAndSources} from '../../../../../../functions/postanalysis-adaptive/citation-audit.mjs';
import {verify,OUT} from './run-attributed-facts-pair.mjs';

const rowCode=(o,c)=>o&&VERDICTS.includes(o.verdict)&&!(c==='expression'&&o.verdict==='counter')
 ?{verdict:o.verdict,a0:c==='expression'&&o.abstainReason===A0}:null;

export function diagnosePairCell(q,raw,reference,receiptState='received'){
 const {plan,target}=q.c, center=reference.center;
 let content;try{content=typeof raw==='string'?JSON.parse(raw):null;}catch{/* no repair */}
 const original=content?.observations?.[center]??null, code=rowCode(original,center);
 const verdictMatch=code?code.verdict===reference.verdict&&code.a0===(reference.abstainReason===A0):null;
 const common={key:q.slot.key+':'+center,arm:q.slot.arm,language:q.slot.language,target:target.key,center,receiptState,code,verdictMatch,
  original,reference,editorial:{authorCorrect:null,fragmentRelevant:null,relationSupported:null,integral:null,reason:null}};
 if(q.slot.arm==='legacy'){
  const cell=decodeObservations(plan,target,raw).find(c=>c.center===center);
  const result=auditExpandedRules(plan,target,cell), audit=inspectCitationAndSources(plan,target,original);
  return {...common,auto:result,sourceAudit:audit,rawAuthorField:null,explicitQuotes:audit.quotes.length||null,
   literalQuoteOccurrences:audit.quotes.length?audit.quotes.filter(x=>x.exact).length:null,
   shortExcerptBlocksCorrectVerdict:null,shortExcerptOnly:null,technical:cell.status!=='mechanically-valid'};
 }
 const result=verifyFactResponse(plan,target,raw).find(c=>c.center===center);
 const used=Array.isArray(original?.facts)?original.facts:[], eligible=new Map(target.prefix.map(m=>[m.id,m]));
 const sources=used.map(f=>{
  const m=eligible.get(f?.messageId);
  return {fact:f,originalAuthor:m?.author??null,eligible:Boolean(m),authorCorrect:m?f.author===m.author:false,
   literal:m&&typeof f.fragment==='string'&&f.fragment.length>0?m.parts.some(p=>p.text.includes(f.fragment)):false};
 });
 const expected=result.proof?.facts??[];
 const compare=expected.map(proof=>{
  const fact=used.find(f=>f?.role===proof.role&&f.messageId===proof.messageId&&f.author===proof.author);
  const adequate=Boolean(fact&&fact.fragment===proof.fragment);
  const short=Boolean(fact&&typeof fact.fragment==='string'&&fact.fragment.length>0&&fact.fragment.length<proof.fragment.length&&proof.fragment.includes(fact.fragment));
  return {role:proof.role,expectedMessageId:proof.messageId,expectedAuthor:proof.author,adequate,short};
 });
 const sameRelation=result.proof?.relation===original?.relation;
 const short=result.status==='missing-evidence'&&verdictMatch===true&&sameRelation&&compare.some(x=>x.short);
 const shortOnly=short&&used.length===compare.length&&compare.every(x=>x.adequate||x.short);
 return {...common,auto:result,sourceAudit:sources,rawAuthorField:sources.length?sources.every(f=>f.authorCorrect):null,
  explicitQuotes:sources.length||null,literalQuoteOccurrences:sources.length?sources.filter(f=>f.literal).length:null,
  shortExcerptBlocksCorrectVerdict:short,shortExcerptOnly:shortOnly,decisiveAnchorComparison:compare,technical:result.status==='technical-invalid'};
}

export async function buildReview(){
 const p=await verify(), sealBytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(sealBytes),byKey=new Map();
 const planned=p.slots.map(q=>q.slot.key);
 assert.equal(seal.manifestSha256,p.sha);assert.equal(seal.planned,p.m.maxCalls);
 assert.deepEqual(seal.attempted,planned.slice(0,seal.attempted.length));
 assert.deepEqual(seal.notSent,planned.slice(seal.attempted.length));
 for(const r of seal.receipts){
  const value=JSON.parse(await exact(OUT,r.file,r.sha256)),q=p.slots.find(x=>x.slot.key===value.slotKey);
  assert(q&&seal.attempted.includes(q.slot.key)&&!byKey.has(q.slot.key));assert.equal(r.file,'receipt-'+q.slot.key+'.json');
  assert.equal(value.arm,q.slot.arm);assert.equal(value.requestSha256,q.slot.sha256);assert.equal(value.manifestSha256,p.sha);
  byKey.set(q.slot.key,value);
 }
 const rows=p.slots.flatMap(q=>{
  const receipt=byKey.get(q.slot.key),raw=receipt?.complete?JSON.parse(receipt.rawEnvelope).choices[0].message.content:null;
  const state=receipt?.complete?receipt.schemaValid?'received-schema-valid':'received-schema-invalid':
   seal.notSent.includes(q.slot.key)?'not-sent':receipt?'incomplete':'uncertain-dispatch';
  return q.c.references.map(ref=>diagnosePairCell(q,raw,ref,state));
 });
 return {manifestSha256:p.sha,sealSha256:digest(sealBytes),review:'pending-editorial',rows};
}

export function scoreAttributedComparison(template,editorial){
 assert.equal(editorial.sealSha256,template.sealSha256);assert.equal(editorial.manifestSha256,template.manifestSha256);
 assert.equal(editorial.rows.length,template.rows.length);
 const map=new Map(editorial.rows.map(x=>[x.key,x.editorial]));assert.equal(map.size,template.rows.length);
 const rows=template.rows.map(x=>{
  const e=map.get(x.key);assert(e);
  for(const k of ['authorCorrect','fragmentRelevant','relationSupported','integral'])assert([true,false,null].includes(e[k]));
  if(x.receiptState!=='received-schema-valid'||x.technical)assert.notEqual(e.integral,true,'technical-or-unsent-cannot-get-integral-credit');
  if(e.integral===true)assert(x.verdictMatch===true&&e.authorCorrect!==false&&e.relationSupported===true&&e.fragmentRelevant!==false);
  return {...x,editorial:e};
 });
 const summary=r=>{
  const n=where=>r.filter(where).length;
  const a=n(x=>x.auto.status==='confirmed'),integral=n(x=>x.editorial.integral===true),unknownApprovals=n(x=>x.auto.status==='confirmed'&&x.editorial.integral===null);
  return {planned:r.length,correctVerdicts:n(x=>x.verdictMatch===true),declaredVerdicts:n(x=>x.code!==null),
   technical:n(x=>x.technical||x.receiptState!=='received-schema-valid'),editorialIntegral:integral,
   editoriallyUnreviewed:n(x=>x.editorial.integral===null),autoConfirmed:a,
   automaticallyCorrect:n(x=>x.auto.status==='confirmed'&&x.editorial.integral===true),
   falseApprovals:n(x=>x.auto.status==='confirmed'&&x.editorial.integral===false),unreviewedApprovals:unknownApprovals,
   authorCorrect:n(x=>x.editorial.authorCorrect===true),authorAssessed:n(x=>x.editorial.authorCorrect!==null),
   fragmentRelevant:n(x=>x.editorial.fragmentRelevant===true),fragmentAssessed:n(x=>x.editorial.fragmentRelevant!==null),
   literalFragments:r.reduce((t,x)=>t+(x.literalQuoteOccurrences??0),0),fragmentsDeclared:r.reduce((t,x)=>t+(x.explicitQuotes??0),0),
   relationSupported:n(x=>x.editorial.relationSupported===true),relationAssessed:n(x=>x.editorial.relationSupported!==null),
   unverifiedRules:n(x=>x.auto.status==='not-evaluable-by-rules'),
   shortExcerptBlocked:n(x=>x.shortExcerptBlocksCorrectVerdict===true),shortExcerptOnly:n(x=>x.shortExcerptOnly===true)};
 };
 const groups=(r,key)=>Object.fromEntries(Object.entries(Object.groupBy(r,key)).map(([k,v])=>[k,summary(v)]));
 const arms=groups(rows,r=>r.arm),paired=new Map(rows.filter(r=>r.arm==='facts').map(r=>[r.target+':'+r.center,r]));
 const lost=rows.filter(r=>r.arm==='legacy'&&r.reference.verdict==='counter'&&r.editorial.integral===true&&
  paired.get(r.target+':'+r.center)?.editorial.integral!==true).map(r=>r.target+':'+r.center);
 const o=arms.legacy,f=arms.facts;
 const evaluated=rows.every(r=>r.editorial.integral!==null); // false with recorded reason for unavailable cells
 return {manifestSha256:template.manifestSha256,sealSha256:template.sealSha256,arithmeticOnly:true,reviewComplete:evaluated,arms,
  byCenterLanguage:groups(rows,r=>r.arm+'/'+r.center+'/'+r.language),lostSupportedCounter:lost,
  advancesToFurtherQa:evaluated&&f.automaticallyCorrect>o.automaticallyCorrect&&f.falseApprovals===0&&lost.length===0&&
   f.correctVerdicts>=o.correctVerdicts&&f.editorialIntegral>=o.editorialIntegral&&f.technical<=o.technical,rows};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 assert(args[0]==='--template'&&args.length===1||args[0]==='--score'&&args.length===2,'offline review only');
 const r=await buildReview();
 if(args[0]==='--template')await writeJson(OUT,'review-template.json',r);
 else await writeJson(OUT,'review-result.json',scoreAttributedComparison(r,JSON.parse(await readFile(args[1],'utf8'))));
 console.log(JSON.stringify({providerCalls:0,plannedCells:r.rows.length}));
}
