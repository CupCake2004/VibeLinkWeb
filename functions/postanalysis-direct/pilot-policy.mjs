import {PROFILE} from './profile.mjs';
export const POLICY='direct-qa-external-fiction-1',VERSION='direct-pilot-qa-1';
export const QA_UIDS=Object.freeze(['1OzPncDoQHcwNTF8LKkDu8dJABj1','gOJVrerFVNQnqiMVJenJXLO6Nhu2']);
const positive=x=>Number.isSafeInteger(x)&&x>0;
export function checkPilotPolicy(c){
 const missing=[];if(c?.enabled!==true)missing.push('enabled');if(c?.qaOnly!==true)missing.push('qaOnly');if(c?.policy!==POLICY)missing.push('policy');if(c?.profile!==PROFILE.version)missing.push('profile');
 if(!Array.isArray(c?.allowedUids)||c.allowedUids.length!==2||QA_UIDS.some(u=>!c.allowedUids.includes(u)))missing.push('allowedUids');
 if(typeof c?.roomId!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(c.roomId))missing.push('roomId');
 for(const k of ['maxContributions','maxMessages','maxInputGuard','providerTimeoutMs','totalTimeoutMs','runCapMicroUSD','cumulativeCapMicroUSD','consentLifetimeMs','deliveryLifetimeMs'])if(!positive(c?.[k]))missing.push(k);
 if(!Number.isSafeInteger(c?.historicalFloorMicroUSD)||c.historicalFloorMicroUSD<0)missing.push('historicalFloorMicroUSD');
 for(const k of ['inputUSDPerMillion','outputUSDPerMillion','reserveFactor'])if(!Number.isFinite(c?.[k])||c[k]<=0)missing.push(k);
 if(c?.reserveFactor<1)missing.push('reserveFactor');
 // Local QA ceiling: 20-minute job inside a 1,230 s callable and 1,240 s client.
 // This is NOT Firebase's maximum and is not permission to extend grants/consent.
 if(c?.totalTimeoutMs>1200000||c?.providerTimeoutMs>c?.totalTimeoutMs-10000)missing.push('timeoutAlignment');
 if(!positive(c?.approvalExpiresAtMs)||typeof c?.approvalId!=='string'||!c.approvalId.trim())missing.push('approval');
 return{ready:missing.length===0,missing:[...new Set(missing)]};
}
export function pilotReserve(plan,c){const check=checkPilotPolicy(c);if(!check.ready)throw Error('pilot-setup-incomplete');if(plan.requests.length>c.maxContributions)throw Error('pilot-too-many-contributions');let reserve=0;for(const q of plan.requests){if(q.inputGuard>c.maxInputGuard)throw Error('pilot-input-too-large');reserve+=Math.ceil(c.reserveFactor*(q.inputGuard*c.inputUSDPerMillion+PROFILE.settings.max_tokens*c.outputUSDPerMillion));}if(reserve>c.runCapMicroUSD)throw Error('pilot-run-budget-exceeded');return reserve;}
