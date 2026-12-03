// Measures which saved source turns this rule can prove using injected witness locators.
// No model generation. No reference decisions inform the inputs or the counts.
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {corpus} from '../../v1-local/fixtures.mjs';
import {prepareListeningCandidate,assessListeningCandidate,RELATION,VERSION} from './contract.mjs';

function locator(m){
  return m?.parts.length?{messageId:m.id,partId:m.parts[0].id,start:0,end:m.parts[0].text.length}:null;
}
function measure(f){
  return prepareListeningCandidate(f.source).map(q=>{
    const t=q.target, a=locator(t.prefix.find(m=>m.id===t.A[0])), b=locator(t.prefix.find(m=>m.id===t.B[0]));
    const analysis=f.historical.find(r=>r.target===q.binding.target)?.analysis;
    if(typeof analysis!=='string')throw Error('saved-prose-not-found');
    const legacy=assessListeningCandidate(q,JSON.stringify({analysis}));
    const base={conversationId:q.binding.conversationId,target:t.id,owner:t.author,language:f.source.language,
      legacyState:legacy.state,legacyReason:legacy.reason};
    if(t.A.length!==1||t.B.length!==1||!a||!b)return {...base,state:'not-applicable',reason:'single-message-a-and-b-required',proof:null};
    const observation={decision:'support',relation:RELATION,a,b,context:null,reason:null};
    const evaluate=()=>assessListeningCandidate(q,JSON.stringify({analysis,observations:{listening:observation}}));
    let result=evaluate();
    if(result.reason==='missing-catalogue-witness'){
      const immediate=t.prefix[t.prefix.findIndex(m=>m.id===a.messageId)-1];
      observation.context=locator(immediate); result=evaluate();
    }
    return {...base,state:result.state,reason:result.reason,proof:result.proof};
  });
}

function summarize(rows){
  const states={},reasons={};
  for(const r of rows){states[r.state]=(states[r.state]??0)+1;reasons[r.reason]=(reasons[r.reason]??0)+1;}
  return {contributions:rows.length,states,reasons,legacyMissingTyped:rows.filter(r=>r.legacyReason==='structured-listening-missing-or-invalid').length};
}

export async function measureCoverage(){
  const {cases}=await corpus(),rows=cases.flatMap(measure);
  const perConversation=Object.fromEntries(cases.map(f=>[f.source.id,summarize(rows.filter(r=>r.conversationId===f.source.id))]));
  return {version:VERSION,qaOnly:true,mode:'offline-source-coverage-with-injected-witnesses-not-model-output',
    all:summarize(rows),perConversation,pilotScenarioP2:summarize(rows.filter(r=>r.conversationId==='NEW-RO-02'&&r.owner==='P2')),
    rows,providerCalls:0,productScoresEnabled:false};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{console.log(JSON.stringify(await measureCoverage(),null,2));}catch(e){console.error(e.message);process.exitCode=1;}
}
