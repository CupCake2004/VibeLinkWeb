import {A0,SEMANTIC} from './calculator.mjs';

export const OBSERVATION_VERSION='analysis-v1-observations-1';
const VOTES=['support','counter'];
const VERDICTS=[...VOTES,'abstain','inconclusive'];
const ROLES=['a','b','history'];
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fields=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const observationFields=['center','owner','contributionId','verdict','abstainReason','sources','justification'];

function checkSources(row,target){
  const seen=new Set(),roles=new Set();
  for(const ref of row.sources){
    if(!fields(ref,['messageId','author','role'])||!nonempty(ref.messageId)||!nonempty(ref.author)||
      !ROLES.includes(ref.role)||seen.has(ref.messageId))return 'invalid-or-duplicate-source';
    seen.add(ref.messageId);
    const m=target.prefix.find(x=>x.id===ref.messageId);
    if(!m)return 'outside-eligible-prefix';
    if(ref.author!==m.author)return 'wrong-message-author';
    const role=target.B.includes(m.id)?'b':target.A.includes(m.id)?'a':'history';
    if(ref.role!==role||role==='b'&&m.author!==target.author||role==='a'&&m.author===target.author)return 'wrong-evidence-role';
    const firstB=target.prefix.find(x=>target.B.includes(x.id));
    if(!firstB||!Number.isSafeInteger(m.position)||
      role!=='b'&&m.position>=firstB.position)return 'wrong-source-order';
    roles.add(role);
  }
  return roles;
}

// The caller owns the binding, derived from the immutable eligible input, not
// from model output. Keep semantic review separate from identity/role checks.
// No review function (or a non-affirmative result) cannot produce a vote.
export function inspectSemanticRoom({roomId,owner,participant,plan},batch,{confirmMeaning=()=>false}={}){
  const targets=new Map(plan.targets.filter(t=>t.author===participant).map(t=>[t.id,t]));
  const rows=new Map(),issues=[];
  const shape={version:OBSERVATION_VERSION,conversationId:roomId,owner,contributions:[...targets.keys()],observations:[]};
  const finish=()=>({input:{...shape,observations:[...rows.values()]},issues});
  const store=(contributionId,center,outcome,abstainReason=null)=>rows.set(JSON.stringify([contributionId,center]),
    {conversationId:roomId,owner,contributionId,center,outcome,abstainReason});
  if(batch===null||batch===undefined)return finish(); // all planned cells are technically missing
  if(!fields(batch,['version','conversationId','owner','revision','snapshotDigest','observations'])||
     batch.version!==OBSERVATION_VERSION||batch.conversationId!==roomId||batch.owner!==owner||
     batch.revision!==plan.source.revision||batch.snapshotDigest!==plan.source.snapshotDigest||!Array.isArray(batch.observations)){
    issues.push({reason:'invalid-semantic-batch-binding'});
    for(const id of targets.keys())for(const center of SEMANTIC)store(id,center,'technical-invalid');
    return finish();
  }
  for(const row of batch.observations){
    const id=row?.contributionId,center=row?.center,target=targets.get(id);
    if(!target||!SEMANTIC.includes(center)){issues.push({reason:'unexpected-contribution-or-center'});continue;}
    const problem=reason=>issues.push({contributionId:id,center,reason});
    const invalid=reason=>{problem(reason);store(id,center,'technical-invalid');};
    if(rows.has(JSON.stringify([id,center]))){invalid('duplicate-observation');continue;}
    const verdict=row.verdict,a0=row.abstainReason===A0;
    if(!fields(row,observationFields)||row.owner!==owner||!VERDICTS.includes(verdict)||
      !nonempty(row.justification)||!Array.isArray(row.sources)||
      center==='expression'&&verdict==='counter'||
      row.abstainReason!==null&&!(a0&&center==='expression'&&verdict==='abstain')){
      invalid('invalid-observation-shape-or-binding');continue;
    }
    if(!VOTES.includes(verdict)&&!a0){
      if(row.sources.length)invalid('nonvoting-observation-with-sources');
      else store(id,center,verdict); // recorded abstention is not automatically A₀ or counter
      continue;
    }
    const roles=checkSources(row,target);
    if(typeof roles==='string'){invalid(roles);continue;}
    if(!roles.has('b')||(['continuity','listening'].includes(center)&&!roles.has('a'))){invalid('required-role-missing');continue;}
    if(confirmMeaning(row,target)!==true){
      problem('semantic-support-not-confirmed');store(id,center,'inconclusive');continue;
    }
    store(id,center,verdict,row.abstainReason);
  }
  return finish();
}

// Projection consumes only sanitized count inputs, never model prose/quotes.
// A missing/unbound room may not disappear from the denominator.
export function semanticWindowSources(roomIds,owner,batches){
  if(!Array.isArray(batches)||batches.length!==roomIds.length)return null;
  const ordered=new Map();
  for(const input of batches){
    if(!fields(input,['version','conversationId','owner','contributions','observations'])||
      input.version!==OBSERVATION_VERSION||input.owner!==owner||!roomIds.includes(input.conversationId)||
      ordered.has(input.conversationId)||!Array.isArray(input.contributions)||!Array.isArray(input.observations))return null;
    ordered.set(input.conversationId,input);
  }
  return ordered;
}
