// The only persisted semantic values in the emulator observation mode are
// these rule codes, scoped to the current account and completed room.
export const DEMONSTRATED_V1=1;
export const DEMONSTRATED_CODES=Object.freeze({
 'own-choice':Object.freeze({center:'expression',ro:'Ai exprimat o alegere proprie.',en:'You stated your own choice.'}),
 'offered-choice':Object.freeze({center:'expression',ro:'Ai ales explicit una dintre opțiunile oferite.',en:'You explicitly chose one of the options offered.'}),
 'clarified-meaning':Object.freeze({center:'repair',ro:'Ai precizat ce sens aveai în vedere, ca răspuns la întrebarea interlocutorului.',en:'You clarified which meaning you intended in response to the other participant’s question.'}),
 'receipt-only':Object.freeze({center:'listening',ro:'Ai confirmat primirea mesajului. Replica nu arată cum ai folosit informația.',en:'You acknowledged receipt. The reply does not show how you used the information.'}),
});

export function readDemonstratedSummary(row,{owner,roomId}){
 if(!row||typeof roomId!=='string'||typeof owner!=='string'||
    Object.keys(row).sort().join(',')!=='codes,owner,roomId,version'||row.version!==DEMONSTRATED_V1||row.owner!==owner||row.roomId!==roomId||
    !Array.isArray(row.codes)||row.codes.length>Object.keys(DEMONSTRATED_CODES).length||new Set(row.codes).size!==row.codes.length||
    !row.codes.every(x=>typeof x==='string'&&Object.hasOwn(DEMONSTRATED_CODES,x)))return null;
 return {version:DEMONSTRATED_V1,roomId,owner,codes:[...row.codes]};
}

export function projectDemonstratedRooms(owner,roomIds,facts,trace){
 return roomIds.map((roomId,index)=>{
  const stored=facts.find(f=>f?.roomId===roomId),codes=(stored?.status==='factual-only'&&readDemonstratedSummary(stored.demonstrated,{roomId,owner}))?.codes;
  const status=!codes?'unavailable':codes.length?'observed':'none';
  trace?.(roomId,'card',!stored?'missing':stored.demonstrated&&!codes?'invalid-or-wrong-owner':status);
  return {number:index+1,status,codes:codes??[]};
 });
}
