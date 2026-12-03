// Extension of the existing event/claim QA reporting, never a semantic runtime filter.
import assert from 'node:assert/strict';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {ARMS} from './ca-comparison-contract.mjs';
import {sha} from './prepare-paired-details.mjs';

export function records(context,results){
 const rows=[];
 const push=(arm,conv,source,sections)=>{for(const s of sections)rows.push({id:[arm,conv.id,s.participant,s.center,s.target??'whole'].join(':'),arm,conversationId:conv.id,
  cohort:conv.cohort,language:conv.language,participant:s.participant,center:s.center,target:s.target??null,status:s.status,text:s.text,
  source,sourceTextSha256:s.text===null?null:sha(s.text),jsonPointer:s.jsonPointer??null,fragments:s.fragments??null,citationAudit:s.citationAudit??null});};
 for(const b of context.baseline)push('base',context.conversations.find(c=>c.id===b.conversationId),{...b.source,formatStatus:b.decoded.status},b.decoded.sections);
 for(const q of context.manifest.requests){const conv=context.conversations.find(c=>c.id===q.conversationId),r=results.find(r=>r.request===q.id);
  const expected=q.arm==='base'?SEMANTIC.map(center=>({participant:q.author,center,target:q.target})):['P1','P2'].flatMap(participant=>SEMANTIC.map(center=>({participant,center})));
  const sections=expected.map(e=>r?.decoded?.sections.find(s=>s.participant===e.participant&&s.center===e.center)??{...e,status:'technical-unavailable',text:null});
  push(q.arm,conv,{request:q.id,requestSha256:q.body.sha256,receipt:'result-'+q.id+'.json',rawReplySha256:r?.reply==null?null:sha(r.reply),historical:false,formatStatus:r?.decoded?.status??'unavailable'},sections);
 }
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);return rows;
}
export function blankReview(context,rows=[]){
 return {version:'ca-three-arm-ai-review-1',provenance:'AI review with fixed references visible; no independent human validation; all original reviews unchanged',
  manifestSha256:context.manifestSha??null,completed:false,
  sections:rows.map(r=>({id:r.id,sourceTextSha256:r.sourceTextSha256,allAssertionsInspected:null,claims:null,note:null})),
  events:ARMS.flatMap(arm=>context.events.map(e=>({arm,id:e.id,status:null,claimIds:[],meaningMatches:null,verdictCorrect:null,explanationCorrect:null,evidenceSufficient:null,actorAndSourceCorrect:null,note:null}))),
  sequences:ARMS.flatMap(arm=>context.sequences.map(s=>({arm,id:s.id,status:null,chronologyCorrect:null,actorsCorrect:null,concreteEvolution:null,claimIds:[],note:null}))),
  claimFields:{id:'unique; exact original span, not rewritten',start:'UTF-16 start within original section',end:'UTF-16 exclusive end',text:'exact slice, negations and qualifications preserved',kind:'behavior|absence|generality',
   polarity:'support|counter|abstain; AI interpretation only, NOT model code',messageIds:'actual contributions attributed by the claim; semantic check of temporal scope separate',
   correct:'boolean truth in rubric/context',explanationCorrect:'boolean concrete own-center justification',evidenceRelevant:'boolean',evidenceSufficient:'boolean',actorAndSourceCorrect:'boolean',
   futureKnowledge:'boolean demonstrated error',contradiction:'boolean conclusion/explanation contradiction',detailLost:'boolean generalization losing a distinct detail',duplicateOf:'null or prior claim ID within same arm/participant/center',
   sameAttributionErrorAsBase:'For a CA actor/source or future-knowledge error: null=new issue, or an exact base claim ID with the SAME semantic error, explicitly checked by AI reviewer, not just the same message ID.',note:'required specific justification'},
  disputedClaimField:'referenceDisputeIds: required array of fixed disputed reference IDs the claim depends on; empty if none. Full and excluding-dispute tallies are separate, no relabeling.',
  evaluationOnly:'Neither these fields nor references enter any payload. Null/unavailable is never correct abstention; semantic matching is AI review, not a regex.'};
}

