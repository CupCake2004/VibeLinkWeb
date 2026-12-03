import test from 'node:test';
import assert from 'node:assert/strict';
import {corpus} from '../v1-local/fixtures.mjs';
import {createReplayService,demoShell} from './server.mjs';
import {createDemoController,assertPersonal,fingerprint} from '../../../../frontend/analysis/direct-base/browser-demo/controller.mjs';
import {prepareDirect} from '../../../../functions/postanalysis-direct/plan.mjs';
import {organizeDirect} from '../../../../frontend/analysis/direct-base/results.mjs';
import {readFile} from 'node:fs/promises';
import ro from '../../../../frontend/analysis/direct-base/browser-demo/copy.ro.mjs';
import en from '../../../../frontend/analysis/direct-base/browser-demo/copy.en.mjs';
const {cases}=await corpus(),roomId='demo_'+'a'.repeat(32);
test('demo shell retains product Home/Analytics but removes every real bootstrap',async()=>{
 const html=await demoShell();assert.match(html,/id="home-view"/);assert.match(html,/id="analytics-view"/);
 const scripts=[...html.matchAll(/<script\b[^>]*>/g)].map(m=>m[0]);assert.equal(scripts.length,2);
 assert(scripts.every(s=>/language_manager|browser-demo\/boot/.test(s)));assert(!/\son\w+="/.test(html));
 assert(!/<link\b[^>]*https:/.test(html));assert(!html.includes('app.script.js?'));
});
test('RO/EN UI keys match',()=>assert.deepEqual(Object.keys(ro).sort(),Object.keys(en).sort()));
test('demo CSS isolates unused search drawer and overrides the product Home scroll lock',async()=>{
 const css=await readFile(new URL('../../../../frontend/analysis/direct-base/browser-demo/demo.css',import.meta.url),'utf8');
 assert.match(css,/#search-drawer,#search-overlay,#logout-modal,#overlay-container\{display:none!important\}/);
 assert.match(css,/#home-view\.demo-page,#analytics-view\.demo-page\{[^}]*display:block[^}]*overflow-y:auto!important/);
 assert.match(css,/grid-template-columns:200px minmax\(0,1fr\)/);
 assert.match(css,/\.layout-container \[hidden\]\{display:none!important\}/);
});
test('demo puts primary actions before long limitations and makes the transcript keyboard-focusable',async()=>{
 const code=await readFile(new URL('../../../../frontend/analysis/direct-base/browser-demo/boot.mjs',import.meta.url),'utf8');
 assert(code.indexOf("const actions=")<code.indexOf("const limitations="));
 assert.match(code,/chat\.tabIndex=0/);assert.match(code,/unused\.inert=true/);
 assert.match(code,/try\{await activate\(owner\);\}catch/);
});
test('browser source digest matches the exact Node preparation for every fixture',async()=>{
 for(const f of cases)assert.equal(await fingerprint(f.source),prepareDirect(f.source).source.snapshotDigest);
});
test('all 42 historical bodies, text and eight center bindings remain intact for both owners',async()=>{
 const service=createReplayService(cases);let count=0;
 for(const [index,f] of cases.entries()){const plan=prepareDirect(f.source),fixtureRoom='demo_'+String(index).padStart(32,'0');
  for(const owner of ['P1','P2']){const rows=await service.replay({id:f.source.id,owner,roomId:fixtureRoom,digest:plan.source.snapshotDigest,scenario:'normal',action:'run'});
   assert(rows.every(r=>r.author===owner));const view=assertPersonal(organizeDirect(plan,rows,owner),owner,f.source.id);
   assert.equal(Object.keys(view.centers).length,8);assert.equal(view.globalScore,null);
   for(const row of view.analyses){assert.equal(row.rawAnalysis,f.historical.find(h=>h.target===row.target).analysis);count++;}
  }
 }
 assert.equal(count,42);assert.equal(service.status().paidCalls,0);
});
test('duplicate jobs do not reread histories; recovery never starts a missing job',async()=>{
 const service=createReplayService(cases),f=cases[0],p=prepareDirect(f.source),d={id:f.source.id,owner:'P1',roomId,digest:p.source.snapshotDigest,scenario:'normal',action:'run'};
 await assert.rejects(service.replay({...d,action:'receive'}),/no-auto-retry/);
 const first=await service.replay(d),reads=service.status().replayReads;
 assert.deepEqual(await service.replay(d),first);assert.equal(service.status().replayReads,reads);
 await assert.rejects(service.replay({...d,scenario:'missing'}),/binding-denied/);
});
test('cancellation before job creation and owner-local revocation fail closed',async()=>{
 const service=createReplayService(cases),f=cases[0],p=prepareDirect(f.source),d={id:f.source.id,owner:'P1',roomId,digest:p.source.snapshotDigest,scenario:'normal',action:'run'};
 service.stop(d);await assert.rejects(service.replay(d),/binding-denied/);
 assert((await service.replay({...d,owner:'P2'})).every(r=>r.author==='P2'));
});
test('missing and invalid responses remain technical gaps, not semantic abstentions',async()=>{
 for(const scenario of ['missing','invalid']){
  const service=createReplayService(cases),f=cases[0],p=prepareDirect(f.source),rows=await service.replay({id:f.source.id,owner:'P1',roomId,digest:p.source.snapshotDigest,scenario,action:'run'});
  const view=organizeDirect(p,rows,'P1');assert.equal(view.status,'partial-or-unavailable');assert.equal(view.coverage.receivedContributions,view.coverage.plannedContributions-1);
  for(const c of ['clarity','continuity','listening','expression','repair','reflection']){assert.equal(view.centers[c].records.filter(r=>r.status==='technical-unavailable').length,1);assert(view.centers[c].records.every(r=>r.semanticVerdict===null));}
 }
});
test('foreign personal view cannot be mounted; unchanged source references are not evidence of semantic correctness',()=>{
 assert.throws(()=>assertPersonal({owner:'P2',conversationId:'x'},'P1','x'),/binding/);
});
test('controller attempts remote and local deletion independently',async()=>{
 let deleted=false;const controller=createDemoController({owner:'P1',isCurrent:()=>true,
  store:{getSession:async()=>({owner:'P1',roomId}),deleteLocal:async()=>{deleted=true;}},
  transport:{stop:async()=>{throw Error('simulated-remote-unavailable');}}});
 assert.deepEqual(await controller.erase(),['rejected','fulfilled']);assert(deleted);
});
test('controller refuses another account session before retrieval or rendering',async()=>{
 const controller=createDemoController({owner:'P1',isCurrent:()=>true,store:{getSession:async()=>({owner:'P2'})},transport:{}});
 await assert.rejects(controller.restore(),/session-binding/);
});
