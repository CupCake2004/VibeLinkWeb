import {mountIndicatorSynapse} from '../../indicators/synapse.mjs';
import {mountIndicators} from '../../indicators/presentation.mjs';
import {mountDesktopResult} from '../browser-demo/result-view.mjs';
import {DEMONSTRATED_CODES} from '../../indicators/demonstrated-observations-v1.mjs';
import {composeFinalReflection} from '../../indicators/final-reflection.mjs';
import {CENTERS} from '../../../analytics/analytics.model.mjs';

const strings={
 ro:{subtitle:'Analiză locală în emulator · două conturi QA',progress:'conversații eligibile încheiate',waiting:'Analiza se deschide la 3/3.',
  load:'Se verifică progresul contului…',unavailable:'Progresul nu este disponibil.',title:'Analiza celor trei conversații',
  scope:'Reciprocitatea și Ritmul folosesc rezumatele locale. Timpii mesajelor sunt sintetici în emulator.',replay:'Replay istoric · diagnostic QA separat'},
 en:{subtitle:'Local emulator analysis · two QA accounts',progress:'eligible completed conversations',waiting:'Analysis unlocks at 3/3.',
  load:'Checking account progress…',unavailable:'Account progress is unavailable.',title:'Analysis across three conversations',
  scope:'Reciprocity and Rhythm use local summaries. Message timestamps are synthetic in the emulator.',replay:'Historical replay · separate QA diagnostic'},
};
const onlineStrings={
 ro:{subtitle:'Probă locală · citire online autentificată',scope:'Reciprocitatea și Ritmul folosesc doar rezumatele criptate din acest profil. Lipsa lor nu schimbă progresul confirmat.'},
 en:{subtitle:'Local QA · authenticated online read',scope:'Reciprocity and Rhythm use only encrypted summaries in this browser profile. Missing summaries do not change confirmed progress.'},
};
const accountStrings={
 ro:{subtitle:'Analiza ta · mod QA local',signedOut:'Autentifică-te pentru a vedea progresul.',denied:'Citirea nu este disponibilă pentru această sesiune QA.',refresh:'Reîncarcă progresul'},
 en:{subtitle:'Your analysis · local QA mode',signedOut:'Sign in to see your progress.',denied:'The read is not available for this QA session.',refresh:'Reload progress'},
};
const demonstratedCopy={
 ro:{heading:'Observațiile tale',note:'Observații demonstrate de reguli pe cele trei conversații. Nu se acordă scoruri semantice.',
  room:'Conversația',none:'Verificat, fără observații.',unavailable:'Rezultatul observațiilor este indisponibil.',centerNone:'Nu avem nicio observație demonstrată pentru această direcție.'},
 en:{heading:'Your observations',note:'Rule-verified observations across the three conversations. No semantic scores are assigned.',
  room:'Conversation',none:'Verified, no observations.',unavailable:'The observation result is unavailable.',centerNone:'No verified observation for this direction.'},
};
const releaseCopy={
 ro:{scope:'Rezultatele provin din rezumatele locale ale primelor trei conversații eligibile. Ritmul apare doar dacă intervalele comparabile sunt disponibile.',
  denied:'Analiza V1 nu este disponibilă momentan pentru acest cont.',none:'Analizat, fără observații.',
  unavailable:'Date indisponibile pe acest dispozitiv.',partial:'Date indisponibile pentru una sau mai multe conversații.'},
 en:{scope:'Results use local summaries of the first three eligible conversations. Rhythm appears only when comparable intervals are available.',
  denied:'Analytics V1 is not currently available to this account.',none:'Analyzed, no observations.',
  unavailable:'Data is unavailable on this device.',partial:'Data is unavailable for one or more conversations.'},
};

