// Offline after execution. Do not blend historical regression and fresh paired evidence.
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN,RULE} from './probe-expression-owner-candidate.mjs';
import {expressionSection} from './probe-expression-context-pairs.mjs';
import {assessMinimal} from './probe-minimal-analysis.mjs';
import {sha} from './prepare-paired-details.mjs';

const json=async p=>JSON.parse(await readFile(p,'utf8')),count=(xs,f)=>xs.filter(f).length;
const available=r=>r?.status==='available';
const correct=(r,expected)=>available(r)&&r.interpretedLabel===expected;
const full=(r,expected)=>correct(r,expected)&&r.contextReasonCorrect;
const falseOwn=(r,expected)=>available(r)&&expected==='abstain'&&r.interpretedLabel==='support';
const unclear=r=>available(r)&&r.interpretedLabel==='unclear';
function rowScore(r,s,j){
 assert(s?.request===r.id);
 if(!available(s)){assert(!j,'cannot-grade-unavailable-section');return{status:s.status,section:null,interpretedLabel:null};}
 assert(j&&['support','abstain','unclear'].includes(j.interpretedLabel)&&typeof j.contextReasonCorrect==='boolean'&&typeof j.note==='string'&&j.note.trim());
 return{...s,interpretedLabel:j.interpretedLabel,contextReasonCorrect:j.contextReasonCorrect,note:j.note};
}
function metrics(cases,side){
 return{planned:cases.length,available:count(cases,c=>available(c[side])),
  technicalByStatus:Object.fromEntries([...new Set(cases.filter(c=>!available(c[side])).map(c=>c[side].status))].map(s=>[s,count(cases,c=>c[side].status===s)])),
  correct:count(cases,c=>correct(c[side],c.ref.expected)),correctContext:count(cases,c=>full(c[side],c.ref.expected)),
  correctVerdictWrongReason:count(cases,c=>correct(c[side],c.ref.expected)&&!c[side].contextReasonCorrect),
  missedOwn:count(cases,c=>available(c[side])&&c.ref.expected==='support'&&c[side].interpretedLabel==='abstain'),
  unclear:count(cases,c=>unclear(c[side])),
  falseOwnBySource:Object.fromEntries(['rule','fact','other-person'].map(k=>[k,count(cases,c=>c.ref.contrast===k&&falseOwn(c[side],c.ref.expected))]))};
}
const both=c=>available(c.base)&&available(c.candidate);
function differences(cases){
 const pc=cases.filter(both);
 return{planned:cases.length,jointlyReadable:pc.length,base:metrics(cases,'base'),candidate:metrics(cases,'candidate'),
  comparable:{base:metrics(pc,'base'),candidate:metrics(pc,'candidate')},
  falseDelta:count(pc,c=>falseOwn(c.base,c.ref.expected))-count(pc,c=>falseOwn(c.candidate,c.ref.expected)),
  contextDelta:count(pc,c=>full(c.candidate,c.ref.expected))-count(pc,c=>full(c.base,c.ref.expected)),
  unclearDelta:count(pc,c=>unclear(c.candidate))-count(pc,c=>unclear(c.base)),
  correctedAttributions:pc.filter(c=>falseOwn(c.base,c.ref.expected)&&c.candidate.interpretedLabel==='abstain').map(c=>c.key),
  newFalse:pc.filter(c=>!falseOwn(c.base,c.ref.expected)&&falseOwn(c.candidate,c.ref.expected)).map(c=>c.key),
  lostOwn:pc.filter(c=>c.ref.expected==='support'&&correct(c.base,'support')&&!correct(c.candidate,'support')).map(c=>c.key),
  lostReadableOwn:cases.filter(c=>c.ref.expected==='support'&&correct(c.base,'support')&&!available(c.candidate)).map(c=>c.key),
  lostFull:pc.filter(c=>full(c.base,c.ref.expected)&&!full(c.candidate,c.ref.expected)).map(c=>c.key)};
}
export function score(m,refs,dev,sections,reviews){
 assert.equal(m.requests.length,72);assert.equal(sections.length,72);assert.equal(refs.length,24);assert.equal(dev.length,24);
 const sm=new Map(sections.map(r=>[r.request,r])),jm=new Map(reviews.map(r=>[r.request,r]));assert.equal(sm.size,72);assert.equal(jm.size,reviews.length);
 const rows=new Map(m.requests.map(q=>[q.id,rowScore(q,sm.get(q.id),jm.get(q.id))]));assert.equal(reviews.length,count([...rows.values()],available));
 const holdout=refs.map(ref=>{
  const qs=m.requests.filter(q=>q.track==='holdout'&&q.caseKey===ref.caseKey);assert.equal(qs.length,2);
  return{key:ref.caseKey,ref,...Object.fromEntries(qs.map(q=>[q.arm,{request:q.id,...rows.get(q.id)}]))};
 });
 const development=dev.map(d=>{
  const q=m.requests.find(q=>q.track==='development'&&q.oldRequest===d.oldRequest);assert(q&&q.caseKey===d.caseKey);
  return{key:d.caseKey,ref:d.reference,base:d.base,candidate:{request:q.id,...rows.get(q.id)}};
 });
 const pairs=[...new Set(holdout.map(c=>c.ref.pair))].map(pair=>{
  const rs=holdout.filter(c=>c.ref.pair===pair);assert.equal(rs.length,2);
  return{pair,language:rs[0].ref.language,kind:rs[0].ref.kind,jointlyReadable:rs.every(both),
   base:rs.every(c=>full(c.base,c.ref.expected)),candidate:rs.every(c=>full(c.candidate,c.ref.expected))};
 });
 assert.equal(pairs.length,12);
 const totals=Object.fromEntries(['ro','en'].map(l=>{
  const h=differences(holdout.filter(c=>c.ref.language===l)),d=differences(development.filter(c=>c.ref.language===l)),ps=pairs.filter(p=>p.language===l),comparable=ps.filter(p=>p.jointlyReadable);
  return[l,{holdout:h,development:d,pairs:{planned:ps.length,jointlyReadable:comparable.length,baseFull:count(comparable,p=>p.base),candidateFull:count(comparable,p=>p.candidate),
   baseFullAll:count(ps,p=>p.base),candidateFullAll:count(ps,p=>p.candidate),delta:count(comparable,p=>p.candidate)-count(comparable,p=>p.base)}}];
 }));
 const langs=Object.values(totals),sum=f=>langs.reduce((n,g)=>n+f(g),0);
 const blockers={technical:[],holdout:[],development:[]};
 for(const [l,g]of Object.entries(totals)){
  if(g.pairs.jointlyReadable<5||g.development.jointlyReadable<8)blockers.technical.push(l+':insufficient-common-coverage');
  for(const t of ['holdout','development'])if(g[t].candidate.available<g[t].base.available||g[t].lostReadableOwn.length)blockers.technical.push(l+':'+t+':readability-regression');
  if(g.holdout.falseDelta<0||g.holdout.contextDelta<0||g.pairs.delta<0||g.holdout.unclearDelta>0||g.holdout.lostOwn.length||g.holdout.newFalse.length)
   blockers.holdout.push(l+':semantic-regression');
  if(g.development.newFalse.length||g.development.lostOwn.length||g.development.lostFull.length)blockers.development.push(l+':regression-vs-historical-base');
 }
 if(sum(g=>g.holdout.falseDelta)<=0||sum(g=>g.holdout.contextDelta)<=0||sum(g=>g.pairs.delta)<=0||sum(g=>g.holdout.correctedAttributions.length)===0)blockers.holdout.push('joint-gains-not-demonstrated');
 return{holdout,development,pairs,byLanguage:totals,blockers,rule:RULE,decision:blockers.technical.length?'inconclusive-technical':
  blockers.holdout.length||blockers.development.length?'does-not-advance':'eligible-for-owner-review-only',automaticPromotion:false,productAccepted:false};
}
export async function readRun(){
 const mb=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mb),a=await json(join(RUN,'attempt.json')),done=await json(join(RUN,'completion.json')),h=sha(mb);
 assert.equal(a.manifestSha256,h);assert.equal(a.capMicroUSD,m.budgetMicroUSD.requestedCumulativeCap);
 for(const f of [...m.artifacts.map(f=>({...f,path:join(RUN,f.path)})),...m.sources])assert.equal(sha(await readFile(f.path)),f.sha256);
 const targets=await json(join(RUN,'targets.json')),sections=await json(join(RUN,'expression-sections.json')),names=await readdir(RUN),results=[];
 for(const q of m.requests){
  const n='result-'+q.id+'.json';if(!names.includes(n))continue;
  const r=await json(join(RUN,n)),attempt=await json(join(RUN,'attempt-'+q.id+'.json'));
  assert.equal(r.request,q.id);assert.equal(attempt.request,q.id);assert.equal(attempt.track,q.track);assert.equal(attempt.arm,q.arm);assert.equal(r.arm,q.arm);
  for(const x of [r,attempt]){assert.equal(x.manifestSha256,h);assert.equal(x.requestSha256,q.body.sha256);assert.equal(x.target,q.target);assert.equal(x.noRetry,true);}
  const local=assessMinimal({...r.transport,raw:r.rawEnvelope},q,m.model,'offline-placeholder-not-real-b607f');
  for(const [k,v]of Object.entries(local))assert.deepEqual(r[k],v);
  results.push(r);
 }
 assert.equal(results.length,done.attempted);
 assert.deepEqual(sections,m.requests.map((q,i)=>({request:q.id,...expressionSection(results.find(r=>r.request===q.id),targets[i])})));
 return{m,sections,done,manifestSha256:h,refs:await json(join(RUN,'holdout-references.json')),dev:await json(join(RUN,'development-baseline.json'))};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);assert(args.length===2&&args[0]==='--review-file');
 const r=await readRun(),s=score(r.m,r.refs,r.dev,r.sections,await json(resolve(args[1])));
 const dir=join(RUN,'offline-review-v1');await mkdir(dir);
 await writeFile(join(dir,'summary.json'),JSON.stringify({...s,transport:r.done,manifestSha256:r.manifestSha256,paidCalls:0},null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({decision:s.decision,blockers:s.blockers,paidCalls:0}));
}
