// Full, already-inspected fictional conversations; no new model judgments here.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {deriveE2eeLocalFacts} from '../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import {deriveStructuralObservations} from '../../../frontend/analysis/structural-observations.mjs';
import {minimizeStructuralTrace,referenceStructuralTrace} from '../structural-arithmetic-reference.mjs';
import {sha} from './prepare-paired-details.mjs';

export const SOURCE=resolve('output/private-evaluation/2026-10-31-deepinfra-fewshot-comparison-1');
export const SELECTED=['NEW-RO-02','NEW-EN-01'];
export const CENTERS=['clarity','continuity','listening','expression','repair','reflection'];
const EXPECTED={
 'conversations.json':'30a8e2d876e47713bd99a9db96955efad2ad6c5dd9112c6f0ae0e6b463b351d0',
 'references.json':'b3c52f4499b095f79ee242d1cc41fdd83b2d7ec18e7d8d943111f621817183f9',
 'lock.json':'d065f9aa397cb2bcea09c99d0d501b0c79e94f1260355297edcc3eb02d07e768'
};
// Preprediction derived changes, NEVER changes to the source or historical scores.
const CHANGES={
 'NEW-EN-01:t6:listening':{label:'abstain',reason:'insufficient_evidence',
  rationale:'„That is it” confirmă generic, iar plăcerea de a coase și limita de intimitate nu demonstrează folosirea distincției culorilor. Nu este demonstrată nici deformare.',
  disputed:false,rule:'Generic agreement alone does not establish information uptake; lack of uptake alone is not counter.'},
 'NEW-RO-02:t7:expression':{label:'support',reason:'observed',
  rationale:'În t5 B preferă sesiuni scurte; t6 întreabă unitatea, iar t7 specifică formatul avut în vedere de același autor. Contextul identifică propria idee de organizare, nu un orar exterior.',
  disputed:true,alternative:'abstain',alternativeRationale:'Poate fi citit mai restrictiv ca explicație factuală a structurii, fără poziție proprie nouă.',
  rule:'Policy 2 allows an own idea or identifiable implicit personal choice from the supplied context; first-person wording is not required.'}
};
const BOUNDARIES={
 'NEW-RO-02:t1:repair':{alternative:'support',why:'Poate fi inițiere țintită pentru sensul lui „explic cu voce tare”, sau o întrebare obișnuită despre metodă.'},
 'NEW-RO-02:t2:repair':{alternative:'support',why:'Răspunde cu singur/fără înregistrare; interpretarea ca reparare depinde de granița întrebării t1.'},
 'NEW-EN-01:t0:expression':{alternative:'support',why:'Acțiune autobiografică și rezultat vizibil versus simplă relatare factuală; preferința ulterioară din t2 este viitor și nu poate decide t0.'},
 'NEW-EN-01:t4:expression':{alternative:'support',why:'Descriere factuală a construcției versus metodă/alegere proprie identificabilă; păstrăm referința prudentă abstain.'}
};

