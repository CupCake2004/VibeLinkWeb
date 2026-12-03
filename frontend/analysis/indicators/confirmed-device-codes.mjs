import { DEMONSTRATED_V1 } from './demonstrated-observations-v1.mjs';
import { buildDeviceProofPlan } from './device-demonstrated-observations.mjs';

// Only the already demonstrated RO/EN relations from attributed-facts-qa:
// clear-receipt, states-own-choice, uses-offered-choice, resolves-asked-meaning.
// The application keeps codes, not the QA verifier's fragments or verdicts.
const normalized=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/[’‘]/gu,"'").replace(/[“”„«»]/gu,'"').trim().replace(/[.!]$/u,'');
const atom=text=>normalized(text).replace(/^(?:the |la )/u,'');
const safe=text=>Boolean(text)&&text.length<=88&&!/[.!?;:"<>\n]/u.test(text)&&
  !/\b(?:si|sau|ori|and|or|dar|but|daca|if|unless|might|maybe|nu|not|nici|except|instead)\b/u.test(text);
const acknowledgment=/^(?:am (?:primit|notat) (?:mesajul|notificarea)|confirm primirea|i (?:received|noted) the (?:message|notice)|noted)(?:,? (?:multumesc|thanks|thank you))?$/u;
const offer=/^(?:poti alege intre|alege intre|choose between|you may choose between) (.+?) (?:sau|si|or|and) (.+?)\??$/u;
const question=/^(?:prin "([^"]+)" (?:intelegi|te referi la)|by "([^"]+)" do you mean) (.+?) (?:sau|ori|or) (.+)\?$/u;
const body=message=>message?.parts.length===1?normalized(message.parts[0].text):'';
const validOptions=options=>options?.length===2&&options.every(safe)&&new Set(options.map(atom)).size===2;

function priorMatch(earlier,pattern){
  const found=earlier.flatMap((message,i)=>{
    const match=body(message).match(pattern);
    return match?[{match,i}]:[];
  });
  if(found.length!==1||earlier.slice(found[0].i+1).some(m=>!acknowledgment.test(body(m))))return null;
  return found[0].match;
}

// Call only from the path that supplies an authenticated ended snapshot.
export function resolveConfirmedDeviceCodes({room,owner,messages}){
  const roomId=room?.roomId;
  const plan=buildDeviceProofPlan({room,roomId,owner,expectedParticipants:room?.participants,messages,confirmedLocal:true});
  if(!plan)return null;
  const codes=new Set();
  for(const target of plan.targets){
    if(target.author!==owner||target.B.length!==1)continue;
    for(const message of target.prefix.filter(m=>target.B.includes(m.id))){
      const current=body(message);
      const prior=target.prefix.filter(m=>m.position<message.position&&m.author!==owner);
      if(acknowledgment.test(current))codes.add('receipt-only');
      const own=current.match(/^(?:eu (?:aleg|optez pentru)|aleg|i (?:choose|opt for|pick)) (.+)$/u)?.[1];
      if(safe(own)){
        const options=priorMatch(prior,offer)?.slice(1);
        codes.add(validOptions(options)&&options.some(v=>atom(v)===atom(own))?'offered-choice':'own-choice');
      }
      const clarification=current.match(/^(?:ma refer la|i mean) (.+)$/u)?.[1];
      if(safe(clarification)){
        const options=priorMatch(prior,question)?.slice(3);
        if(validOptions(options)&&options.some(v=>atom(v)===atom(clarification)))codes.add('clarified-meaning');
      }
    }
  }
  return {version:DEMONSTRATED_V1,roomId,owner,codes:[...codes]};
}
