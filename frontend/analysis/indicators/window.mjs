import {calculateIndicators} from './calculator.mjs';
import {deriveStructuralObservations,STRUCTURAL_ACTIVE_GAP_MS} from '../structural-observations.mjs';

export const REQUIRED_CONVERSATIONS=3;

// Keep raw timing gaps inside a conversation. A gap outside the active window
// separates conversations so the existing calculator never counts a reply
// across them. Each turn keeps its role relative to the current participant.
function joinStructuralWindows(sources,owner){
  if(sources.some(source=>source.turns===null))return null;
  const turns=[],partner=owner==='window-partner'?'window-other':'window-partner';
  for(const {turns:original} of sources){
    const facts=deriveStructuralObservations({ownerUid:owner,turns:original});
    if(facts.status==='unsupported-participants')return null;
    if(!original.length)continue;
    const start=turns.length?turns.at(-1).endedAtMs+STRUCTURAL_ACTIVE_GAP_MS+1:0;
    const origin=original[0].startedAtMs;
    for(const t of original)turns.push({actorUid:t.actorUid===owner?owner:partner,
      startedAtMs:start+(t.startedAtMs-origin),endedAtMs:start+(t.endedAtMs-origin),messageCount:t.messageCount});
  }
  return turns;
}

// Eligibility is supplied by the conversation source, not inferred from model
// responses. The local preview supplies only its known fictional conversations.
export function conversationAnalysisWindow(conversations,owner,sourceFor,config){
  if(!Array.isArray(conversations)||typeof owner!=='string'||!owner.trim()||typeof sourceFor!=='function'){
    throw TypeError('invalid-indicator-window');
  }
  const selected=new Map();
  for(const row of conversations){
    if(row?.eligible!==true||row.status!=='ended'||!Array.isArray(row.participants)||!row.participants.includes(owner))continue;
    if(typeof row.id!=='string'||!row.id.trim())throw TypeError('invalid-window-conversation-id');
    if(!selected.has(row.id))selected.set(row.id,row);
    if(selected.size===REQUIRED_CONVERSATIONS)break;
  }
  const conversationIds=[...selected.keys()],completed=conversationIds.length,unlocked=completed===REQUIRED_CONVERSATIONS;
  const state={owner,conversationIds,completed,required:REQUIRED_CONVERSATIONS,unlocked,result:null};
  if(!unlocked)return state;

  const conversationId=`analysis-window:${JSON.stringify(conversationIds)}`,contributions=[],observations=[],sources=[];
  for(const [id,entry] of selected){
    const source=sourceFor(id,owner);
    if(source?.conversationId!==id||source.owner!==owner||!Array.isArray(source.contributions)||!Array.isArray(source.observations)||
      source.turns!==null&&(!Array.isArray(source.turns)||source.turns.some(t=>!entry.participants.includes(t?.actorUid)))){
      throw TypeError('window-source-binding-mismatch');
    }
    const contributionKey=k=>{
      if(typeof k!=='string'||!k.trim())throw TypeError('invalid-window-contribution-id');
      return JSON.stringify([id,k]);
    };
    for(const key of source.contributions)contributions.push(contributionKey(key));
    for(const row of source.observations){
      if(row?.conversationId!==id||row.owner!==owner)throw TypeError('window-observation-binding-mismatch');
      observations.push({...row,conversationId,contributionId:contributionKey(row.contributionId)});
    }
    sources.push(source);
  }
  // Namespace-local contribution IDs can repeat across conversations, but not
  // within one. Run the existing scoring and eligibility gates once on the sum.
  state.result=calculateIndicators({conversationId,owner,contributions,observations,turns:joinStructuralWindows(sources,owner)},config);
  return state;
}
