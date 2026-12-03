// Local controlled mode ONLY: fictional source, simulated Auth/App Check and provider.
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {prepareContract,decode,CENTERS} from '../../../functions/conversation.postanalysis.contract.mjs';
const require=createRequire(import.meta.url);
export const {createPostanalysisService,POLICY,VERSION}=require('../../../functions/conversation.postanalysis.service.js');
export const delivery=require('../../../functions/conversation.postanalysis.delivery.js');
export class MemoryDb{
 constructor(){this.values=new Map();this.listeners=new Map();this.tail=Promise.resolve();this.reads=0;this.events=0;}
 doc(path){return{path,onSnapshot:(next,error)=>{const fn=()=>{this.events++;next({data:()=>structuredClone(this.values.get(path))});};if(!this.listeners.has(path))this.listeners.set(path,new Set());this.listeners.get(path).add(fn);queueMicrotask(fn);return()=>this.listeners.get(path)?.delete(fn);}};}
 notify(path){for(const fn of this.listeners.get(path)||[])queueMicrotask(fn);}
 async runTransaction(fn){const prior=this.tail;let release;this.tail=new Promise(r=>release=r);await prior;const writes=new Map();let written=false;
  try{const r=await fn({get:async ref=>{if(written)throw Error('read-after-write');this.reads++;return{data:()=>structuredClone(this.values.get(ref.path))};},set:(ref,v)=>{written=true;writes.set(ref.path,structuredClone(v));}});for(const [k,v]of writes){this.values.set(k,v);this.notify(k);}return r;}finally{release();}}
}
export async function fixture(roomId='qa_room_postanalysis_0001'){
 const corpus=JSON.parse(await readFile('tools/qa/deepinfra-postanalysis/corpus-fewshot.json','utf8')),c=corpus.conversations.find(c=>c.id==='NEW-RO-02');
 return{roomId,language:'ro',messages:c.rows.map((text,i)=>({id:'qa_message_'+String(i).padStart(6,'0'),author:i%2?'qa_bob':'qa_alice',text,sentAtMs:1700000000000+i*2000}))};
}
export async function seed(db,f,now=Date.now()){
 const rows={['conversation_sessions/'+f.roomId]:{schemaVersion:2,participants:['qa_alice','qa_bob'],status:'active',encryptionMode:'e2ee-v1'},'postanalysis_control/config':{enabled:true,allowRealTranscripts:true,policy:POLICY},'postanalysis_control/qa_budget':{capMicroUSD:1010000,reservedMicroUSD:987348}};
 for(const uid of ['qa_alice','qa_bob'])for(const c of ['conversation_v2_pilots','conversation_e2ee_pilots'])rows[c+'/'+uid]={schemaVersion:1,uid,enabled:true,expiresAtMs:now+3600000};
 await db.runTransaction(async tx=>{for(const [path,v]of Object.entries(rows))tx.set(db.doc(path),v);});
}
export const request=(uid,data)=>({auth:{uid,token:{auth_time:1700000000}},app:{appId:'explicit-test-double-not-real-app-check'},data:{policy:POLICY,...data}});
export function stubResult(p){const prepared=p.prepared||prepareContract(p.source),raw={targets:Object.fromEntries(prepared.targets.map(t=>[t.id,{centers:Object.fromEntries(CENTERS.map(c=>[c,{decision:!t.A.length&&['continuity','listening'].includes(c)?'abstain_no_opportunity':'abstain_insufficient_evidence',reflection:'Technical stub; not a semantic prediction.',missing:'No semantic inference in this controlled test.'}]))}]))};
 // Exercise observed branches/role proofs too. These labels are NOT semantic judgments.
 for(const [index,center,decision]of [[0,'clarity','support_observed'],[1,'listening','counter_observed'],[1,'expression','support_observed']]){
  const t=prepared.targets[index];if(!t)continue;const properties=prepared.schema.properties.targets.properties[t.id].properties.centers.properties[center].anyOf[0].properties;
  const B=prepared.segments.filter(s=>t.B.includes(s.messageId)).map(s=>s.id),A=prepared.segments.filter(s=>t.A.includes(s.messageId)).map(s=>s.id);
  raw.targets[t.id].centers[center]={decision,reflection:'Technical branch exercise, NOT a semantic prediction.',primary_B:B[0],more_B:B.slice(1),...(properties.primary_A?{primary_A:A[0],more_A:A.slice(1)}:{}),...(properties.context?{context:[]}: {})};
 }
 return{decoded:decode(JSON.stringify(raw),prepared),usage:{input:0,output:0},costMicroUSD:0,timing:{completeMs:0,simulated:true}};
}
