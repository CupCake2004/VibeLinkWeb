import {openDemoStore} from './store.mjs';
import {createDemoController,assertPersonal} from './controller.mjs';
import {mountDesktopResult} from './result-view.mjs';
import ro from './copy.ro.mjs';import en from './copy.en.mjs';

if(location.hostname!=='127.0.0.1'||new URL(location.href).searchParams.get('directDemo')!=='1')throw Error('demo-explicit-loopback-only');
const config=await fetch('/qa/config').then(r=>r.json());if(config.qaOnly!==true||config.paidCalls!==0)throw Error('demo-server-required');
const lp=window.LanguageProvider;Object.assign(lp.translations.ro,ro);Object.assign(lp.translations.en,en);lp.currentLang='ro';
const t=k=>lp.getText('demo_'+k),el=(tag,text,parent)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(parent)parent.append(node);return node;};
document.body.classList.add('loaded');
const header=document.querySelector('.app-header');header.replaceChildren();el('strong',t('banner'),header);
const label=el('label',t('account')+' ',header),account=el('select',undefined,label);account.id='demo-account';for(const p of ['P1','P2']){const o=el('option',p,account);o.value=p;}
const skip=el('a',t('focus'),header);skip.href='#demo-heading';skip.className='demo-skip';
const home=document.querySelector('#home-view'),analytics=document.querySelector('#analytics-view');
home.className='view-section demo-page';analytics.className='view-section demo-page hidden';
const heading=el('h1',t('title'),home);heading.id='demo-heading';heading.tabIndex=-1;
el('p',t('intro'),home);
const controls=el('div',undefined,home);controls.className='demo-controls';
const fixtureLabel=el('label',t('fixture'),controls),fixture=el('select',undefined,fixtureLabel);fixture.id='demo-fixture';
for(const f of config.fixtures){const o=el('option',f.id+' · '+f.language.toUpperCase()+' · '+f.contributions+' contribuții',fixture);o.value=f.id;}
const scenarioLabel=el('label',t('scenario'),controls),scenario=el('select',undefined,scenarioLabel);scenario.id='demo-scenario';
for(const [value,key] of [['normal','normal'],['missing','missing'],['invalid','invalid']]){const o=el('option',t(key),scenario);o.value=value;}
const actions=el('div',undefined,home);actions.className='demo-actions';
const button=(key,id)=>{const b=el('button',t(key),actions);b.type='button';b.id=id;return b;};
const start=button('start','demo-start'),end=button('end','demo-end'),open=button('open','demo-open'),cancel=button('cancel','demo-cancel');
const status=el('p','',home);status.id='demo-status';status.role='status';status.setAttribute('aria-live','polite');
const chat=el('section',undefined,home);chat.className='demo-chat';chat.setAttribute('aria-label',t('title'));chat.tabIndex=0;
const utilities=el('div',undefined,home);utilities.className='demo-actions';
const inspect=el('button',t('inspect'),utilities);inspect.id='demo-inspect';
const erase=el('button',t('delete'),utilities);erase.id='demo-delete';erase.className='demo-danger';
const diagnostics=el('pre','',home);diagnostics.id='demo-storage';diagnostics.tabIndex=0;
const technical=el('p',t('technical'),home);technical.className='demo-muted';
const limitations=el('details',undefined,home);limitations.className='demo-warning';el('summary',t('limitations'),limitations);el('p',t('limit'),limitations);
const result=el('div',undefined,analytics);result.id='demo-result';
let owner=sessionStorage.getItem('direct-demo-owner')||'P1';if(!['P1','P2'].includes(owner))owner='P1';account.value=owner;
let controller,store,session=null,view=null,version=0,busy=false;const checks=[];
const record=(name,pass)=>{checks.push({name,pass:Boolean(pass)});};
async function api(path,data){const response=await fetch('/qa/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Demo-Nonce':config.nonce},body:JSON.stringify(data)});const value=await response.json();if(!response.ok)throw Error(value.error);return value;}
function transport(boundOwner){return{
 fixture:id=>api('fixture',{id,owner:boundOwner}),prepare:s=>api('prepare',{id:s.fixtureId,owner:boundOwner}),
 replay:(s,p,action)=>api('replay',{id:s.fixtureId,owner:boundOwner,roomId:s.roomId,digest:p.source.snapshotDigest,scenario:s.scenario,action}),
 stop:s=>api('stop',{id:s.fixtureId,owner:boundOwner,roomId:s.roomId})};}
