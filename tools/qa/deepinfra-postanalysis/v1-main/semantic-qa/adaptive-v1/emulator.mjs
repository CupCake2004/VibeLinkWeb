// Local QA only. Start a cached Firestore emulator with a demo project on a
// free loopback port; never reuse an existing cloud or emulator connection.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {ROOT} from '../plan.mjs';
import {demonstrate} from './demo.mjs';
import {firestoreMemoryStore} from '../../../../../../functions/postanalysis-adaptive/memory.mjs';

assert.equal(process.argv.length,5,'usage: node emulator.mjs <java-executable> <cached-emulator.jar> <receipt.json>');
const [java,jar,file]=process.argv.slice(2),report=resolve(file);
assert(report.startsWith(join(ROOT,'output','private-evaluation')+'\\')||report.startsWith(join(ROOT,'output','private-evaluation')+'/'));
const req=createRequire(join(ROOT,'functions','package.json')),{initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
const listener=createServer().listen(0,'127.0.0.1');await once(listener,'listening');const {port}=listener.address();await new Promise(ok=>listener.close(ok));
const project='demo-adaptive-v1',txNamespace='analysis_memory_qa_'+randomUUID().replaceAll('-','');
const proc=spawn(java,['-jar',jar,'--host','127.0.0.1','--port',String(port),'--project_id',project],{windowsHide:true,stdio:['ignore','pipe','pipe']});
let output='',app,db;const started=Date.now();
try{
 await new Promise((ok,bad)=>{
  const timer=setTimeout(()=>bad(Error('cached-emulator-not-ready: '+output.slice(-1500))),18000);
  const data=chunk=>{output+=chunk;if(/Dev App Server is now running|API endpoint:/i.test(output)){clearTimeout(timer);ok();}};
  proc.stdout.on('data',data);proc.stderr.on('data',data);
  proc.once('error',e=>{clearTimeout(timer);bad(e);});proc.once('exit',code=>{clearTimeout(timer);bad(Error(`cached-emulator-exited-${code}: `+output.slice(-1500)));});
 });
 process.env.FIRESTORE_EMULATOR_HOST=`127.0.0.1:${port}`;
 app=initializeApp({projectId:project},'adaptive-'+txNamespace);db=getFirestore(app);
 const proof=await demonstrate(firestoreMemoryStore(db,txNamespace));
 const docs=(await db.collection(txNamespace).get()).docs.map(d=>[d.id,d.data()]);
 assert.equal(docs.length,4);
 assert.deepEqual(docs.map(([id])=>id).sort(),['control','version-qa-memory-0','version-qa-memory-1','version-qa-memory-2']);
 assert.equal(docs.find(([id])=>id==='control')[1].learning,false);
 for(const [key,data] of docs.filter(([key])=>key.startsWith('version-'))){
  assert.deepEqual(Object.keys(data).sort(),['catalogueSha','keys']);assert(!JSON.stringify(data).includes('demo-adaptiv'));
 }
 const result={backend:'cached Firestore emulator, Admin SDK transactions',project,loopbackOnly:true,qaNamespace:txNamespace,
  elapsedMs:Date.now()-started,analyses:proof.analysesExecuted,verified:proof.analysesVerified,lessonsAdded:proof.lessonsAdded,
  gate:proof.operator,storedDocuments:docs,providerCalls:0,realUsers:0};
 await writeFile(report,JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(result));
}finally{
 if(app){await db?.terminate();await deleteApp(app);}
 if(proc.exitCode===null){const close=once(proc,'exit').catch(()=>{});proc.kill();await close;}
}
