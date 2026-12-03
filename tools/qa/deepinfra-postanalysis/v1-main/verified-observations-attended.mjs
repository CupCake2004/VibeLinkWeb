import express from 'express';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {RECOVERY_TARGET as target} from './verified-observations-recovery-401-probe.mjs';
import {demonstratedFixtures} from './demonstrated-fixtures.mjs';
import {PAIR,TRIAL,fixtureDigest} from './verified-observations-cloud-candidate.mjs';
import {sanitizeObservationQaTrace} from '../../../../frontend/analysis/indicators/verified-observations-trace.mjs';
import {firstObservationFailure,resumeTracePassed} from './verified-observations-resume-evidence.mjs';
import {observerUrl} from './verified-observations-invoker-lease.mjs';

const names=['P1','P2'];
const script='/__observations-attended/client.mjs';
const client=fileURLToPath(new URL('./verified-observations-attended-client.mjs',import.meta.url));
const hook='/__observations-attended/fetch-hook.js';
const hookFile=fileURLToPath(new URL('./verified-observations-fetch-hook.js',import.meta.url));
const scriptedTurnsFile=fileURLToPath(new URL('./verified-observations-scripted-turns.mjs',import.meta.url));
const fixtures=demonstratedFixtures().map(({source})=>source);
const owners={P1:[['offered-choice'],['receipt-only'],[]],P2:[[],['clarified-meaning'],[]]};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fresh=()=>randomBytes(24).toString('hex');
export const recoveryPassed=p=>p?.auth===true&&p?.provider===true&&p?.posts===1&&p?.http===200&&
 p?.authorization===true&&p?.appCheck===true;
export const negativeObservationPassed=row=>row?.noAuth?.http===401&&row.noAuth.unauthenticated===true&&row.noAuth.hasAuth===false&&row.noAuth.hasAppCheck===true&&
 row?.noAppCheck?.http===401&&row.noAppCheck.unauthenticated===true&&row.noAppCheck.hasAuth===true&&row.noAppCheck.hasAppCheck===false;

export function inspectAttendedDisplay(role,stage,local,ui){
 if(!names.includes(role)||!['initial','reload','deleted','final'].includes(stage)||!Array.isArray(local)||local.length!==3||
  !Array.isArray(ui)||ui.length!==3)return false;
 const states=owners[role].map((codes,i)=>stage!=='initial'&&stage!=='reload'&&role==='P1'&&i===1?null:codes);
 return states.every((codes,i)=>{
  const row=local[i], view=ui[i];
  if(row?.messageRecords!==0||!view)return false;
  if(codes===null)return row.codes===null&&row.encrypted===false&&view.state==='unavailable'&&same(view.codes,[]);
  return row.encrypted===true&&row.ownerMatches===true&&same(row.fields,['codes','owner','roomId','version'])&&same(row.codes,codes)&&
   view.state===(codes.length?'observed':'none')&&same(view.codes,codes);
 });
}

