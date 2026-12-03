import {initialDensity,updateDensity,traceExpectation,projector} from '../correction-memory/extension/omega-v2.mjs';

// These are new QA axes: the historic vectorFromObservation contains the
// generator's verdict and must NOT be used by this ranker.
const stop=new Set('este fost după dupa care cât the this that will with from only before after mai sunt prin pentru were when your have says spus apoi'.split(' '));
const words=s=>new Set((s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]{3,}/gu)??[]).filter(t=>!stop.has(t)));
const msg=m=>m.parts.map(p=>p.text).join(' ');
const transportCue=/\b(?:only after|only once|do not|before|until|numai dupa|nu publica|pana|inainte|which|wh[oay]|cine|cand|does|must|what)\b|\?/u;
const fold=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
const directions=[1,.8,.25,1,.65], effect=projector(directions), lambda=.35;

// Pure: only original texts, positions and authors enter. No verdict, model
// selected sources, editorial label, or truth IDs may enter this function.
export function rankProofPassages(target){
 const b=target.prefix.filter(m=>target.B.includes(m.id)), first=b[0], bText=b.map(msg).join(' '), bWords=words(bText);
 const candidates=first?target.prefix.filter(m=>m.position<first.position).map(m=>{
  const aWords=words(msg(m)), shared=[...aWords].filter(w=>bWords.has(w));
  const overlap=shared.length/Math.max(1,Math.min(aWords.size,bWords.size)), recency=1/(first.position-m.position);
  const vector=[1,Number(m.author!==target.author),recency,overlap,Number(shared.length>0&&transportCue.test(fold(msg(m))))];
  const score=diagonal=>traceExpectation(effect,updateDensity(initialDensity(),vector,lambda,{diagonal}).after);
  return {id:m.id,position:m.position,author:m.author,shared,vector,
   scores:{simple:.7*overlap+.3*recency,diagonal:score(true),full:score(false)}};
 }):[];
 const ranking=Object.fromEntries(['simple','diagonal','full'].map(mode=>[mode,[...candidates].sort((a,b)=>b.scores[mode]-a.scores[mode]||a.position-b.position).map(x=>x.id)]));
 return {target:target.id,axes:['B-present','other-author','proximity','text-overlap','shared-content-with-relation-cue'],
  lambda,directions,candidates,ranking,hasVerdictAuthority:false};
}

export function evaluateProofRanking(cases,precomputed,policy){
 const rows=[];
 for(const x of cases){
  const id=x.target.key, result=precomputed.get(id),prior=x.gold.proof.filter(p=>!x.target.B.includes(p));
  if(!prior.length)continue;
  const misses=Object.fromEntries(Object.entries(result.ranking).map(([mode,rank])=>{
   const ranks=prior.map(p=>rank.indexOf(p)+1).filter(n=>n>0), best=ranks.length?Math.min(...ranks):0;
   return [mode,{top1:best===1,top2:best>0&&best<=2,reciprocalRank:best?1/best:0,
    allRequiredInTop2:prior.every(p=>rank.slice(0,2).includes(p))}];
  }));
  rows.push({id,language:x.language,center:x.center,prior,ranking:result,measures:misses});
 }
 const group=r=>Object.fromEntries(['simple','diagonal','full'].map(m=>[m,{size:r.length,
  top1Count:r.filter(x=>x.measures[m].top1).length,top2Count:r.filter(x=>x.measures[m].top2).length,
  allRequiredInTop2:r.filter(x=>x.measures[m].allRequiredInTop2).length,
  mrr:r.length?r.reduce((sum,x)=>sum+x.measures[m].reciprocalRank,0)/r.length:null}]));
 const total=group(rows),byLanguage={ro:group(rows.filter(r=>r.language==='ro')),en:group(rows.filter(r=>r.language==='en'))};
 const ambiguous=rows.filter(r=>r.ranking.candidates.length>1);
 const contested=group(ambiguous),isBetter=contested.full.size>0&&
  (contested.full.top1Count-Math.max(contested.simple.top1Count,contested.diagonal.top1Count))/contested.full.size>=policy.omegaTop1MinGain&&
  Object.values(byLanguage).every(g=>g.full.top1Count>=Math.max(g.simple.top1Count,g.diagonal.top1Count));
 return {measure:'ranking only; hits vs frozen eligible message IDs',noVerdicts:true,total,byLanguage,contested,
  measuredRankingCriterionPassed:isBetter,approvalImpact:null,
  decision:isBetter?'QA-only: ranking advantage observed; false approvals not measured':'QA-only: no demonstrated ranking advantage',
  rows};
}
