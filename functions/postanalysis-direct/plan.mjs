// Prepared backend input/response adapter. No HTTP implementation, key read or callable registration.
import {createHash} from 'node:crypto';
import {PROFILE} from './profile.mjs';
export const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const fail=reason=>{throw new Error(reason);};
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_:.-]{1,128}$/u.test(x);
export function prepareDirect(source){
 if(source?.mode!=='fictional-replay')fail('direct-real-processing-disabled');
 if(source.status!=='ended'||!safeId(source.id)||!Number.isSafeInteger(source.revision)||source.revision<1)fail('direct-invalid-closed-source');
 if(!['ro','en','mixed','unknown'].includes(source.language)||!Array.isArray(source.participants)||source.participants.length!==2||new Set(source.participants).size!==2||source.participants.some(p=>!safeId(p)))fail('direct-invalid-participants-or-language');
 if(!Array.isArray(source.messages))fail('direct-missing-message-set');
 const ids=new Set(),parts=new Set();let previous=-1;
 for(const m of source.messages){
  if(!m||!safeId(m.id)||ids.has(m.id)||!source.participants.includes(m.author)||m.confirmed!==true||!Number.isSafeInteger(m.position)||m.position<=previous||!Number.isSafeInteger(m.revision)||m.revision<1)fail('direct-invalid-message-identity');
  ids.add(m.id);previous=m.position;
  if(!['text','system','game','reaction','deleted'].includes(m.kind))fail('direct-unknown-message-kind');
  if(m.sentAtMs!==null&&(!Number.isSafeInteger(m.sentAtMs)||m.sentAtMs<1))fail('direct-invalid-message-time');
  if(!Array.isArray(m.parts)||!m.parts.length)fail('direct-missing-original-parts');
  for(const p of m.parts){if(!safeId(p.id)||parts.has(p.id)||typeof p.text!=='string'||!p.text.trim())fail('direct-invalid-original-part');parts.add(p.id);}
 }
 const text=source.messages.filter(m=>m.kind==='text'),turns=[];
 for(const m of text){const prior=turns.at(-1),last=prior?.messages.at(-1);if(last?.sentAtMs!==null&&m.sentAtMs!==null&&m.sentAtMs<last?.sentAtMs)fail('direct-conflicting-confirmed-order');
  if(prior&&prior.author===m.author&&!(m.sentAtMs!==null&&last.sentAtMs!==null&&m.sentAtMs-last.sentAtMs>1800000))prior.messages.push(m);else turns.push({author:m.author,messages:[m]});}
 const targets=turns.map((turn,i)=>{const prefix=turns.slice(0,i+1).flatMap(t=>t.messages),previousOther=turns.slice(0,i).findLast(t=>t.author!==turn.author),A=previousOther?previousOther.messages.map(m=>m.id):[],B=turn.messages.map(m=>m.id);return {id:'t'+i,key:source.id+':t'+i,author:turn.author,A,B,prefix,eligibleIds:prefix.map(m=>m.id)};});
 const digest=hash({profile:PROFILE.version,id:source.id,revision:source.revision,language:source.language,participants:source.participants,messages:source.messages});
 const requests=targets.map(t=>{const lines=t.prefix.map(m=>'['+m.id+' | '+m.author+' | '+(t.B.includes(m.id)?'B':t.A.includes(m.id)?'A':'istoric')+']\n'+m.parts.map(p=>'['+p.id+'] '+p.text).join('\n'));
  const user='Conversație fictivă încheiată: '+source.id+'\nȚintă: '+t.id+'\nAutorul contribuției B: '+t.author+'\nIntervenția A: '+(t.A.length?t.A.join(', '):'absentă — contribuție inițială')+'\nContribuția B: '+t.B.join(', ')+'\n\n<conversatie>\n'+lines.join('\n\n')+'\n</conversatie>\n\n'+PROFILE.task;
  const body={model:PROFILE.model,messages:[{role:'system',content:PROFILE.system},{role:'user',content:user}],...PROFILE.settings,response_format:structuredClone(PROFILE.response_format)},wire=JSON.stringify(body),inputGuard=Buffer.byteLength(wire)+4096;
  if(inputGuard+body.max_tokens>131072)fail('direct-input-too-large-no-truncation');
  return {id:t.key,target:t.key,author:t.author,conversationId:source.id,revision:source.revision,snapshotDigest:digest,profile:PROFILE.version,body,requestSha256:hash(wire),inputGuard};});
 return {profile:PROFILE.version,source:{id:source.id,revision:source.revision,language:source.language,participants:[...source.participants],snapshotDigest:digest,mode:source.mode},targets,requests,
  structuralTurns:text.some(m=>m.sentAtMs===null)?null:turns.map(t=>({actorUid:t.author,startedAtMs:t.messages[0].sentAtMs,endedAtMs:t.messages.at(-1).sentAtMs,messageCount:t.messages.length})),
  excluded:source.messages.filter(m=>m.kind!=='text').map(m=>({id:m.id,kind:m.kind})),sourceBinding:source.messages.map(m=>({id:m.id,author:m.author,revision:m.revision,position:m.position,kind:m.kind})),plannedSemanticSections:6*targets.length,productScoresEnabled:false};
}
export function decodeDirect(request,envelope){
 const empty=reason=>({status:'technical-unavailable',reason,analysis:null});
 if(envelope===null||envelope===undefined)return empty('not-received');
 if(envelope.model!==PROFILE.model)return empty('model-mismatch');
 if(envelope.choices?.length!==1||envelope.choices[0].finish_reason!=='stop')return empty('incomplete-result');
 const reply=envelope.choices[0].message?.content;let value;
 try{value=JSON.parse(reply);}catch{return empty('invalid-json');}
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).join(',')!=='analysis'||typeof value.analysis!=='string'||!value.analysis.trim())return empty('invalid-analysis-object');
 const u=envelope.usage;if(!Number.isSafeInteger(u?.prompt_tokens)||u.prompt_tokens<0||!Number.isSafeInteger(u?.completion_tokens)||u.completion_tokens<0)return empty('missing-usage');
 if(u.prompt_tokens>request.inputGuard||u.completion_tokens>PROFILE.settings.max_tokens)return empty('usage-outside-limits');
 return {status:'received',reason:null,analysis:value.analysis,usage:{input:u.prompt_tokens,output:u.completion_tokens},semanticAcceptance:false};
}
export function bindDirectResponse(request,envelope){if(request.profile!==PROFILE.version||hash(request.body)!==request.requestSha256)fail('direct-request-integrity');return {target:request.target,author:request.author,conversationId:request.conversationId,revision:request.revision,snapshotDigest:request.snapshotDigest,requestSha256:request.requestSha256,profile:request.profile,...decodeDirect(request,envelope)};}