function setStatus(key){status.textContent=t(key);}
function route(name,focus=true){
 const page=name==='analytics'?'analytics':'home';home.classList.toggle('hidden',page!=='home');analytics.classList.toggle('hidden',page!=='analytics');
 for(const b of document.querySelectorAll('.nav-action')){b.classList.toggle('active',b.dataset.page===page);b.setAttribute('aria-current',b.dataset.page===page?'page':'false');}
 if(location.hash!=='#'+page)history.replaceState(null,'','#'+page);
 if(focus){const target=page==='home'?heading:result.querySelector('h2')||result;target.tabIndex=-1;target.focus();}
}
function showResult(){result.replaceChildren();if(view){assertPersonal(view,owner,session.fixtureId);mountDesktopResult(result,view,owner,lp);}else el('p',t('empty'),result);}
function enable(){start.disabled=busy||Boolean(session&&session.status!=='deleted');end.disabled=busy||!session||session.status==='deleted'||Boolean(view);open.disabled=busy||!view;erase.disabled=busy||!session||session.status==='deleted';cancel.disabled=!busy;fixture.disabled=start.disabled;scenario.disabled=start.disabled;}
async function refresh(){
 const current=version,{session:s,view:v}=await controller.restore();if(current!==version)return;
 session=s;view=v;chat.replaceChildren();if(session){fixture.value=session.fixtureId;scenario.value=session.scenario;}
 const source=await controller.transcript();if(current!==version)return;
 if(source){for(const m of source.messages){const item=el('article',undefined,chat);item.className='demo-message '+(m.author===owner?'demo-self':'');el('strong',m.id+' · '+m.author,item);el('p',m.parts.map(p=>p.text).join(''),item);}}
 else if(session&&session.status!=='deleted')el('p',t('closed'),chat);
 showResult();enable();
}
async function activate(next){
 const current=++version;controller?.detach();store?.close();view=null;session=null;result.replaceChildren();chat.replaceChildren();diagnostics.textContent='';
 owner=next;sessionStorage.setItem('direct-demo-owner',owner);account.value=owner;busy=true;enable();
 const candidate=await openDemoStore(owner);if(current!==version){candidate.close();return;}store=candidate;
 controller=createDemoController({owner,store,transport:transport(owner),isCurrent:()=>version===current,onState:s=>{if(version===current)setStatus('status_'+s.replaceAll('-','_'));}});
 await refresh();busy=false;enable();setStatus(view?'recovered':session?.status==='active'?'active':session?.status==='deleted'?'deleted':session?.status==='ended'?'processing_lost':'empty');
 record('owner-switch-no-foreign-result',!view||view.owner===owner);route(location.hash==='#analytics'?'analytics':'home',false);
}
async function action(task){const current=version;busy=true;enable();try{await task(current);}catch(error){if(current===version){status.textContent=t('errors')+': '+error.message;record(error.message,false);}}finally{if(current===version){busy=false;enable();}}}
start.addEventListener('click',()=>action(async current=>{const s=await controller.start(fixture.value,scenario.value);if(current!==version)return;session=s;await refresh();setStatus('active');record('fictional-conversation-started',true);}));
end.addEventListener('click',()=>action(async current=>{setStatus('wait');const v=await controller.end();if(current!==version)return;view=v;await refresh();setStatus('saved');record('personal-result-bound',view.owner===owner);record('semantic-scores-neutral',view.globalScore===null&&Object.values(view.centers).every(c=>c.value===null));record('all-eight-centers',Object.keys(view.centers).length===8);open.focus();}));
open.addEventListener('click',()=>{showResult();route('analytics');});
cancel.addEventListener('click',()=>controller.cancel());
erase.addEventListener('click',()=>action(async current=>{view=null;result.replaceChildren();const outcomes=await controller.erase();if(current!==version)return;await refresh();setStatus(outcomes.every(x=>x==='fulfilled')?'deleted':'revocation_partial');const state=await controller.inspect();if(current!==version)return;diagnostics.textContent=JSON.stringify(state,null,2);record('controller-local-delete',!state.resultPresent&&!state.transcriptPresent&&state.roomMessageCount===0&&state.roomFactCount===0);}));
inspect.addEventListener('click',()=>action(async current=>{diagnostics.textContent='';const state=await controller.inspect();if(current!==version)return;diagnostics.textContent=JSON.stringify(state,null,2);record('real-indexeddb',state.indexedDBReal);record('aes256-nonexportable',state.keyNonExtractable&&state.keyBits===256);record('durable-text-encrypted',state.encryptedRecordsHaveNoPlaintext);if(session?.status==='saved')record('ended-transcript-removed',!state.transcriptPresent&&state.roomMessageCount===0);await api('evidence',{checks});}));
account.addEventListener('change',()=>{void activate(account.value).catch(e=>{status.textContent=t('errors')+': '+e.message;});});
for(const unused of document.querySelectorAll('#search-drawer,#search-overlay,#logout-modal,#overlay-container')){unused.hidden=true;unused.inert=true;}
for(const b of document.querySelectorAll('.nav-action')){
 if(['home','analytics'].includes(b.dataset.page))b.addEventListener('click',()=>route(b.dataset.page));
 else{b.disabled=true;b.hidden=true;b.title=t('unavailable_nav');}
}
for(const b of document.querySelectorAll('#open-search-button,.more-section')){b.hidden=true;b.inert=true;}
window.addEventListener('hashchange',()=>route(location.hash==='#analytics'?'analytics':'home',false));
window.addEventListener('pagehide',()=>{controller?.detach();store?.close();result.replaceChildren();});
try{await activate(owner);}catch(error){busy=true;enable();status.textContent=t('errors')+': '+error.message;}
