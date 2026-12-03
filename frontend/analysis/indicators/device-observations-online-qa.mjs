import {createDeviceObservationResolver} from './device-demonstrated-observations.mjs';

// Called only by the admitted QA chat, before generic retention. There is no
// observation HTTP client. The only injected read is the room's metadata;
// the sealed message snapshot never leaves the resolver.
export async function finishDeviceObservationsOnline({admission,roomId,owner,contentStore,isCurrent,readTerminal,loadRules}){
 return contentStore.finishRoom(roomId,null,async messages=>{
  if(!isCurrent()||!admission||admission.roomId!==roomId||admission.owner!==owner)return null;
  const [room,rules]=await Promise.all([readTerminal(roomId),loadRules()]);
  if(!isCurrent()||!room||!rules)return null;
  const resolveLocal=createDeviceObservationResolver({verifyFactResponse:rules.verifyFactResponse,version:rules.VERSION});
  return resolveLocal({room,roomId,owner,expectedParticipants:admission.participants,messages,onlineAdmission:admission});
 });
}
