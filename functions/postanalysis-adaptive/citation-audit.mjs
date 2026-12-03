// Non-mutating claim/locator inspection. No QA reference or semantic verdict.
import {auditLiteralCitations} from '../../frontend/analysis/direct-base/literal-citations.mjs';
import {bindSources} from './evidence.mjs';

const messageText=m=>m.parts.map(p=>p.text).join('\n');
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const literalMarkers=/[«„“‘]/u;
function nearbyBinding(text,quote,previousEnd,known){
 // Only a local, explicitly named locator. Do not assume the last message
 // mentioned in another sentence authored this quoted span.
 const segment=text.slice(Math.max(previousEnd,quote.analysisStartUTF16-95),quote.analysisStartUTF16);
 const id=known.map(esc).sort((a,b)=>b.length-a.length).join('|');
 if(!id)return null;
 const cue=segment.match(new RegExp(`(?:(?<![\\p{L}\\p{N}_])(?:în|din|in|from|mesajul|message)\\s+|\\()(${id}|m\\d+)(?![\\w:-])([^.!?;]{0,65})$`,'iu'));
 if(!cue)return null;
 const stated=cue[2].match(/\bP[12]\b/u)?.[0]??null;
 return {id:known.find(x=>x.toLowerCase()===cue[1].toLowerCase())??cue[1],statedAuthor:stated};
}

export function inspectCitationAndSources(plan,target,raw,{inventoryOutsidePrefix=false}={}){
 const eligible=target.prefix,all=inventoryOutsidePrefix?plan.targets.at(-1)?.prefix??eligible:eligible,byId=new Map(all.map(x=>[x.id,x]));
 const ids=Array.isArray(raw?.messageIds)?raw.messageIds:[],selectedSet=new Set(ids);
 const c=bindSources(plan,target,ids),boundary=eligible.find(x=>x.id===target.B.at(-1))?.position;
 const selected=ids.map((id,i)=>{
  const m=byId.get(id),prev=byId.get(ids[i-1]);
  return {id,exists:Boolean(m),eligible:target.eligibleIds.includes(id),author:m?.author??null,position:m?.position??null,
   role:target.B.includes(id)?'b':target.A.includes(id)?'a':m?'history':null,
   beforeOrAtB:m?m.position<=boundary:null,inDeclaredSequence:!m?null:i===0?true:prev?m.position>prev.position:null,
   duplicate:ids.indexOf(id)!==i};
 });
 const text=raw?.justification;
 const literal=auditLiteralCitations(text,eligible.map(m=>({id:m.id,author:m.author,text:messageText(m)})));
 let last=0;
 const quotes=literal.occurrences.map(o=>{
  const named=nearbyBinding(text,o,last,all.map(x=>x.id));last=o.analysisEndUTF16;
  const namedMessage=named?byId.get(named.id):null,eligibleNamed=named?target.eligibleIds.includes(named.id):false;
  const selectedExact=o.sourceMessages.filter(x=>selectedSet.has(x.id));
  const namedExact=eligibleNamed?o.sourceMessages.some(x=>x.id===named.id):null;
  const delimiterAmbiguous=literalMarkers.test(o.quote)&&!o.exact;
  const state=delimiterAmbiguous?'delimiters-uncertain':named?(!eligibleNamed?'explicit-id-outside-prefix':
   namedExact?'literal-in-explicit-id':'no-literal-in-explicit-id'):selectedExact.length?'literal-in-selected-id':
    o.exact?'literal-only-outside-selection':'literal-not-found-in-prefix';
  return {...o,state,namedMessageId:named?.id??null,namedMessageAuthor:namedMessage?.author??null,namedExact,
   statedMessageAuthor:named?.statedAuthor??null,
   namedAuthorMatches:named?.statedAuthor&&eligibleNamed?named.statedAuthor===namedMessage.author:null,
   exactInSelectedIds:selectedExact.map(x=>x.id)};
 });
 return {scope:'eligible-prefix; literal substring, no Unicode/case/space normalization or editing',authorOfB:target.author,
  contribution:target.id,A:[...target.A],B:[...target.B],idOrder:[...target.eligibleIds],selected,
  idsProvided:Array.isArray(raw?.messageIds),boundIssue:c.error??null,quotes,quotedTextFound:quotes.length>0,
  quotesDoNotProveMeaning:true,broaderAttributionInProse:'not-established-by-id-check'};
}
