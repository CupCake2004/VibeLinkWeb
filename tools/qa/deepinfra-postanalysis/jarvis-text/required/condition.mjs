// Mechanical provenance ONLY. No QA references, semantic classifier or judging
// whether the model actually reasoned with the source internally.
import assert from 'node:assert/strict';
import {toolHistoryBlock} from '../wire.mjs';
import {NAME} from '../source-tool.mjs';
export function returnedMessages(target,call){
 if(call.result?.isError)return null;
 const content=call.result?.content;assert(Array.isArray(content)&&content.length===1&&content[0].type==='text','unexpected-tool-result');
 const payload=JSON.parse(content[0].text);assert.equal(payload.kind,'original-eligible-messages');assert(Array.isArray(payload.messages)&&payload.messages.length>0);
 assert.equal(new Set(payload.messages.map(m=>m.id)).size,payload.messages.length);
 assert.deepEqual([...call.ids].sort(),payload.messages.map(m=>m.id).sort(),'tool-request-result-ids-drift');
 for(const m of payload.messages){const i=target.prefix.findIndex(x=>x.id===m.id);assert(i>=0,'ineligible-tool-result');const original=target.prefix[i];assert.equal(m.author,original.author);assert.equal(m.position,i);assert.equal(m.text,original.parts.map(p=>p.text).join(''));}
 return payload.messages;
}
export function assessCondition(target,rounds,toolCalls,finalText){
 const requiredIds=[...new Set([...target.B,...target.A])],finalRound=rounds.findLast(r=>r.complete&&!r.error&&r.stopReason==='end_turn'&&r.content?.every(b=>b.type==='text'))?.round??null,consultations=[];
 for(const call of toolCalls){
  const sourceRound=rounds.find(r=>r.round===call.round),emitted=sourceRound?.content?.find(b=>b.type==='tool_use'&&b.name===NAME&&b.id===call.toolUseId);assert(emitted,'tool-execution-without-model-call');assert.deepEqual(emitted.input,{ids:call.ids});
  const messages=returnedMessages(target,call),expected=toolHistoryBlock(call.toolUseId,call.result);
  const sentIn=rounds.filter(r=>r.round>call.round&&r.complete&&!r.error&&r.body.messages.some(m=>m.role==='user'&&Array.isArray(m.content)&&m.content.some(b=>JSON.stringify(b)===JSON.stringify(expected)))).map(r=>({round:r.round,bodySha256:r.bodySha256}));
  const beforeFinal=finalRound!==null&&sentIn.some(r=>r.round<=finalRound);
  consultations.push({toolUseId:call.toolUseId,modelCallRound:call.round,requestedIds:call.ids,successful:messages!==null,returnedMessages:messages,sentIn,deliveredBeforeFinal:messages!==null&&beforeFinal});
 }
 const deliveredIds=[...new Set(consultations.filter(c=>c.deliveredBeforeFinal).flatMap(c=>c.returnedMessages.map(m=>m.id)))],missingRequiredIds=requiredIds.filter(id=>!deliveredIds.includes(id));
 const reasons=[];if(!consultations.some(c=>c.successful))reasons.push('no-successful-model-requested-source-consultation');if(!consultations.some(c=>c.deliveredBeforeFinal))reasons.push('no-successful-source-result-delivered-before-final');if(missingRequiredIds.length)reasons.push('B-or-A-not-consulted-and-delivered');if(finalRound===null||typeof finalText!=='string'||!finalText.trim())reasons.push('no-later-final-analysis');
 return {version:'mandatory-source-condition-1',met:reasons.length===0,reasons,requiredIds,deliveredIds,missingRequiredIds,finalRound,consultations,sourceUseIsSemanticCredit:false,neededHistorySufficiency:'pending-semantic-review; never selected by gold at runtime',internalReasoningUseProven:false};
}