export function mountAnalysisWindowView(root,{onlineQa=false,v1Mode=null,includeRhythm=false,integratedQa=false,
 observationsQa=false,releasePresentation=false,finalReflection=false,onRefresh=null}={}){
 const lang=window.LanguageProvider?.currentLang==='en'?'en':'ro';
 const copy={...strings[lang],...(onlineQa?onlineStrings[lang]:{}),...(onRefresh?accountStrings[lang]:{})};
 if(v1Mode){
  const qa=v1Mode==='emulator';
  copy.subtitle=lang==='en'?(qa?'Analytics V1 · local emulator':'Your conversation analysis')
    :(qa?'Analytics V1 · emulator local':'Analiza conversațiilor tale');
  if(!qa) copy.denied=lang==='en'?'Reciprocity is not available for this account now.'
    :'Reciprocitatea nu este disponibilă momentan pentru acest cont.';
  copy.scope=includeRhythm?strings[lang].scope
    :lang==='en'?'Reciprocity uses the encrypted summaries of the first three eligible conversations. Rhythm is unavailable in this mode.'
    :'Reciprocitatea folosește rezumatele criptate ale primelor trei conversații eligibile. Ritmul nu este disponibil în acest mod.';
  if(integratedQa)copy.scope+=lang==='en'?' Semantic cards use fixed QA references, not model predictions.'
    :'Cardurile semantice folosesc referințe QA fixate, nu predicții ale modelului.';
 }
 if(releasePresentation)Object.assign(copy,{scope:releaseCopy[lang].scope,denied:releaseCopy[lang].denied});
 if(v1Mode==='main')copy.denied=lang==='en'?'Conversation progress is not available for this account.'
   :'Progresul conversațiilor nu este disponibil pentru acest cont.';
 const find=id=>root.querySelector('#'+id),doc=root.ownerDocument;
 const add=(parent,tag,text,id)=>{const node=doc.createElement(tag);if(id)node.id=id;if(text)node.textContent=text;parent.append(node);return node;};
 find('analytics-subtitle').textContent=copy.subtitle;
 const progress=add(root,'p',copy.load,'direct-analysis-progress');progress.setAttribute('role','status');
 const summary=(releasePresentation||observationsQa)?add(root,'section',null,'direct-demonstrated-summary'):null;
 const observedCopy=releasePresentation?{...demonstratedCopy[lang],...releaseCopy[lang]}:demonstratedCopy[lang];
 let observationRooms=null;
 if(summary){summary.hidden=true;summary.setAttribute('aria-labelledby','direct-demonstrated-title');root.querySelector('.analytics-header').after(progress,summary);}
 const sentences=center=>observationRooms?.flatMap(r=>r.codes.map(code=>DEMONSTRATED_CODES[code]).filter(x=>x.center===center).map(x=>x[lang]))??[];
 const centerText=center=>{
  const text=[...new Set(sentences(center))].join(' ');
  if(text)return text;
  if(observationRooms?.every(r=>r.status==='unavailable'))return observedCopy.unavailable;
  if(releasePresentation&&observationRooms?.some(r=>r.status==='unavailable'))return observedCopy.partial;
  return observedCopy.centerNone;
 };
 const hasSemanticObservationPane=n=>Boolean(summary&&observationRooms&&!['reciprocity','rhythm'].includes(n.id));
 const refreshButton=onRefresh?add(root,'button',copy.refresh,'account-analysis-refresh'):null;
 if(refreshButton){refreshButton.type='button';refreshButton.addEventListener('click',onRefresh);}
 const details=add(root,'section',null,'direct-analysis-window');details.hidden=true;
 add(details,'h2',copy.title);add(details,'p',copy.scope);
 const cards=add(details,'div',null,'direct-analysis-cards');cards.className='direct-analysis-cards';
 const reflection=finalReflection?add(details,'section',null,'analysis-final-reflection'):null;
 const originalControls=new Map();
 for(const [id,label] of [['analytics-zoom-in','+'],['analytics-zoom-out','−'],['analytics-reset','↺'],['analytics-motion','Ⅱ'],['analytics-next','→']]){
  const button=find(id);originalControls.set(button,[...button.childNodes]);button.textContent=label;
 }
 const hiddenLegacy=new Map();
 if(v1Mode==='release'||v1Mode==='main')for(const node of root.querySelectorAll('.analytics-coverage,#analytics-data-status')){
  hiddenLegacy.set(node,node.hidden);node.hidden=true;
 }
 const synapse=mountIndicatorSynapse(find('analytics-neural-scene'),{labels:find('analytics-center-labels'),
  controls:{in:find('analytics-zoom-in'),out:find('analytics-zoom-out'),reset:find('analytics-reset'),motion:find('analytics-motion'),next:find('analytics-next')},
  detail:n=>{find('analytics-center-title').textContent=n.name;find('analytics-center-status').textContent=n.label??(n.status==='locked'?copy.waiting:
    hasSemanticObservationPane(n)&&n.status==='not-validated'?n.description:'');
   if(releasePresentation)find('analytics-center-description').textContent=CENTERS.find(c=>c.id===n.id)?.[lang+'Detail']??'';
   find('analytics-center-note').textContent=hasSemanticObservationPane(n)?centerText(n.id):n.description??'';},
 });
 function render(phase,view=null){
  progress.dataset.phase=phase;
  if(refreshButton)refreshButton.disabled=phase==='loading'||phase==='signed-out'||phase==='denied';
  if(view){
   progress.dataset.completed=String(view.completed);
   progress.textContent=`${view.completed}/${view.required} ${copy.progress}${view.unlocked?'':` · ${copy.waiting}`}`;
  }else{
   delete progress.dataset.completed;
   progress.textContent=phase==='loading'?copy.load:phase==='signed-out'?copy.signedOut:phase==='denied'?copy.denied:copy.unavailable;
  }
  details.hidden=!view?.unlocked;
  observationRooms=summary&&view?.unlocked?view.demonstrated??null:null;
  if(summary){
   summary.replaceChildren();summary.hidden=!observationRooms;
   if(observationRooms){
    add(summary,'h2',observedCopy.heading,'direct-demonstrated-title');add(summary,'p',observedCopy.note);
    const grid=add(summary,'div',null);grid.className='demonstrated-room-grid';
    for(const room of observationRooms){
     const article=add(grid,'article');article.dataset.roomState=room.status;
     add(article,'h3',`${observedCopy.room} ${room.number}`);
     if(room.status==='observed'){
      const ul=add(article,'ul');for(const code of room.codes)add(ul,'li',DEMONSTRATED_CODES[code][lang]);
     }else add(article,'p',room.status==='none'?observedCopy.none:observedCopy.unavailable);
    }
   }
  }
  if(view?.result)mountIndicators(cards,view.result,{lang});else cards.replaceChildren();
  if(observationRooms)for(const card of cards.querySelectorAll('[data-center]')){
   const {center}=card.dataset;
   if(!['reciprocity','rhythm'].includes(center))add(card,'p',centerText(center)).className='analysis-observation-note';
  }
  if(reflection){
   reflection.replaceChildren();
   const copy=composeFinalReflection(view,lang);
   reflection.hidden=!copy;
   if(copy){
    add(reflection,'h2',copy.heading,'analysis-final-reflection-title');
    reflection.setAttribute('aria-labelledby','analysis-final-reflection-title');
    for(const entry of copy.entries){
     const row=add(reflection,'p');row.dataset.center=entry.id;row.dataset.status=entry.status;
     add(row,'strong',entry.name+': ');add(row,'span',entry.text);
    }
    if(copy.notValidated)add(reflection,'p',copy.notValidated).dataset.status='not-validated';
    for(const room of copy.rooms){
     const row=add(reflection,'p');row.dataset.roomState=room.status;
     add(row,'strong',copy.roomLabel+' '+room.number+': ');add(row,'span',room.observations.join(' '));
    }
   }
  }
  synapse.setResult(view?.result??null,lang);
 }
 render('loading');
 return {render,destroy(){
  synapse.destroy();find('analytics-center-labels').replaceChildren();
  find('analytics-center-status').textContent='';find('analytics-center-note').textContent='';
  for(const [button,nodes] of originalControls)button.replaceChildren(...nodes);
  for(const [node,wasHidden] of hiddenLegacy)node.hidden=wasHidden;
  progress.remove();summary?.remove();refreshButton?.remove();details.remove();
 }};
}

