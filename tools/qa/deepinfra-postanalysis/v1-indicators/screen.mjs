import {SEMANTIC} from '../../../../frontend/analysis/indicators/calculator.mjs';
import {COPY,mountIndicators,presentIndicator} from '../../../../frontend/analysis/indicators/presentation.mjs';
import {CENTERS as ANALYTICS_CENTERS} from '../../../../frontend/analytics/analytics.model.mjs';
import {DEMO_PRIORS,PREVIEW_CONVERSATIONS,demonstration,mathControl,LISTENING_PAIRS,pairedIndicatorInput,assessListeningPair} from './fixtures.mjs';
import {singleLabelDiagnostic} from './diagnostic.mjs';
import {PREVIEW_STORAGE_KEY,readPreviewState,savePreviewState,normalizePreviewState,completeNextConversation,previewResult} from './preview-state.mjs';
import {mountIndicatorSynapse} from '../../../../frontend/analysis/indicators/synapse.mjs';

const $=id=>document.getElementById(id);
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
function table(head,rows){
  const wrap=el('div'),t=el('table'),tr=el('tr'),h=el('thead'),b=el('tbody');
  wrap.className='table-scroll';
  for(const name of head){const th=el('th',name);th.scope='col';tr.append(th);}
  h.append(tr);t.append(h,b);
  for(const r of rows){const line=el('tr');for(const cell of r)line.append(el('td',cell));b.append(line);}
  wrap.append(t);return wrap;
}

