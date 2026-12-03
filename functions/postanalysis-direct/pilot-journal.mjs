// Execution/accounting only. These states never represent semantic abstention.
import {PROFILE} from './profile.mjs';
export const FINALIZE_RESERVE_MS=10000;
export function canDispatch(deadline,now,providerTimeoutMs){return deadline-now>=providerTimeoutMs+FINALIZE_RESERVE_MS;}
export function requestJournal(plan,c){return plan.requests.map((q,index)=>({index,target:q.target,author:q.author,requestSha256:q.requestSha256,reservedMicroUSD:Math.ceil(c.reserveFactor*(q.inputGuard*c.inputUSDPerMillion+PROFILE.settings.max_tokens*c.outputUSDPerMillion)),state:'not-sent',reason:'awaiting-dispatch',costStatus:'not-incurred',metering:null}));}
export function stopUnsent(records,reason){return records.map(r=>r.state==='not-sent'?{...r,reason}:r);}
export function progressOf(records=[]){const count=state=>records.filter(r=>r.state===state).length;return{planned:records.length,complete:count('complete'),invalid:count('invalid-response'),technicalFailure:count('technical-failure'),uncertain:count('dispatch-uncertain'),notSent:count('not-sent'),costUnknown:records.filter(r=>r.costStatus==='unknown').length,requests:records.map(r=>({...r}))};}
export function safeAfterRevoke(records=[]){return records.map(({requestSha256,...r})=>r);}
