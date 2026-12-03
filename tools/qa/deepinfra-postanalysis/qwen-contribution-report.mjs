// Paired adapter for the existing event/claim QA protocol, not a runtime evaluator/filter.
import assert from 'node:assert/strict';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {blankReview as existingBlank} from './ca-comparison-review.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {sha} from './prepare-paired-details.mjs';
export const ARMS=['base','qwen'];
export const RULE={
 scope:'Same42 contributions from four fictional conversations;252 planned center cells per arm,147 positive/negative reference facets,36 important. The known/new tags describe the PREVIOUS CA cohort: ALL four conversations are now inspected development, not a new test of generalization. No Llama reexecution.',
 input:'Change only model in each actually executed Llama JSON body. System/user text, roles, A/B/history/IDs, policy2, minimal analysis schema, temperature0,top_p1,max_tokens2304,n1,streamfalse remain exact. No CA task, terminal instruction, demos, cross-request predictions, added top_k/min_p/thinking switches or text truncation.',
 matching:'Reuse participant/center/contribution/polarity/meaning matching and AI claim review. Alternative sufficient evidence is allowed. Exact quote matching is mechanical, not semantic truth. Duplicates count once, conflicts and mixed-center text remain visible. No vague statement covers multiple events. Verdict agreement alone is not integral correctness.',
 references:'Copy all252 references,147 events,36 priority flags,7 disputes and prior reference-issue notes unchanged. They never enter payloads, predictions or extraction/filter decisions. Reuse the fixed baseline review exactly, including weak explanations. New disagreements are documented, not relabeled automatically. AI relecture with references visible, not independent human validation.',
 denominators:'Full plan252 versus available fields for each arm;147 versus available positive/negative events; paired common cells/events alongside both complete plans. Historical base has249/252 automatic fields and146/147 event availability. The three baseline gaps remain unavailable, not abstain; Qwen-only output there is technical recovery, not demonstrated semantic correction of Llama. Negative/no-opportunity controls remain in claim review, not counted as recovered positive events.',
 advance:'Require42 complete usable Qwen replies and252 unambiguous sections, a completed AI review, and the same36 important events retained with no participant losing an important event. On paired mechanically available events, fully supported recovery cannot fall in any cohort/language/center stratum or participant; require STRICTLY MORE fully supported events in BOTH RO and EN. Base already has36/36 important: preserve, do not demand a nonexistent37th or silently reuse the previous CA-only strict-important-gain condition. Unjustified claims cannot increase globally or in any cohort/language/center on paired available cells; zero tolerated increase, not a post-result error allowance. No new actor/source/future-knowledge error versus base, no increase in conclusion/explanation contradictions, and no loss of an already correctly explained fixed sequence. All guards required; regressions/mixed gains mean not advanced. Candidate technical gaps or unfinished review mean inconclusive. A result depending on an unresolved reference issue is flagged inconclusive pending owner decision, not auto-adjudicated. Choosing the next QA candidate does not authorize app integration, extraction/calculators, product scores or another call.',
 reporting:'Report label direction, concrete explanation, relevant/sufficient evidence, integral event recovery, omissions, false assertions/false absences, actor/source/time errors, exact citations, duplicates and contradictions separately; each center,language,prior cohort,conversation and participant. Show gains/losses on identical cases, all source strings unchanged, and sum ALL requests for each complete conversation, not latency of one B. Historical/current serving-time differences are uncontrolled.',
 execution:'Exactly42 new serial owner-launched requests, one per frozen body; no retry/resume/fallback or paid repair. Complete invalid analysis/semantic mistakes are saved and serial processing continues. Stop on HTTP/transport/auth/schema/parameter errors, wrong model, incomplete/empty output, unknown usage, credential echo, guard/budget/lock/integrity/deadline failure. Retain known usage/cost even when rejecting the reply; unknown cost stays unknown, all historical reservations retained.',
 structural:'Same local Reciprocity/Rhythm calculators and existing synthetic-send facts; outside semantic denominator. No new formulas, scores, bars, real conversations, deploy, training or app changes.'
};
export function sections(c,rs){
 const rows=[...c.baselineSections];
 for(const q of c.manifest.requests){const r=rs.find(r=>r.request===q.id),t=c.targets.find(t=>t.key===q.target);
  for(const center of SEMANTIC){const s=r?.parsed?.sections?.[center],text=s?.status==='available'?s.fragments[0].text:null;
   rows.push({id:'qwen:'+q.conversationId+':'+q.author+':'+center+':'+q.target,arm:'qwen',conversationId:q.conversationId,cohort:q.cohort,language:q.inputLanguage,participant:q.author,center,target:q.target,
    status:s?.status??'technical-unavailable',text,sourceTextSha256:text===null?null:sha(text),fragments:s?.fragments??[],
    source:{request:q.id,requestSha256:q.body.sha256,receipt:'result-'+q.id+'.json',historical:false,formatStatus:r?.parsed?.status??'unavailable'},
    citationAudit:text===null?null:auditLiteralCitations(text,t.prefix)});
  }
 }assert.equal(rows.length,504);return rows;
}
export function reviewBlank(c,rows){
 const shape=existingBlank(c,[]);return {...shape,version:'qwen-base-contribution-review-1',manifestSha256:c.manifestSha??null,completed:false,
  provenance:'Fixed historical same-assistant AI baseline review; new Qwen review pending, references visible. No independent human validation.',
  sections:[...structuredClone(c.baselineReview.sections), ...rows.filter(r=>r.arm==='qwen').map(r=>({id:r.id,sourceTextSha256:r.sourceTextSha256,allAssertionsInspected:null,claims:null,note:null}))],
  events:[...structuredClone(c.baselineReview.events),...c.events.map(e=>({arm:'qwen',id:e.id,status:null,claimIds:[],meaningMatches:null,verdictCorrect:null,explanationCorrect:null,evidenceSufficient:null,actorAndSourceCorrect:null,note:null}))],
  sequences:[...structuredClone(c.baselineReview.sequences),...c.sequences.map(s=>({arm:'qwen',id:s.id,status:null,chronologyCorrect:null,actorsCorrect:null,concreteEvolution:null,claimIds:[],note:null}))],
  unchangedBaselineReviewSha256:c.baselineReview.sourceSha256,referenceIssueDependency:{depends:null,note:null},criterion:RULE.advance};
}
const fully=c=>c.correct&&c.explanationCorrect&&c.evidenceRelevant&&c.evidenceSufficient&&c.actorAndSourceCorrect&&!c.futureKnowledge&&!c.contradiction;
export function evaluate(c,rows,review){
 assert.equal(review.manifestSha256,c.manifestSha);assert.equal(review.completed,true,'semantic-review-not-complete');
 assert.equal(typeof review.referenceIssueDependency?.depends,'boolean','reference-dependency-not-reviewed');assert(typeof review.referenceIssueDependency.note==='string'&&review.referenceIssueDependency.note.trim());
 for(const field of ['sections','events','sequences'])assert.deepEqual(review[field].filter(x=>field==='sections'?x.id.startsWith('base:'):x.arm==='base'),c.baselineReview[field],'historical-review-changed');
 assert.equal(review.sections.length,504);assert.equal(new Set(review.sections.map(s=>s.id)).size,504);
 const claims=[];
 for(const r of rows){const s=review.sections.find(s=>s.id===r.id);assert(s);assert.equal(s.sourceTextSha256,r.sourceTextSha256);assert.equal(s.allAssertionsInspected,true);assert(Array.isArray(s.claims));
  if(r.text===null)assert.equal(s.claims.length,0);else assert(s.claims.length>0);
  for(const cl of s.claims){assert(Number.isInteger(cl.start)&&Number.isInteger(cl.end)&&cl.start>=0&&cl.end>cl.start&&cl.end<=r.text.length);assert.equal(r.text.slice(cl.start,cl.end),cl.text);assert(cl.text.trim());
   assert(['behavior','absence','generality'].includes(cl.kind));assert(['support','counter','abstain'].includes(cl.polarity));assert(r.center!=='expression'||cl.polarity!=='counter');
   for(const k of ['correct','explanationCorrect','evidenceRelevant','evidenceSufficient','actorAndSourceCorrect','futureKnowledge','contradiction','detailLost'])assert.equal(typeof cl[k],'boolean');
   const t=c.targets.find(t=>t.key===r.target);assert(Array.isArray(cl.messageIds)&&cl.messageIds.every(id=>t.eligible_ids.includes(id)),'review-cites-future');
   assert(Array.isArray(cl.referenceDisputeIds));for(const id of cl.referenceDisputeIds)assert(c.references.some(ref=>ref.id===id&&ref.referenceBoundary&&ref.conversationId===r.conversationId&&ref.center===r.center&&ref.author===r.participant));
   assert(typeof cl.note==='string'&&cl.note.trim());claims.push({...r,...cl,sectionId:r.id});
  }
 }
 assert.equal(new Set(claims.map(cl=>cl.id)).size,claims.length);
 for(const cl of claims){if(cl.duplicateOf!==null){const b=claims.find(b=>b.id===cl.duplicateOf);assert(b&&b.duplicateOf===null&&b.id!==cl.id&&b.arm===cl.arm&&b.conversationId===cl.conversationId&&b.participant===cl.participant&&b.center===cl.center);}
  if(cl.arm==='qwen'&&(!cl.actorAndSourceCorrect||cl.futureKnowledge)){assert(Object.hasOwn(cl,'sameAttributionErrorAsBase'));if(cl.sameAttributionErrorAsBase!==null){const b=claims.find(b=>b.id===cl.sameAttributionErrorAsBase);assert(b&&b.arm==='base'&&b.conversationId===cl.conversationId&&b.participant===cl.participant&&b.center===cl.center&&(cl.actorAndSourceCorrect||!b.actorAndSourceCorrect)&&(!cl.futureKnowledge||b.futureKnowledge));}}
 }
 assert.equal(review.events.length,c.events.length*2);assert.equal(new Set(review.events.map(e=>e.arm+e.id)).size,review.events.length);
 const events=review.events.map(e=>{const ref=c.events.find(r=>r.id===e.id);assert(ref&&ARMS.includes(e.arm));assert(['recovered','partial','omitted','unavailable'].includes(e.status));
  const cs=e.claimIds.map(id=>{const cl=claims.find(cl=>cl.id===id);assert(cl&&cl.arm===e.arm&&cl.conversationId===ref.conversationId&&cl.participant===ref.participant&&cl.center===ref.center&&cl.target===ref.targetKey);return cl;});
  if(['recovered','partial'].includes(e.status)){assert(cs.length);assert.equal(e.meaningMatches,true);}
  if(e.status==='recovered'){for(const k of ['verdictCorrect','explanationCorrect','evidenceSufficient','actorAndSourceCorrect'])assert.equal(e[k],true);assert(cs.some(cl=>fully(cl)&&cl.kind==='behavior'&&cl.polarity===ref.label));}
  if(['omitted','unavailable'].includes(e.status))assert.equal(cs.length,0);
  const row=rows.find(r=>r.arm===e.arm&&r.target===ref.targetKey&&r.center===ref.center);if(e.status==='unavailable')assert.equal(row.text,null);
  assert(typeof e.note==='string'&&e.note.trim());return {...ref,...e};});
 const available=(e,arm)=>rows.some(r=>r.arm===arm&&r.target===e.targetKey&&r.center===e.center&&r.text!==null),pairedIds=c.events.filter(e=>ARMS.every(arm=>available(e,arm))).map(e=>e.id);
 const pairedCellIds=rows.filter(r=>r.arm==='base'&&r.text!==null&&rows.some(q=>q.arm==='qwen'&&q.target===r.target&&q.center===r.center&&q.text!==null)).map(r=>r.target+':'+r.center);
 const pairedClaim=cl=>pairedCellIds.includes(cl.target+':'+cl.center),unique=claims.filter(cl=>cl.duplicateOf===null);
 const strata=['known','new'].flatMap(cohort=>['ro','en'].flatMap(language=>SEMANTIC.flatMap(center=>ARMS.map(arm=>{
  const es=events.filter(e=>e.arm===arm&&e.cohort===cohort&&e.language===language&&e.center===center),cs=unique.filter(q=>q.arm===arm&&q.cohort===cohort&&q.language===language&&q.center===center);
  return {cohort,language,center,arm,planned:es.length,available:es.filter(e=>e.status!=='unavailable').length,fullyRecovered:es.filter(e=>e.status==='recovered').length,
   pairedPlan:es.filter(e=>pairedIds.includes(e.id)).length,pairedRecovered:es.filter(e=>pairedIds.includes(e.id)&&e.status==='recovered').length,partial:es.filter(e=>e.status==='partial').length,omitted:es.filter(e=>e.status==='omitted').length,unavailable:es.filter(e=>e.status==='unavailable').length,
   important:es.filter(e=>e.important).length,importantRecovered:es.filter(e=>e.important&&e.status==='recovered').length,directionAgrees:es.filter(e=>e.verdictCorrect).length,explanationCorrect:es.filter(e=>e.explanationCorrect).length,evidenceSufficient:es.filter(e=>e.evidenceSufficient).length,
   falseClaims:cs.filter(q=>!q.correct).length,pairedFalse:cs.filter(q=>!q.correct&&pairedClaim(q)).length,undisputedFalse:cs.filter(q=>!q.correct&&!q.referenceDisputeIds.length).length,wrongSource:cs.filter(q=>!q.actorAndSourceCorrect).length,future:cs.filter(q=>q.futureKnowledge).length,contradictions:cs.filter(q=>q.contradiction).length};
 }))));
 assert.equal(review.sequences.length,c.sequences.length*2);assert.equal(new Set(review.sequences.map(s=>s.arm+s.id)).size,review.sequences.length);
 for(const s of review.sequences){const ref=c.sequences.find(r=>r.id===s.id);assert(ref&&ARMS.includes(s.arm)&&['recovered','partial','omitted','unavailable'].includes(s.status));
  if(s.status==='recovered'){assert(s.chronologyCorrect&&s.actorsCorrect&&s.concreteEvolution&&s.claimIds.length);for(const id of s.claimIds){const cl=claims.find(cl=>cl.id===id);assert(cl&&cl.arm===s.arm&&cl.conversationId===ref.conversationId&&fully(cl));}}
 }
 const q=events.filter(e=>e.arm==='qwen'),b=events.filter(e=>e.arm==='base'),qs=unique.filter(q=>q.arm==='qwen'),bs=unique.filter(q=>q.arm==='base');
 const completeTechnical=c.results.length===42&&c.results.every(r=>r.usableAnalysis)&&rows.filter(r=>r.arm==='qwen').every(r=>r.text!==null);
 const guards={completeTechnical,importantPreserved:b.filter(e=>e.important&&e.status==='recovered').every(e=>q.find(z=>z.id===e.id).status==='recovered'),
  noCenterLanguageCohortRegression:strata.filter(s=>s.arm==='qwen').every(s=>s.pairedRecovered>=strata.find(t=>t.arm==='base'&&t.cohort===s.cohort&&t.language===s.language&&t.center===s.center).pairedRecovered),
  strictGainBothLanguages:['ro','en'].every(l=>q.filter(e=>e.language===l&&pairedIds.includes(e.id)&&e.status==='recovered').length>b.filter(e=>e.language===l&&pairedIds.includes(e.id)&&e.status==='recovered').length),
  participantNonworse:c.conversations.every(cv=>['P1','P2'].every(p=>q.filter(e=>e.conversationId===cv.id&&e.participant===p&&pairedIds.includes(e.id)&&e.status==='recovered').length>=b.filter(e=>e.conversationId===cv.id&&e.participant===p&&pairedIds.includes(e.id)&&e.status==='recovered').length)),
  noMoreFalse:qs.filter(q=>!q.correct).length<=bs.filter(q=>!q.correct).length&&strata.filter(s=>s.arm==='qwen').every(s=>s.pairedFalse<=strata.find(t=>t.arm==='base'&&t.cohort===s.cohort&&t.language===s.language&&t.center===s.center).pairedFalse),
  noNewAttribution:qs.filter(q=>!q.actorAndSourceCorrect||q.futureKnowledge).every(q=>q.sameAttributionErrorAsBase!==null)&&new Set(qs.filter(q=>!q.actorAndSourceCorrect||q.futureKnowledge).map(q=>q.sameAttributionErrorAsBase)).size===qs.filter(q=>!q.actorAndSourceCorrect||q.futureKnowledge).length,
  noMoreContradictions:qs.filter(q=>q.contradiction).length<=bs.filter(q=>q.contradiction).length,
  sequenceNonworse:review.sequences.filter(s=>s.arm==='base'&&s.status==='recovered').every(s=>review.sequences.find(q=>q.arm==='qwen'&&q.id===s.id).status==='recovered')};
 return {version:'qwen-contribution-paired-report-1',provenance:review.provenance,strata,claims,events,sequences:review.sequences,pairedEventIds:pairedIds,pairedCellIds,historicalGaps:rows.filter(r=>r.arm==='base'&&r.text===null),
  changes:{gained:q.filter(e=>e.status==='recovered'&&pairedIds.includes(e.id)&&b.find(z=>z.id===e.id).status!=='recovered').map(e=>e.id),lost:b.filter(e=>e.status==='recovered'&&pairedIds.includes(e.id)&&q.find(z=>z.id===e.id).status!=='recovered').map(e=>e.id),technicalOnly:q.filter(e=>e.status==='recovered'&&b.find(z=>z.id===e.id).status==='unavailable').map(e=>e.id)},
  referenceIssueDependency:review.referenceIssueDependency,
  decision:{guards,advance:!review.referenceIssueDependency.depends&&Object.values(guards).every(Boolean),status:!completeTechnical?'inconclusive-technical':review.referenceIssueDependency.depends?'inconclusive-unresolved-reference':Object.values(guards).every(Boolean)?'eligible-for-next-QA-stage-not-integration':'mixed-or-not-advanced',automaticIntegration:false},productScoresEnabled:false};
}
export function markdown(x){return ['# Qwen vs Llama — aceeași bază pe contribuții','',x.provenance,'',
 '|Cohortă anterioară|Limbă|Centru|Model|Integral/plan|Pereche integral/plan comun|Parțial|Omis|Indisponibil|Afirmații nesusținute|','|---|---|---|---|---:|---:|---:|---:|---:|---:|',
 ...x.strata.map(s=>`|${s.cohort}|${s.language}|${NAMES[s.center]}|${s.arm}|${s.fullyRecovered}/${s.planned}|${s.pairedRecovered}/${s.pairedPlan}|${s.partial}|${s.omitted}|${s.unavailable}|${s.falseClaims}|`),'',
 'Decizie predeclarată: '+x.decision.status,'',JSON.stringify(x.decision.guards,null,2),'',
 'Direcția afirmației este interpretată de relectorul AI, nu un cod emis de model. Dovezile, explicațiile, citatele și atribuirea sunt separate în comparison.json. Datele cunoscute/noi sunt etichete istorice ale lotului CA; întreaga comparație este acum dezvoltare inspectată. Fără activarea scorurilor sau integrare.',''].join('\n');}
