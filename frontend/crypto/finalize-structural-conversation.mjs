import { resolveConfirmedDeviceCodes } from '../analysis/indicators/confirmed-device-codes.mjs';
import { deriveAccountWindowTiming } from '../analysis/indicators/structural-window.mjs';
import { resolveProductSemanticSummary } from '../analysis/indicators/product-semantic-summary.mjs';
import { makeSharedSemanticTranscript } from '../analysis/indicators/semantic-v2-summary.mjs';

// The caller supplies an ended snapshot from a successful, authenticated
// server command or a non-cache server snapshot; a UI close is not that proof.
export async function finalizeStructuralConversation({ uid, room, serverConfirmed, isCurrent, drain, localCrypto, localEvidence }) {
  if (serverConfirmed !== true || room?.status !== 'ended' || room.encryptionMode !== 'e2ee-v1' ||
      !/^[A-Za-z0-9_-]{8,128}$/u.test(room.roomId ?? '') || !Array.isArray(room.participants) ||
      typeof uid !== 'string' || !room.participants.includes(uid) || new Set(room.participants).size !== 2 ||
      room.participants.length !== 2 || !Number.isSafeInteger(room.messageCount) || room.messageCount < 0 ||
      !Number.isSafeInteger(room.endedAtMs) || room.endedAtMs < 1) return { status: 'not-confirmed' };
  if (typeof isCurrent !== 'function' || !isCurrent()) return { status: 'wrong-owner' };
  if (typeof localCrypto?.finishConfirmedRoom !== 'function') throw new Error('structural-writer-unavailable');
  await drain;
  if (!isCurrent()) return { status: 'wrong-owner' };
  if(localEvidence)await localCrypto.finishConfirmedRoom(room.roomId, room.messageCount, localEvidence);
  else await localCrypto.finishConfirmedRoom(room.roomId, room.messageCount);
  return { status: 'finalized' };
}

// Main conversation handoff: only counts from the exact encrypted record.
// Never expose a transcript, a partner ID, or a score from this surface.
export async function finishConversationForAnalysis(options) {
  const { uid, room, localCrypto, isCurrent, retainIntervals=false, semanticEnabled=false, remoteSemantic=null,
    onSemanticUnavailable } = options;
  const localEvidence = {
    resolveCodes:(messages,signal)=>isCurrent()&&!signal.aborted?resolveConfirmedDeviceCodes({room,owner:uid,messages}):null,
    ...(semanticEnabled?{resolveProductSemantic:(messages,signal)=>
      isCurrent()&&!signal.aborted?resolveProductSemanticSummary({room,owner:uid,messages}):null}:{}),
    // Both clients attest against their own decrypted, relay-confirmed messages.
    ...(semanticEnabled&&typeof remoteSemantic==='function'?{resolveRemoteSemantic:async(messages,signal)=>{
      if(!isCurrent()||signal.aborted)return null;
      const transcript=await makeSharedSemanticTranscript(room,messages,uid);
      if(!transcript&&room.messageCount>=2&&isCurrent()&&!signal.aborted)onSemanticUnavailable?.();
      return transcript&&isCurrent()&&!signal.aborted?remoteSemantic({roomId:room.roomId,owner:uid,...transcript,signal}):null;
    }}:{}),
    deriveIntervals:retainIntervals?({messages,owner,structural})=>
      isCurrent()&&owner===uid?deriveAccountWindowTiming(messages,owner,structural):null:null,
  };
  const result = await finalizeStructuralConversation({...options,localEvidence});
  if (result.status !== 'finalized') return { status: result.status };
  if (!isCurrent()) return { status: 'wrong-owner' };
  const facts = await (localCrypto.contentStore ?? localCrypto).getFacts(room.roomId);
  if (!isCurrent()) return { status: 'wrong-owner' };
  const c = facts?.coverage;
  if (facts?.roomId !== room.roomId || facts.status !== 'factual-only' || !c || c.messages !== room.messageCount ||
      ![c.turns,c.ownTurns].every(Number.isSafeInteger) || c.ownTurns < 0 || c.turns < c.ownTurns ||
      c.turns > c.messages || (c.messages > 0 && c.turns === 0))
    return { status: 'unavailable' };
  if (!c.messages) return { status: 'empty' };
  return { status: 'saved', messages: c.messages, ownTurns: c.ownTurns, turns: c.turns, semantic: Boolean(facts.productSemanticV2) };
}

