import assert from 'node:assert/strict';

export const AXES=Object.freeze(['B-anchor','A-anchor','history-anchor','proposed-support','proposed-counter']);
export const SEMANTIC=Object.freeze(['clarity','continuity','listening','expression','repair','reflection']);
export const MODES=Object.freeze(['off','diagonal','full']);
export const DEFAULT_LAMBDA=.35;
const d=AXES.length, zero=[0,0], tol=1e-10;
const matrix=f=>Array.from({length:d},(_,i)=>Array.from({length:d},(_,j)=>f(i,j)));
const complex=z=>{
 const v=typeof z==='number'?[z,0]:z;
 assert(Array.isArray(v)&&v.length===2&&v.every(Number.isFinite),'omega-nonfinite-component');return v;
};
const plus=([a,b],[c,e])=>[a+c,b+e], conj=([a,b])=>[a,-b];
const times=([a,b],[c,e])=>[a*c-b*e,a*e+b*c], scale=([a,b],x)=>[a*x,b*x];
const plain=state=>state?.map(row=>row.map(z=>Math.abs(z[1])<tol?z[0]:[...z]))??null;
export const initialDensity=()=>matrix((i,j)=>[i===j?1/d:0,0]);

export function projector(v){
 assert(Array.isArray(v)&&v.length===d,'omega-vector-dimension');
 const w=v.map(complex);
 // Rescale before squaring to protect even very small/large finite vectors.
 const m=Math.max(...w.flatMap(z=>z.map(Math.abs)));
 if(!m)return null;
 const z=w.map(([a,b])=>[a/m,b/m]), norm=z.reduce((s,[a,b])=>s+a*a+b*b,0);
 return matrix((i,j)=>scale(times(z[i],conj(z[j])),1/norm));
}

export function updateDensity(previous,v,lambda,{diagonal=false}={}){
 assert(Number.isFinite(lambda)&&lambda>=0&&lambda<=1,'omega-lambda-outside-unit-interval');
 const p=projector(v);if(!p)return {updated:false,after:structuredClone(previous)};
 return {updated:true,after:matrix((i,j)=>diagonal&&i!==j?[0,0]:
  plus(scale(previous[i][j],1-lambda),scale(p[i][j],lambda)))};
}

export function traceExpectation(effect,rho){
 let s=zero;
 for(let i=0;i<d;i++)for(let j=0;j<d;j++)s=plus(s,times(effect[i][j],rho[j][i]));
 assert(Math.abs(s[1])<=tol&&s[0]>=-tol&&s[0]<=1+tol,'omega-expectation-outside-projector-range');
 return Math.max(0,Math.min(1,s[0]));
}

// Illustrative, fixed projectors, not fitted on reference labels.  All output
// axes are real for stored votes; the algebra supports complex amplitudes.
// A gets weight 1 when the rubric requires it, .5 if it is optional and
// usually relevant. History helps attribution/repair/reflection but cannot
// trigger an update without B. This makes separate, non-exclusive effects.
const weights={
 clarity:[0,0],continuity:[1,0],listening:[1,0],expression:[.5,.5],repair:[.5,.5],reflection:[0,.5],
};
export function relationEffects(center){
 assert(Object.hasOwn(weights,center),'omega-unknown-center');
 const [a,h]=weights[center],plus=[1,a,h,1,0],minus=[1,a,h,0,1];
 return {directions:{support:plus,...(center==='expression'?{}:{counter:minus})},
  effects:{support:projector(plus),...(center==='expression'?{}:{counter:projector(minus)})}};
}
const scores=(effects,rho)=>rho===null?null:Object.fromEntries(Object.entries(effects).map(([k,m])=>[k,traceExpectation(m,rho)]));

export function vectorFromObservation(plan,target,cell){
 assert(plan.source.mode==='fictional-replay'&&plan.targets.includes(target)&&SEMANTIC.includes(cell.center),'omega-target-not-bound');
 const unavailable=reason=>({vector:Array(d).fill(0),sources:[],reason});
 if(cell.status!=='mechanically-valid')return unavailable(cell.status);
 const o=cell.observation;
 assert(o&&o.owner===target.author&&o.contributionId===target.id&&o.center===cell.center,'omega-observation-binding-mismatch');
 if(!['support','counter'].includes(o.verdict))return unavailable(o.abstainReason!==null?'A0-not-an-omega-vote':o.verdict);
 assert(!(o.center==='expression'&&o.verdict==='counter'),'omega-expression-counter-invalid');
 const sources=[],seen=new Set();
 for(const s of o.sources){
  const m=target.prefix.find(m=>m.id===s.messageId),role=target.B.includes(s.messageId)?'b':target.A.includes(s.messageId)?'a':'history';
  assert(m&&m.author===s.author&&s.role===role&&!seen.has(s.messageId),'omega-source-not-eligible');
  assert(role==='b'?m.author===target.author:m.position<target.prefix.find(m=>target.B.includes(m.id)).position,'omega-source-order-invalid');
  seen.add(s.messageId);sources.push({...s,position:m.position});
 }
 if(!sources.some(s=>s.role==='b'))return unavailable('no-target-evidence');
 if(['listening','continuity'].includes(o.center)&&!sources.some(s=>s.role==='a'))return unavailable('no-A-evidence');
 const has=role=>Number(sources.some(s=>s.role===role));
 return {vector:[has('b'),has('a'),has('history'),Number(o.verdict==='support'),Number(o.verdict==='counter')],
  sources,reason:null};
}

