// Offline ablation only. A real-valued special case of the proposed operator.
// No imports from the request builder, calculator, or UI.
import assert from 'node:assert/strict';

export const FEATURE_TYPES=Object.freeze(['condition-present','observable-treatment','explicit-mismatch','same-author-revision']);
const dim=FEATURE_TYPES.length;
const grid=fn=>Array.from({length:dim},(_,i)=>Array.from({length:dim},(_,j)=>fn(i,j)));
const ownerKey=({roomId,owner,center})=>JSON.stringify([roomId,owner,center]);
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const unit=v=>{const d=Math.hypot(...v);return d?v.map(x=>x/d):null;};
const states=new Set(['support','counter','abstain','inconclusive']);
const centers=new Set(['clarity','continuity','listening','expression','repair','reflection']);

function vector(target,signals){
 assert(Array.isArray(signals),'omega-features-required');
 const v=Array(dim).fill(0),seen=new Set();
 for(const {kind,weight=1,sources} of signals){
  const k=FEATURE_TYPES.indexOf(kind);
  assert(k>=0&&!seen.has(kind)&&Number.isFinite(weight)&&weight>0&&weight<=1,'omega-invalid-feature');
  seen.add(kind);
  assert(Array.isArray(sources)&&sources.length&&new Set(sources.map(x=>x.id)).size===sources.length,'omega-unbound-feature');
  for(const {id,author,role} of sources){
   const m=target.prefix.find(x=>x.id===id),actual=target.B.includes(id)?'b':target.A.includes(id)?'a':'history';
   assert(m&&m.author===author&&actual===role,'omega-source-outside-role-or-prefix');
  }
  // An actionable feature must be tied to the target, not just old history.
  if(kind!=='condition-present')assert(sources.some(s=>target.B.includes(s.id)),'omega-history-is-not-current-evidence');
  v[k]=weight;
 }
 return v;
}

export function createOmega({mode='off',lambda=.35}={}){
 assert(['off','diagonal','full'].includes(mode)&&Number.isFinite(lambda)&&lambda>0&&lambda<=1,'omega-invalid-config');
 const store=new Map();
 return {
  step({plan,target,center,verdict,signals=[]},relation){
   assert(plan.source.mode==='fictional-replay'&&plan.targets.includes(target)&&centers.has(center),'omega-target-not-bound');
   assert(states.has(verdict)||['technical-missing','technical-invalid'].includes(verdict),'omega-unknown-outcome');
   assert(Array.isArray(relation)&&relation.length===dim&&relation.every(x=>Number.isFinite(x)&&Math.abs(x)<=1)&&unit(relation),
    'omega-invalid-effect');
   const key=ownerKey({roomId:plan.source.id,owner:target.author,center}),index=plan.targets.indexOf(target);
   const p=store.get(key)??{digest:plan.source.snapshotDigest,last:-1,matrix:grid((i,j)=>i===j?1/dim:0)};
   assert.equal(p.digest,plan.source.snapshotDigest,'omega-snapshot-changed');
   assert(index>p.last,'omega-repeated-or-out-of-order-target');
   const v=vector(target,signals),current=unit(v),effect=unit(relation);
   const eligible=(verdict==='support'||verdict==='counter')&&current&&signals.some(s=>s.sources.some(x=>target.B.includes(x.id)));
   if(!eligible){store.set(key,{...p,last:index});return {updated:false,score:null,state:structuredClone(p.matrix)};}
   if(mode==='off'){store.set(key,{...p,last:index});return {updated:false,score:dot(effect,current)**2,state:null};}
   const matrix=grid((i,j)=>mode==='diagonal'&&i!==j?0:(1-lambda)*p.matrix[i][j]+lambda*current[i]*current[j]);
   store.set(key,{...p,last:index,matrix});
   const score=effect.reduce((sum,vi,i)=>sum+vi*dot(matrix[i],effect),0);
   return {updated:true,score,state:structuredClone(matrix)};
  },
 };
}

// Both messages and alternative A candidates are drawn from the real eligible
// prefix; a deliberately new counterfactual requires a different QA fixture.
export function contrast({plan,target,actualId,alternativeIds,relation,score,threshold=.1}){
 assert(plan.source.mode==='fictional-replay'&&plan.targets.includes(target)&&target.A.includes(actualId),'omega-real-a-not-bound');
 assert(typeof score==='function'&&typeof relation==='string'&&relation.length>0&&Number.isFinite(threshold)&&threshold>=0&&threshold<=1,
  'omega-invalid-contrast-config');
 assert(Array.isArray(alternativeIds)&&alternativeIds.length>=1&&new Set(alternativeIds).size===alternativeIds.length&&
  alternativeIds.every(id=>id!==actualId&&target.prefix.some(m=>m.id===id&&m.author!==target.author)&&!target.B.includes(id)),
  'omega-invalid-alternative-a');
 const read=id=>{
  const a=target.prefix.find(m=>m.id===id),b=target.prefix.filter(m=>target.B.includes(m.id));
  const s=score({a,b,relation});assert(Number.isFinite(s)&&s>=0&&s<=1,'omega-invalid-contrast-score');return s;
 };
 const actual=read(actualId),alternatives=alternativeIds.map(id=>({id,score:read(id)}));
 const delta=actual-Math.max(...alternatives.map(x=>x.score));
 return {actual,alternatives,delta,ambiguous:delta<threshold,changesVerdict:false};
}
