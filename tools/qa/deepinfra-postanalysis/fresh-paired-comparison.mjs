// Decision logic only, for later human/AI rubric review of saved responses.
import assert from 'node:assert/strict';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {metrics} from './finalize-full-eight.mjs';

export const ARMS=['base','candidate'];
export const RULE={
 technical:'All planned paired cells must be reviewable from usable raw output; otherwise inconclusive-technical. An unlocalized parser section is reported separately and can be reviewed by an explicit raw span, without altering the parser or saved presentation.',
 gain:'On undisputed cells, require more fully supported cells overall AND more fully supported present behaviors, separately in BOTH RO and EN.',
 protection:'Within every center/language, do not increase false support/counter or observations with unsupported substance, or reduce correct verdicts or grounded interpretations. No individual previously grounded support/counter may be lost. A citation-only gain cannot compensate for a violation.',
 outcome:'Apply this rule candidate versus base and its mirror. Clear advantage only if one arm passes all gates. Otherwise mixed/no clear advantage; keep the current baseline provisionally, without claiming it won. An explicit owner decision is required; no per-center mixing, auto-switch, prompt revision or follow-up run.',
 boundaries:'All 288 cells per arm remain in reporting. Disputes are not adjudicated after predictions; the decision uses the non-disputed subset. Show alternative-label sensitivity for verdicts only.',
 full:'As in the frozen comparison: agreed verdict, correct supported explanation, relevant sufficient evidence, requested Romanian prose, and verified exact relevant B quote in the same analysis for support/counter or real identified lack for abstain. One quote can support several cells.'
};
export const blankCell={presentationStatus:null,reviewLocator:null,technicalUnavailable:null,interpretedLabel:null,
 concreteCorrectExplanation:null,evidenceRelevant:null,evidenceSufficient:null,explanationFullyInRequestedLanguage:null,
 verifiedRelevantBQuoteInAnalysis:null,realLackForAbstention:null,contradiction:null,note:null};
const bools=['technicalUnavailable','concreteCorrectExplanation','evidenceRelevant','evidenceSufficient','explanationFullyInRequestedLanguage','verifiedRelevantBQuoteInAnalysis','realLackForAbstention','contradiction'];
const count=(xs,p)=>xs.filter(p).length;
const present=r=>r.reference!=='abstain';
const groundedPresent=r=>present(r)&&r.correctGroundedConclusionAndExplanation;
const availableAutomatic=r=>r.presentationStatus==='available';

