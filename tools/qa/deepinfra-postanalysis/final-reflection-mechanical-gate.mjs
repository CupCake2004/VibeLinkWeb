// QA only. No labels, references, review locators, verdict parsing or semantic inference.
import {splitSixV2,VERSION as PARSER} from './full-eight-parser-v2.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {validateAnalysis} from './probe-minimal-analysis.mjs';

export const FOCUS=['listening','expression'];
export const POLICY=Object.freeze({
 version:'final-reflection-mechanical-gate-1',parser:PARSER,focus:FOCUS,
 binding:'One locally bound response for the exact conversation, B author, turn and eligible prefix, with one unambiguous section from parser v2. Model prose can still name the wrong participant.',
 literal:'Every detected quote in that section must be literal within an eligible single message. Zero detected quotes pass this integrity-only stage; not proof of evidence.',
 localB:'Require a nonblank exact quote attributed uniquely to B within the automatically parsed section, without borrowing a quote from another center.',
 role:'Primary cautious publication simulation: localB plus a uniquely attributed exact A quote for Listening. Expression needs only B. Extra literal context is allowed; A/B role matches never establish semantic relevance.',
 shared:'Sensitivity diagnostic only: keep literal integrity in the section, but allow role anchors elsewhere in the same raw analysis if attributable unambiguously. Can borrow irrelevant evidence; not the proposed publication gate.',
 noTuning:'Rules fixed before calculating this diagnostic. No IDs, verdict words, quotas, manual parser fixes, reference or review input. The dataset was already inspected; this is development, not holdout validation.',
 preview:'No raw model interpretation is published by these technical checks. Only attributable text fragments, factual local measures and explicitly generic suggestions in the conservative preview. The passing prose is retained separately for QA.'
});
export const STAGES=['binding','literal','localB','role','sharedRole'];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const matches=(xs,k,v)=>xs.filter(x=>x[k]===v);
const resultsEmpty=Object.freeze(Object.fromEntries(STAGES.map(k=>[k,false])));
const empty=(status,reason)=>({status,reason,checks:resultsEmpty,section:null,quotes:[],roleQuotes:{A:[],B:[]}});
const roleOf=(id,t)=>t.B.includes(id)?'B':t.A.includes(id)?'A':'history';

function annotateQuotes(occurrences,t){
 return occurrences.map(q=>{
  const roles=[...new Set(q.sourceMessages.map(m=>roleOf(m.id,t)))];
  const uniquelyAttributed=q.exact&&q.quote.trim().length>0&&q.sourceMessages.length===1;
  return{...q,roles,uniquelyAttributed,role:uniquelyAttributed?roles[0]:null};
 });
}
const byRole=qs=>({A:qs.filter(q=>q.role==='A'),B:qs.filter(q=>q.role==='B')});
function trustedTarget(c,t,q){
 if(!c||!Array.isArray(c.messages)||!Array.isArray(t.prefix)||!Array.isArray(t.A)||!Array.isArray(t.B)||
  !Number.isInteger(t.ordinal)||t.ordinal<0||t.ordinal>=c.messages.length)return false;
 const prefix=c.messages.slice(0,t.ordinal+1),b=prefix.at(-1),a=prefix.at(-2);
 return new Set(c.messages.map(m=>m.id)).size===c.messages.length&&same(t.prefix,prefix)&&b.author===t.author&&
  same(t.B,[b.id])&&same(t.A,a?[a.id]:[])&&same(t.eligible_ids,prefix.map(m=>m.id))&&
  q.target===t.key&&q.conversationId===t.conversationId&&q.turnId===t.id&&q.author===t.author&&q.ordinal===t.ordinal&&
  same(q.B,t.B)&&same(q.A,t.A)&&same(q.visibleMessages,t.eligible_ids);
}

export function runMechanicalGate({conversations,targets,requests,results}){
 return targets.map(t=>{
  const cs=matches(conversations,'id',t.conversationId),qs=matches(requests,'target',t.key),rs=matches(results,'target',t.key),q=qs[0],r=rs[0];
  const pack=(status,reason,section={})=>({target:t.key,turn:t.id,conversation:t.conversationId,author:t.author,language:t.language,request:q?.id??null,status,reason,
   centers:Object.fromEntries(SEMANTIC.map(c=>[c,section[c]??empty(status,reason)]))});
  if(cs.length!==1||qs.length!==1||matches(targets,'key',t.key).length!==1||matches(requests,'id',q.id).length!==1||
   rs.length>1||(r&&matches(results,'request',r.request).length>1))return pack('ambiguous','duplicate-or-ambiguous-source-binding');
  if(!trustedTarget(cs[0],t,q))return pack('rejected','prefix-turn-or-author-binding-mismatch');
  if(!r){
   if(matches(results,'request',q.id).length)return pack('rejected','foreign-response-for-request');
   return pack('not-attempted','no-response-for-target');
  }
  if(r.request!==q.id||r.requestSha256!==q.body?.sha256||r.conversationId!==t.conversationId||r.targetId!==t.id||
   r.participant!==t.author||r.inputLanguage!==t.language)return pack('rejected','response-binding-mismatch');
  if(!r.completeReply)return pack('technical-unavailable','no-complete-reply');
  const validated=validateAnalysis(r.reply);
  if(validated.status!=='valid')return pack('technical-unavailable','invalid-analysis-wrapper');
  const p=splitSixV2(validated.analysis,t.prefix),all=annotateQuotes(p.citationAudit.occurrences,t),shared=byRole(all);
  const sections={};
  for(const c of SEMANTIC){
   const s=p.sections[c];
   if(s.status!=='available'){sections[c]=empty('not-attributed',s.status);continue;}
   const f=s.fragments[0],quotes=all.filter(o=>o.analysisStartUTF16>=f.start&&o.analysisEndUTF16<=f.end),local=byRole(quotes);
   const allLiteral=quotes.every(o=>o.exact),b=local.B.length>0,a=local.A.length>0,requiresA=c==='listening';
   const applicable=FOCUS.includes(c);
   sections[c]={status:'attributed',reason:!allLiteral?'nonliteral-section-quote':!b?'no-unique-local-B-quote':requiresA&&!a?(t.A.length?'no-unique-local-A-quote':'initial-turn-has-no-A'):'role-anchors-found',
    checks:{binding:true,literal:allLiteral,localB:allLiteral&&b,role:applicable&&allLiteral&&b&&(!requiresA||a),
     sharedRole:applicable&&allLiteral&&shared.B.length>0&&(!requiresA||shared.A.length>0)},
    section:{start:f.start,end:f.end,text:f.text},quotes,roleQuotes:local,sharedRoleQuotes:shared,applicable,
    quoteStatus:quotes.length?(allLiteral?'detected-all-literal':'detected-nonliteral'):'no-quote-detected',
    semanticAssessment:'not-performed'};
  }
  return pack('parsed','bound-response',sections);
 });
}
