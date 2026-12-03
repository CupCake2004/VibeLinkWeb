// Only exact fictional fixtures and historical base replies. No HTTP, credential or provider SDK.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {webcrypto} from 'node:crypto';
import {frozen} from '../center-specialists/run.mjs';
import {prepareDirect,bindDirectResponse,hash} from '../../../../functions/postanalysis-direct/plan.mjs';
import {loadOrCreateLocalContentKey} from '../../../../frontend/crypto/local-conversation-store.mjs';
import {createDirectVault} from '../../../../frontend/crypto/postanalysis-direct-vault.prepared.mjs';
export const OUT=resolve('output/private-evaluation/2026-11-15-direct-v1-local-1');
export async function corpus(){const c=await frozen(),bindings=JSON.parse(c.files['bindings.json']),cases=[];
 for(const cv of c.conversations){const source={mode:'fictional-replay',status:'ended',id:cv.id,revision:1,language:cv.language,participants:['P1','P2'],messages:cv.messages.map((m,i)=>({...structuredClone(m),confirmed:true,kind:'text',position:i,revision:1,sentAtMs:cv.sourceMessages.find(s=>s.id===m.id).sentAtMs}))};
  const historical=[];for(const t of c.targets.filter(t=>t.conversationId===cv.id)){const b=bindings.find(b=>b.target===t.key),body=await readFile(b.sourceBody.path),raw=await readFile(b.sourceReceipt.path);assert.equal(hash(body.toString()),b.sourceBody.sha256);assert.equal(hash(raw.toString()),b.sourceReceipt.sha256);const receipt=JSON.parse(raw);historical.push({target:t.key,body:JSON.parse(body),bodySha256:b.sourceBody.sha256,envelope:JSON.parse(receipt.rawEnvelope),analysis:JSON.parse(receipt.reply).analysis,receipt:b.sourceReceipt});}
  cases.push({source,historical,original:cv,structural:c.structural.filter(s=>s.conversationId===cv.id)});
 }
 return {cases,c};}
// Simulated IndexedDB request/transaction timing,as in existing local crypto tests. Crypto is real WebCrypto.
export class MetaDb{
 constructor(){this.values=new Map();}
 transaction(){const tx={pending:0};let timer;const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!tx.pending)tx.oncomplete?.();},0);};const s={get:k=>{const r={};tx.pending++;setTimeout(()=>{r.result=structuredClone(this.values.get(k));r.onsuccess?.();tx.pending--;schedule();},0);return r;},put:(v,k)=>{this.values.set(k,structuredClone(v));schedule();},add:(v,k)=>s.put(v,k),delete:k=>{this.values.delete(k);schedule();}};tx.objectStore=()=>s;schedule();return tx;}
}
export async function vault(owner,database=new MetaDb()){const key=await loadOrCreateLocalContentKey(database,webcrypto);return {database,key,store:createDirectVault({database,key,uid:owner,webCrypto:webcrypto})};}
export function historicalBridge(f,{mutate=()=>{},wait=async()=>{}}={}){
 const plan=prepareDirect(f.source),expected=new Map(f.historical.map(h=>[h.target,h])),grants=new Set(),jobs=new Map(),tombstones=new Set();let reads=0;
 return {grant(owner,digest=plan.source.snapshotDigest){if(!f.source.participants.includes(owner)||digest!==plan.source.snapshotDigest)throw Error('qa-consent-snapshot-mismatch');grants.add(owner);},
  get replayReads(){return reads;},get jobs(){return jobs.size;},async cancel(room){tombstones.add(room);},async revoke(room){grants.clear();tombstones.add(room);},
  async receive(actual){if(actual.source.snapshotDigest!==plan.source.snapshotDigest||grants.size!==2||tombstones.has(f.source.id))throw Error('qa-recovery-denied');const job=jobs.get(actual.source.id+':'+actual.source.revision);if(!job)throw Error('qa-job-not-started-no-auto-retry');return job;},
  async run(actual,{signal}={}){if(actual.source.snapshotDigest!==plan.source.snapshotDigest||grants.size!==2||tombstones.has(f.source.id))throw Error('qa-bilateral-consent-required');if(signal?.aborted)throw Error('qa-cancelled');const key=actual.source.id+':'+actual.source.revision;
   if(jobs.has(key))return jobs.get(key);const promise=(async()=>{const rows=[];for(const q of actual.requests){if(signal?.aborted||tombstones.has(f.source.id))throw Error('qa-cancelled');await wait(q);if(signal?.aborted||grants.size!==2||tombstones.has(f.source.id))throw Error('qa-cancelled');const h=expected.get(q.target);assert(h);assert.equal(q.requestSha256,h.bodySha256,'historical-body-not-identical');assert.deepEqual(q.body,h.body);reads++;const envelope=structuredClone(h.envelope);mutate(envelope,q);rows.push(bindDirectResponse(q,envelope));}return rows;})();jobs.set(key,promise);return promise;
  }
 };
}
