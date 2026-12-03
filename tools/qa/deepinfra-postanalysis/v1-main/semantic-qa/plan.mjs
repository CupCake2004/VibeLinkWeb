import assert from 'node:assert/strict';
import {access,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {hash,prepareDirect} from '../../../../../functions/postanalysis-direct/plan.mjs';
import {PROFILE} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {HOLDOUT,materializeHoldout} from '../semantic-holdout.mjs';
import {OBSERVATION_VERSION} from '../../../../../frontend/analysis/indicators/semantic-observations.mjs';
import {ADAPTER,candidateRequest,SCHEMA} from './adapter.mjs';
import {readPilotLedger,reconcileBeforeRun,stageBudget} from './budget.mjs';
import {ROOT,LOCK,COMMON,digest,pretty} from '../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';

export {ROOT,LOCK,COMMON,digest,pretty};
export const RUN='analysis-v1-semantic-holdout-qa-1';
export const OUT=join(ROOT,'output/private-evaluation/2026-11-20-analysis-v1-semantic-holdout-qa-1');
export const HOLDOUT_HASH='92b200738d49b08765f83eda87620fa9efdac1dba2edd95111ccb54588e0a16e';
export const LIMITS={headersMs:360000,bodyMs:30000,requestMs:390000,saveReserveMs:10000,runMs:6400000,
 maxInputGuard:16384,maxOutputTokens:2304,responseBytes:1048576};
const DIR='tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/';
const PRI='tools/qa/deepinfra-postanalysis/v1-pilot/';
const BASE='functions/postanalysis-direct/';
const PROFILE_PINS={base:'97d3e2f8c37484a72fae8056833a8c8d9c131c55527e8e1569df9b553079fb14',
 parser:'449718605f2ca01f5923d62dd9a7872ff873f4daab2f2af811ff414b9e30707c'};
const PINS=[...['adapter.mjs','budget.mjs','plan.mjs','run.mjs','review.mjs','test.mjs','Start-Probe.ps1','PROTOCOL.md'].map(n=>DIR+n),
 'tools/qa/deepinfra-postanalysis/v1-main/semantic-holdout.mjs','tools/qa/deepinfra-postanalysis/v1-main/V1-EIGHT-INTEGRATION.md',
 BASE+'plan.mjs',BASE+'profile.mjs','frontend/analysis/direct-base/profile.mjs','frontend/analysis/direct-base/parser-v3.mjs',
 ...['calculator.mjs','presentation.mjs','window.mjs','structural-window.mjs','semantic-observations.mjs'].map(n=>'frontend/analysis/indicators/'+n),
 'frontend/analysis/structural-observations.mjs','frontend/analysis/dialogue-observations.mjs',
 ...['cloud-readonly.mjs','restart-3/ops.mjs','indicator-bridge-1/probe-1/run.mjs','indicator-bridge-1/probe-1/plan.mjs'].map(n=>PRI+n),
 'tools/qa/deepinfra-postanalysis/probe-transport-continuation.mjs','functions/conversation.postanalysis.transport-v2.js'];

export async function missing(path){
 try{await access(path);}catch(e){if(e.code==='ENOENT')return;throw e;}
 throw Error('existing-artifact-or-active-lock-no-retry');
}

export function requestCost(bodyBytes){
 const inputGuard=bodyBytes+4096,outputMaximum=LIMITS.maxOutputTokens;
 assert(Number.isSafeInteger(bodyBytes)&&bodyBytes>0&&inputGuard<=LIMITS.maxInputGuard,'request-outside-guard');
 return {bodyBytes,inputGuard,outputMaximum,reserveMicroUSD:Math.ceil((inputGuard*10+outputMaximum*32)*125/10000)};
}

export function buildInputs(){
 assert.equal(hash(HOLDOUT),HOLDOUT_HASH,'fixed-holdout-changed');
 const prepared=[],requests=[],references=[],rooms=[];
 for(const fixture of HOLDOUT.cases){
  const {source,reference}=materializeHoldout(fixture),plan=prepareDirect(source);
  assert.equal(plan.targets.length,4);
  rooms.push({id:fixture.id,language:fixture.language});
  references.push(...reference.map(row=>({...row,roomId:fixture.id,language:fixture.language,disputed:row.verdict==='inconclusive'})));
  for(const [i,target] of plan.targets.entries()){
   const base=plan.requests[i],q=candidateRequest(base),bytes=Buffer.from(JSON.stringify(q.body));
   assert.equal(digest(bytes),q.sha256);
   const id=target.key.replace(':','-');
   prepared.push({target,plan,bytes});
   requests.push({id,file:'request-'+id+'.json',sha256:q.sha256,baseBodySha256:base.requestSha256,
    binding:{roomId:fixture.id,language:fixture.language,owner:target.author,contribution:target.id,revision:source.revision,
     snapshotDigest:plan.source.snapshotDigest,A:target.A,B:target.B,eligibleIds:target.eligibleIds},...requestCost(bytes.length)});
  }
 }
 assert.equal(requests.length,16);assert.equal(references.length,96);assert.equal(references.filter(r=>r.disputed).length,1);
 return {requests,prepared,evaluation:{holdout:HOLDOUT.version,holdoutSha256:HOLDOUT_HASH,provenance:HOLDOUT.provenance,
  reviewProtocol:DIR+'PROTOCOL.md',rooms,windows:HOLDOUT.windows,cells:references}};
}

async function pins(){
 const rows=await Promise.all(PINS.map(async path=>({path,sha256:digest(await readFile(join(ROOT,path)))})));
 for(const {path,sha256} of rows){
  if(path===BASE+'profile.mjs'||path==='frontend/analysis/direct-base/profile.mjs')assert.equal(sha256,PROFILE_PINS.base);
  if(path==='frontend/analysis/direct-base/parser-v3.mjs')assert.equal(sha256,PROFILE_PINS.parser);
 }
 return rows;
}

export async function prepare({readCloud=readPilotLedger}={}){
 assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
 await missing(LOCK);await missing(OUT);
 const historic=await reconcileBeforeRun(),fresh=await readCloud();
 const {requests,prepared,evaluation}=buildInputs(),budget=stageBudget(requests,historic,fresh);
 const evaluationBytes=Buffer.from(pretty(evaluation)),schemaBytes=Buffer.from(pretty(SCHEMA));
 const manifest={version:RUN,preparedAt:new Date().toISOString(),approved:false,providerCallsDuringPreparation:0,
  adapter:ADAPTER,contract:OBSERVATION_VERSION,model:PROFILE.model,endpoint:PROFILE.endpoint,base:PROFILE.version,
  baseParser:PROFILE.provenance.parser,baseParserUsedForVotes:false,settings:PROFILE.settings,
  holdoutSha256:HOLDOUT_HASH,plannedJudgments:96,disputedJudgments:1,maxCalls:16,concurrency:1,retries:0,fallback:false,
  order:requests.map(x=>x.id),limits:LIMITS,requests,budget,frozenLedger:historic.ledger,cloudReadOnly:fresh,
  exactSchema:{file:'schema.json',sha256:digest(schemaBytes)},fixedEvaluation:{file:'fixed-evaluation.json',sha256:digest(evaluationBytes)},
  sourcePins:await pins(),stopping:'Integrity, approval, active lock, changed budget or lease, time guard, rejected protocol, unknown usage or transport, or failed save. Malformed complete model text is archived as invalid; no retry or fallback.',
  reviewAfterPredictionsFrozen:true,referenceInModelPayload:false,productScoresEnabled:false,noDeploy:true};
 const bytes=Buffer.from(pretty(manifest)),sha=digest(bytes);
 await mkdir(OUT);
 for(const [i,slot] of requests.entries())await writeFile(join(OUT,slot.file),prepared[i].bytes,{flag:'wx'});
 for(const [file,content] of [['schema.json',schemaBytes],['fixed-evaluation.json',evaluationBytes],['manifest.json',bytes],['manifest.sha256',sha+'\n']]){
  await writeFile(join(OUT,file),content,{flag:'wx'});
 }
 return {manifestSha256:sha,budget,maxCalls:16,judgments:96,providerCalls:0};
}

export async function verify(expected){
 const bytes=await readFile(join(OUT,'manifest.json')),sha=digest(bytes),manifest=JSON.parse(bytes);
 assert.equal(sha,(await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),'manifest-digest-mismatch');
 if(expected!==undefined)assert.equal(sha,expected,'approval-manifest-mismatch');
 assert.equal(manifest.version,RUN);assert.equal(manifest.adapter,ADAPTER);assert.equal(manifest.contract,OBSERVATION_VERSION);
 assert.equal(manifest.holdoutSha256,HOLDOUT_HASH);assert.deepEqual(manifest.settings,PROFILE.settings);
 assert.equal(manifest.endpoint,PROFILE.endpoint);assert.equal(manifest.model,PROFILE.model);
 assert.deepEqual(manifest.limits,LIMITS);assert.deepEqual(manifest.sourcePins,await pins(),'pinned-source-changed');
 assert.equal(manifest.maxCalls,16);assert.equal(manifest.concurrency,1);assert.equal(manifest.retries,0);assert.equal(manifest.fallback,false);
 const p=buildInputs();assert.deepEqual(p.requests,manifest.requests);assert.deepEqual(manifest.order,p.requests.map(q=>q.id));
 for(const [i,slot] of p.requests.entries())assert.deepEqual(await readFile(join(OUT,slot.file)),p.prepared[i].bytes,'frozen-request-changed');
 for(const [slot,content] of [[manifest.exactSchema,SCHEMA],[manifest.fixedEvaluation,p.evaluation]]){
  const actual=await readFile(join(OUT,slot.file));assert.equal(digest(actual),slot.sha256);assert.equal(actual.toString(),pretty(content));
 }
 assert.equal(manifest.budget.reserveMicroUSD,p.requests.reduce((n,r)=>n+r.reserveMicroUSD,0));
 return {...p,manifest,manifestSha256:sha};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.deepEqual(process.argv.slice(2),['--prepare-readonly'],'explicit-preparation-required');
  console.log(JSON.stringify(await prepare()));
 }catch(e){console.error(/^[a-z0-9-]+$/i.test(e.message)?e.message:'preparation-stopped-no-credential-logged');process.exitCode=1;}
}
