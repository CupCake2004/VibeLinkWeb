import {createHash} from 'node:crypto';

const hash=payload=>createHash('sha256').update(JSON.stringify(payload)).digest('hex');
export const smokeFixtureDigest=messages=>hash(messages.map(m=>[m.slot,m.text]));
export const smokePlanDigest=calls=>hash(calls.map(c=>[c.target,c.arm,c.sample,c.body]));
const isHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/u.test(x);
const isUid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/u.test(x);

// A configured smoke window fails closed, including after expiry. Only an
// operator removing the window after an accepted run can reopen ordinary AI.
export function validSmokeWindow(q,now){
 return q?.schemaVersion===1&&isHash(q.runId)&&q.day===new Date(now).toISOString().slice(0,10)&&
  Number.isSafeInteger(q.expiresAtMs)&&q.expiresAtMs>now&&
  Array.isArray(q.uids)&&q.uids.length===2&&q.uids.every(isUid)&&q.uids[0]<q.uids[1]&&
  q.fixtures&&typeof q.fixtures==='object'&&Object.keys(q.fixtures).length===3&&
  Object.entries(q.fixtures).every(([digest,plan])=>isHash(digest)&&isHash(plan?.planDigest)&&
   Number.isSafeInteger(plan.calls)&&plan.calls>0&&Number.isSafeInteger(plan.reserveMicroUSD)&&plan.reserveMicroUSD>0);
}
