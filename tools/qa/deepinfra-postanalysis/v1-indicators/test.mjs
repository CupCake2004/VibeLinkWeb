import test from 'node:test';
import assert from 'node:assert/strict';
import {A0,calculateIndicators,ternaryMeasures,normalizeConfig} from '../../../../frontend/analysis/indicators/calculator.mjs';
import {mountIndicators,presentIndicator} from '../../../../frontend/analysis/indicators/presentation.mjs';
import {demonstration,mathControl,DEMO_PRIORS,LISTENING_PAIRS,pairedIndicatorInput,assessListeningPair} from './fixtures.mjs';
import {singleLabelDiagnostic} from './diagnostic.mjs';
import {betaUniform,wilson95} from '../participant-indicator-uncertainty-qa.mjs';

const approx=(x,y)=>assert(Math.abs(x-y)<1e-10,`${x} != ${y}`);
test('raw, Laplace and Wilson match the historical offline arithmetic; Wilson never sees virtual votes',()=>{
  for(const [s,c] of [[0,0],[0,4],[1,0],[2,1],[3,0],[6,4],[100,20]]){
    const a=ternaryMeasures(s,c),b=ternaryMeasures(s,c,{alpha:2,beta:4});
    assert.equal(a.bayesian,a.laplace);assert.equal(a.laplace,betaUniform(s,c).percentage);
    assert.deepEqual(a.wilson,b.wilson);
    if(a.wilson)a.wilson.forEach((v,i)=>approx(v,wilson95(s,c).intervalPercent[i]));
    else assert.deepEqual(a,{raw:null,laplace:null,bayesian:null,wilson:null});
  }
  assert.equal(ternaryMeasures(6,4,{alpha:3,beta:2}).bayesian,60);
  approx(ternaryMeasures(1,1,{alpha:Number.MAX_VALUE,beta:Number.MAX_VALUE}).bayesian,50);
});

test('priors are positive finite numbers and are mapped separately; both thresholds and counts are validated',()=>{
  for(const alpha of [0,-1,Infinity,NaN,'1',null])assert.throws(()=>normalizeConfig({priors:{repair:{alpha,beta:1}}}),/invalid-bayesian/);
  assert.throws(()=>normalizeConfig({minimum:2.5}),/minimum/);
  assert.throws(()=>normalizeConfig({priors:{expression:{alpha:1,beta:1}}}),/center-priors/);
  assert.throws(()=>ternaryMeasures(-1,1),/counts/);
  const x=calculateIndicators(demonstration('Ada'),{priors:DEMO_PRIORS}).centers;
  assert.notDeepEqual(x.clarity.prior,x.listening.prior);
  assert.notEqual(x.clarity.values.bayesian,x.clarity.values.laplace);
});

test('binding checks deduplicate identical rows and reject conflicts, foreign rows and duplicate planned IDs',()=>{
  const input=mathControl('SSS'),r=input.observations[0];
  assert.equal(calculateIndicators({...input,observations:[...input.observations,{...r}]}).centers.listening.counts.support,3);
  for(const copy of [{...r,owner:'P1'},{...r,conversationId:'other'},{...r,contributionId:'unknown'}]){
    assert.throws(()=>calculateIndicators({...input,observations:[...input.observations,copy]}),/binding/);
  }
  assert.throws(()=>calculateIndicators({...input,observations:[...input.observations,{...r,outcome:'counter'}]}),/conflicting/);
  assert.throws(()=>calculateIndicators({...input,contributions:['c0','c0']}),/planned/);
});

test('zero observed, no evidence and incomplete are distinct; raw 0 differs from adjusted',()=>{
  const read=codes=>calculateIndicators(mathControl(codes)).centers.listening;
  const zero=read('CCC');assert.equal(zero.values.raw,0);assert.equal(zero.value,20);
  assert.equal(presentIndicator(zero).label,'20% ajustat');assert.equal(presentIndicator(zero).description,'0 din 3 situații evaluate');
  assert.equal(read('AAI').status,'no-evidence');assert.equal(read('AAI').values.laplace,null);
  assert.equal(read('SAA').status,'insufficient');assert.equal(presentIndicator(read('SAA')).note,'O observație favorabilă.');
  const partial=read('SSSMXI');assert.equal(partial.status,'incomplete');assert.equal(partial.value,null);assert.equal(partial.values.laplace,80);
  assert.deepEqual(partial.counts,{support:3,counter:0,abstain:0,a0:0,inconclusive:1,missing:1,invalid:1});
  assert.equal(partial.available,4);
  assert.equal(calculateIndicators(mathControl('SS'),{minimum:2}).centers.listening.value,75);
});

test('Expression requires explicit evaluable-without-position; generic abstention is not A0',()=>{
  const read=codes=>calculateIndicators(mathControl(codes,'expression')).centers.expression;
  const x=read('SS0AAI');assert.equal(x.denominator,3);assert.equal(x.counts.abstain,3);assert.equal(x.counts.a0,1);
  approx(x.value,100*2/3);assert.equal(x.values.laplace,null);assert.equal(read('AAA').value,null);
  assert.equal(read('000').value,0);assert.throws(()=>read('SSSC'),/invalid-center-outcome/);
  assert.equal(A0,'evaluable-without-own-position');
});

