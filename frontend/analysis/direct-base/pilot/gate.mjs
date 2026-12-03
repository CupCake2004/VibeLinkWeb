// URL selection never grants backend access or authorizes a paid call.
export const DIRECT_QA_UIDS=Object.freeze(['1OzPncDoQHcwNTF8LKkDu8dJABj1','gOJVrerFVNQnqiMVJenJXLO6Nhu2']);
export function directPilotRequested(loc=globalThis.location){if(!loc||!['localhost','127.0.0.1'].includes(loc.hostname))return false;const q=new URLSearchParams(loc.search);return q.get('directPilot')==='1'&&q.get('conversationV2Pilot')==='1'&&q.get('e2eePilot')==='1'&&q.get('directEmulator')!=='1';}
export function directQaOwner(uid){return DIRECT_QA_UIDS.includes(uid);}
