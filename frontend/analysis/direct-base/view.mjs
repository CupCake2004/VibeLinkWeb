import ro from './copy.ro.mjs';
import en from './copy.en.mjs';
import {SEMANTIC} from './profile.mjs';
export function mountDirectView(root,view,languageProvider,presentation={}){
 if(!languageProvider?.translations||typeof languageProvider.getText!=='function')throw new Error('direct-language-provider-required');
 Object.assign(languageProvider.translations.ro,ro);Object.assign(languageProvider.translations.en,en);
 const doc=root.ownerDocument,t=k=>languageProvider.getText(presentation[k]||'direct_'+k),add=(parent,tag,text)=>{const el=doc.createElement(tag);el.textContent=text;parent.append(el);return el;};
 const section=doc.createElement('section');section.dataset.directVersion=view.version;add(section,'h2',t('title'));add(section,'p',t('note'));add(section,'p',t('coverage')+': '+view.coverage.receivedContributions+' / '+view.coverage.plannedContributions);add(section,'p',t('no_scores'));
 for(const center of [...SEMANTIC,'reciprocity','rhythm']){add(section,'h3',t(center));const value=view.centers[center];if(!SEMANTIC.includes(center)){add(section,'p',t('factual'));add(section,'pre',value.observations===null?t('unavailable'):JSON.stringify(value.observations,null,2));continue;}
  if(!value.records.length)add(section,'p',t('empty'));for(const row of value.records){add(section,'h4',t('source')+' '+row.B.join(', '));if(row.status==='technical-unavailable')add(section,'p',t('unavailable'));else if(row.status!=='available')add(section,'p',t('ambiguous'));for(const f of row.fragments)add(section,'p',f.text);}
 }
 // Always retain complete original prose;including sections that cannot be safely split. No rewriting/filtering.
 const details=doc.createElement('details');add(details,'summary',t('raw'));for(const a of view.analyses)add(details,'pre',a.rawAnalysis??t('unavailable'));section.append(details);root.replaceChildren(section);return()=>section.remove();
}
