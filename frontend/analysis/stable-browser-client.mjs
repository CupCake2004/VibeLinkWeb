// The same RAM-only, same-origin worker client is used by QA and the local pilot.
export function createStableBrowserClient({root='/output/private-evaluation/2026-10-22-five-center-stable-refit-1/browser/',expectedVersion=null,createWorker=url=>new Worker(url,{type:'module'})}={}){
 if(!root.startsWith('/output/private-evaluation/')||!root.endsWith('/browser/')||root.includes('..')||root.includes('?')||root.includes('#'))throw TypeError('invalid-stable-QA-root');
 const worker=createWorker(root+'worker.mjs'),pending=new Map();let next=0,closed=false,lastStats=null;
 const request=(type,input)=>new Promise((resolve,reject)=>{
  if(closed){reject(new DOMException('Closed','AbortError'));return;}
  const id=++next,timer=setTimeout(()=>{close();reject(Error('worker-timeout'));},180000);
  pending.set(id,{resolve,reject,timer});worker.postMessage({id,type,input});
 });
 worker.onmessage=({data})=>{const p=pending.get(data.id);if(!p)return;clearTimeout(p.timer);pending.delete(data.id);
  if(data.ok){lastStats=data.value.stats??lastStats;p.resolve(data.value);}else p.reject(Error(data.code));};
 function close(){closed=true;worker.terminate();for(const p of pending.values()){clearTimeout(p.timer);p.reject(new DOMException('Worker stopped','AbortError'));}pending.clear();}
 worker.onerror=close;
 return{async initialize(){const proof=await request('init');if(expectedVersion&&proof.headVersion!==expectedVersion){close();throw Error('stable-release-version-mismatch');}
   return{proof,evaluator:{version:proof.headVersion,headInventory:proof.headInventory,centerBindings:proof.centerBindings??null,async evaluateBatch(input){return(await request('infer',input)).predictions;}}};},
  close,get stats(){return lastStats;}};
}
