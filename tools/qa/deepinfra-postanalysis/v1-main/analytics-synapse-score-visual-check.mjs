// Browser/WebGL audit of the existing Analytics, with numbers from fixtures.
// All assets are fulfilled locally and no runtime source is changed on disk.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {calculateIndicators} from '../../../../frontend/analysis/indicators/calculator.mjs';
import {projectAccountAnalysis} from '../../../../frontend/analysis/indicators/structural-window.mjs';
import {projectDemonstratedRooms} from '../../../../frontend/analysis/indicators/demonstrated-observations-v1.mjs';
import {demonstration,mathControl} from '../v1-indicators/fixtures.mjs';

const origin='http://127.0.0.1:5527';
const root=new URL('../../../../',import.meta.url);
const asset=path=>readFile(new URL(path,root),'utf8');
const renderer='/frontend/analytics/neural/renderer.js';
const {chromium}=createRequire(import.meta.url)(process.argv[2]||'playwright');
const html=await asset('frontend/analytics/analytics.html');
const source=await asset(renderer.slice(1));
const marker='setHighlight(next){highlight=next;applyHighlight();}';
assert.equal(source.split(marker).length,2);
const observedRenderer=source.replace(marker,`setHighlight(next){
 highlight=next;applyHighlight();
 // Read-only probe installed by the QA harness in this test page, not product code.
 globalThis.qaInspectSynapse=async()=>{
  const filament=objects[0].geometry,halo=objects[1].geometry;
  const hash=async (attribute)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',attribute.array)));
  const gl=renderer.getContext();
  const program=renderer.info.programs.map(item=>item.program)
   .find(program=>gl.getUniformLocation(program,'uHubPulseWidths[0]')!==null);
  if(!program)throw Error('filament shader with pulse width uniform did not link');
  const gpuWidths=Array.from({length:halo.instanceCount},(_,i)=>
   gl.getUniform(program,gl.getUniformLocation(program,'uHubPulseWidths['+i+']')));
  return {radii:Array.from(halo.getAttribute('aRadius').array),tones:Array.from(halo.getAttribute('aTone').array),
   widths:gpuWidths,
   filaments:await hash(filament.getAttribute('aData')),roots:await hash(filament.getAttribute('aHub')),
   selection:materials.uniforms.uSelectedHub.value,
   shaderUsesRoot:materials.filaments.vertexShader.includes('uHubPulseWidths[int(aHub)]'),
   shaderAppliesWidth:materials.filaments.fragmentShader.includes('vPulseWidth * vPulseWidth'),
   unrootedBaseline:materials.filaments.vertexShader.includes('vPulseWidth = 20.0;')};
 };
}`);
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const blocked=[],errors=[],shaderErrors=[];
 const context=await browser.newContext({viewport:{width:1250,height:950},reducedMotion:'reduce',serviceWorkers:'block'});
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==origin||req.method()!=='GET'||u.search){
   blocked.push('request-out-of-scope');return route.abort();
  }
  if(u.pathname==='/audit')return route.fulfill({contentType:'text/html',body:
   '<!doctype html><meta charset="utf-8"><title>Audit Sinapsa</title><link rel="stylesheet" href="/frontend/analytics/analytics.style.css">'+
   '<link rel="stylesheet" href="/frontend/analytics/neural/neural.css"><style>#analytics-neural-scene{width:960px;height:520px}</style>'+html});
  if(u.pathname===renderer)return route.fulfill({contentType:'text/javascript',body:observedRenderer});
  const extension=/^\/frontend\/[a-z0-9_.\/-]+\.(m?js|css|svg)$/i.exec(u.pathname)?.[1];
  if(!extension||u.pathname.includes('..')){
   blocked.push('resource-out-of-scope');return route.abort();
  }
  const mime=extension==='svg'?'image/svg+xml':extension==='css'?'text/css':'text/javascript';
  return route.fulfill({contentType:mime,body:await asset(u.pathname.slice(1))});
 });
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.name));
 page.on('console',m=>{if(m.type()==='error'&&/shader|WebGLProgram|VALIDATE_STATUS/i.test(m.text()))shaderErrors.push(m.text());});
 await page.goto(origin+'/audit');
 await page.evaluate(async()=>{
  const {mountAnalysisWindowView}=await import('/frontend/analysis/direct-base/main-app/analytics.mjs');
  globalThis.qaAnalytics=mountAnalysisWindowView(document.querySelector('#conversation-analytics'),{observationsQa:true});
 });
 const render=view=>page.evaluate(value=>globalThis.qaAnalytics.render('ready',value),view);
 const snapshot=()=>page.evaluate(()=>globalThis.qaInspectSynapse());
 const metric=center=>page.evaluate(id=>{
  const node=document.querySelector('#analytics-center-labels [data-center='+id+']');
  const card=document.querySelector('#indicator-card-'+id);
  return {value:node.dataset.value===undefined?null:Number(node.dataset.value),tone:Number(node.dataset.tone),
   state:node.dataset.state,meter:card?.querySelector('meter')?.value??null,
   label:card?.querySelector('strong')?.textContent??null,text:card?.textContent??''};
 },center);
 const view=result=>({completed:3,required:3,unlocked:true,result});
 const closeTo=(actual,expected)=>assert(Math.abs(actual-expected)<1e-4,`${actual} differs from ${expected}`);
 const listening=2,expressionIndex=4,rhythmIndex=5,reciprocityIndex=3;
 const neutral=46,neutralWidth=20;
 await render(view(calculateIndicators(mathControl('CCC'))));
 assert.equal(await page.locator('.neural-poster').evaluate(node=>node.hidden),true,'must render WebGL, not the poster fallback');
 const low=await metric('listening'),lowShader=await snapshot();
 await render(view(calculateIndicators(mathControl('SSS'))));
 const high=await metric('listening'),highShader=await snapshot();
 assert.deepEqual([low.value,low.tone,low.meter,high.value,high.tone,high.meter],[20,.2,20,80,.8,80]);
 assert.equal(lowShader.tones[listening],Math.fround(.2));
 assert.equal(highShader.tones[listening],Math.fround(.8));
 closeTo(lowShader.radii[listening],neutral*.9);
 closeTo(highShader.radii[listening],neutral*1.2);
 closeTo(lowShader.widths[listening],15.2);
 closeTo(highShader.widths[listening],24.8);
 for(const i of highShader.radii.keys())if(i!==listening){
  assert.equal(highShader.radii[i],lowShader.radii[i]);
  assert.equal(highShader.widths[i],lowShader.widths[i]);
 }
 assert.deepEqual(highShader.filaments,lowShader.filaments);
 assert.deepEqual(highShader.roots,lowShader.roots);
 assert.equal(highShader.selection,lowShader.selection);
 assert(highShader.shaderUsesRoot&&highShader.shaderAppliesWidth&&highShader.unrootedBaseline);
 await page.locator('#analytics-center-labels [data-center=listening]').click();
 const selected=await snapshot();
 assert.equal(selected.selection,listening);
 assert.notEqual(selected.selection,highShader.selection);
 assert.deepEqual(selected.radii,highShader.radii);
 assert.deepEqual(selected.widths,highShader.widths);
 assert.deepEqual(selected.tones,highShader.tones);
 assert.deepEqual(selected.filaments,highShader.filaments);
 // Values come from the normal calculator. A0 supplies a measured 0,
 // not a missing row or a rounded Laplace value.
 await render(view(calculateIndicators(mathControl('000','expression'))));
 const zero=await metric('expression'),zeroShader=await snapshot();
 assert.deepEqual([zero.value,zero.tone,zero.state,zero.meter],[0,0,'measured',0]);
 assert.match(zero.label,/^0%/);
 closeTo(zeroShader.radii[expressionIndex],neutral*.8);
 closeTo(zeroShader.widths[expressionIndex],12);
 const ids=['synthetic-room-1','synthetic-room-2','synthetic-room-3'],owner='qa-synthetic-p2';
 await render(projectAccountAnalysis({roomIds:ids},[],{semantic:{owner,batches:[]}}));
 const unavailable=await metric('expression'),missingShader=await snapshot();
 assert.deepEqual([unavailable.value,unavailable.tone,unavailable.state,unavailable.meter],[null,-2,'unavailable',null]);
 assert.equal(unavailable.label,null);
 assert.match(unavailable.text,/Rezultatul semantic nu este disponibil/);
 assert.equal(missingShader.radii[expressionIndex],neutral);
 assert.equal(missingShader.widths[expressionIndex],neutralWidth);
 const local=[{roomId:ids[0],status:'factual-only',demonstrated:{version:1,roomId:ids[0],owner,codes:['offered-choice']}}];
 const observations={...projectAccountAnalysis({roomIds:ids},local),demonstrated:projectDemonstratedRooms(owner,ids,local)};
 await render(observations);
 const expression=await metric('expression');
 assert.equal(expression.value,null);assert.equal(expression.meter,null);assert.equal(expression.tone,-2);
 assert.match(expression.text,/Ai ales explicit una dintre opțiunile oferite/);
 assert.equal(await page.locator('#direct-analysis-cards meter').count(),0);
 const facts=calculateIndicators(demonstration('Ada'));
 await render(view(facts));
 const share=await metric('reciprocity'),rhythm=await metric('rhythm'),factShader=await snapshot();
 assert.deepEqual([share.value,share.meter,share.tone],[50,50,.5]);
 assert.match(share.text,/5 din 10 ture/);
 closeTo(factShader.radii[reciprocityIndex],neutral*1.05);
 assert.equal(factShader.widths[reciprocityIndex],20);
 assert.deepEqual([rhythm.value,rhythm.meter,rhythm.tone,rhythm.state],[null,null,-1,'timing']);
 assert.match(rhythm.label,/\d+(?:,\d+)? s$/);
 assert.equal(factShader.radii[rhythmIndex],neutral);
 assert.equal(factShader.widths[rhythmIndex],neutralWidth);
 await page.evaluate(()=>globalThis.qaAnalytics.destroy());
 assert.deepEqual(errors,[]);assert.deepEqual(shaderErrors,[]);assert.deepEqual(blocked,[]);
 console.log(JSON.stringify({passed:true,browser:'Chrome WebGL (software)',
  listening:{meters:[low.meter,high.meter],radii:[lowShader.radii[listening],highShader.radii[listening]],
   pulseWidths:[lowShader.widths[listening],highShader.widths[listening]]},
  expression:{zero:{meter:zero.meter,radius:zeroShader.radii[expressionIndex],width:zeroShader.widths[expressionIndex]},
   unavailable:{meter:unavailable.meter,radius:missingShader.radii[expressionIndex],width:missingShader.widths[expressionIndex]}},
  unchangedFilamentGeometry:true,selectionIndependent:true,reciprocityTurnShare:share.meter,rhythmSeconds:facts.centers.rhythm.value,
  verifiedChoiceShowsText:true,verifiedChoiceMeter:null,externalRequests:0,modelCalls:0}));
}finally{await browser.close();}
