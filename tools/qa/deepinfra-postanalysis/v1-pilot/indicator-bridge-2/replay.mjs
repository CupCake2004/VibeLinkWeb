import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {corpus} from '../../v1-local/fixtures.mjs';
import {OUT,digest,verifyFrozen} from '../indicator-bridge-1/probe-1/plan.mjs';
import {assessListeningIdsCandidate,prepareListeningIdsCandidate,VERSION} from './contract.mjs';

const PROBE_SHA='b283e0b44284dcf7b9b7ca92cc6c76673980d6daa98609e9378ef0903b8b3dd7';
const RESULT_SHAS={
  t11:'3617380cd3870ef522f1eb53dbb00b23db6f1216790a54eea684b2df24b0e0a1',
  t5:'0fdade02a90fdda9f5dec60da7c6d75d815421ce6406b3009544926d6466974f',
  t9:'6103194abaf475b098f1a6f39dd388bdcdf62b83dae815559ffd8fad88c13619',
};

export function projectSavedObservation(original){
  assert.deepEqual(Object.keys(original).sort(),['a','b','context','decision','reason','relation']);
  const projected={...original};
  for(const role of ['a','b','context']){
    const locator=original[role];
    if(locator===null)continue;
    assert.deepEqual(Object.keys(locator).sort(),['end','messageId','partId','start']);
    assert.equal(typeof locator.messageId,'string');
    projected[role]=locator.messageId;
  }
  return projected;
}

export async function replaySaved(){
  const {manifest,prepared}=await verifyFrozen(PROBE_SHA);
  const {cases}=await corpus();
  const fixture=cases.find(x=>x.source.id==='NEW-RO-02');
  assert(fixture,'pinned-diagnostic-conversation-missing');
  const candidates=prepareListeningIdsCandidate(fixture.source);
  const rows=[];
  for(const [i,slot] of manifest.requests.entries()){
    const old=prepared[i].q;
    const q=candidates.find(x=>x.target.key===old.target.key);
    assert(q,'missing-identical-replay-target');
    assert.deepEqual(q.target,old.target,'replay-prefix-or-target-changed');
    for(const key of ['conversationId','revision','owner','target','center','snapshotDigest','baseRequestSha256','profile']){
      assert.equal(q.binding[key],old.binding[key],'replay-binding-changed: '+key);
    }
    const bytes=await readFile(join(OUT,'result-'+slot.id+'.json'));
    const resultSha256=digest(bytes);
    assert.equal(resultSha256,RESULT_SHAS[slot.id],'historical-response-changed');
    const saved=JSON.parse(bytes);
    assert.equal(saved.manifestSha256,PROBE_SHA);
    assert.equal(saved.requestSha256,slot.sha256);
    assert.equal(saved.target,q.binding.target);
    assert.equal(saved.owner,q.binding.owner);
    assert.equal(saved.complete,true);
    assert.equal(saved.exactJsonSchemaValid,true);
    const response=JSON.parse(saved.rawEnvelope).choices[0];
    assert.equal(response.finish_reason,'stop');
    const original=JSON.parse(response.message.content);
    assert.equal(original.analysis,saved.adapter.analysis);
    const recorded=original.observations.listening;
    assert.equal(recorded.decision,saved.adapter.declaredDecision);
    const projected=projectSavedObservation(recorded);
    const assessed=assessListeningIdsCandidate(q,JSON.stringify({analysis:original.analysis,observations:{listening:projected}}));
    assert.deepEqual(assessed.declared,projected);
    assert.equal(assessed.analysis,original.analysis);
    const {state,reason,issues,evidence,selectionCheck,proseConsistency,countableVote}=assessed;
    rows.push({id:slot.id,participant:q.binding.owner,target:q.binding.target,projected,
      originalLocatorObjects:{a:recorded.a,b:recorded.b,context:recorded.context},
      previous:{state:saved.adapter.state,reason:saved.adapter.reason,countableVote:saved.adapter.countableVote,resultSha256},
      preservedAnalysisSha256:digest(original.analysis),
      replay:{state,reason,issues,evidence,selectionCheck,proseConsistency,countableVote}});
  }
  return {version:VERSION,qaOnly:true,inference:false,providerCalls:0,productScoresEnabled:false,sourceManifestSha256:PROBE_SHA,rows};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log(JSON.stringify(await replaySaved(),null,2));
}
