import {deriveStructuralObservations} from '../structural-observations.mjs';

export const TERNARY=Object.freeze(['clarity','continuity','listening','repair','reflection']);
export const CENTERS=Object.freeze(['clarity','continuity','listening','expression','repair','reflection','reciprocity','rhythm']);
export const SEMANTIC=Object.freeze(CENTERS.slice(0,6));
export const FORMULAS=Object.freeze(['raw','laplace','bayesian']);
export const A0='evaluable-without-own-position';
const OUTCOMES=['support','counter','abstain','inconclusive','technical-missing','technical-invalid'];
const Z=1.959963984540054;
const require=(ok,message)=>{if(!ok)throw new TypeError(message);};
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const count=n=>Number.isSafeInteger(n)&&n>=0;
const id=x=>typeof x==='string'&&x.trim().length>0;

// Same raw-count estimator as participant-indicator-uncertainty-qa; independent of the prior.
export function ternaryMeasures(S,C,{alpha=1,beta=1}={}){
  const n=S+C;
  require(count(S)&&count(C)&&Number.isSafeInteger(n+2),'invalid-indicator-counts');
  require(positive(alpha)&&positive(beta),'invalid-bayesian-prior');
  if(!n)return {raw:null,laplace:null,bayesian:null,wilson:null};
  const p=S/n,z2=Z*Z,d=1+z2/n,m=(p+z2/(2*n))/d,h=Z*Math.sqrt(p*(1-p)/n+z2/(4*n*n))/d;
  const total=n+alpha+beta,scale=Math.max(alpha,beta);
  const posterior=Number.isFinite(total)?(S+alpha)/total:(S/scale+alpha/scale)/(n/scale+alpha/scale+beta/scale);
  const laplace=100*(S+1)/(n+2);
  return {raw:100*S/n,laplace,bayesian:alpha===1&&beta===1?laplace:100*posterior,
    wilson:[S===0?0:100*Math.max(0,m-h),C===0?100:100*Math.min(1,m+h)]};
}

export function normalizeConfig({minimum=3,priors={}}={}){
  require(count(minimum)&&minimum>=1,'invalid-indicator-minimum');
  require(priors&&typeof priors==='object'&&!Array.isArray(priors)&&Object.keys(priors).every(c=>TERNARY.includes(c)),'invalid-center-priors');
  return {minimum,priors:Object.fromEntries(TERNARY.map(c=>{
    const p=Object.hasOwn(priors,c)?priors[c]:{alpha:1,beta:1};
    require(positive(p?.alpha)&&positive(p?.beta),'invalid-bayesian-prior');
    return [c,{alpha:p.alpha,beta:p.beta}];
  }))};
}

export function calculateIndicators(input,config){
  const {conversationId,owner,contributions,observations,turns}=input;
  const {minimum,priors}=normalizeConfig(config);
  require(id(conversationId)&&id(owner)&&Array.isArray(contributions)&&Array.isArray(observations),'invalid-indicator-input');
  const planned=new Set(contributions);
  require(planned.size===contributions.length&&contributions.every(id),'invalid-planned-contributions');
  const indexed=new Map(SEMANTIC.map(c=>[c,new Map()]));
  for(const row of observations){
    const {center,contributionId,outcome,abstainReason}=row;
    require(row.conversationId===conversationId&&row.owner===owner&&planned.has(contributionId)&&indexed.has(center),'indicator-binding-mismatch');
    require(OUTCOMES.includes(outcome)&&!(center==='expression'&&outcome==='counter'),'invalid-center-outcome');
    require(abstainReason==null||outcome==='abstain'&&id(abstainReason),'invalid-abstain-reason');
    require(abstainReason!==A0||center==='expression','a0-only-for-expression');
    const r={outcome,abstainReason:abstainReason??null},index=indexed.get(center),old=index.get(contributionId);
    require(!old||old.outcome===r.outcome&&old.abstainReason===r.abstainReason,'conflicting-indicator-observation');
    index.set(contributionId,r);
  }
  const centers=Object.fromEntries(SEMANTIC.map(center=>{
    const index=indexed.get(center),c={support:0,counter:0,abstain:0,a0:0,inconclusive:0,missing:0,invalid:0};
    for(const key of planned){
      const r=index.get(key),outcome=r?.outcome;
      if(!r||outcome==='technical-missing')c.missing++;
      else if(outcome==='technical-invalid')c.invalid++;
      else {c[outcome]++;if(outcome==='abstain'&&r.abstainReason===A0)c.a0++;}
    }
    const expression=center==='expression',n=c.support+(expression?c.a0:c.counter);
    const values=expression?{raw:n?100*c.support/n:null,laplace:null,bayesian:null,wilson:null}:ternaryMeasures(c.support,c.counter,priors[center]);
    const technical=c.missing+c.invalid;
    const status=technical?'incomplete':n===0?'no-evidence':n<minimum?'insufficient':'visible';
    return [center,{center,status,counts:c,planned:planned.size,available:planned.size-technical,denominator:n,
      value:status==='visible'?values[expression?'raw':'laplace']:null,values,prior:priors[center]??null}];
  }));
  const facts=deriveStructuralObservations({ownerUid:owner,turns});
  const r=facts.reciprocity,t=facts.rhythm?.selfReplyTiming??null;
  const reciprocalStatus=!r?'unavailable':r.bothSpeakersObserved?'visible':r.self.turns+r.partner.turns?'one-speaker':'no-evidence';
  centers.reciprocity={center:'reciprocity',status:reciprocalStatus,value:reciprocalStatus==='visible'?r.ownTurnShare*100:null,
    ownTurns:r?.self.turns??null,totalTurns:r?r.self.turns+r.partner.turns:null,messages:r?.self.messages??null};
  const timingStatus=!facts.rhythm?'unavailable':!t?'no-evidence':t.samples<minimum?'insufficient':'visible';
  centers.rhythm={center:'rhythm',status:timingStatus,value:timingStatus==='visible'?t.medianMs/1000:null,
    samples:t?.samples??0,iqrSeconds:timingStatus==='visible'&&t.iqrMs!==null?t.iqrMs/1000:null};
  return {conversationId,owner,minimum,centers};
}
