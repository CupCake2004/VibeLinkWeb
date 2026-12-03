import {createMemoryOperator} from './memory.mjs';

// Prepared callable handler, not registered in the deployment entry point.
// When wired it must receive Firebase onCall's verified context with enforced
// App Check. Only a server-pinned QA operator and the matching claim qualify.
export function createQaFreezeHandler({memory,operatorUids}){
 if(!Array.isArray(operatorUids)||!operatorUids.length||operatorUids.some(uid=>typeof uid!=='string'||!uid))
  throw Error('explicit-operator-allowlist-required');
 const allowed=new Set(operatorUids);
 const operator=createMemoryOperator({memory,authorize:p=>Boolean(p?.auth?.uid&&allowed.has(p.auth.uid)&&
  p.auth.token?.analysisMemoryOperator===true&&p.app?.appId)});
 return async request=>{
  if(!request?.data||Object.keys(request.data).join(',')!=='freeze'||request.data.freeze!==true)throw Error('invalid-freeze-operation');
  return operator.freeze({auth:request.auth,app:request.app});
 };
}