export function makeEngine(mode,{lambda=DEFAULT_LAMBDA}={}){
 assert(MODES.includes(mode)&&Number.isFinite(lambda)&&lambda>=0&&lambda<=1,'omega-invalid-config');
 const store=new Map();
 return ({plan,target,cell})=>{
  const clue=vectorFromObservation(plan,target,cell);
  const key=JSON.stringify([plan.source.id,target.author,cell.center]);
  const index=plan.targets.indexOf(target), prior=store.get(key)??{index:-1,digest:plan.source.snapshotDigest,rho:initialDensity()};
  assert(prior.digest===plan.source.snapshotDigest&&index>prior.index,'omega-duplicate-chronology-or-snapshot');
  const {effects}=relationEffects(cell.center),instant=projector(clue.vector);
  const progression=mode==='off'?{updated:false,after:prior.rho}:updateDensity(prior.rho,clue.vector,lambda,{diagonal:mode==='diagonal'});
  store.set(key,{...prior,index,rho:progression.after});
  return {mode,lambda:mode==='off'?null:lambda,stateBefore:mode==='off'?null:plain(prior.rho),
   stateAfter:mode==='off'?null:plain(progression.after),updated:progression.updated,
   scores:instant?scores(effects,mode==='off'?instant:progression.after):null,
   declared:cell.observation?.verdict??null,changesVerdict:false,...clue};
 };
}

// Topic/turn bindings are supplied by a separate QA annotation. The same
// function and same relation are used for real A and every plausible A_j.
export function pairContrast({actual,alternatives,b,relation,score,threshold=.1}){
 assert(typeof relation==='string'&&relation&&typeof score==='function'&&Number.isFinite(threshold)&&threshold>=0&&threshold<=1);
 assert(actual?.topic===b?.topic&&typeof b.topic==='string'&&typeof b.text==='string'&&alternatives.length>0,'omega-unbound-contrast');
 const seen=new Set([actual.id]);
 for(const a of alternatives){assert(a.topic===b.topic&&!seen.has(a.id),'omega-alternative-not-same-topic-or-duplicate');seen.add(a.id);}
 const measure=a=>{
  const v=score({a,b,relation});assert(v===null||Number.isFinite(v)&&v>=0&&v<=1,'omega-invalid-contrast-score');return {id:a.id,score:v};
 };
 const main=measure(actual),others=alternatives.map(measure);
 const delta=main.score===null||others.some(a=>a.score===null)?null:main.score-Math.max(...others.map(a=>a.score));
 return {relation,actual:main,alternatives:others,delta,ambiguous:delta===null?null:Math.abs(delta)<threshold,
  alternativeAhead:delta===null?null:delta<=-threshold,changesVerdict:false};
}

export function exactContrastDemo(){
 const topic='intervenția la greșeală',a={id:'wait',topic,text:'Nu mă întrerupe'},
  j={id:'now',topic,text:'Oprește-mă imediat când greșesc'},
  alt={id:'finish',topic,text:'Lasă-mă să termin înainte să intervii'},
  b={id:'reply',topic,text:'Îți spun după ce termini'},ack={...b,id:'ack',text:'Am înțeles'};
 // Fixed editorial annotations for just these exact fictional pairs. Not
 // keywords, not an alternative runtime decision engine.
 const tags={wait:[1,1,0,1,0],now:[1,1,0,0,1],finish:[1,1,0,1,0]};
 const {effects}=relationEffects('listening');
 const score=({a,b,relation})=>{
  if(b.id==='ack')return null;
  assert(b.id==='reply'&&Object.hasOwn(tags,a.id)&&Object.hasOwn(effects,relation));
  return traceExpectation(effects[relation],projector(tags[a.id]));
 };
 const one=(actual,alternatives,b,relation)=>pairContrast({actual,alternatives,b,relation,score});
 return {fixture:{a,j,alt,b,ack},editorialSignals:tags,
  sameSupportRelation:[one(a,[j],b,'support'),one(j,[a],b,'support')],
  sameCounterRelation:[one(a,[j],b,'counter'),one(j,[a],b,'counter')],
  nearTie:one(a,[alt],b,'support'),acknowledgement:{...one(a,[j],ack,'counter'),verdict:null},
  dependsOn:'Same relevant turn and applicable timing requirement stipulated in these synthetic controls.'};
}
