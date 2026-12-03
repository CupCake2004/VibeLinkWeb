// Versioned framing of the original text and send time inside the encrypted
// DataMessage. The wire format is the one already exercised by the pilot.
export const E2EE_TIMED_TEXT_VERSION='direct-pilot-datamessage-1';
const time=v=>Number.isSafeInteger(v)&&v>0;
function body(v){if(typeof v!=='string'||!v.trim()||v.length>4000)throw Error('direct-pilot-invalid-text');return v;}
export function timedTextDataMessage(text,timestamp){
 if(!time(timestamp))throw Error('direct-pilot-invalid-text-time');
 return Object.freeze({body:body(text),timestamp});
}
export function readTimedTextDataMessage(content,sdkTimestamp){
 if(typeof content!=='string'||content.length>65536)throw Error('direct-pilot-text-format');
 let parsed;try{parsed=JSON.parse(content);}catch{throw Error('direct-pilot-text-format');}
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||Object.keys(parsed).join(',')!=='dataMessage')throw Error('direct-pilot-text-format');
 const m=parsed.dataMessage;
 if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).some(k=>!['body','timestamp','profileKey'].includes(k)))throw Error('direct-pilot-text-format');
 if(!time(m.timestamp)||!time(sdkTimestamp)||m.timestamp!==sdkTimestamp)throw Error('direct-pilot-text-time-mismatch');
 return{body:body(m.body),sentAtMs:m.timestamp};
}
