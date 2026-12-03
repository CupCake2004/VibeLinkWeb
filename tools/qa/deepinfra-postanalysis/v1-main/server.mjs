import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
import {randomBytes,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {corpus,historicalBridge} from '../v1-local/fixtures.mjs';
import {prepareDirect,hash} from '../../../../functions/postanalysis-direct/plan.mjs';
import {registerDirectDevelopment} from '../../../../functions/postanalysis-direct/development-service.mjs';
import {referenceSemanticRoom} from './semantic-reference-feed.mjs';
import {demonstratedFixtures} from './demonstrated-fixtures.mjs';
import {deviceFixtureMetadata} from './device-observation-fixtures.mjs';
import {summarizeDemonstratedFixture} from '../../../../functions/postanalysis-direct/demonstrated-observations-qa.mjs';
const require=createRequire(new URL('../../../../functions/package.json',import.meta.url));
const {initializeApp}=require('firebase-admin/app'),{getAuth}=require('firebase-admin/auth'),{getFirestore}=require('firebase-admin/firestore');
const {requireParticipant,accountAllowed}=require('./conversation.logic');
const {createConversationService}=require('./conversation.service');
const {readReciprocityPilot}=require('./conversation.reciprocity-pilot');
export const PROJECT='demo-vibelink-direct-v1',AUTH='127.0.0.1:19499',FIRESTORE='127.0.0.1:19389';
const root=resolve(fileURLToPath(new URL('../../../../',import.meta.url)));
export async function startMainServer({port=5520,observationsOnly=false,deviceObservations=false}={}){
 if(process.env.FIREBASE_AUTH_EMULATOR_HOST!==AUTH||process.env.FIRESTORE_EMULATOR_HOST!==FIRESTORE)throw Error('real-auth-and-firestore-emulators-required-no-cloud-fallback');
 if(deviceObservations&&!observationsOnly)throw Error('device-observations-require-unscored-mode');
 const app=initializeApp({projectId:PROJECT},'direct-main-'+randomUUID()),auth=getAuth(app),db=getFirestore(app),nonce=randomBytes(24).toString('hex');
 const scope=observationsOnly?'qa_observed_'+randomUUID().slice(0,8):'qa_direct';
 const roles={[scope+'_P1']:'P1',[scope+'_P2']:'P2'},uids=Object.keys(roles),credentials={};
 for(const uid of uids){const email=uid.toLowerCase()+'@vibelink-qa.invalid',password='QA-fiction-only-'+randomBytes(12).toString('hex');
  try{await auth.createUser({uid,email,password,emailVerified:true,displayName:'QA '+roles[uid]});}catch(e){if(e.code!=='auth/uid-already-exists'&&e.code!=='auth/email-already-exists')throw e;await auth.updateUser(uid,{password});}
  credentials[roles[uid]]={email,password};await db.doc('user_account_lifecycle/'+uid).set({status:'active',developmentOnly:true});
 }
 const {cases,c}=deviceObservations?{cases:deviceFixtureMetadata().map(source=>({source})),c:null}:
  observationsOnly?{cases:demonstratedFixtures(),c:null}:await corpus(),fixtures=new Map(cases.map(f=>[f.source.id,f]));
 const config={projectId:PROJECT,emulator:true,externalCallable:false,nonce,uids};
 const replay={kind:'historical-immutable',async run(id,source,scenario){const f=fixtures.get(id);if(!f||prepareDirect(source).source.snapshotDigest!==prepareDirect(f.source).source.snapshotDigest)throw Error('no-replay-for-snapshot');
   const b=historicalBridge(f);b.grant('P1');b.grant('P2');await new Promise(r=>setTimeout(r,450));let rows=await b.run(prepareDirect(source));
   if(scenario==='missing')rows=rows.filter(r=>r.target!==id+':t0');if(scenario==='invalid')rows=rows.map(r=>r.target===id+':t0'?{...r,status:'technical-unavailable',reason:'qa-invalid-simulated',analysis:null}:r);return rows;
 }};
 const service=observationsOnly?null:registerDirectDevelopment({config,db,replay,requireParticipant,accountAllowed});
 const origin='http://127.0.0.1:'+port;
 const entry='/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1'+(observationsOnly?'&analyticsV1=1':'');
 function material(roomId,metadata){
  if(deviceObservations)return {...metadata,roomId}; // No transcript/results on the room transport.
  const f=fixtures.get(metadata.fixtureId),source=structuredClone(f.source);
  if(metadata.scenario==='changed'){const last=source.messages.at(-1);source.messages.push({id:'qa_new_message',author:'P1',parts:[{id:'qa_new_part',text:'QA: mesaj fictiv suplimentar fără rezultat istoric.'}],confirmed:true,kind:'text',position:last.position+1,revision:1,sentAtMs:last.sentAtMs+1000});}
  if(metadata.scenario==='empty')source.messages=[]; // negative control for the authenticated receipt source
  return{...metadata,roomId,sourceTemplate:source,messageBindings:source.messages.map((m,i)=>({storageId:'qa_message_'+String(i).padStart(6,'0'),author:m.author,original:m}))};
 }
 const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.webp':'image/webp'};
 const rewrite=text=>text.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[0-9.]+\/(firebase-[a-z-]+\.js)/g,'/__sdk/$1');
 const deviceModules=new Map([
  ['fixtures.mjs',fileURLToPath(new URL('./device-observation-fixtures.mjs',import.meta.url))],
  ...['postanalysis-adaptive/attributed-facts-qa.mjs','postanalysis-adaptive/evidence.mjs','postanalysis-direct/profile.mjs']
   .map(path=>['rules/'+path,resolve(root,'functions',path)]),
 ]);
 const server=createServer(async(req,res)=>{
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' http://127.0.0.1:19499 http://127.0.0.1:19389; frame-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"};
  const send=(code,v,type='application/json')=>{res.writeHead(code,{...headers,'Content-Type':type+'; charset=utf-8'});res.end(Buffer.isBuffer(v)||typeof v==='string'?v:JSON.stringify(v));};
  try{
   if(req.headers.host!=='127.0.0.1:'+port)return send(403,{error:'loopback-only'});
   const url=new URL(req.url,origin),path=decodeURIComponent(url.pathname);
   if(path==='/frontend/app/app.html'&&(url.searchParams.get('directEmulator')!=='1'||observationsOnly&&url.searchParams.get('analyticsV1')!=='1')){res.writeHead(302,{...headers,Location:entry});return res.end();}
   if(path==='/__direct/config'&&req.method==='GET')return send(200,{qaOnly:true,nonce,projectId:PROJECT,authOrigin:'http://'+AUTH,firestorePort:19389,externalCallable:false,...(observationsOnly?{observationsOnly:true}:{}),...(deviceObservations?{deviceObservations:true}:{}),identities:uids.map(uid=>({uid,role:roles[uid]})),fixtures:cases.map(f=>({id:f.source.id,language:f.source.language}))});
   if(path.startsWith('/__direct/')){
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-direct-nonce']!==nonce)throw Error('development-origin-required');
    let raw='';for await(const b of req){raw+=b;if(raw.length>150000)throw Error('input-too-large');}const data=JSON.parse(raw);
    if(path==='/__direct/login'){if(!credentials[data.role])throw Error('synthetic-identity-required');return send(200,credentials[data.role]);}
    const token=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1];if(!token)throw Error('authentication-required');const claims=await auth.verifyIdToken(token);if(!uids.includes(claims.uid))throw Error('synthetic-identity-required');const uid=claims.uid;
    if(path==='/__direct/start'){
     if(deviceObservations&&Object.keys(data).sort().join(',')!=='fixtureId,scenario')throw Error('device-room-metadata-only');
     if(!fixtures.has(data.fixtureId)||(observationsOnly?data.scenario!=='normal':!['normal','missing','invalid','changed','empty'].includes(data.scenario)))throw Error('fixture-only');
     const roomId='qa_room_'+randomUUID().replaceAll('-',''),startedAtMs=Date.now(),meta={schemaVersion:2,developmentOnly:true,externalAllowed:false,...(observationsOnly?{observationsOnly:true}:{}),...(deviceObservations?{deviceObservations:true}:{}),fixtureId:data.fixtureId,scenario:data.scenario,participants:uids,roles,status:'active',revision:1,encryptionMode:'e2ee-v1',startedAtMs,endsAtMs:startedAtMs+1800000,durationMinutes:30,billingMode:'free_base_v2'};
     const authors=deviceObservations?fixtures.get(meta.fixtureId).source.authors:
      material(roomId,meta).sourceTemplate.messages.filter(m=>m.kind==='text'&&m.confirmed===true).map(m=>m.author);
     Object.assign(meta,{messageCount:authors.length,contentRevision:authors.length,
       textMessageSenders:[...new Set(authors.map(author=>uids.find(p=>roles[p]===author)))]});
     const batch=db.batch();batch.set(db.doc('conversation_sessions/'+roomId),meta);
     for(const p of uids)batch.set(db.doc('conversation_memberships/'+p),{schemaVersion:2,uid:p,requestId:'request_'+roomId,
       roomId,status:'active',encryptionMode:meta.encryptionMode,durationMinutes:meta.durationMinutes});
     await batch.commit();return send(200,material(roomId,meta));
    }
    if(path==='/__direct/room'){
     const room=(await db.doc('conversation_sessions/'+data.roomId).get()).data();requireParticipant(room,uid);if(!room.developmentOnly)throw Error('fixture-only');
     if(observationsOnly&&room.status!=='active')return send(200,null);
     return send(200,material(data.roomId,room));
    }
    if(path==='/__direct/latest'){
     const rooms=await db.collection('conversation_sessions').where('participants','array-contains',uid).get();
     const latest=rooms.docs.filter(d=>d.data().developmentOnly&&(!observationsOnly||d.data().status==='active')).sort((a,b)=>b.data().startedAtMs-a.data().startedAtMs)[0];
     return send(200,latest?material(latest.id,latest.data()):null);
    }
    if(path==='/__direct/end'){
     const room=(await db.doc('conversation_sessions/'+data.roomId).get()).data();requireParticipant(room,uid);
     if(room.developmentOnly!==true||room.externalAllowed!==false)throw Error('fixture-only');
     const conversation=createConversationService({db,authTimeSec:claims.auth_time});
     return send(200,await conversation.end(uid,{roomId:data.roomId}));
    }
    if(path==='/__direct/getConversationAnalysisPageV2'){
     // Same service method as the deployed callable. The gateway validates an
     // Auth Emulator token and its local nonce, not a real App Check token.
     const conversation=createConversationService({db,authTimeSec:claims.auth_time});
     return send(200,await conversation.analysisPage(uid,{cursor:data.cursor,generation:data.generation}));
    }
    if(path==='/__direct/getConversationReciprocityPageV1')
     return send(200,await readReciprocityPilot({db,auth:{uid,token:claims},data}));
    if(path==='/__direct/readDemonstratedRoom'){
     if(deviceObservations)throw Error('device-observations-no-server-projection');
     if(!observationsOnly||Object.keys(data).sort().join(',')!=='roomId,snapshotDigest'||typeof data.roomId!=='string'||
        !/^qa_room_[a-f0-9]{32}$/.test(data.roomId)||typeof data.snapshotDigest!=='string'||!(/^[a-f0-9]{64}$/.test(data.snapshotDigest)))throw Error('observation-qa-only');
     const [doc,lifecycle]=await Promise.all([db.doc('conversation_sessions/'+data.roomId).get(),db.doc('user_account_lifecycle/'+uid).get()]);
     const room=doc.data();requireParticipant(room,uid);
     if(!accountAllowed(lifecycle.data()))throw Error('account-inactive');
     const fixture=fixtures.get(room.fixtureId)?.source,total=fixture?.messages.length;
     if(!fixture||room.observationsOnly!==true||room.developmentOnly!==true||room.externalAllowed!==false||room.status!=='ended'||
        room.scenario!=='normal'||room.revision!==fixture.revision||room.roles[uid]!==roles[uid]||!total||room.messageCount!==total||room.contentRevision!==total)return send(200,null);
     return send(200,summarizeDemonstratedFixture({fixture,owner:uid,participant:roles[uid],roomId:data.roomId,snapshotDigest:data.snapshotDigest}));
    }
    if(path==='/__direct/readSemanticQaRoom'){
     if(observationsOnly)throw Error('observation-qa-no-reference-feed');
     if(Object.keys(data).join(',')!=='roomId'||typeof data.roomId!=='string'||!/^qa_room_[a-f0-9]{32}$/.test(data.roomId))throw Error('invalid-qa-room-read');
     const [doc,lifecycle]=await Promise.all([db.doc('conversation_sessions/'+data.roomId).get(),db.doc('user_account_lifecycle/'+uid).get()]);
     const room=doc.data();requireParticipant(room,uid);
     if(!accountAllowed(lifecycle.data()))throw Error('account-inactive');
     const fixture=fixtures.get(room.fixtureId)?.source;
     const total=fixture?.messages.filter(m=>m.kind==='text'&&m.confirmed===true).length;
     if(!fixture||room.developmentOnly!==true||room.externalAllowed!==false||room.status!=='ended'||
        room.scenario!=='normal'||room.roles[uid]!==roles[uid]||!total||room.messageCount!==total||room.contentRevision!==total)return send(200,null);
     const {input}=referenceSemanticRoom({roomId:data.roomId,owner:uid,participant:roles[uid],fixture,references:c.references});
     return send(200,input);
    }
    if(path==='/__direct/invoke'){if(!service)throw Error('observation-qa-no-replay');return send(200,await service.handle({uid,app:{developmentNonce:nonce},data}));}
    if(path==='/__direct/status')return send(200,service?await service.status():{jobs:0,paidCalls:0,externalCallable:false});
    throw Error('unknown-development-route');
   }
   if(req.method!=='GET')throw Error('method-denied');
   if(path.startsWith('/__device-observations/')){
    const file=deviceObservations&&deviceModules.get(path.slice('/__device-observations/'.length));
    return file?send(200,await readFile(file),'text/javascript'):send(404,{error:'device-module-denied'});
   }
   if(path.startsWith('/__sdk/')){const name=path.slice(7);if(!/^firebase-[a-z-]+\.js$/.test(name))throw Error('sdk-denied');return send(200,rewrite(await readFile(resolve(root,'node_modules/firebase',name),'utf8')),'text/javascript');}
   if(!path.startsWith('/frontend/')||path.split('/').some(s=>s.startsWith('.'))||!mime[extname(path)])return send(404,{error:'static-denied'});
   const file=resolve(root,'.'+path);if(!file.startsWith(root+sep))throw Error('static-denied');let content=await readFile(file);
   if(['.js','.mjs','.html'].includes(extname(path)))content=rewrite(content.toString());
   if(extname(path)==='.html')content=content.toString().replace(/<link\b[^>]*https:\/\/[^>]*>/gi,'');
   return send(200,content,mime[extname(path)]);
  }catch(e){send(400,{error:/^[a-z0-9:-]+$/.test(e.message)?e.message:'development-unavailable',
    ...(['analysis-history-changed','reciprocity-pilot-unavailable'].includes(e.reason)?{details:{reason:e.reason}}:{})});}
 });
 await new Promise((a,b)=>{server.once('error',b);server.listen(port,'127.0.0.1',a);});
 return{server,origin,db,service};
}
