// Six-center account view: AI semantic centers (listening, expression, curiosity, flexibility)
// from sealed `productSemanticV2` facts, plus the existing structural reciprocity and rhythm.
// Formulas are the ones confirmed in blind QA: listening = Laplace (S+1)/(S+C+2);
// expression and curiosity = S/(S+A0); flexibility = number of observed moments (no percentage).
import {readSemanticV2Summary,SEMANTIC_V2_CENTERS,SHARED_SEMANTIC_PROTOCOL,summaryFromServer} from './semantic-v2-summary.mjs';

export const SIX_CENTERS=Object.freeze(['listening','expression','curiosity','flexibility','reciprocity','rhythm']);
const RATIO=new Set(['expression','curiosity']),MIN_VOTES=3;
const zero=()=>({eligible:0,support:0,counter:0,a0:0,abstain:0,unavailable:0});

export function roomSemantics(fact,roomId,owner){
 const max=fact?.coverage?.messages;
 return fact?.roomId===roomId&&fact.status==='factual-only'&&Number.isSafeInteger(max)?
  readSemanticV2Summary(fact.productSemanticV2,{roomId,owner,maxMessages:max}):null;
}

export function readRoomSemantics(roomIds,owner,localFacts){
 const byRoom=new Map(localFacts.filter(Boolean).map(f=>[f.roomId,f]));
 return roomIds.map(roomId=>roomSemantics(byRoom.get(roomId),roomId,owner));
}

export function latestSemanticRoomIds(sources){
 return [...new Set(sources.filter(s=>typeof s?.roomId==='string'&&Number.isSafeInteger(s.endedAtMs)&&
  s.endedAtMs>0&&s.messageCount>0).sort((a,b)=>b.endedAtMs-a.endedAtMs||
  (a.roomId<b.roomId?-1:a.roomId>b.roomId?1:0)).map(s=>s.roomId))];
}
export async function recoverPendingSemanticFact({id,owner,store,call,isCurrent}){
 if(!isCurrent())return null;
 const request={protocol:SHARED_SEMANTIC_PROTOCOL,roomId:id};
 const recovered=await call({...request,op:'status'});
 if(!isCurrent()||recovered?.state!=='completed')return null;
 const summary=summaryFromServer(recovered.result,{roomId:id,owner});
 if(!summary||!await store.attachSemanticV2(id,summary)||!isCurrent())return null;
 void call({...request,op:'ack'}).catch(()=>{});
 return store.getFacts(id);
}

// Keep the first-three structural window intact; scan backwards until three
// usable AI results are found, including results recovered to an existing vault.
export async function readLatestSemanticFacts({sources,owner,getFacts,isCurrent,recover=null}){
 const out=[],rooms=latestSemanticRoomIds(sources);
 let recoveryBudget=6;
 for(let i=0;i<rooms.length&&out.length<3&&isCurrent();i+=12){
  const batch=rooms.slice(i,i+12);
  const facts=await Promise.all(batch.map(id=>getFacts(id).catch(()=>null)));
  if(!isCurrent())break;
  const verified=await Promise.all(batch.map(async(id,j)=>{
   let fact=facts[j];
   if(recover&&recoveryBudget>0&&fact?.roomId===id&&fact.status==='factual-only'&&fact.productSemanticPendingV1===true&&!fact.productSemanticV2){
    recoveryBudget--;
    fact=await recover(id,fact).catch(()=>null)??fact;
   }
   return roomSemantics(fact,id,owner)?fact:null;
  }));
  if(!isCurrent())break;
  out.push(...verified.filter(Boolean).slice(0,3-out.length));
 }
 return out;
}

export function projectSixCenters(view,{roomIds,owner,localFacts,consent=null,semanticFacts=null}){
 if(!view?.result?.centers)return view;
 const independent=Array.isArray(semanticFacts);
 const rooms=independent?readRoomSemantics([...new Set(semanticFacts.map(f=>f.roomId))].slice(0,3),owner,semanticFacts):
  readRoomSemantics(roomIds,owner,localFacts);
 const summaries=rooms.filter(Boolean);
 const centers={};
 for(const id of SEMANTIC_V2_CENTERS){
  if(!summaries.length){centers[id]={center:id,status:consent===false?'not-enabled':'ai-unavailable',value:null};continue;}
  const c=zero();for(const s of summaries)for(const k of Object.keys(c))c[k]+=s.centers[id][k];
  const ai={rooms:summaries.length,of:independent?3:roomIds.length,eligible:c.eligible};
  if(id==='flexibility'){centers[id]={center:id,status:c.support?'counted':'no-evidence',value:null,moments:c.support,counts:c,ai};continue;}
  const ratio=RATIO.has(id),denominator=ratio?c.support+c.a0:c.support+c.counter;
  const status=!denominator?'no-evidence':denominator<MIN_VOTES?'insufficient':'visible';
  const value=status!=='visible'?null:ratio?100*c.support/denominator:100*(c.support+1)/(denominator+2);
  centers[id]={center:id,status,value,values:value===null?null:{raw:value,laplace:value},denominator,counts:c,ratio,ai};
 }
 centers.reciprocity=view.result.centers.reciprocity;centers.rhythm=view.result.centers.rhythm;
 return {...view,semanticRooms:rooms.map(Boolean),result:{centers}};
}
