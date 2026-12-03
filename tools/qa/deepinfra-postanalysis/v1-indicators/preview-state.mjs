import {conversationAnalysisWindow} from '../../../../frontend/analysis/indicators/window.mjs';
import {PARTICIPANTS,PREVIEW_CONVERSATIONS,previewConversation} from './fixtures.mjs';

export const PREVIEW_STORAGE_KEY='vibelink:indicator-preview:three-conversations:1';
export function normalizePreviewState(value){
  const finished=new Set(Array.isArray(value?.completedIds)?value.completedIds:[]);
  return {owner:PARTICIPANTS.includes(value?.owner)?value.owner:PARTICIPANTS[0],lang:value?.lang==='en'?'en':'ro',
    completedIds:PREVIEW_CONVERSATIONS.filter(c=>finished.has(c.id)).map(c=>c.id)};
}
export function readPreviewState(storage){
  try{return normalizePreviewState(JSON.parse(storage.getItem(PREVIEW_STORAGE_KEY)));}
  catch{return normalizePreviewState(null);}
}
export function savePreviewState(storage,value){
  const state=normalizePreviewState(value);
  storage.setItem(PREVIEW_STORAGE_KEY,JSON.stringify(state));
  return state;
}
export function completeNextConversation(value){
  const state=normalizePreviewState(value),next=PREVIEW_CONVERSATIONS.find(c=>!state.completedIds.includes(c.id));
  return next?{...state,completedIds:[...state.completedIds,next.id]}:state;
}
export function previewResult(value){
  const state=normalizePreviewState(value),finished=new Set(state.completedIds);
  return conversationAnalysisWindow(PREVIEW_CONVERSATIONS.map(c=>({...c,status:finished.has(c.id)?'ended':'open'})),state.owner,previewConversation);
}
