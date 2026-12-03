// Pure organization of original prose. No semantic classifier, filter, summary call or score.
import {PROFILE,SEMANTIC} from './profile.mjs';
import {splitSixV3,VERSION as PARSER_VERSION} from './parser-v3.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {deriveStructuralObservations} from '../structural-observations.mjs';
export const DIRECT_RESULT_VERSION='postanalysis-direct-local-v1-1';
const fail=()=>{throw new Error('direct-result-binding-mismatch');};
export function organizeDirect(plan,responses,owner){
 if(!plan.source.participants.includes(owner)||!Array.isArray(responses))fail();const seen=new Set();
 for(const r of responses){const q=plan.requests.find(q=>q.target===r.target);if(!q||seen.has(r.target))fail();seen.add(r.target);for(const k of ['target','author','conversationId','revision','snapshotDigest','requestSha256','profile'])if(q[k]!==r[k])fail();}
 const own=plan.targets.filter(t=>t.author===owner),analyses=own.map(t=>{const r=responses.find(r=>r.target===t.key),text=r?.status==='received'?r.analysis:null;if(text!==null&&typeof text!=='string')fail();return {target:t.key,author:t.author,B:t.B,A:t.A,eligibleIds:t.eligibleIds,rawAnalysis:text,
  status:text===null?'technical-unavailable':'received',reason:text===null?r?.reason??'not-received':null,
  parsed:splitSixV3(text,t.prefix),requestSha256:plan.requests.find(q=>q.target===t.key).requestSha256};});
 const centers=Object.fromEntries(SEMANTIC.map(center=>[center,{kind:'unfiltered-model-prose',semanticAcceptance:false,value:null,records:analyses.map(a=>{const s=a.parsed.sections[center],t=own.find(t=>t.key===a.target);return {target:a.target,author:owner,B:a.B,A:a.A,eligibleIds:a.eligibleIds,status:a.status==='technical-unavailable'?'technical-unavailable':s.status,reason:a.reason,fragments:s.fragments,
   citations:s.fragments.map(f=>auditLiteralCitations(f.text,t.prefix)),semanticVerdict:null,semanticReview:'not-automatically-assessed'};})}]));
 const structural=deriveStructuralObservations({ownerUid:owner,turns:plan.structuralTurns});centers.reciprocity={kind:'factual-only',value:null,status:structural.status,observations:structural.reciprocity};centers.rhythm={kind:'factual-only',value:null,status:structural.status,observations:structural.rhythm,timingBasis:structural.timingBasis};
 return {version:DIRECT_RESULT_VERSION,profile:PROFILE.version,parser:PARSER_VERSION,policy:'expression-policy-2',owner,conversationId:plan.source.id,revision:plan.source.revision,snapshotDigest:plan.source.snapshotDigest,
  status:analyses.length===0?'empty-source':analyses.every(a=>a.status==='received')?'received':'partial-or-unavailable',centers,analyses,
  coverage:{plannedContributions:own.length,receivedContributions:analyses.filter(a=>a.status==='received').length,plannedSections:6*own.length,parsedSections:SEMANTIC.reduce((n,c)=>n+centers[c].records.filter(r=>r.status==='available').length,0),semanticOpportunities:null},
  excluded:plan.excluded,sourceBinding:plan.sourceBinding,semanticAcceptance:false,productScoresEnabled:false,globalScore:null,suggestions:[],extraSynthesisCalls:0,filterApplied:false};
}
export function aggregateDirectViews(views,owner){
 const groups=new Map(),seen=new Map(),conflicts=[];for(const v of views){if(v.owner!==owner||v.version!==DIRECT_RESULT_VERSION||v.productScoresEnabled!==false)fail();const key=v.profile+'|'+v.parser+'|'+v.policy,identity=key+'|'+v.conversationId+':'+v.revision;
  if(seen.has(identity)){if(JSON.stringify(seen.get(identity))!==JSON.stringify(v))conflicts.push(identity);continue;}seen.set(identity,v);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(v);}
 return {owner,groups:[...groups].map(([versionKey,sessions])=>({versionKey,sessions:sessions.filter(v=>!conflicts.includes(versionKey+'|'+v.conversationId+':'+v.revision))})),conflicts:[...new Set(conflicts)],status:conflicts.length?'conflicting-results':'grouped-without-scoring',globalScore:null,productScoresEnabled:false};
}
