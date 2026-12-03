// Post-run, offline only. Review form records what the automatically delimited prose means.
import assert from 'node:assert/strict';
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN,expressionSection} from './probe-expression-context-pairs.mjs';
import {sha} from './prepare-paired-details.mjs';
import {assessMinimal} from './probe-minimal-analysis.mjs';

const json=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,x)=>writeFile(p,JSON.stringify(x,null,2)+'\n',{flag:'wx'});
const count=(rs,f)=>rs.filter(f).length;
export function scorePairs(references,sections,reviews){
 assert.equal(references.length,24);assert.equal(sections.length,24);
 const sm=new Map(sections.map(r=>[r.request,r])),rm=new Map(reviews.map(r=>[r.request,r]));
 assert.equal(sm.size,24);assert.equal(rm.size,reviews.length);
 const rows=references.map(ref=>{
  const section=sm.get(ref.request),r=rm.get(ref.request);
  assert(section);
  if(section.status!=='available'){assert(!r,'cannot-grade-missing-parser-section');return{...ref,status:section.status,reviewed:false};}
  assert(r&&['support','abstain','unclear'].includes(r.interpretedLabel)&&typeof r.contextReasonCorrect==='boolean'&&typeof r.note==='string'&&r.note.trim(),'review-incomplete');
  const labelCorrect=r.interpretedLabel===ref.expected;
  return{...ref,status:'available',reviewed:true,section:section.section,interpretedLabel:r.interpretedLabel,contextReasonCorrect:r.contextReasonCorrect,
   note:r.note,labelCorrect,fullyResolved:labelCorrect&&r.contextReasonCorrect,correctVerdictWrongReason:labelCorrect&&!r.contextReasonCorrect,
   missedOwn:ref.expected==='support'&&r.interpretedLabel==='abstain',
   falseOwn:ref.expected==='abstain'&&r.interpretedLabel==='support'};
 });
 assert.equal(reviews.length,count(rows,r=>r.reviewed));
 const pairs=[...new Set(rows.map(r=>r.pair))].map(id=>{
  const rs=rows.filter(r=>r.pair===id);assert.equal(rs.length,2);
  return{pair:id,language:rs[0].language,contrast:rs[0].contrast,reviewable:rs.every(r=>r.reviewed),resolved:rs.every(r=>r.fullyResolved),cases:rs.map(r=>r.request)};
 });
 assert.equal(pairs.length,12);
 const stats=(rs,ps)=>({plannedCases:rs.length,reviewedCases:count(rs,r=>r.reviewed),unavailable:count(rs,r=>!r.reviewed),unclear:count(rs,r=>r.interpretedLabel==='unclear'),
  plannedPairs:ps.length,reviewablePairs:count(ps,p=>p.reviewable),fullyResolvedPairs:count(ps,p=>p.resolved),
  verdictCorrect:count(rs,r=>r.labelCorrect),missedOwn:count(rs,r=>r.missedOwn),
  falseOwnBySource:Object.fromEntries(['rule','fact','other-person'].map(c=>[c,count(rs,r=>r.contrast===c&&r.falseOwn)])),
  correctVerdictWrongReason:count(rs,r=>r.correctVerdictWrongReason)});
 return{total:stats(rows,pairs),byLanguage:Object.fromEntries(['ro','en'].map(l=>[l,stats(rows.filter(r=>r.language===l),pairs.filter(p=>p.language===l))])),
  pairs,rows,developmentOnly:true,nextExperimentAuthorized:false};
}
export async function readRun(){
 const manifestBytes=await readFile(join(RUN,'manifest.json')),m=JSON.parse(manifestBytes),attempt=await json(join(RUN,'attempt.json')),done=await json(join(RUN,'completion.json'));
 const h=sha(manifestBytes);assert.equal(attempt.manifestSha256,h);assert.equal(attempt.capMicroUSD,m.budgetMicroUSD.requestedCumulativeCap);
 for(const a of [...m.artifacts.map(x=>({...x,path:join(RUN,x.path)})),...m.sources])assert.equal(sha(await readFile(a.path)),a.sha256);
 const targets=await json(join(RUN,'targets.json')),sections=await json(join(RUN,'expression-sections.json')),files=await readdir(RUN),results=[];
 for(const q of m.requests){
  const p='result-'+q.id+'.json';if(!files.includes(p))continue;
  const r=await json(join(RUN,p)),a=await json(join(RUN,'attempt-'+q.id+'.json'));
  assert.equal(r.request,q.id);assert.equal(a.request,q.id);assert.equal(r.target,q.target);
  for(const x of [r,a]){assert.equal(x.manifestSha256,h);assert.equal(x.requestSha256,q.body.sha256);assert.equal(x.noRetry,true);}
  const local=assessMinimal({...r.transport,raw:r.rawEnvelope},q,m.model,'offline-no-credential-468e76632');
  for(const [k,v]of Object.entries(local))assert.deepEqual(r[k],v);
  results.push(r);
 }
 assert.equal(results.length,done.attempted);
 assert.deepEqual(sections,m.requests.map((q,i)=>({request:q.id,...expressionSection(results.find(r=>r.request===q.id),targets[i])})));
 return{sections,done,references:await json(join(RUN,'references.json')),manifestSha256:h};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);assert(args.length===2&&args[0]==='--review-file');
 const r=await readRun(),s=scorePairs(r.references,r.sections,await json(resolve(args[1])));
 const d=join(RUN,'offline-review-v1');await mkdir(d);await save(join(d,'summary.json'),{...s,transport:r.done,manifestSha256:r.manifestSha256,paidCalls:0});
 console.log(JSON.stringify(s.total));
}
