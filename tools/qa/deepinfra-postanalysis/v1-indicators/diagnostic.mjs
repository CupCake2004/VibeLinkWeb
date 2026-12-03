import {A0,calculateIndicators,FORMULAS,SEMANTIC} from '../../../../frontend/analysis/indicators/calculator.mjs';
import {presentIndicator} from '../../../../frontend/analysis/indicators/presentation.mjs';

const changes=r=>r.center==='expression'?
  r.outcome==='support'?[{outcome:'abstain',abstainReason:A0}]:r.outcome==='abstain'&&r.abstainReason===A0?[{outcome:'support',abstainReason:null}]:[]:
  r.outcome==='support'||r.outcome==='counter'?[{outcome:r.outcome==='support'?'counter':'support',abstainReason:null},{outcome:'abstain',abstainReason:null}]:
    r.outcome==='abstain'?['support','counter'].map(outcome=>({outcome,abstainReason:null})):[];
const range=values=>values.length?[Math.min(...values),Math.max(...values)]:null;
const text=v=>[v.status,v.description,v.note].join('|');
const tag=r=>r.outcome==='abstain'&&r.abstainReason===A0?'A₀':r.outcome;

export function singleLabelDiagnostic(input,config,{lang='ro'}={}){
  const result=calculateIndicators(input,config),seen=new Set();
  const edits=Object.fromEntries(SEMANTIC.map(c=>[c,[]]));
  for(const r of input.observations){
    const key=JSON.stringify([r.center,r.contributionId]);if(seen.has(key))continue;seen.add(key);
    for(const change of changes(r)){
      const {center,contributionId}=r;
      const observations=input.observations.map(o=>o.center===center&&o.contributionId===contributionId?{...o,...change}:o);
      const after=calculateIndicators({...input,observations},config).centers[center];
      edits[center].push({contributionId,from:tag(r),to:tag(change),after});
    }
  }
  return Object.fromEntries(SEMANTIC.map(center=>{
    const before=result.centers[center],methods=center==='expression'?['raw']:FORMULAS;
    const comparisons=Object.fromEntries(methods.map(formula=>{
      const b=presentIndicator(before,lang,formula),base=b.bar;
      const cases=edits[center].map(({after,...edit})=>{
        const a=presentIndicator(after,lang,formula),bar=a.bar;
        const transition=base===null?bar===null?'remains-hidden':'appears':bar===null?'disappears':'remains-visible';
        return {...edit,value:after.values[formula],wilson:after.values.wilson,bar,deltaPP:bar!==null&&base!==null?bar-base:null,
          analyticalDeltaPP:before.values[formula]!==null&&after.values[formula]!==null?after.values[formula]-before.values[formula]:null,
          transition,textChanged:text(a)!==text(b),labelChanged:a.label!==b.label,beforeText:b.description,afterText:a.description};
      });
      const movements=cases.flatMap(c=>c.deltaPP===null?[]:[c.deltaPP]);
      return [formula,{base,rawBase:before.values[formula],staysVisibleRange:range(cases.flatMap(c=>c.transition==='remains-visible'?[c.bar]:[])),
        visibleAfterRange:range(cases.flatMap(c=>c.bar===null?[]:[c.bar])),deltaRangePP:range(movements),
        maxAbsPP:movements.length?Math.max(...movements.map(Math.abs)):null,appears:cases.filter(c=>c.transition==='appears').length,
        disappears:cases.filter(c=>c.transition==='disappears').length,textChanges:cases.filter(c=>c.textChanged).length,cases}];
    }));
    return [center,{before,comparisons}];
  }));
}