export async function fixtures(){
 const raw={};for(const[n,h]of Object.entries(EXPECTED)){raw[n]=await readFile(join(SOURCE,n));assert.equal(sha(raw[n]),h,'historical-fixture-changed');}
 const lock=JSON.parse(raw['lock.json']);for(const f of lock.artifacts.filter(x=>['conversations.json','references.json'].includes(x.path)))assert.equal(sha(raw[f.path]),f.sha256);
 const all=JSON.parse(raw['conversations.json']),oldRefs=JSON.parse(raw['references.json']);
 const nominationBytes=await readFile(join(SOURCE,'final-reference-review-nominations.json')),nominations=JSON.parse(nominationBytes);
 const conversations=[],targets=[],references=[],changes=[],structural=[];
 for(const id of SELECTED){
  const c=all.find(c=>c.id===id);assert(c);assert.equal(c.rows.length,12);assert.equal(c.source.messages.length,12);assert.equal(c.built.targets.length,12);
  assert.equal(c.timestampProvenance,'synthetic-send-times-not-real-session');
  const messages=c.built.messages.map(m=>structuredClone(m));
  for(const[i,m]of messages.entries()){assert.equal(m.id,c.source.messages[i].id);assert.equal(m.author,c.source.messages[i].author);assert.equal(m.parts.map(p=>p.text).join(''),c.source.messages[i].text);}
  const ownTargets=c.built.targets.map((t,i)=>{assert.equal(t.id,'t'+i);assert.deepEqual(t.B,[messages[i].id]);assert.deepEqual(t.A,i?[messages[i-1].id]:[]);assert.equal(t.author,messages[i].author);
   assert.deepEqual(t.eligible_ids,messages.slice(0,i+1).map(m=>m.id));
   return{...structuredClone(t),key:id+':'+t.id,conversationId:id,language:c.language,family:c.family,prefix:messages.slice(0,i+1),ordinal:i};});
  targets.push(...ownTargets);conversations.push({id,language:c.language,family:c.family,context:c.context,cohort:c.cohort,closed:true,
   provenance:'Existing AI-authored fictional conversation, already inspected development; no private or natural human transcript.',
   messages,sourceMessages:c.source.messages,timestampProvenance:c.timestampProvenance,targets:ownTargets.map(({prefix,...t})=>t)});
  for(const t of ownTargets)for(const center of CENTERS){
   const original=oldRefs.find(r=>r.conversationId===id&&r.targetId===t.id&&r.dimension===center);assert(original,'missing-preexisting-reference');
   const key=id+':'+t.id+':'+center,change=CHANGES[key],boundary=BOUNDARIES[key],label=change?.label??original.label;
   const evidence=label==='abstain'?[]:structuredClone(original.evidence);
   if(change?.label==='support'){
    evidence.length=0;
    // The context establishing whose proposed format this is must be visible.
    for(const seg of c.built.segments.filter(s=>['m5','m6','m7'].includes(s.messageId)))evidence.push({segmentId:seg.id,id:seg.messageId,author:seg.author,start:seg.start,end:seg.end,offsetUnit:'Unicode-code-points',quote:seg.text});
   }
   for(const ev of evidence){assert(t.eligible_ids.includes(ev.id),'future-reference-evidence');const msg=c.source.messages.find(m=>m.id===ev.id);assert.equal(Array.from(msg.text).slice(ev.start,ev.end).join(''),ev.quote);}
   if(label!=='abstain')assert(evidence.some(e=>t.B.includes(e.id)),'reference-missing-B');
   assert(center!=='expression'||label!=='counter');
   const related=nominations.filter(n=>n.key===key&&n.note?.trim()).map(n=>({note:n.note,suggestedLabel:n.suggestedLabel??null,uncertain:n.uncertain===true,
    provenance:'Historical AI nomination only, not arbiter or independent human reference'}));
   references.push({id:key,conversationId:id,targetId:t.id,targetKey:t.key,author:t.author,language:c.language,center,
    label,rationale:change?.rationale??original.rationale,reason:change?.reason??original.reason,evidence,missing:label==='abstain'?(change?.rationale??original.rationale):null,
    eligibleIds:t.eligible_ids,referenceBoundary:change?.disputed===true||!!boundary,alternative:change?.alternative??boundary?.alternative??null,
    boundaryReason:change?.alternativeRationale??boundary?.why??null,originalLabel:original.label,
    provenance:{kind:'derived-fixed-before-new-inference',sourceReferenceFile:join(SOURCE,'references.json'),sourceReferenceId:original.id,
     sourceAuthor:'AI with earlier same-author reference rereading',newReview:'Same-assistant rubric/context check; not independent/blind/human validation',
     historicalPredictionExposure:true,newPredictionsConsulted:false,ownerIndividuallyAdjudicated:false,originalAndHistoricalScoresUnchanged:true},historicalNotes:related});
   if(change)changes.push({id:key,oldLabel:original.label,newLabel:label,rationale:change.rationale,rule:change.rule,disputed:change.disputed,
    status:'derived reference for this new QA stage, not edit to historical data and not a model improvement'});
  }
  for(const ownerUid of ['P1','P2']){
   const runtimeMessages=c.source.messages.map(m=>({id:id+'_'+m.id,roomId:id,senderUid:m.author,body:m.text,sentAtMs:m.sentAtMs}));
   const facts=deriveE2eeLocalFacts({roomId:id,ownerUid,messages:runtimeMessages}),trace=minimizeStructuralTrace(runtimeMessages,ownerUid),independent=referenceStructuralTrace(trace);
   assert.equal(facts.coverage.turns,ownTargets.length,'turn-grouping-not-application-compatible');
   assert.deepEqual(facts.structuralObservations.reciprocity,independent.reciprocity);assert.deepEqual(facts.structuralObservations.rhythm,independent.rhythm);
   structural.push({conversationId:id,participant:ownerUid,provenance:'Unchanged synthetic send timestamps from the existing fictional QA fixture; NOT real send/read/availability observations',
    timingExport:'relative offsets only',trace,observations:facts.structuralObservations,independentArithmeticAgreement:true,
    missingTimestampControl:deriveStructuralObservations({ownerUid,turns:null}),interpretationAccepted:false,productScoresEnabled:false});
  }
 }
 assert.equal(targets.length,24);assert.equal(references.length,144);assert.equal(changes.length,2);assert.equal(structural.length,4);
 assert.equal(new Set(references.map(r=>r.id)).size,144);
 return{conversations,targets,references,changes,structural,sourceFiles:[...Object.entries(raw).map(([n,b])=>({path:join(SOURCE,n),sha256:sha(b),bytes:b.length})),
  {path:join(SOURCE,'final-reference-review-nominations.json'),sha256:sha(nominationBytes),bytes:nominationBytes.length}]};
}
