import {auth,app} from '../../../login/firebase-config.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';
import {createPilotDirectClient} from './client.mjs';
import {mountDesktopResult} from '../browser-demo/result-view.mjs';
import ro from './copy.ro.mjs';import en from './copy.en.mjs';
import consentRo from './consent-copy.ro.mjs';import consentEn from './consent-copy.en.mjs';
import dataRo from './data-copy.ro.mjs';import dataEn from './data-copy.en.mjs';
import checkpointRo from './checkpoint-copy.ro.mjs';import checkpointEn from './checkpoint-copy.en.mjs';
import demoRo from '../browser-demo/copy.ro.mjs';import demoEn from '../browser-demo/copy.en.mjs';
const sessions=new Map();
export function installDirectPilot({uid,contentStore,isCurrent}){
 const lp=window.LanguageProvider;Object.assign(lp.translations.ro,ro,demoRo,consentRo,dataRo,checkpointRo);Object.assign(lp.translations.en,en,demoEn,consentEn,dataEn,checkpointEn);const t=k=>lp.getText('pilot_'+k);
 const call=httpsCallable(getFunctions(app,'us-central1'),'postanalyseDirectQaPilot',{timeout:1240000});
 const panel=document.createElement('section');panel.dataset.directPilot=uid;panel.style.cssText='padding:18px;border:1px solid #987399;border-radius:12px;margin:0;color:var(--text-main,#fff);background:var(--card-bg,#211229);width:100%;box-sizing:border-box;flex:0 0 auto;max-height:46vh;overflow:auto';
 const add=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;panel.append(e);return e;};add('h3',t('title'));add('p',t('notice'));add('p',t('transport_revision'));add('p',t('checkpoint_notice'));const status=add('p',t('idle'));status.role='status';
 const label=add('label',''),check=document.createElement('input');check.type='checkbox';label.append(check,document.createTextNode(t('consent')));
 const grant=add('button',t('grant')),start=add('button',t('start')),receive=add('button',t('receive')),erase=add('button',t('erase'));start.disabled=true;grant.disabled=true;
 const detail=add('pre','');detail.style.whiteSpace='pre-wrap';
 for(const b of [grant,start,receive,erase]){b.type='button';b.style.cssText='display:inline-block;margin:8px 8px 0 0;padding:10px;white-space:normal';}
 const reasonText={'pilot-setup-incomplete':'blocked','pilot-consent-binding-restored':'consent_restored','pilot-checkpoint-captured':'checkpoint_captured','pilot-checkpoint-restored':'checkpoint_restored','pilot-checkpoint-already-started':'checkpoint_already_started','pilot-checkpoint-expired':'checkpoint_expired'};
 const client=createPilotDirectClient({uid,contentStore,isCurrent,checkpointRequired:true,invoke:async data=>{if(auth.currentUser?.uid!==uid)throw Error('pilot-account-changed');return(await call(data)).data;},onChange:s=>{status.textContent=reasonText[s.reason]?t(reasonText[s.reason]):t('status')+': '+s.state+(s.reason?' · '+s.reason:'');if(s.binding){detail.textContent=t('binding')+': '+s.binding.roomId+'\n'+s.binding.snapshotDigest;grant.disabled=false;check.checked=false;start.disabled=true;}if(s.reason==='pilot-checkpoint-expired')start.disabled=true;window.dispatchEvent(new CustomEvent('vibelink:direct-pilot-result',{detail:{uid}}));}});
 const action=fn=>async()=>{try{await fn();}catch(e){status.textContent=t('unavailable')+': '+(e.details?.reason||e.code||e.message);start.disabled=!check.checked||!client.mayStart();}};
 grant.onclick=action(async()=>{if(!check.checked)throw Error('pilot-explicit-consent-required');const r=await client.grant();start.disabled=r?.state!=='pending'||!client.mayStart();if(r?.state==='pending')status.textContent=t('consent_recorded');});
 check.onchange=()=>{if(!check.checked)start.disabled=true;};
 start.onclick=action(async()=>{if(!check.checked)throw Error('pilot-explicit-consent-required');start.disabled=true;await client.start();});receive.onclick=action(()=>client.recover());erase.onclick=action(()=>client.erase());
 (document.querySelector('#home-view .right-panel')||document.querySelector('#home-view')||document.body).prepend(panel);sessions.set(uid,{client,panel});
 // Local encrypted metadata only: never grants consent or dispatches on mount.
 void action(()=>client.restoreConsent())();
 const checkpointTimer=setInterval(()=>{void action(()=>client.expireCheckpoint())();},30000);
 return{...client,detach(){clearInterval(checkpointTimer);client.detach();panel.remove();sessions.delete(uid);}};
}
export function mountPilotResult(root,{uid,contentStore,isCurrent}){
 const panel=document.createElement('section');panel.id='direct-pilot-result';root.append(panel);const lp=window.LanguageProvider;Object.assign(lp.translations.ro,ro,demoRo);Object.assign(lp.translations.en,en,demoEn);let generation=0;
 const refresh=async()=>{const token=++generation;panel.replaceChildren();const b=await contentStore.directApp.session();if(!b)return;if(!isCurrent()||token!==generation)return;const value=await contentStore.directApp.get(b.roomId);if(!isCurrent()||token!==generation)return;if(value)mountDesktopResult(panel,value.directResult,value.role,lp,{note:'pilot_result_note',factual:'pilot_timing_note'});else panel.textContent=lp.getText('pilot_missing');};
 const changed=e=>{if(e.detail?.uid===uid)void refresh();};window.addEventListener('vibelink:direct-pilot-result',changed);void refresh();return()=>{generation++;window.removeEventListener('vibelink:direct-pilot-result',changed);panel.remove();};
}