export function mountMainDirectAnalytics(root,runtime,{onlineQa=false}={}){
 const abort=new AbortController(),signal=abort.signal;let generation=0;
 const view=mountAnalysisWindowView(root,{onlineQa});
 const lang=window.LanguageProvider?.currentLang==='en'?'en':'ro';
 const add=(parent,tag,id)=>{const node=root.ownerDocument.createElement(tag);if(id)node.id=id;parent.append(node);return node;};
 const replayRequested=!onlineQa&&new URLSearchParams(location.search).get('directReplayDetails')==='1';
 const debug=replayRequested?add(root,'details'):null;
 if(debug)add(debug,'summary').textContent=strings[lang].replay;
 const host=debug?add(debug,'div','direct-personal-result'):null;
 async function refresh(){
  const token=++generation;
  try{
   const result=await runtime.analysisWindow();if(signal.aborted||token!==generation)return;
   view.render(result?'ready':'error',result);
   if(!result){host?.replaceChildren();return;}
  }catch{if(!signal.aborted&&token===generation){view.render('error');host?.replaceChildren();}}
  if(host){
   const value=await runtime.personal().catch(()=>null);if(signal.aborted||token!==generation)return;
   host.replaceChildren();if(value){mountDesktopResult(host,value.directResult,value.role,window.LanguageProvider);host.dataset.audience=value.audience;debug.open=true;}
  }
 }
 window.addEventListener('vibelink:direct-state',refresh,{signal});
 window.addEventListener('vibelink:e2ee-facts-changed',refresh,{signal});
 window.addEventListener('vibelink:direct-owner',()=>{generation++;view.render('loading');host?.replaceChildren();},{signal});
 void refresh();
 return()=>{generation++;abort.abort();view.destroy();debug?.remove();};
}
