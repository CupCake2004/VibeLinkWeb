// Loopback-only desktop development server. There is no inference transport or secret access.
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {corpus,historicalBridge} from '../v1-local/fixtures.mjs';
import {prepareDirect} from '../../../../functions/postanalysis-direct/plan.mjs';

export const ROOT=resolve(fileURLToPath(new URL('../../../../',import.meta.url)));
export const OUT=resolve(ROOT,'output/private-evaluation/2026-11-16-direct-v1-browser-demo-1');
export async function demoShell(){
 let html=await readFile(resolve(ROOT,'frontend/app/app.html'),'utf8');
 html=html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'')
  .replace(/<link\b[^>]*https:\/\/[^>]*>/gi,'').replace(/\s+on\w+="[^"]*"/gi,'');
 return html.replace('<html lang="en">','<html lang="ro" data-theme="dark">')
  .replace('<title>VibeLink - App</title>','<title>VibeLink — QA desktop, doar ficțiune</title>')
  .replace('</head>','<link rel="stylesheet" href="/frontend/analysis/direct-base/browser-demo/demo.css"></head>')
  .replace('</body>','<script src="/frontend/themes/language_manager.script.js"></script><script type="module" src="/frontend/analysis/direct-base/browser-demo/boot.mjs"></script></body>');
}
export function createReplayService(cases){
 const fixtures=new Map(cases.map(f=>[f.source.id,f])),jobs=new Map(),closed=new Set();let replayReads=0;
 function get(data){if(!['P1','P2'].includes(data.owner)||!fixtures.has(data.id))throw Error('demo-fixture-or-owner-denied');return fixtures.get(data.id);}
 function jobKey(data){if(!/^demo_[a-f0-9]{32}$/.test(data.roomId))throw Error('demo-room-invalid');return data.owner+':'+data.roomId;}
 return {
  list:()=>cases.map(f=>({id:f.source.id,language:f.source.language,messages:f.source.messages.length,contributions:prepareDirect(f.source).targets.length})),
  fixture:data=>structuredClone(get(data).source),prepare:data=>prepareDirect(get(data).source),
  async replay(data){
   const f=get(data),key=jobKey(data),plan=prepareDirect(f.source);
   if(data.digest!==plan.source.snapshotDigest||closed.has(key)||!['normal','missing','invalid'].includes(data.scenario))throw Error('demo-job-binding-denied');
   if(data.action==='receive'&&!jobs.has(key))throw Error('demo-job-lost-no-auto-retry');
   if(!jobs.has(key)){
    if(data.action!=='run')throw Error('demo-action-denied');
    const bridge=historicalBridge(f);bridge.grant('P1');bridge.grant('P2');
    const ownFirst=plan.requests.find(q=>q.author===data.owner).target;
    const promise=bridge.run(plan).then(rows=>{
     replayReads+=bridge.replayReads;
     let own=rows.filter(r=>r.author===data.owner);
     if(data.scenario==='missing')own=own.filter(r=>r.target!==ownFirst);
     if(data.scenario==='invalid')own=own.map(r=>r.target===ownFirst?{...r,status:'technical-unavailable',reason:'demo-injected-invalid-analysis-object',analysis:null}:r);
     if(closed.has(key))throw Error('demo-job-revoked');return own;
    });jobs.set(key,{fixtureId:data.id,scenario:data.scenario,digest:data.digest,promise});
   }
   const job=jobs.get(key);
   if(job.fixtureId!==data.id||job.scenario!==data.scenario||job.digest!==data.digest)throw Error('demo-job-binding-denied');
   return job.promise;
  },stop(data){get(data);closed.add(jobKey(data));return{stopped:true};},
  status:()=>({mode:'development-fictional-replay',paidCalls:0,replayReads,jobs:jobs.size,productScoresEnabled:false})
 };
}
export async function startServer({port=5517}={}){
 const {cases}=await corpus(),service=createReplayService(cases),nonce=randomBytes(24).toString('hex');
 const origin='http://127.0.0.1:'+port;
 const mime={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
 const server=createServer(async(req,res)=>{
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
  const send=(status,data,type='application/json')=>{res.writeHead(status,{...headers,'Content-Type':type+'; charset=utf-8'});res.end(typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data));};
  try{
   if(req.headers.host!=='127.0.0.1:'+port)return send(403,{error:'demo-loopback-only'});
   const url=new URL(req.url,origin);
   if(url.pathname.startsWith('/qa/')){
    if(req.method==='GET'&&url.pathname==='/qa/config')return send(200,{qaOnly:true,nonce,fixtures:service.list(),...service.status()});
    if(req.method==='GET'&&url.pathname==='/qa/status')return send(200,service.status());
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-demo-nonce']!==nonce||!req.headers['content-type']?.startsWith('application/json'))return send(403,{error:'demo-origin-or-nonce-denied'});
    let body='';for await(const part of req){body+=part;if(body.length>16384)return send(413,{error:'demo-body-too-large'});}
    const data=JSON.parse(body);
    if(url.pathname==='/qa/fixture')return send(200,service.fixture(data));
    if(url.pathname==='/qa/prepare')return send(200,service.prepare(data));
    if(url.pathname==='/qa/replay')return send(200,await service.replay(data));
    if(url.pathname==='/qa/stop')return send(200,service.stop(data));
    if(url.pathname==='/qa/evidence'){
     // Diagnostics contain counts/booleans only; never accept transcripts, model prose or keys.
     if(!Array.isArray(data.checks)||data.checks.length>80||data.checks.some(c=>typeof c.name!=='string'||c.name.length>120||typeof c.pass!=='boolean'||Object.keys(c).some(k=>!['name','pass'].includes(k))))throw Error('demo-evidence-metadata-only');
     await mkdir(OUT,{recursive:true});await writeFile(resolve(OUT,'browser-checks.json'),JSON.stringify({createdAt:new Date().toISOString(),...service.status(),checks:data.checks},null,2));return send(200,{saved:true});
    }
    return send(404,{error:'demo-route-not-found'});
   }
   if(req.method!=='GET')return send(405,{error:'demo-method-denied'});
   if(url.pathname==='/'||url.pathname==='/frontend/app/app.html')return send(200,await demoShell(),'text/html');
   const allowed=/^\/frontend\/(analysis\/|crypto\/|accessibility\/|app\/app\.style\.css$|themes\/language_manager\.script\.js$)/.test(url.pathname);
   const path=resolve(ROOT,'.'+decodeURIComponent(url.pathname));
   if(!allowed||!path.startsWith(ROOT+sep)||!mime[extname(path)])return send(404,{error:'demo-static-denied'});
   return send(200,await readFile(path),mime[extname(path)]);
  }catch(e){send(400,{error:e.code==='ENOENT'?'demo-not-found':e.message});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 return {server,service,origin};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);if(args.length&&!(args.length===2&&args[0]==='--port'))throw Error('usage: node server.mjs [--port 5519]');
 const port=args.length?Number(args[1]):5517;if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error('demo-port-invalid');
 const {origin}=await startServer({port});console.log(JSON.stringify({status:'ready',url:origin+'/frontend/app/app.html?directDemo=1',paidCalls:0,realAccounts:false,deploy:false}));
}
