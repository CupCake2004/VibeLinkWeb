import {deployedTarget,proofHash} from './verified-observations-deployed-proof.mjs';

export const invokerRole='roles/run.invoker', invokerMember='allUsers';
export const observerUrl='https://us-central1-vibelink-structural-qa-7c92.cloudfunctions.net/getVerifiedConversationObservationsQaV1';
const resource='https://run.googleapis.com/v2/'+deployedTarget.service;
const need=(condition,code)=>{if(!condition)throw Object.assign(Error(code),{code});};
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?
 Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const key=value=>JSON.stringify(canonical(value));
const order=rows=>rows.sort((a,b)=>key(a).localeCompare(key(b)));
export function policyFingerprint(policy){
 return proofHash(key({bindings:order((policy.bindings??[]).map(row=>({...row,members:[...row.members].sort()}))),
  auditConfigs:order([...(policy.auditConfigs??[])])}));
}
const matches=b=>b.role===invokerRole&&!b.condition;
export function hasPublicInvoker(policy){
 return (policy.bindings??[]).some(b=>b.role===invokerRole&&b.members.includes(invokerMember));
}
export function withTemporaryInvoker(policy){
 need(!hasPublicInvoker(policy),'qa-iam-invoker-already-present');
 const bindings=structuredClone(policy.bindings??[]), rows=bindings.filter(matches);
 need(rows.length<=1,'qa-iam-ambiguous-invoker-policy');
 if(rows.length)rows[0].members.push(invokerMember);
 else bindings.push({role:invokerRole,members:[invokerMember]});
 return {...policy,bindings};
}
export function withoutTemporaryInvoker(policy){
 const bindings=structuredClone(policy.bindings??[]);
 for(const b of bindings.filter(matches))b.members=b.members.filter(member=>member!==invokerMember);
 return {...policy,bindings:bindings.filter(b=>!matches(b)||b.members.length)};
}
export function validateInvokerReceipt(receipt){
 need(receipt?.project===deployedTarget.project&&receipt.service===deployedTarget.service&&
  receipt.role===invokerRole&&receipt.member===invokerMember&&/^[a-f0-9]{64}$/.test(receipt.beforeSha256??'')&&
  Number.isSafeInteger(receipt.startsAtMs)&&Number.isSafeInteger(receipt.expiresAtMs)&&
  receipt.expiresAtMs>receipt.startsAtMs&&receipt.expiresAtMs-receipt.startsAtMs<=3600000,
  'qa-iam-rollback-receipt-invalid');
}
export function makeInvokerAdmin({tokenFor,request=fetch}){
 const call=async (path,body)=>{
  const response=await request(resource+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{Authorization:'Bearer '+await tokenFor(),'Content-Type':'application/json'},
   ...(body?{body:JSON.stringify(body)}:{})});
  if(!response.ok){
   let organization=false;
   if(body&&[400,403,412].includes(response.status)){
    const e=await response.json().catch(()=>null);
    const reasons=[...(e?.error?.details??[]).flatMap(d=>[d.reason,...(d.violations??[]).map(x=>x.type)]),e?.error?.message];
    organization=reasons.some(x=>typeof x==='string'&&/organi[sz]ation.{0,25}policy|allowedPolicyMemberDomains|allowedPolicyMembers|permitted customer|domain.restrict/i.test(x));
   }
   throw Object.assign(Error('qa-iam-operation-refused'),{code:organization?'qa-iam-organization-policy-refused':'qa-iam-http-'+response.status});
  }
  return response.json();
 };
 return {
  getPolicy:()=>call(':getIamPolicy?options.requestedPolicyVersion=3'),
  async replaceBindings(next){
   need(typeof next.etag==='string'&&next.etag.length>0,'qa-iam-etag-missing');
   return call(':setIamPolicy',{policy:{etag:next.etag,version:next.version??1,bindings:next.bindings??[]},updateMask:'bindings,etag'});
  },
 };
}
export async function enableInvoker(admin,receipt,now=Date.now){
 validateInvokerReceipt(receipt);
 need(now()>=receipt.startsAtMs&&now()<receipt.expiresAtMs,'qa-iam-window-expired');
 const prior=await admin.getPolicy();
 need(policyFingerprint(prior)===receipt.beforeSha256,'qa-iam-baseline-drift');
 const next=withTemporaryInvoker(prior);
 need(now()<receipt.expiresAtMs,'qa-iam-window-expired');
 const saved=await admin.replaceBindings(next);
 need(hasPublicInvoker(saved)&&policyFingerprint(withoutTemporaryInvoker(saved))===receipt.beforeSha256,
  'qa-iam-applied-policy-unexpected');
 return {applied:true,initialPolicySha256:receipt.beforeSha256};
}
export async function restoreInvoker(admin,receipt,{confirmedApply=false,mayHaveApplied=false}={}){
 validateInvokerReceipt(receipt);
 const active=await admin.getPolicy();
 let removed=false;
 if(hasPublicInvoker(active)){
  const after=withoutTemporaryInvoker(active);
  need(!hasPublicInvoker(after),'qa-iam-unexpected-conditional-binding');
  // If apply had an ambiguous outcome, remove only the exact expected delta.
  // If confirmed, preserve any unrelated later policy edits and report drift.
  need(confirmedApply||mayHaveApplied&&policyFingerprint(after)===receipt.beforeSha256,'qa-iam-unproven-binding-ownership');
  try{await admin.replaceBindings(after);removed=true;}
  catch(error){
   // Normal cleanup and the watchdog can race. Do not overwrite or retry a
   // stale policy. Read back; only an already-removed grant can be success.
   if(hasPublicInvoker(await admin.getPolicy()))throw error;
  }
 }
 const restored=await admin.getPolicy();
 return {removedByThisProcess:removed,publicInvokerAbsent:!hasPublicInvoker(restored),
  initialPolicyRestored:policyFingerprint(restored)===receipt.beforeSha256};
}
export async function checkQaCors(request=fetch){
 const response=await request(observerUrl,{method:'OPTIONS',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(8000),
  headers:{Origin:deployedTarget.origin,'Access-Control-Request-Method':'POST',
   'Access-Control-Request-Headers':'authorization,content-type,x-firebase-appcheck'}});
 const origin=response.headers.get('access-control-allow-origin');
 const tokens=header=>(response.headers.get(header)??'').split(/\s*,\s*/).map(x=>x.toLowerCase());
 return {http:response.status,pass:response.status===204&&(origin===deployedTarget.origin||origin==='*')&&
  tokens('access-control-allow-methods').includes('post')&&['authorization','content-type','x-firebase-appcheck'].every(x=>tokens('access-control-allow-headers').includes(x))};
}