if(document.body.dataset.page==='preview'){
  const ui={ro:{badge:'Previzualizare locală · conversații fictive',title:'Analiză VibeLink',scenario:'Ada și Dan pregătesc un montaj la atelier în trei conversații.',
    person:'Participant',language:'Limbă',selected:'Rezultatul pentru',section:'Centrele analizei',progressTitle:'Deblocarea analizei',
    finish:'Încheie următoarea conversație fictivă',reset:'Resetează demonstrația',windowTitle:'Analiza celor trei conversații',
    summary:'Rezultatele combină observațiile din cele trei conversații, nu procentele lor. Unele centre pot avea prea puține date.',
    count:'conversații eligibile încheiate',ended:'încheiată',pending:'neîncheiată',ready:'Analiza este disponibilă.',
    zoomOut:'Micșorează',zoomIn:'Mărește',recenter:'Recentrează',motion:'Pauză sau redare',
    left:n=>n===1?'Mai este nevoie de o conversație eligibilă încheiată.':`Mai sunt necesare ${n} conversații eligibile încheiate.`,
    storage:'Browserul nu poate salva progresul. Reîncărcarea îl va reseta.'},
  en:{badge:'Local preview · fictional conversations',title:'VibeLink Analysis',scenario:'Ada and Dan prepare a workshop setup across three conversations.',
    person:'Participant',language:'Language',selected:'Results for',section:'Analysis centers',progressTitle:'Unlock analysis',
    finish:'End the next fictional conversation',reset:'Reset the demo',windowTitle:'Analysis across three conversations',
    summary:'Results combine observations from the three conversations, not their percentages. Some centers may still have insufficient data.',
    count:'eligible completed conversations',ended:'completed',pending:'not completed',ready:'Analysis is available.',
    zoomOut:'Zoom out',zoomIn:'Zoom in',recenter:'Reset view',motion:'Pause or play',
    left:n=>n===1?'One more eligible completed conversation is needed.':`${n} more eligible completed conversations are needed.`,
    storage:'The browser cannot save progress. Reloading will reset it.'}};
  let storage=null;
  try{storage=window.localStorage;}catch{}
  let state=readPreviewState(storage),canSave=storage!==null,synapse=null;
  function render(){
    const {lang,owner}=state,copy=ui[lang],windowResult=previewResult(state);
    $('participant').value=owner;$('language').value=lang;
    document.documentElement.lang=lang;document.title=copy.title;
    for(const node of document.querySelectorAll('[data-ui]'))node.textContent=copy[node.dataset.ui];
    $('selection').textContent=`${copy.selected} ${owner}`;
    const {completed,required,unlocked,conversationIds,result}=windowResult;
    $('progress-count').textContent=`${completed}/${required} ${copy.count}`;
    $('progress-message').textContent=unlocked?copy.ready:copy.left(required-completed);
    $('conversations').replaceChildren(...PREVIEW_CONVERSATIONS.map(c=>el('li',`${c.titles[lang]} — ${conversationIds.includes(c.id)?copy.ended:copy.pending}`)));
    $('finish-conversation').disabled=unlocked;
    $('reset-preview').disabled=completed===0;
    $('storage-status').hidden=canSave;$('storage-status').textContent=canSave?'':copy.storage;
    $('window-result').hidden=!unlocked;
    $('result').setAttribute('aria-label',copy.section);
    if(result){
      mountIndicators($('result'),result,{lang});
      synapse??=mountIndicatorSynapse($('preview-synapse-scene'),{labels:$('preview-synapse-labels'),controls:{in:$('synapse-zoom-in'),
        out:$('synapse-zoom-out'),reset:$('synapse-reset'),motion:$('synapse-motion')},
      detail:n=>{$('preview-synapse-detail').textContent=[n.name,n.label,n.description].filter(Boolean).join(' · ');}});
      synapse.setResult(result,lang);
    }else{synapse?.destroy();synapse=null;$('result').replaceChildren();}
  }
  function change(update){
    state=normalizePreviewState(update(canSave?readPreviewState(storage):state));
    if(canSave){try{savePreviewState(storage,state);}catch{canSave=false;}}
    render();
  }
  $('participant').addEventListener('change',e=>change(s=>({...s,owner:e.target.value})));
  $('language').addEventListener('change',e=>change(s=>({...s,lang:e.target.value})));
  $('finish-conversation').addEventListener('click',()=>{
    change(completeNextConversation);
    if($('finish-conversation').disabled)$('result-heading').focus();
  });
  $('result-heading').tabIndex=-1;
  $('reset-preview').addEventListener('click',()=>{change(s=>({...s,completedIds:[]}));$('finish-conversation').focus();});
  window.addEventListener('storage',e=>{
    if(canSave&&(e.key===null||e.key===PREVIEW_STORAGE_KEY)){state=readPreviewState(storage);render();}
  });
  render();
}else{
  const priors=structuredClone(DEMO_PRIORS),format=new Intl.NumberFormat('ro-RO',{maximumFractionDigits:2});
  const show=v=>v===null?'—':format.format(v),bounds=v=>v?`${show(v[0])} … ${show(v[1])}`:'—';
  const names={raw:'Brut',laplace:'Laplace',bayesian:'Bayesian (demo)'};
  const transition={appears:'Apare',disappears:'Dispare','remains-visible':'Rămâne vizibilă','remains-hidden':'Rămâne ascunsă'};
  for(const {id} of ANALYTICS_CENTERS.filter(c=>SEMANTIC.includes(c.id))){const option=el('option',COPY.ro.names[id]);option.value=id;$('center').append(option);}
  $('center').value='listening';
  function priorFields(){
    const prior=priors[$('center').value];
    for(const key of ['alpha','beta']){$(key).disabled=!prior;$(key).value=prior?.[key]??'';}
  }
  function render(){
    $('diagnostic').replaceChildren();
    const dataset=$('dataset').value,c=$('center').value,p=priors[c];
    try{
      if(p)priors[c]={alpha:$('alpha').valueAsNumber,beta:$('beta').valueAsNumber};
      const config={minimum:$('minimum').valueAsNumber,priors};
      const input=dataset==='six'?mathControl('SSSSSSCCCC'):dataset==='three'?mathControl('SSS'):demonstration(dataset);
      const {before:b,comparisons:methods}=singleLabelDiagnostic(input,config)[c],counts=b.counts;
      $('error').textContent='';
      $('diagnostic').append(el('p',`S ${counts.support} · C ${counts.counter} · abțineri ${counts.abstain} (A₀ ${counts.a0}) · neconcludente ${counts.inconclusive} · lipsă ${counts.missing} · invalide ${counts.invalid} · numitor ${b.denominator}`),
        el('p',`Wilson 95%: ${bounds(b.values.wilson)}${b.values.wilson?'%':''}`));
      $('diagnostic').append(table(['Formulă','Calcul %','Bară %','Min–max dacă rămâne vizibilă','Δ puncte','Apare / dispare / text schimbat'],
        Object.entries(methods).map(([k,s])=>[names[k],show(s.rawBase),show(s.base),bounds(s.staysVisibleRange),bounds(s.deltaRangePP),`${s.appears} / ${s.disappears} / ${s.textChanges}`])));
      for(const [k,s] of Object.entries(methods)){
        const d=el('details');d.append(el('summary',`${names[k]} — ${s.cases.length} schimbări individuale`),
          table(['Contribuție','Schimbare','Bară','Δ puncte','Wilson 95%','Stare și text după schimbare'],s.cases.map(x=>[
            x.contributionId,`${x.from} → ${x.to}`,show(x.bar),show(x.deltaPP),bounds(x.wilson),`${transition[x.transition]} · ${x.afterText}`])));
        $('diagnostic').append(d);
      }
    }catch{
      // Invalid input is not retained as another center's configuration.
      if(p)priors[c]=p;
      $('error').textContent='Folosește un prag întreg pozitiv și parametri α, β pozitivi și finiți.';
    }
  }
  $('dataset').addEventListener('change',()=>{
    const math=['six','three'].includes($('dataset').value);
    for(const option of $('center').options)option.disabled=math&&option.value!=='listening';
    if(math)$('center').value='listening';priorFields();render();
  });
  $('center').addEventListener('change',()=>{priorFields();render();});
  for(const key of ['minimum','alpha','beta'])$(key).addEventListener('input',render);
  let review=null;
  function showPairs(){
    $('pairs').replaceChildren(...LISTENING_PAIRS.map(p=>{
      const a=el('article'),r=assessListeningPair(p.id,review);
      const state={'not-measured':'Nemăsurat',pass:'Trece ambele variante',fail:'Nu trece'}[r.status];
      a.append(el('h3',`${p.id} · ${state}`),el('p',`B (identic): ${p.b}`));
      a.append(table(['Variantă','Context A','Referință','Pasaj decisiv','Bară de referință (Laplace)','După o eroare simulată'],p.cases.map((c,i)=>{
        const input=pairedIndicatorInput(p.id,c.id),qa=singleLabelDiagnostic(input,{minimum:3,priors:DEMO_PRIORS}).listening;
        const v=presentIndicator(qa.before),next=p.cases[1-i].outcome;
        const edit=qa.comparisons.laplace.cases.find(x=>x.contributionId==='c2'&&x.to===next);
        return [c.id,c.a,c.outcome,c.decisive,v.label??v.description,`${show(edit.bar)} · ${transition[edit.transition]} · ${edit.afterText}`];
      })));
      return a;
    }));
  }
  $('review').addEventListener('change',async e=>{
    const file=e.currentTarget.files[0];review=null;
    try{
      if(!file){$('review-status').textContent='';showPairs();return;}
      if(file.size>65536)throw TypeError('review-too-large');
      const data=JSON.parse(await file.text());
      if(!data||typeof data!=='object'||Array.isArray(data))throw TypeError('review-not-object');
      review=data;$('review-status').textContent='Fișă citită local. Marcajul relectorului nu este o validare semantică automată.';
    }catch{$('review-status').textContent='Fișa QA nu a putut fi citită.';}
    showPairs();
  });
  priorFields();render();showPairs();
}