test('same fictional conversation, two separate participant results; factual timing and shares use unchanged modules',()=>{
  const ada=calculateIndicators(demonstration('Ada')),dan=calculateIndicators(demonstration('Dan'));
  assert.equal(ada.conversationId,dan.conversationId);assert.notEqual(ada.owner,dan.owner);
  assert.equal(Object.keys(ada.centers).length,8);
  assert.deepEqual([ada.centers.expression.value,dan.centers.expression.value],[60,40]);
  assert.deepEqual([ada.centers.reciprocity.value,dan.centers.reciprocity.value],[50,50]);
  assert.deepEqual([ada.centers.reciprocity.messages,dan.centers.reciprocity.messages],[6,5]);
  assert.deepEqual([ada.centers.rhythm.value,dan.centers.rhythm.value],[11,9]);
  assert.deepEqual([ada.centers.rhythm.samples,dan.centers.rhythm.samples],[4,5]);
  assert.equal(dan.centers.listening.status,'incomplete');assert.equal(ada.centers.reflection.status,'no-evidence');
  assert.equal(ada.centers.repair.status,'insufficient');
  assert.equal(calculateIndicators(mathControl('SSS')).centers.rhythm.status,'unavailable');
});

test('6/10 Laplace 58.3% and single S↔C flips to 50% or 66.7%; keep the full precision in the meter',()=>{
  const input=mathControl('SSSSSSCCCC'),before=structuredClone(input),diag=singleLabelDiagnostic(input).listening.comparisons.laplace;
  assert.deepEqual(input,before);
  approx(diag.base,58.33333333333333);
  const flips=diag.cases.filter(x=>[x.from,x.to].every(k=>k==='support'||k==='counter'));
  approx(flips.find(x=>x.from==='support').bar,50);approx(flips.find(x=>x.from==='counter').bar,100*8/12);
  assert(diag.cases.every(x=>x.analyticalDeltaPP!==null));
  const row=calculateIndicators(input).centers.listening;
  assert.equal(presentIndicator(row).label,'58,3% ajustat');assert.equal(presentIndicator(row).bar,row.values.laplace);
  assert.equal(presentIndicator(row,'en').label,'58.3% adjusted');
});

test('3/3→2/3 is 80→60 and S→abstain hides the bar; the inverse can reveal it',()=>{
  const d=singleLabelDiagnostic(mathControl('SSS')).listening.comparisons.laplace;
  assert.equal(d.base,80);assert.deepEqual(d.staysVisibleRange,[60,60]);assert.equal(d.disappears,3);
  assert.equal(d.cases[0].deltaPP,-20);assert(d.cases.every(x=>x.textChanged));
  assert.equal(d.cases.find(x=>x.to==='abstain').analyticalDeltaPP,-5);
  assert.equal(singleLabelDiagnostic(mathControl('SSA')).listening.comparisons.laplace.appears,2);
});

test('diagnostic never mutates technical or ambiguous cells; Expression only flips support↔A0',()=>{
  const d=singleLabelDiagnostic(mathControl('SS0AMXI','expression')).expression.comparisons.raw;
  assert.equal(d.cases.length,3);assert(d.cases.every(x=>['support','A₀'].includes(x.to)&&x.transition==='remains-hidden'));
  assert.deepEqual(singleLabelDiagnostic(mathControl('MXI')).listening.comparisons.laplace.cases,[]);
});

test('controlled pairs: fixed A evidence, same B, both labels and independent grounding checks required',()=>{
  for(const p of LISTENING_PAIRS){
    assert.equal(assessListeningPair(p.id,null).status,'not-measured');
    const review=Object.fromEntries(p.cases.map(c=>[c.id,{outcome:c.outcome,reason:'synthetic QA test only',
      aEvidence:c.decisive,bEvidence:p.b,reviewedGrounding:true}]));
    assert.equal(assessListeningPair(p.id,review).status,'pass');
    const failed=structuredClone(review);failed[p.cases[1].id].aEvidence=p.cases[0].decisive;
    assert.equal(assessListeningPair(p.id,failed).status,'fail');
    failed[p.cases[1].id]={...review[p.cases[1].id],reviewedGrounding:false};
    assert.equal(assessListeningPair(p.id,failed).status,'fail');
    failed[p.cases[1].id]={...review[p.cases[1].id],outcome:p.cases[0].outcome};
    assert.equal(assessListeningPair(p.id,failed).status,'fail');
    assert.deepEqual(p.cases.map(c=>calculateIndicators(pairedIndicatorInput(p.id,c.id)).centers.listening.value),
      [80,p.cases[1].outcome==='counter'?60:null]);
  }
});

test('view renders one participant, exact meter, a status with no meter and no QA/prose in the DOM',()=>{
  const make=tag=>({tag,children:[],dataset:{},attrs:{},textContent:'',append(...parts){this.children.push(...parts);},
    replaceChildren(...parts){this.children=parts;},setAttribute(k,v){this.attrs[k]=v;}});
  const root=make('section');root.ownerDocument={createElement:make};
  mountIndicators(root,calculateIndicators(mathControl('SSSSSSCCCC')));
  const get=c=>root.children.find(n=>n.dataset.center===c),meter=get('listening').children.find(n=>n.tag==='meter');
  assert.equal(meter.value,100*7/12);assert.equal(meter.attrs['aria-valuetext'],'58,3% ajustat · 6 din 10 situații evaluate');
  mountIndicators(root,calculateIndicators(demonstration('Dan')),{lang:'en'});
  assert.equal(root.children.length,8);assert(!get('listening').children.some(n=>n.tag==='meter'));
  assert(get('listening').children.some(n=>n.textContent==='Analysis incomplete: 4 of 5 results available.'));
  assert(!JSON.stringify(root).includes('rawAnalysis'));
});
