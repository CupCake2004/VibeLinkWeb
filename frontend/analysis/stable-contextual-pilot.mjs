import {createStableBrowserClient} from './stable-browser-client.mjs';
import {STABLE_QA_RELEASE} from './models/stable-qa-release.mjs';
export function stableContextualPilotRequested(locationLike=globalThis.location){
 if(!locationLike||!['localhost','127.0.0.1'].includes(locationLike.hostname))return false;
 const f=new URLSearchParams(locationLike.search||'');
 return f.get('conversationV2Pilot')==='1'&&f.get('e2eePilot')==='1'&&f.get('semanticHead')==='stable-v1';
}
export function createStableContextualPilot({release=STABLE_QA_RELEASE,clientFactory=createStableBrowserClient}={}){
 release=release?structuredClone(release):null;
 let client=null,loading=null,generation=0;
 const unavailableVersion='stable-QA-unavailable';
 const clear=()=>{generation++;client?.close();client=null;loading=null;};
 async function initialize(){
  if(!release||release.productScoresEnabled!==false)throw Error('stable-QA-release-unavailable');
  if(!loading){const current=generation;client=clientFactory({root:release.root,expectedVersion:release.version});
   const active=client;
   loading=active.initialize().then(value=>{
    if(current!==generation){active.close();throw new DOMException('Cancelled','AbortError');}
    if(value.proof.headVersion!==release.version||value.proof.profileDigest!==release.profileDigest||JSON.stringify(value.proof.headInventory)!==JSON.stringify(release.headInventory)||
      JSON.stringify(value.proof.centerBindings??null)!==JSON.stringify(release.centerBindings??null))throw Error('stable-release-profile-mismatch');
    return value;
   }).catch(e=>{if(current===generation)clear();throw e;});
  }
  return loading;
 }
 return {version:release?.version??unavailableVersion,headInventory:release?.headInventory?structuredClone(release.headInventory):null,
  get centerBindings(){return release?.centerBindings?structuredClone(release.centerBindings):null;},
  async initialize(){return(await initialize()).proof;},async evaluateBatch(input){const value=await initialize();return value.evaluator.evaluateBatch(input);},
  clear,close:clear,get stats(){return client?.stats??null;}};
}
