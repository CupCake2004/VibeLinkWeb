// Loopback-only controlled mode. Real Firestore emulator, simulated Auth/App Check/provider.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {fixture,seed,request,stubResult,createPostanalysisService} from './flow-support.mjs';
const require=createRequire(import.meta.url),port=5503,origin='http://127.0.0.1:'+port;
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:19385')throw Error('local-emulator-required-no-cloud-fallback');
const runtimeRequire=createRequire(new URL('../../../functions/package.json',import.meta.url));
const {initializeApp}=runtimeRequire('firebase-admin/app'),{getFirestore}=runtimeRequire('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-vibelink-postanalysis'}),db=getFirestore(app),nonce=randomUUID(),f=await fixture('qa_room_'+nonce.replaceAll('-',''));
await seed(db,f);let simulatedCalls=0;
const service=createPostanalysisService({db,historicalReserve:987348,getSecret:()=>'controlled-test-not-a-provider-secret',send:async p=>{simulatedCalls++;await new Promise(r=>setTimeout(r,5000));return stubResult(p);}});
const root=resolve('.'),archive=resolve('../Documentatii si teste/VibeLinkWeb'),mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.css':'text/css'};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,origin),path=decodeURIComponent(url.pathname);res.setHeader('Cache-Control','no-store');
 if(req.method==='GET'&&path==='/qa/session'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({mode:'controlled-emulator-NOT-real-Auth-AppCheck-or-model',nonce,fixture:f,simulatedCalls}));return;}
 if(req.method==='POST'&&['/qa/invoke','/qa/end'].includes(path)){
  if(req.headers['x-qa-nonce']!==nonce||req.headers.origin&&req.headers.origin!==origin)throw Error('controlled-origin-required');
  let bytes=0,body='';for await(const b of req){bytes+=b.length;if(bytes>300000)throw Error('body-limit');body+=b;}
  const {uid,data}=JSON.parse(body);if(!['qa_alice','qa_bob'].includes(uid)||data.roomId!==f.roomId)throw Error('fictional-fixture-only');
  if(data.messages&&JSON.stringify(data.messages)!==JSON.stringify(f.messages))throw Error('fictional-fixture-only');
  if(path==='/qa/end'){await db.doc('conversation_sessions/'+f.roomId).update({status:'ended'});res.end(JSON.stringify({data:{ended:true}}));return;}
  const value=await service.handle(request(uid,data));res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:value}));return;
 }
 if(req.method!=='GET')throw Error('method-not-allowed');
 if(!path.startsWith('/frontend/')&&!path.startsWith('/tools/qa/'))throw Error('path-not-allowed');
 if(path.split('/').some(s=>s.startsWith('.'))||!mime[extname(path)])throw Error('path-not-allowed');
 let data;for(const base of [root,archive]){const file=resolve(base,'.'+path);if(!file.startsWith(base+sep))throw Error('path-not-allowed');try{data=await readFile(file);break;}catch(e){if(e.code!=='ENOENT')throw e;}}
 if(!data){res.writeHead(404);res.end();return;}
 // Overlay the current adapter on the existing read-only archived QA page.
 if(path==='/tools/qa/eight-center-flow.html'&&url.searchParams.get('postanalysisFlow')==='2')data=data.toString().replace('</html>','<script type="module" src="./deepinfra-postanalysis/flow-panel.mjs"></script></html>');
 res.setHeader('Content-Type',mime[extname(path)]+'; charset=utf-8');res.end(data);
 }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{code:e.code||'controlled-test-failed',reason:e.reason||(/^[a-z-]+$/.test(e.message)?e.message:'controlled-test-failed')}}));}});
server.listen(port,'127.0.0.1',()=>console.log(origin+'/tools/qa/eight-center-flow.html?postanalysisFlow=2'));
process.once('SIGINT',()=>server.close(()=>db.terminate().finally(()=>process.exit(0))));