function score(ref,r){
 assert(r&&typeof r.note==='string'&&r.note.trim(),'review-note-required');
 for(const k of bools)assert.equal(typeof r[k],'boolean','unfinished-semantic-review');
 assert(typeof r.presentationStatus==='string'&&r.presentationStatus.length,'presentation-status-required');
 assert(r.interpretedLabel===null||(ref.center==='expression'?['support','abstain']:['support','counter','abstain']).includes(r.interpretedLabel),'invalid-interpreted-class');
 if(r.technicalUnavailable){
  assert(r.interpretedLabel===null&&bools.slice(1).every(k=>!r[k]),'unavailable-is-not-a-verdict');
 }else{
  const loc=r.reviewLocator;
  assert(loc&&['parser-v2','manual-raw-span'].includes(loc.method)&&Array.isArray(loc.spans)&&loc.spans.length>0&&
   loc.spans.every(x=>Number.isInteger(x.start)&&Number.isInteger(x.end)&&x.start>=0&&x.end>x.start),'exact-raw-review-spans-required');
  if(loc.method==='parser-v2')assert(availableAutomatic(r),'manual-raw-span-required-for-parser-gap');
 }
 const agreement=!r.technicalUnavailable&&r.interpretedLabel===ref.label,grounded=agreement&&r.concreteCorrectExplanation&&!r.contradiction;
 const ev=r.evidenceRelevant&&r.evidenceSufficient;
 const claimPresent=r.interpretedLabel!==null&&r.interpretedLabel!=='abstain';
 return{...r,id:ref.id,target:ref.targetKey,center:ref.center,language:ref.language,conversationId:ref.conversationId,participant:ref.author,
  reference:ref.label,referenceBoundary:ref.referenceBoundary,referenceAlternative:ref.alternative,conclusionAgreement:agreement,correctGroundedConclusionAndExplanation:grounded,
  fullySupported:grounded&&ev&&r.explanationFullyInRequestedLanguage&&(ref.label==='abstain'?r.realLackForAbstention:r.verifiedRelevantBQuoteInAnalysis),
  positiveSupportOmitted:ref.label==='support'&&!agreement&&!r.technicalUnavailable,
  counterOmitted:ref.label==='counter'&&!agreement&&!r.technicalUnavailable,
  presentUnmeasured:ref.label!=='abstain'&&r.technicalUnavailable,
  unjustifiedObservation:claimPresent&&!agreement,
  unsupportedAdditionalExplanationClaim:agreement&&!r.concreteCorrectExplanation,
  unsubstantiatedPresentObservation:claimPresent&&(!grounded||!ev)};
}
function summary(rows){
 return{...metrics(rows),wrongAxisOrMixed:count(rows,r=>!r.technicalUnavailable&&r.interpretedLabel===null),
  exactRelevantBQuoteCells:count(rows,r=>r.verifiedRelevantBQuoteInAnalysis),counterOmitted:count(rows,r=>r.counterOmitted),presentUnmeasured:count(rows,r=>r.presentUnmeasured),
  falseSupport:count(rows,r=>r.unjustifiedObservation&&r.interpretedLabel==='support'),falseCounter:count(rows,r=>r.unjustifiedObservation&&r.interpretedLabel==='counter'),
  unsubstantiatedPresentObservations:count(rows,r=>r.unsubstantiatedPresentObservation),
  automaticSections:count(rows,availableAutomatic),manualRawSections:count(rows,r=>r.reviewLocator?.method==='manual-raw-span'),reviewable:count(rows,r=>!r.technicalUnavailable)};
}
const FLAGS=['verdict','explanation','grounded','evidence','quote','full','omitted','unjustified','unsubstantiated','parser'];
function differences(base,candidate){
 const states=r=>[r.conclusionAgreement,r.concreteCorrectExplanation,r.correctGroundedConclusionAndExplanation,r.evidenceRelevant&&r.evidenceSufficient,
  r.verifiedRelevantBQuoteInAnalysis,r.fullySupported,r.positiveSupportOmitted||r.counterOmitted,r.unjustifiedObservation,r.unsubstantiatedPresentObservation,availableAutomatic(r)];
 const b=states(base),c=states(candidate);
 const semanticComparable=!base.technicalUnavailable&&!candidate.technicalUnavailable;
 return{semanticComparable,...Object.fromEntries(FLAGS.map((k,i)=>[k,{before:b[i],after:c[i]}])),
  documentationOnlyGain:semanticComparable&&base.correctGroundedConclusionAndExplanation&&candidate.correctGroundedConclusionAndExplanation&&present(base)&&
   base.evidenceRelevant&&base.evidenceSufficient&&base.explanationFullyInRequestedLanguage&&!base.verifiedRelevantBQuoteInAnalysis&&candidate.fullySupported,
  newlyGroundedPresent:semanticComparable&&!groundedPresent(base)&&groundedPresent(candidate)};
}
function rollup(pairs){
 const changes=Object.fromEntries(FLAGS.map(k=>{const reverse=['omitted','unjustified','unsubstantiated'].includes(k),measurable=pairs.filter(p=>k==='parser'||p.changes.semanticComparable);
  return[k,{corrections:count(measurable,p=>p.changes[k].before===reverse&&p.changes[k].after!==reverse),regressions:count(measurable,p=>p.changes[k].before!==reverse&&p.changes[k].after===reverse)}];}));
 return{base:summary(pairs.map(p=>p.base)),candidate:summary(pairs.map(p=>p.candidate)),changes,
  documentaryGains:count(pairs,p=>p.changes.documentationOnlyGain),newlyGroundedPresent:count(pairs,p=>p.changes.newlyGroundedPresent)};
}
function gate(pairs,from,to){
 const groups=[],languageGains={};
 for(const l of ['ro','en']){
  const p=pairs.filter(p=>p.language===l),b=p.map(x=>x[from]),c=p.map(x=>x[to]);
  const gain=fn=>count(c,fn)-count(b,fn);
  languageGains[l]={full:gain(r=>r.fullySupported),fullPresent:gain(r=>present(r)&&r.fullySupported)};
  for(const center of SEMANTIC){const bb=b.filter(r=>r.center===center),cc=c.filter(r=>r.center===center),delta=fn=>count(cc,fn)-count(bb,fn);
   const g={language:l,center,verdict:delta(r=>r.conclusionAgreement),grounded:delta(r=>r.correctGroundedConclusionAndExplanation),groundedPresent:delta(groundedPresent),unjustified:delta(r=>r.unjustifiedObservation),unsubstantiated:delta(r=>r.unsubstantiatedPresentObservation)};
   if(g.verdict<0||g.grounded<0||g.groundedPresent<0||g.unjustified>0||g.unsubstantiated>0)groups.push(g);
  }
 }
 const protectedLost=pairs.filter(p=>groundedPresent(p[from])&&!groundedPresent(p[to])).map(p=>p.id);
 return{languageGains,groupViolations:groups,protectedLost,passes:Object.values(languageGains).every(x=>x.full>0&&x.fullPresent>0)&&!groups.length&&!protectedLost.length};
}
export function compareFresh(refs,reviewRows){
 assert.equal(refs.length,288);assert.equal(new Set(refs.map(r=>r.id)).size,288);assert.equal(reviewRows.length,576);
 const byKey=new Map(reviewRows.map(r=>[r.arm+':'+r.id,r]));assert.equal(byKey.size,576);
 const pairs=refs.map(ref=>{const base=score(ref,byKey.get('base:'+ref.id)),candidate=score(ref,byKey.get('candidate:'+ref.id));
  return{id:ref.id,target:ref.targetKey,conversationId:ref.conversationId,participant:ref.author,language:ref.language,center:ref.center,referenceBoundary:ref.referenceBoundary,base,candidate,changes:differences(base,candidate)};});
 const usable=pairs.filter(p=>!p.base.technicalUnavailable&&!p.candidate.technicalUnavailable),certain=pairs.filter(p=>!p.referenceBoundary);
 const candidate=gate(certain,'base','candidate'),base=gate(certain,'candidate','base');
 const outcome=usable.length!==pairs.length?'inconclusive-technical':candidate.passes?'clear-candidate-advantage':base.passes?'clear-base-advantage':'mixed-no-clear-advantage';
 const grouped=Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(SEMANTIC.map(c=>[c,rollup(pairs.filter(p=>p.language===l&&p.center===c))]))]));
 const participants=[...new Set(pairs.map(p=>p.conversationId+':'+p.participant))].map(key=>({key,...rollup(pairs.filter(p=>p.conversationId+':'+p.participant===key))}));
 const conversations=[...new Set(pairs.map(p=>p.conversationId))].map(key=>({key,...rollup(pairs.filter(p=>p.conversationId===key))}));
 return{pairs,aggregate:rollup(pairs),grouped,participants,conversations,technical:{plannedPairs:288,reviewablePairs:usable.length},
  disputed:pairs.filter(p=>p.referenceBoundary).map(p=>({id:p.id,reference:p.base.reference,alternative:p.base.referenceAlternative,
   base:p.base.interpretedLabel,candidate:p.candidate.interpretedLabel,baseAgreesAlternative:p.base.interpretedLabel===p.base.referenceAlternative,candidateAgreesAlternative:p.candidate.interpretedLabel===p.base.referenceAlternative})),
  decision:{outcome,candidate,base,productAccepted:false,ownerDecisionRequired:true,perCenterMixing:false,automaticNextRun:false}};
}