export function presentation(context,rows){
 return {version:'ca-three-arm-eight-center-presentation-1',extraSynthesisCalls:0,filterApplied:false,productAccepted:false,
  participants:context.conversations.flatMap(conv=>ARMS.flatMap(arm=>['P1','P2'].map(participant=>({conversationId:conv.id,cohort:conv.cohort,language:conv.language,arm,participant,
   centers:{...Object.fromEntries(SEMANTIC.map(center=>[center,{kind:'original-unfiltered-model-text',records:rows.filter(r=>r.conversationId===conv.id&&r.arm===arm&&r.participant===participant&&r.center===center)}])),
    ...Object.fromEntries(['reciprocity','rhythm'].map(center=>{const st=context.structural.find(s=>s.conversationId===conv.id&&s.participant===participant);return[center,{kind:'existing-local-calculator',observations:st.observations[center],
     denominators:{messages:conv.messages.length,ownTurns:conv.targets.filter(t=>t.author===participant).length,replySamples:st.observations.rhythm.selfReplyTiming.samples},syntheticTimes:true,interpretationAccepted:false,score:null}];}))}}))))};
}
export function previewMarkdown(view){
 const out=['# QA — analiză pe participant, toate cele opt centre','',
  'Texte originale nefiltrate, nu reflecții de produs acceptate. Dovezile rămân vizibile aici; nu se inventează o sinteză scurtă prin eliminarea calificărilor. Datele temporale sunt sintetice.',''];
 for(const p of view.participants){out.push('## '+p.conversationId+' / '+p.participant+' / '+p.arm+' / '+p.cohort,'');
  for(const center of SEMANTIC){out.push('### '+NAMES[center],'');for(const r of p.centers[center].records)out.push((r.target??'Conversație integrală')+' — '+r.status,'',r.text??'[Lipsă tehnică; nu este abținere semantică.]','');}
  for(const center of ['reciprocity','rhythm'])out.push('### '+NAMES[center],'',JSON.stringify(p.centers[center],null,2),'');
 }
 return out.join('\n');
}
const bools=['correct','explanationCorrect','evidenceRelevant','evidenceSufficient','actorAndSourceCorrect','futureKnowledge','contradiction','detailLost'];
const fully=c=>c.correct&&c.explanationCorrect&&c.evidenceRelevant&&c.evidenceSufficient&&c.actorAndSourceCorrect&&!c.futureKnowledge&&!c.contradiction;
export function evaluate(context,rows,review){
 assert.equal(review.manifestSha256,context.manifestSha,'review-manifest-mismatch');assert.equal(review.completed,true,'semantic-review-not-complete');
 assert.equal(review.sections.length,rows.length,'section-review-coverage');assert.equal(new Set(review.sections.map(x=>x.id)).size,rows.length);
 const claims=[];
 for(const r of rows){const s=review.sections.find(s=>s.id===r.id);assert(s);assert.equal(s.sourceTextSha256,r.sourceTextSha256,'review-source-changed');assert.equal(s.allAssertionsInspected,true);
  assert(Array.isArray(s.claims));if(r.text===null)assert.equal(s.claims.length,0,'claim-from-unavailable-section');else assert(s.claims.length>0,'nonempty-prose-without-claim-review');
  for(const c of s.claims){assert.equal(r.text.slice(c.start,c.end),c.text,'claim-not-original-slice');assert(c.text.trim()&&Number.isInteger(c.start)&&Number.isInteger(c.end)&&c.start>=0&&c.end>c.start&&c.end<=r.text.length);
   assert(['behavior','absence','generality'].includes(c.kind));assert(['support','counter','abstain'].includes(c.polarity));assert(r.center!=='expression'||c.polarity!=='counter');
   for(const k of bools)assert.equal(typeof c[k],'boolean','missing-claim-judgment:'+k);assert(typeof c.note==='string'&&c.note.trim());
   const conv=context.conversations.find(x=>x.id===r.conversationId);assert(Array.isArray(c.messageIds));assert(c.messageIds.every(id=>conv.messages.some(m=>m.id===id)));
   assert(Array.isArray(c.referenceDisputeIds));for(const id of c.referenceDisputeIds)assert(context.references.some(ref=>ref.id===id&&ref.referenceBoundary&&ref.conversationId===r.conversationId&&ref.center===r.center&&ref.author===r.participant),'foreign-disputed-reference');
   claims.push({...r,...c,sectionId:r.id,id:c.id});
  }
 }
 assert.equal(new Set(claims.map(c=>c.id)).size,claims.length,'duplicate-claim-id');
 for(const c of claims)if(c.duplicateOf!==null){const prior=claims.find(x=>x.id===c.duplicateOf);assert(prior&&prior.id!==c.id&&prior.duplicateOf===null&&prior.arm===c.arm&&prior.participant===c.participant&&prior.center===c.center&&prior.conversationId===c.conversationId,'invalid-duplicate-anchor');}
 for(const c of claims)if(c.arm!=='base'&&(!c.actorAndSourceCorrect||c.futureKnowledge)){
  assert(Object.hasOwn(c,'sameAttributionErrorAsBase'),'unreviewed-paired-attribution-error');
  if(c.sameAttributionErrorAsBase!==null){const b=claims.find(b=>b.id===c.sameAttributionErrorAsBase);assert(b&&b.arm==='base'&&b.conversationId===c.conversationId&&b.participant===c.participant&&b.center===c.center&&
   (c.actorAndSourceCorrect||!b.actorAndSourceCorrect)&&(!c.futureKnowledge||b.futureKnowledge),'invalid-semantic-error-equivalence');}
 }
 assert.equal(review.events.length,context.events.length*3);assert.equal(new Set(review.events.map(x=>x.arm+':'+x.id)).size,review.events.length);
 const events=review.events.map(r=>{const e=context.events.find(e=>e.id===r.id);assert(e&&ARMS.includes(r.arm));assert(['recovered','partial','omitted','unavailable'].includes(r.status));
  const cs=r.claimIds.map(id=>{const c=claims.find(c=>c.id===id);assert(c&&c.arm===r.arm&&c.conversationId===e.conversationId&&c.participant===e.participant&&c.center===e.center,'event-anchor-mismatch');return c;});
  if(['recovered','partial'].includes(r.status)){assert(cs.length);assert.equal(r.meaningMatches,true);}
  if(r.status==='recovered'){for(const k of ['verdictCorrect','explanationCorrect','evidenceSufficient','actorAndSourceCorrect'])assert.equal(r[k],true);assert(cs.some(c=>fully(c)&&c.kind==='behavior'&&c.polarity===e.label));}
  if(r.status==='omitted'||r.status==='unavailable')assert.equal(cs.length,0);
  if(r.status==='unavailable')assert(!rows.some(x=>x.arm===r.arm&&x.conversationId===e.conversationId&&x.participant===e.participant&&x.center===e.center&&x.text!==null&&(!x.target||x.target===e.targetKey)),'unavailable-with-eligible-output');
  assert(typeof r.note==='string'&&r.note.trim());return {...e,...r};});
 const seq=review.sequences;assert.equal(seq.length,context.sequences.length*3);assert.equal(new Set(seq.map(x=>x.arm+':'+x.id)).size,seq.length);
 for(const s of seq){assert(context.sequences.some(x=>x.id===s.id)&&ARMS.includes(s.arm));assert(['recovered','partial','omitted','unavailable'].includes(s.status));
  if(s.status==='recovered'){assert(s.chronologyCorrect&&s.actorsCorrect&&s.concreteEvolution&&s.claimIds.length);for(const id of s.claimIds){const c=claims.find(c=>c.id===id);assert(c&&c.arm===s.arm&&fully(c));}}
 }
 const available=(e,arm)=>rows.some(r=>r.arm===arm&&r.conversationId===e.conversationId&&r.participant===e.participant&&r.center===e.center&&r.text!==null&&(!r.target||r.target===e.targetKey));
 const completeBaseGroup=c=>rows.filter(r=>r.arm==='base'&&r.conversationId===c.conversationId&&r.participant===c.participant&&r.center===c.center).every(r=>r.text!==null);
 const strata=[];
 for(const cohort of ['known','new'])for(const language of ['ro','en'])for(const center of SEMANTIC)for(const arm of ARMS){
  const own=claims.filter(c=>c.cohort===cohort&&c.language===language&&c.center===center&&c.arm===arm&&c.duplicateOf===null),es=events.filter(e=>e.cohort===cohort&&e.language===language&&e.center===center&&e.arm===arm);
  const rs=rows.filter(r=>r.cohort===cohort&&r.language===language&&r.center===center&&r.arm===arm);
  strata.push({cohort,language,center,arm,availableSections:rs.filter(x=>x.text!==null).length,plannedSections:rs.length,
   events:es.length,fullRecovered:es.filter(e=>e.status==='recovered').length,partial:es.filter(e=>e.status==='partial').length,omitted:es.filter(e=>e.status==='omitted').length,unavailable:es.filter(e=>e.status==='unavailable').length,
   important:es.filter(e=>e.important).length,importantRecovered:es.filter(e=>e.important&&e.status==='recovered').length,
   undisputedRecovered:es.filter(e=>!e.referenceBoundary&&e.status==='recovered').length,disputedEvents:es.filter(e=>e.referenceBoundary).length,
   interpretedVerdictAgrees:es.filter(e=>e.verdictCorrect===true).length,explanationCorrect:es.filter(e=>e.explanationCorrect===true).length,evidenceSufficient:es.filter(e=>e.evidenceSufficient===true).length,
   concreteSupportedClaims:own.filter(c=>c.kind==='behavior'&&fully(c)).length,falseClaims:own.filter(c=>!c.correct).length,falseClaimsExcludingDisputes:own.filter(c=>!c.correct&&!c.referenceDisputeIds.length).length,weakClaims:own.filter(c=>c.correct&&!fully(c)).length,
   wrongActorOrSource:own.filter(c=>!c.actorAndSourceCorrect).length,futureKnowledge:own.filter(c=>c.futureKnowledge).length,contradictions:own.filter(c=>c.contradiction).length,
   generalizationLoss:own.filter(c=>c.detailLost).length,explicitJustifiedAbsences:own.filter(c=>c.kind==='absence'&&fully(c)).length,
   duplicateAssertions:claims.filter(c=>c.cohort===cohort&&c.language===language&&c.center===center&&c.arm===arm&&c.duplicateOf!==null).length,
   quotedFragments:rs.reduce((n,r)=>n+(r.citationAudit?.occurrences.length??0),0),exactQuotedFragments:rs.reduce((n,r)=>n+(r.citationAudit?.occurrences.filter(q=>q.exact).length??0),0)});
 }
 const technical=Object.fromEntries(ARMS.map(arm=>[arm,rows.filter(r=>r.arm===arm).every(r=>r.text!==null&&(arm==='base'||r.source.formatStatus==='all-twelve-available'))]));
 const changes=ARMS.slice(1).map(arm=>({arm,gained:events.filter(e=>e.arm===arm&&e.status==='recovered'&&['partial','omitted'].includes(events.find(b=>b.arm==='base'&&b.id===e.id).status)).map(e=>e.id),
  lost:events.filter(e=>e.arm===arm&&['partial','omitted'].includes(e.status)&&events.find(b=>b.arm==='base'&&b.id===e.id).status==='recovered').map(e=>e.id),
  candidateOnlyAgainstBaseUnavailable:events.filter(e=>e.arm===arm&&e.status==='recovered'&&events.find(b=>b.arm==='base'&&b.id===e.id).status==='unavailable').map(e=>e.id),
  technicalLossNotSemanticRegression:events.filter(e=>e.arm===arm&&e.status==='unavailable'&&events.find(b=>b.arm==='base'&&b.id===e.id).status==='recovered').map(e=>e.id)}));
 const decisions=ARMS.slice(1).map(arm=>{
  const own=strata.filter(s=>s.arm===arm),
   protectedLoss=events.some(e=>e.arm===arm&&e.important&&e.status!=='recovered'&&events.find(b=>b.arm==='base'&&b.id===e.id).status==='recovered');
  const gainsNew=['ro','en'].every(l=>own.filter(s=>s.cohort==='new'&&s.language===l).reduce((n,s)=>n+s.importantRecovered,0)>strata.filter(s=>s.arm==='base'&&s.cohort==='new'&&s.language===l).reduce((n,s)=>n+s.importantRecovered,0));
  const participantNonworse=context.conversations.every(c=>['P1','P2'].every(p=>events.filter(e=>e.arm===arm&&e.conversationId===c.id&&e.participant===p&&available(e,'base')&&e.status==='recovered').length>=events.filter(e=>e.arm==='base'&&e.conversationId===c.id&&e.participant===p&&available(e,arm)&&e.status==='recovered').length));
  const sequenceNonworse=seq.filter(s=>s.arm==='base'&&s.status==='recovered').every(s=>seq.find(x=>x.arm===arm&&x.id===s.id).status==='recovered');
  const pairedCounts=(s,which,predicate)=>claims.filter(c=>c.cohort===s.cohort&&c.language===s.language&&c.center===s.center&&c.arm===which&&c.duplicateOf===null&&completeBaseGroup(c)&&predicate(c)).length;
  const guards={completeTechnical:technical[arm]&&rows.filter(r=>r.arm==='base'&&r.cohort==='new').every(r=>r.text!==null),
   importantNonworse:own.every(s=>events.filter(e=>e.arm===arm&&e.cohort===s.cohort&&e.language===s.language&&e.center===s.center&&e.important&&available(e,'base')&&e.status==='recovered').length>=events.filter(e=>e.arm==='base'&&e.cohort===s.cohort&&e.language===s.language&&e.center===s.center&&e.important&&available(e,arm)&&e.status==='recovered').length)&&!protectedLoss,
   noMoreFalse:own.every(s=>pairedCounts(s,arm,c=>!c.correct)<=pairedCounts(s,'base',c=>!c.correct)),
   noNewAttributionInstances:claims.filter(c=>c.arm===arm&&c.duplicateOf===null&&(!c.actorAndSourceCorrect||c.futureKnowledge)).every(c=>c.sameAttributionErrorAsBase!==null),
   strictImportantGainBothNewLanguages:gainsNew,participantNonworse,sequenceNonworse};
  return {arm,guards,advance:Object.values(guards).every(Boolean),status:!guards.completeTechnical?'inconclusive-technical':Object.values(guards).every(Boolean)?'eligible-for-owner-QA-decision':'mixed-or-not-advanced',productAccepted:false};
 });
 const commonIds=context.events.filter(e=>ARMS.every(arm=>available(e,arm))).map(e=>e.id);
 const commonAvailability=ARMS.map(arm=>({arm,events:events.filter(e=>e.arm===arm&&commonIds.includes(e.id))}));
 const participants=context.conversations.flatMap(c=>['P1','P2'].flatMap(p=>ARMS.map(arm=>{const own=events.filter(e=>e.arm===arm&&e.conversationId===c.id&&e.participant===p);return {conversationId:c.id,language:c.language,cohort:c.cohort,participant:p,arm,plannedEvents:own.length,fullyRecovered:own.filter(e=>e.status==='recovered').length,omitted:own.filter(e=>e.status==='omitted').map(e=>e.id)};})));
 return {provenance:review.provenance,strata,claims,events,sequences:seq,technical,changes,decisions,commonAvailability,participants,
  historicalGapSections:rows.filter(r=>r.arm==='base'&&r.cohort==='known'&&r.text===null),claimComparabilityExcludedGroups:rows.filter(r=>r.arm==='base'&&r.text===null).map(r=>({conversationId:r.conversationId,participant:r.participant,center:r.center})),
  disputes:context.references.filter(r=>r.referenceBoundary),semanticUnits:'common reference events and atomic claims, NOT sections divided by turn cells',automaticProductAcceptance:false};
}
