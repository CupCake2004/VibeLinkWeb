// Read-only sources; saves the unscored display simulation once, without loading references.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN} from './probe-semantic-verifier.mjs';
import {validateVerification} from './semantic-verifier-contract.mjs';
import {sha} from './prepare-paired-details.mjs';
import {selection} from './claim-display-audit-selection.mjs';

const HERE=fileURLToPath(import.meta.url);
export const AUDIT=join(RUN,'claim-display-audit-v1');
const MANIFEST_SHA='cad545df23adedc3a41f9768ad994b21eb94361965527fa827ad7c54e2657dcd';
export const pretty=x=>JSON.stringify(x,null,2)+'\n';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const possibleSpans=(text,quote)=>{
 const matches=[];
 for(let pos=text.indexOf(quote);pos>=0;pos=text.indexOf(quote,pos+1))matches.push({start:pos,end:pos+quote.length});
 return matches;
};

export function unanchored(text,claims){
 const endpoints=[...new Set([0,text.length,...claims.flatMap(c=>c.locator?[c.locator.start,c.locator.end]:[])])].sort((a,b)=>a-b);
 const runs=[];
 for(let i=0;i<endpoints.length-1;i++){
  const start=endpoints[i],end=endpoints[i+1],anchors=claims.filter(c=>c.locator&&c.locator.start<=start&&c.locator.end>=end).map(c=>c.n);
  const last=runs.at(-1);
  if(last&&last.end===start&&String(last.anchors)===String(anchors)){last.end=end;last.text=text.slice(last.start,end);}
  else runs.push({start,end,anchors,text:text.slice(start,end)});
 }
 assert.equal(runs.map(x=>x.text).join(''),text);
 return runs.filter(r=>!r.anchors.length).map((r,i)=>({...r,n:i+1}));
}
export async function freeze(){
 const files=new Map(),load=async p=>{const bytes=await readFile(p);files.set(p,sha(bytes));return bytes;};
 const qload=async n=>JSON.parse(await load(join(RUN,n)));
 const m=await qload('manifest.json');assert.equal(files.get(join(RUN,'manifest.json')),MANIFEST_SHA);
 const attempt=await qload('attempt.json'),completion=await qload('completion.json'),inputs=await qload('inputs.json');
 assert.equal(attempt.manifestSha256,MANIFEST_SHA);assert.equal(completion.complete,46);assert.equal(completion.attempted,46);
 const selections=new Map(selection.map(([request,center,review])=>[request+':'+center,review]));
 assert.equal(selections.size,41);
 const rows=[];
 for(const q of m.requests){
  const r=await qload('result-'+q.id+'.json'),a=await qload('attempt-'+q.id+'.json');
  const request=await load(join(RUN,q.body.path));assert.equal(sha(request),q.body.sha256);
  for(const x of [r,a]){assert.equal(x.target,q.target);assert.equal(x.manifestSha256,MANIFEST_SHA);assert.equal(x.requestSha256,q.body.sha256);}
  assert(r.completeReply);assert.equal(JSON.parse(r.rawEnvelope).choices[0].message.content,r.reply);
  const {rubrics,...input}=JSON.parse(JSON.parse(request).messages[1].content);
  assert.deepEqual(input,inputs[q.id]);assert.deepEqual(validateVerification(r.reply,input),r.validation);
  for(const c of q.centers){
   const v=r.validation.cells[c];if(!v?.publish)continue;
   const review=selections.get(q.id+':'+c);assert(review&&review.length===v.value.claims.length);
   const original=input.sections[c],claims=v.value.claims.map((cl,i)=>{
    const occurrences=possibleSpans(original,cl.claim);
    assert(occurrences.length>=1);const [code,reason]=review[i];
    assert(['K','F','Q','M','X'].includes(code));
    const locator=occurrences.length===1?occurrences[0]:null;
    const eligible=locator!==null&&code==='K'&&cl.judgment==='supported';
    return{n:i+1,...cl,occurrences,locator,unitCode:code,unitReason:reason,eligible,
     displayed:eligible?original.slice(locator.start,locator.end):null};
   });
   rows.push({id:q.target+':'+c,request:q.id,target:q.target,author:q.author,language:q.language,center:c,A:input.A,B:input.B,prefix:input.prefix,
    original,originalDisplay:original.trim(),verifierState:v.state,verifierReason:v.value.reason,claims,unanchored:unanchored(original,claims),
    simulation:claims.filter(c=>c.eligible).map(c=>({n:c.n,text:c.displayed}))});
  }
 }
 assert.equal(rows.length,41);assert.equal(rows.reduce((n,r)=>n+r.claims.length,0),46);
 assert.deepEqual(rows.map(r=>r.request+':'+r.center),[...selections.keys()]);
 for(const p of ['claim-display-audit-policy.md','claim-display-audit-selection.mjs','freeze-claim-display-audit.mjs'])await load(fileURLToPath(new URL('./'+p,import.meta.url)));
 return{version:'claim-display-audit-unscored-v1',manifestSha256:MANIFEST_SHA,referencesRead:false,paidCalls:0,
  offsets:'UTF-16, end exclusive',sourceSha256:Object.fromEntries(files),rows};
}
if(process.argv[1]&&resolve(process.argv[1])===HERE){
 assert.deepEqual(process.argv.slice(2),['--freeze']);
 const scan=await freeze();
 await mkdir(AUDIT);const body=Buffer.from(pretty(scan));await writeFile(join(AUDIT,'unscored-simulation.json'),body,{flag:'wx'});
 console.log(JSON.stringify({sections:scan.rows.length,anchors:46,eligibleAnchors:scan.rows.flatMap(r=>r.simulation).length,sha256:sha(body),referencesRead:false}));
}
