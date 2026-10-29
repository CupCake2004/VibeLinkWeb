// QA-only independent arithmetic. No production calculator/statistics imports.
// Input is a minimized, ordered trace: no bodies, IDs, UIDs or absolute dates.
export const STRUCTURAL_REFERENCE_VERSION='structural-arithmetic-reference-1';
const GAP=1800000;
function timing(values){
 if(!values.length)return null;
 const a=[...values].sort((x,y)=>x-y),n=a.length;
 const middle=(start,length)=>length%2?a[start+(length-1)/2]:(a[start+length/2-1]+a[start+length/2])/2;
 const half=Math.floor(n/2);
 return{medianMs:middle(0,n),iqrMs:n<4?null:middle(Math.ceil(n/2),half)-middle(0,half),samples:n};
}
export function referenceStructuralTrace(trace){
 if(trace===null)return{status:'unavailable',reciprocity:null,rhythm:null};
 if(!Array.isArray(trace))throw TypeError('invalid-qa-structural-trace');
 const turns=[];
 for(const [i,m]of trace.entries()){
  if(m?.ordinal!==i||!['self','partner'].includes(m.role)||!Number.isSafeInteger(m.offsetMs)||m.offsetMs<0||
   i&&m.offsetMs<trace[i-1].offsetMs||Object.keys(m).sort().join(',')!=='offsetMs,ordinal,role')throw TypeError('invalid-qa-structural-message');
  const last=turns.at(-1);
  if(last&&last.role===m.role&&m.offsetMs-last.end<=GAP){last.end=m.offsetMs;last.messages++;}
  else turns.push({role:m.role,start:m.offsetMs,end:m.offsetMs,messages:1});
 }
 const counts=Object.fromEntries(['self','partner'].map(r=>[r,{turns:0,messages:0,largestMessageBurst:0,activeReplies:0}]));
 const delays={self:[],partner:[]},pooled=[],inactive=[];
 let episodes=turns.length?1:0,cross=0,sameBreak=0,longCross=0,ties=0;
 for(let i=0;i<turns.length;i++){
  const t=turns[i],c=counts[t.role];c.turns++;c.messages+=t.messages;c.largestMessageBurst=Math.max(c.largestMessageBurst,t.messages);
  if(!i)continue;const p=turns[i-1],dt=t.start-p.end;
  if(dt>GAP){episodes++;inactive.push(dt);}
  if(p.role===t.role){sameBreak++;continue;}
  cross++;if(dt===0){ties++;continue;}if(dt>GAP){longCross++;continue;}
  delays[t.role].push(dt);pooled.push(dt);c.activeReplies++;
 }
 const total=trace.length;
 return{status:total?'observed':'empty',
  reciprocity:{status:'factual-only',self:counts.self,partner:counts.partner,
   ownTurnShare:turns.length?counts.self.turns/turns.length:null,ownMessageShare:total?counts.self.messages/total:null,
   bothSpeakersObserved:counts.self.turns>0&&counts.partner.turns>0,crossSpeakerBoundaries:cross,value:null},
  rhythm:{status:'factual-only',episodes,activePositiveTransitions:pooled.length,inactiveCrossSpeakerBoundaries:longCross,
   sameSpeakerEpisodeBreaks:sameBreak,simultaneousCrossSpeakerBoundaries:ties,selfReplyTiming:timing(delays.self),
   partnerReplyTiming:timing(delays.partner),pooledReplyTiming:timing(pooled),excludedInactiveGapTiming:timing(inactive),value:null}};
}

// Offset times are diagnostic send metadata, never evidence of reading.
// Caller must establish confirmed QA-room provenance separately.
export function minimizeStructuralTrace(orderedMessages,ownerUid){
 if(typeof ownerUid!=='string'||!ownerUid||!Array.isArray(orderedMessages))throw TypeError('invalid-qa-capture');
 const roles=new Set([ownerUid]),seen=new Map();
 for(const m of orderedMessages){
  if(typeof m?.id!=='string'||!m.id||typeof m.senderUid!=='string'||!m.senderUid||!Number.isSafeInteger(m.sentAtMs)||m.sentAtMs<1)
   throw TypeError('invalid-qa-capture-message');
  const old=seen.get(m.id);if(old&&(old.senderUid!==m.senderUid||old.sentAtMs!==m.sentAtMs))throw Error('conflicting-qa-capture-message');
  seen.set(m.id,m);roles.add(m.senderUid);
 }
 if(roles.size>2)throw TypeError('unsupported-qa-participants');
 const rows=[...seen.values()].sort((a,b)=>a.sentAtMs-b.sentAtMs||a.id.localeCompare(b.id)),origin=rows[0]?.sentAtMs??0;
 return rows.map((m,ordinal)=>({ordinal,role:m.senderUid===ownerUid?'self':'partner',offsetMs:m.sentAtMs-origin}));
}