export function createAttendedObservationTrial({server:app,appUrl,evidence,credentials,oldRoomId,bind,stopped,enable,resumeProbe=false,
 checkDeparture,invokerProof=false,priorWindowStartsAtMs=null,rerun=null,scriptedTurns=false}){
 const server=express(), keys=Object.fromEntries(names.map(role=>[role,fresh()]));
 const entries=Object.fromEntries(names.map(role=>[role,target.origin+'/__observations-attended/'+keys[role]]));
 const approved=new Set(), access=new Map(), usedProfiles=new Set(), proposals={}, ids=[], progress={P1:[],P2:[]};
 const displayed={P1:{},P2:{}}, oldDenied={}, scans={};
 let finish, aborted=false, finished=false, binding=null, wrongOwner=null;
 const resumeEvidence={parked:false,returned:false,proof:null}, diagnostics={}, failures={};
 let failureDeadline;
 const result=new Promise(resolve=>{finish=resolve;});
 evidence.browser={preflight:scans,progress,displays:displayed};
 if(resumeProbe)Object.assign(evidence.browser,{resume:resumeEvidence,diagnostics,failures});
 const abort=(code='interrupted-or-expired')=>{clearTimeout(failureDeadline);aborted=true; evidence.browser.stopReason=code; finish(false);};
 const live=()=>!aborted&&!finished&&!stopped();
 const complete=()=>{
  if(names.every(r=>displayed[r].final&&oldDenied[r]==='permission-denied')&&wrongOwner==='functions/invalid-argument'){
   evidence.negative={wrongOwner,oldRoom:names.map(r=>oldDenied[r])};clearTimeout(failureDeadline);finished=true;finish(true);
  }
 };
 server.disable('x-powered-by');
 server.use((req,res,next)=>{
  if(req.get('host')!==new URL(target.origin).host||!live())return res.sendStatus(403);
  res.set('Cache-Control','no-store');res.set('Referrer-Policy','no-referrer');
  if(req.method==='POST'&&(req.get('origin')!==target.origin||req.get('sec-fetch-site')!=='same-origin'))return res.sendStatus(403);
  next();
 });
 server.get(script,(_req,res)=>res.type('text/javascript').sendFile(client));
 if(invokerProof)server.get(hook,(_req,res)=>res.type('text/javascript').sendFile(hookFile));
 if(scriptedTurns)server.get('/__observations-attended/scripted-turns.mjs',(_req,res)=>res.type('text/javascript').sendFile(scriptedTurnsFile));
 for(const role of names){
  const path='/__observations-attended/'+keys[role];
  server.get(path,(_req,res)=>res.type('html').send(`<!doctype html><meta charset="utf-8">
<title>VibeLink QA · ${role}</title><main style="max-width:52rem;margin:4rem auto;font:18px system-ui">
<h1>VibeLink QA · ${role}</h1>
<p>Deschide numai în profilul Chrome rezervat acestui cont QA. Nu folosi profilul celuilalt cont.</p>
<button id="attended-verify" type="button">Verifică Auth și App Check</button>
<p id="attended-status" role="status" aria-live="polite"></p></main>
<script id="attended-config" type="application/json">${JSON.stringify({path,role,uid:PAIR[role],target,appUrl,resumeProbe,
 ...(invokerProof?{invokerProof,priorWindowStartsAtMs,observerUrl}:{}),
 ...(rerun?{rerun:true,settlePriorC:role==='P1'&&rerun.needsSettlement}:{}),
 ...(scriptedTurns?{scriptedTurns:true}:{})})}</script>
<script type="module" src="${script}"></script>`));
  server.get(path+'/hold',(_req,res)=>{
   if(!resumeProbe||role!=='P2'||approved.size!==2||ids.length!==2||evidence.completedSlots.length!==1)return res.sendStatus(412);
   res.type('html').send(`<!doctype html><meta charset="utf-8"><title>VibeLink QA · P2 în așteptare</title>
<main style="max-width:52rem;margin:4rem auto;font:18px system-ui">
<h1>P2 · camera B în așteptare</h1><p id="attended-status" role="status">Se confirmă că pagina de conversație a fost părăsită…</p>
<button type="button" id="attended-return" disabled>Revino în aplicație</button></main>
<script id="attended-config" type="application/json">${JSON.stringify({path,appUrl,role,hold:true})}</script>
<script type="module" src="${script}"></script>`);
  });
  server.post(path+'/access',express.json({limit:'1kb'}),async(req,res)=>{
   const profile=req.body?.profile;
   if(req.body?.provider!==true||access.has(role)||typeof profile!=='string'||!/^[a-f\d-]{36}$/.test(profile)||usedProfiles.has(profile))
    return res.sendStatus(409);
   usedProfiles.add(profile);
   const action=enable(credentials.find(c=>c.role===role));
   access.set(role,action);
   try{res.json(await action);}catch{res.sendStatus(503);abort('synthetic-access-failed-'+role);}
  });
  server.post(path+'/scan',express.json({limit:'2kb'}),async(req,res)=>{
   if(Object.hasOwn(scans,role))return res.sendStatus(409);
   const p=req.body??{};
   scans[role]={auth:p.auth===true,provider:p.provider===true,posts:p.posts===1?1:0,
    http:Number.isInteger(p.http)&&p.http>=100&&p.http<=599?p.http:null,authorization:p.authorization===true,
    appCheck:p.appCheck===true,phase:['init','provider','access','auth','recovery','negative-observations','prior-c-expiry','done'].includes(p.phase)?p.phase:null,
    code:/^(?:[a-z-]+\/)?[a-z0-9-]{1,80}$/i.test(p.code??'')?p.code:null};
   if(invokerProof&&role==='P1'){
    const sanitize=x=>({http:Number.isInteger(x?.http)&&x.http>=100&&x.http<=599?x.http:null,
     unauthenticated:x?.unauthenticated===true,hasAuth:typeof x?.hasAuth==='boolean'?x.hasAuth:null,
     hasAppCheck:typeof x?.hasAppCheck==='boolean'?x.hasAppCheck:null});
    scans[role].negative={noAuth:sanitize(p.negative?.noAuth),noAppCheck:sanitize(p.negative?.noAppCheck)};
   }
   const passed=access.has(role)&&recoveryPassed(scans[role])&&scans[role].phase==='done'&&
    (!invokerProof||role!=='P1'||negativeObservationPassed(scans[role].negative));
   if(rerun&&role==='P1'){
    try{
     if(passed&&(!rerun.needsSettlement||p.priorCResume===true)){
      evidence.priorC={...(await rerun.confirm()),expiryResumeReported:p.priorCResume===true};
     }
    }catch{evidence.priorC={confirmed:false,code:'rerun-prior-c-settlement-unconfirmed'};}
    if(evidence.priorC?.confirmed!==true){
     res.sendStatus(204);abort('prior-c-expiry-not-confirmed');return;
    }
   }
   if(passed)approved.add(role);
   res.sendStatus(204);
   if(!approved.has(role))abort('browser-preflight-failed-'+role);
  });
  server.get(path+'/state',(_req,res)=>{
   if(!approved.has(role))return res.sendStatus(403);
   const index=evidence.completedSlots.length;
   res.json({ready:approved.size===2,ids:ids.slice(),progress:progress[role],completed:evidence.completedSlots,
    messages:ids.length>index?fixtures[index].messages.map(m=>({role:m.author,text:m.parts.map(p=>p.text).join('')})):null,
    slot:index<3?'ABC'[index]:null,initial:!!displayed[role].initial,reload:!!displayed[role].reload,
    bothReloaded:names.every(r=>displayed[r].reload),deleted:!!displayed.P1.deleted,final:!!displayed[role].final,
    ...(resumeProbe?{parked:resumeEvidence.parked,returned:resumeEvidence.returned,
     returnAllowed:resumeEvidence.parked&&progress.P1.includes(2)}:{}),
    negative:displayed[role].final?{oldRoomId,...(role==='P1'?{request:{trialId:TRIAL,roomId:ids[1],fixtureDigest:fixtureDigest(fixtures[1]),contentRevision:3,owner:PAIR.P2}}:{})}:null});
  });
  server.post(path+'/record',express.json({limit:'4kb'}),async(req,res)=>{
   if(approved.size!==2)return res.sendStatus(403);
   const p=req.body??{};
   try{
    if(p.action==='progress'){
     const n=progress[role].length;
     if(p.count!==n||n>ids.length||!same(p.ids,ids.slice(0,n)))return res.sendStatus(409);
     if(resumeProbe&&n===2&&(!resumeEvidence.parked||role==='P2'&&!resumeEvidence.returned)){
      res.sendStatus(409);
      if(invokerProof&&!resumeEvidence.parked)abort('room-b-ended-before-p2-departure');
      return;
     }
     progress[role].push(n);
     if(n>evidence.completedSlots.length&&names.every(r=>progress[r].includes(n)))evidence.completedSlots.push('ABC'[n-1]);
    }else if(p.action==='room'){
     const index=ids.length;
     if(index>=3||evidence.completedSlots.length!==index||!names.every(r=>progress[r].includes(index))||
      !Array.isArray(p.ids)||p.ids.length!==index+1||!same(p.ids.slice(0,index),ids)||
      !/^[A-Za-z0-9_-]{8,128}$/.test(p.ids[index])||ids.includes(p.ids[index]))return res.sendStatus(409);
     if(proposals[role]&&proposals[role]!==p.ids[index])return res.sendStatus(409);
     proposals[role]=p.ids[index];
     if(names.every(r=>proposals[r])){
      if(proposals.P1!==proposals.P2){res.sendStatus(409);abort('room-id-mismatch');return;}
      const room=proposals.P1;
      if(!binding)binding=Promise.resolve(bind(index,room)).then(()=>{
       ids.push(room);delete proposals.P1;delete proposals.P2;
      });
      await binding;binding=null;
     }
    }else if(p.action==='parked'){
     if(!resumeProbe||role!=='P2'||ids.length!==2||evidence.completedSlots.length!==1||resumeEvidence.parked||
      !await checkDeparture?.(ids[1])){
      res.sendStatus(409);abort('p2-departure-not-confirmed-before-end');return;
     }
     resumeEvidence.parked=true;
    }else if(p.action==='returned'){
     if(!resumeProbe||role!=='P2'||!resumeEvidence.parked||!progress.P1.includes(2)||resumeEvidence.returned)return res.sendStatus(409);
     resumeEvidence.returned=true;
    }else if(p.action==='display'){
     const stage=p.stage;
     if(evidence.completedSlots.length!==3||displayed[role][stage]||
      stage==='reload'&&!displayed[role].initial||stage==='deleted'&&(role!=='P1'||!names.every(r=>displayed[r].reload))||
      stage==='final'&&(!displayed[role].reload||!displayed.P1.deleted))return res.sendStatus(409);
     if(resumeProbe&&['initial','reload','deleted','final'].includes(stage)){
      const trace=sanitizeObservationQaTrace(p.trace);
      if(stage==='initial')diagnostics[role]=trace;
      const bad=!inspectAttendedDisplay(role,stage,p.local,p.ui);
      const missingResume=stage==='initial'&&role==='P2'&&
       (!resumeEvidence.returned||!resumeTracePassed(trace));
      if(missingResume)resumeEvidence.proof=false;
      else if(stage==='initial'&&role==='P2')resumeEvidence.proof=true;
      if(bad||missingResume){
       failures[role]={stage,trace,slots:['A','B','C'].flatMap((slot,i)=>p.ui?.[i]?.state==='unavailable'?
        [{slot,...firstObservationFailure(trace[slot])}]:[]),
        code:missingResume&&!bad?'resume-trace-incomplete':'display-or-storage-not-confirmed'};
       res.sendStatus(204);
       if(stage!=='initial'||names.every(r=>failures[r]||displayed[r].initial))abort('observation-validation-failed');
       else failureDeadline??=setTimeout(()=>abort('observation-validation-failed'),25000);
       return;
      }
     }else if(!inspectAttendedDisplay(role,stage,p.local,p.ui))return res.sendStatus(409);
     if(typeof p.visit!=='string'||!/^[a-f\d-]{36}$/.test(p.visit)||
      stage==='reload'&&p.visit===displayed[role].initial?.visit||
      stage==='final'&&p.visit===(role==='P1'?displayed.P1.deleted:displayed.P2.reload)?.visit)return res.sendStatus(409);
     displayed[role][stage]={visit:p.visit,local:p.local.map(x=>({messageRecords:x.messageRecords,codes:x.codes,
      fields:x.fields,ownerMatches:x.ownerMatches===true,encrypted:x.encrypted})),states:p.ui.map(x=>x.state)};
     if(resumeProbe&&stage==='initial'&&names.some(r=>failures[r])){
      res.sendStatus(204);abort('observation-validation-failed');return;
     }
    }else if(p.action==='negative'){
     if(!displayed[role].final||p.oldRoom!=='permission-denied'||role==='P1'&&p.wrongOwner!=='functions/invalid-argument'){
      res.sendStatus(409);abort('negative-control-failed-'+role);return;
     }
     oldDenied[role]=p.oldRoom;if(role==='P1')wrongOwner=p.wrongOwner;
    }else return res.sendStatus(400);
    res.sendStatus(204);complete();
   }catch{res.sendStatus(409);abort('attended-state-error-'+role);}
  });
 }
 server.get('/frontend/app/app.html',(req,res,next)=>{
  if(req.originalUrl!==appUrl)return next();
  if(approved.size!==2)return res.status(412).send('Încheie verificarea Auth și App Check pentru ambele profiluri.');
  return import('node:fs/promises').then(({readFile})=>readFile(new URL('../../../../frontend/app/app.html',import.meta.url),'utf8'))
   .then(html=>{
    const monitored=invokerProof?html.replace('<head>',`<head><script src="${hook}"></script>`):html;
    if(invokerProof&&monitored===html)return res.sendStatus(500);
    res.type('html').send(monitored.replace('</body>',`<script type="module" src="${script}"></script></body>`));
   }).catch(next);
 });
 server.use(app);
 return {server,entries,result,abort,ready:()=>approved.size===2,settle:async()=>{await Promise.allSettled([...access.values(),binding].filter(Boolean));}};
}
