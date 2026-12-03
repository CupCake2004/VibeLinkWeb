import {hash} from '../postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../postanalysis-direct/profile.mjs';

const copy=structuredClone;
const label=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{1,63}$/u.test(x);
const text=x=>typeof x==='string'&&x.trim().length>0;
const allowed=['support','counter','abstain','A0'];
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const normalized=x=>x.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
const semanticKey=l=>hash([l.center,l.language,normalized(l.rule)]);
const exampleKey=x=>hash([normalized(x.a),normalized(x.b)]);

// Immutable, operator-reviewed catalogue of authored fictional examples.
// Incoming review jobs refer to a key; there is no path for persisting a
// proposal's free text, transcripts, quotes, account, room or source IDs.
export function validatedCatalogue(raw){
 const map=new Map(),rules=new Set(),pairs=new Set();
 for(const l of raw){
  if(!exact(l,['key','language','center','rule','why','example','contrast','tags'])||!label(l.key)||map.has(l.key)||
   !SEMANTIC.includes(l.center)||!['ro','en'].includes(l.language)||!text(l.rule)||!text(l.why)||rules.has(semanticKey(l))||
   !Array.isArray(l.tags)||!l.tags.length||!l.tags.every(text))throw Error('invalid-or-duplicate-catalogue-lesson');
  for(const c of [l.example,l.contrast]){
   if(!exact(c,['a','b','why','decision'])||!text(c.a)||!text(c.b)||!text(c.why)||!allowed.includes(c.decision)||pairs.has(exampleKey(c))||
    (l.center==='expression'?c.decision==='counter':c.decision==='A0'))throw Error('invalid-or-duplicate-fictional-example');
   pairs.add(exampleKey(c));
  }
  if(l.example.decision===l.contrast.decision)throw Error('contrast-does-not-discriminate');
  rules.add(semanticKey(l));map.set(l.key,copy(l));
 }
 const sha=hash([...map.values()]);
 return Object.freeze({sha,get:key=>map.has(key)?copy(map.get(key)):null});
}

const initial={epoch:0,learning:true,revision:0,version:'qa-memory-0'};
export function createVerifiedMemory({store,catalogue,releaseVerifier,generatorId}){
 if(typeof store?.transact!=='function'||typeof releaseVerifier?.check!=='function'||!releaseVerifier.id||releaseVerifier.id===generatorId)
  throw Error('independent-lesson-release-gate-required');
 const doc={active:'control',version:v=>`version-${v}`};
 async function initialize(){
  return store.transact(async tx=>{
   const gate=await tx.get(doc.active);
   if(gate){if(gate.catalogueSha!==catalogue.sha)throw Error('catalogue-version-mismatch');return;}
   tx.set(doc.version(initial.version),{keys:[],catalogueSha:catalogue.sha});
   tx.set(doc.active,{...initial,catalogueSha:catalogue.sha});
  });
 }
 async function snapshot(){
  return store.transact(async tx=>{
   const gate=await tx.get(doc.active);if(gate?.catalogueSha!==catalogue.sha)throw Error('missing-or-incompatible-memory-state');
   const row=await tx.get(doc.version(gate.version));
   if(row?.catalogueSha!==catalogue.sha)throw Error('missing-or-incompatible-memory-version');
   const lessons=row.keys.map(k=>{const l=catalogue.get(k);if(!l)throw Error('lesson-not-in-catalogue');return l;});
   return {...gate,lessons};
  });
 }
 function freeze(){ // expose only through the trusted operator wrapper
  return store.transact(async tx=>{
   const gate=await tx.get(doc.active);if(gate?.catalogueSha!==catalogue.sha)throw Error('missing-or-incompatible-memory-state');
   if(!gate.learning)return {frozen:true,version:gate.version,epoch:gate.epoch,changed:false};
   const next={...gate,epoch:gate.epoch+1,learning:false};tx.set(doc.active,next);
   return {frozen:true,version:next.version,epoch:next.epoch,changed:true};
  });
 }
 async function release({analysis,target,center,lessonKey}){
  const lesson=catalogue.get(lessonKey),row=analysis?.rows?.find(x=>x.target===target);
  const first=row?.first?.find(x=>x.cell.center===center),final=row?.final?.find(x=>x.cell.center===center);
  if(!lesson||lesson.center!==center||final?.grade.score!==1||final.cell.status!=='mechanically-valid'||
    row.final.some(x=>x.grade.score===null)||row.changes.some(x=>x.priorScore===1&&x.afterScore!==1))
   return {status:'not-verified'};
  const kind=first.grade.score===1?'supported-observation':'verified-correction';
  const lease={version:analysis.memoryVersion,epoch:analysis.memoryEpoch};
  // Distinct from generation; it checks the pre-authored rule and both controls.
  // No transcript or personal data is supplied to this persistence gate.
  const proof=await releaseVerifier.check({lesson,kind});
  if(proof?.relevance!==true||proof?.regressionFree!==true||proof?.contrastVerified!==true)return {status:'not-verified'};
  return store.transact(async tx=>{
   const gate=await tx.get(doc.active);if(gate?.catalogueSha!==catalogue.sha)throw Error('missing-or-incompatible-memory-state');
   if(!gate.learning||gate.epoch!==lease.epoch)return {status:'frozen',version:gate.version};
   if(gate.version!==lease.version)return {status:'stale-source-version',version:gate.version};
   const prior=await tx.get(doc.version(gate.version));
   if(prior?.catalogueSha!==catalogue.sha)throw Error('missing-or-incompatible-memory-version');
   if(prior.keys.includes(lessonKey))return {status:'duplicate',version:gate.version};
   const revision=gate.revision+1,version=`qa-memory-${revision}`;
   if(await tx.get(doc.version(version)))throw Error('immutable-memory-version-exists');
   tx.set(doc.version(version),{keys:[...prior.keys,lessonKey],catalogueSha:catalogue.sha});
   tx.set(doc.active,{...gate,version,revision});
   return {status:'released',version,lessonKey,kind};
  });
 }
 return {initialize,snapshot,release,freeze};
}

export function createMemoryOperator({memory,authorize}){
 if(typeof authorize!=='function')throw Error('operator-authorizer-required');
 return Object.freeze({async freeze(principal){
  if(await authorize(principal,'analysis.memory.freeze')!==true)throw Error('memory-operator-required');
  return memory.freeze();
 }});
}

// Operate only under a server-selected namespace with Admin SDK credentials.
// No callable or client rules are wired. Transactions re-read the gate on
// conflict, so an in-flight publisher cannot pass a committed freeze.
export function firestoreMemoryStore(db,namespace){
 if(!/^analysis_memory_qa_[a-z0-9_]{1,50}$/.test(namespace))throw Error('invalid-qa-memory-namespace');
 return {transact:operation=>db.runTransaction(t=>operation({
  get:async key=>(await t.get(db.collection(namespace).doc(key))).data(),
  set:(key,value)=>t.set(db.collection(namespace).doc(key),value),
 }))};
}

export function localAtomicMemoryStore(){
 const docs=new Map();let queue=Promise.resolve();
 return {transact(operation){
  const done=queue.then(async()=>{
   const writes=new Map(),tx={get:async key=>docs.has(key)?copy(docs.get(key)):undefined,
    set:(key,value)=>writes.set(key,copy(value))};
   const result=await operation(tx);
   for(const [key,value] of writes)docs.set(key,value);
   return result;
  });
  queue=done.then(()=>undefined,()=>undefined);return done;
 },inspect:()=>copy(Object.fromEntries(docs))};
}
