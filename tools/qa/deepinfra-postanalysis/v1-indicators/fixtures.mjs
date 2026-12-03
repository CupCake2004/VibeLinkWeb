import {A0,SEMANTIC} from '../../../../frontend/analysis/indicators/calculator.mjs';

export const CONVERSATION='atelier-fictiv-v1';
export const PARTICIPANTS=Object.freeze(['Ada','Dan']);
export const DEMO_PRIORS=Object.freeze({clarity:{alpha:2,beta:3},continuity:{alpha:2,beta:2},listening:{alpha:3,beta:2},
  repair:{alpha:2,beta:4},reflection:{alpha:1,beta:3}});
const times=[0,7,19,26,34,45,55,64,78,91];
const rows={
  Ada:['SSSSS','ASSSS','ASSAS','00SSS','ASAAA','AAAAA'],
  Dan:['SSSSS','SSCSA','SAASM','0S0S0','SAAAA','AAASA'],
};
const labels={S:'support',C:'counter',A:'abstain',I:'inconclusive',M:'technical-missing',X:'technical-invalid','0':'abstain'};
function row(conversationId,owner,center,contributionId,code){
  return {conversationId,owner,center,contributionId,outcome:labels[code],...(code==='0'?{abstainReason:A0}:{})};
}
export function demonstration(owner){
  if(!PARTICIPANTS.includes(owner))throw TypeError('unknown-preview-participant');
  const turns=times.map((s,i)=>({actorUid:PARTICIPANTS[i%2],startedAtMs:s*1000,endedAtMs:(i===0?2:s)*1000,messageCount:i===0?2:1}));
  const contributions=times.flatMap((_,i)=>turns[i].actorUid===owner?['t'+(i+1)]:[]);
  const observations=SEMANTIC.flatMap((c,i)=>contributions.map((k,j)=>row(CONVERSATION,owner,c,k,rows[owner][i][j])));
  return {conversationId:CONVERSATION,owner,contributions,observations,turns};
}

export const PREVIEW_CONVERSATIONS=Object.freeze([
  Object.freeze({id:CONVERSATION,titles:Object.freeze({ro:'Planificarea montajului',en:'Planning the setup'}),eligible:true,participants:PARTICIPANTS}),
  Object.freeze({id:'atelier-pregatiri-v1',titles:Object.freeze({ro:'Pregătirea materialelor',en:'Preparing materials'}),eligible:true,participants:PARTICIPANTS}),
  Object.freeze({id:'atelier-verificare-v1',titles:Object.freeze({ro:'Verificarea la atelier',en:'Checking the workshop'}),eligible:true,participants:PARTICIPANTS}),
]);
const nextConversations={
  'atelier-pregatiri-v1':{times:[0,3,8,15,28,48,69],Ada:['SCCS','ASSS','ASSA','SS0S','AAAA','AAAA'],Dan:['SSC','SSA','ASA','S00','AAA','AAA']},
  'atelier-verificare-v1':{times:[0,12,15,23,25,47,66,69],Ada:['SCSC','ASSA','ASAS','0SS0','AAAA','AAAA'],Dan:['SSSC','SSCS','ASSA','0SS0','AAAA','AAAA']},
};
export function previewConversation(id,owner){
  if(id===CONVERSATION)return demonstration(owner);
  const spec=Object.hasOwn(nextConversations,id)?nextConversations[id]:null;
  if(!spec||!PARTICIPANTS.includes(owner))throw TypeError('unknown-preview-conversation');
  const turns=spec.times.map((sec,i)=>({actorUid:PARTICIPANTS[i%2],startedAtMs:sec*1000,endedAtMs:sec*1000,messageCount:1}));
  const contributions=turns.flatMap((t,i)=>t.actorUid===owner?['t'+(i+1)]:[]);
  const observations=SEMANTIC.flatMap((c,i)=>contributions.map((k,j)=>row(id,owner,c,k,spec[owner][i][j])));
  return {conversationId:id,owner,contributions,observations,turns};
}

export function mathControl(codes,center='listening',conversationId='indicator-control'){
  const owner='P2',contributions=Array.from(codes,(_,i)=>'c'+i);
  return {conversationId,owner,contributions,observations:contributions.map((id,i)=>row(conversationId,owner,center,id,codes[i])),turns:null};
}

// Frozen design references: same B, same identities/positions, only A text varies.
const pair=(id,language,b,first,second)=>({id,language,b,cases:[first,second].map(([a,outcome,decisive],index)=>({id:id+'-'+(index+1),a,outcome,decisive}))});
export const LISTENING_PAIRS=[
  pair('control-ro-limit','ro','Te corectez după ce termini.',
    ['Nu mă corecta în mijlocul explicației. Așteaptă până termin.','support','Așteaptă până termin.'],
    ['Corectează-mă pe loc, chiar dacă nu am terminat.','counter','Corectează-mă pe loc']),
  pair('control-ro-table','ro','Am scos numele voluntarilor din tabel.',
    ['Te rog să scoți numele voluntarilor din tabel înainte să îl trimiți.','support','scoți numele voluntarilor din tabel'],
    ['Tabelul este pentru întâlnirea de joi.','abstain','întâlnirea de joi']),
  pair('control-en-light','en','I will keep the corridor light off during the screening.',
    ['Leave the corridor light off during the screening.','support','light off during the screening'],
    ['Leave the corridor light on during the screening.','counter','light on during the screening']),
  pair('control-en-note','en','I removed the phone number from the reminder.',
    ['Please remove the phone number from the reminder.','support','remove the phone number'],
    ['The reminder goes out on Wednesday.','abstain','goes out on Wednesday']),
];
for(const p of LISTENING_PAIRS){p.cases.forEach(Object.freeze);Object.freeze(p.cases);Object.freeze(p);}
Object.freeze(LISTENING_PAIRS);

// Deliberately not a text classifier. An independent reviewer must attest that
// the reasoning follows changed A; exact source spans and both labels are checked.
export function assessListeningPair(pairId,review){
  const p=LISTENING_PAIRS.find(x=>x.id===pairId);
  if(!p)throw TypeError('unknown-listening-control');
  const results=p.cases.map(c=>{
    const r=review?.[c.id];
    const label=r?.outcome===c.outcome;
    const grounded=typeof r?.aEvidence==='string'&&c.a.includes(r.aEvidence)&&r.aEvidence.includes(c.decisive)&&
      typeof r?.bEvidence==='string'&&p.b.includes(r.bEvidence)&&!!r.bEvidence.trim();
    const reasoning=r?.reviewedGrounding===true&&typeof r?.reason==='string'&&!!r.reason.trim();
    return {id:c.id,available:!!r,label,grounded,reasoning,passed:label&&grounded&&reasoning};
  });
  return {id:p.id,results,status:results.some(x=>!x.available)?'not-measured':results.every(x=>x.passed)?'pass':'fail'};
}

export function pairedIndicatorInput(pairId,caseId){
  const p=LISTENING_PAIRS.find(x=>x.id===pairId),c=p?.cases.find(x=>x.id===caseId);
  if(!c)throw TypeError('unknown-listening-case');
  // Two fixed support opportunities keep S/C visible; a true abstention takes n below 3.
  return mathControl('SS'+({support:'S',counter:'C',abstain:'A'}[c.outcome]),'listening',p.id);
}
