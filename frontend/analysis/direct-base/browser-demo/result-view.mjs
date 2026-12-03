// Desktop composition of the product result view. Model text and parser remain unchanged.
import {mountDirectView} from '../view.mjs';
import {SEMANTIC} from '../profile.mjs';
import {assertPersonal} from './controller.mjs';
export function mountDesktopResult(root,view,owner,provider,presentation){
 assertPersonal(view,owner,view.conversationId);
 const t=key=>provider.getText('demo_'+key),doc=root.ownerDocument;
 const dispose=mountDirectView(root,view,provider,presentation),section=root.firstElementChild;
 const title=section.querySelector('h2');title.textContent=t('result_title')+owner+' · '+view.conversationId;
 const nav=doc.createElement('nav');nav.className='demo-centers';nav.setAttribute('aria-label','Centre');
 title.after(nav);
 const binding=doc.createElement('p');binding.className='demo-binding';binding.textContent=t('binding')+': '+owner+' · '+view.profile+' · '+view.parser;nav.after(binding);
 const children=[...section.children],centers=[...SEMANTIC,'reciprocity','rhythm'];
 let current=null,index=-1;
 for(const node of children){
  if(node.tagName==='H3'){
   const center=centers[++index],details=doc.createElement('details');details.className='demo-center';details.id='center-'+center;details.dataset.center=center;
   const summary=doc.createElement('summary');summary.textContent=node.textContent;details.append(summary);node.before(details);node.remove();current=details;
   const a=doc.createElement('a');a.href='#center-'+center;a.textContent=summary.textContent;a.addEventListener('click',e=>{e.preventDefault();details.open=true;summary.focus();details.scrollIntoView({block:'start'});});nav.append(a);
  }else if(current&&node.tagName!=='DETAILS'){current.append(node);}
 }
 for(const center of SEMANTIC){
  const holder=section.querySelector('[data-center="'+center+'"]');
  const evidence=doc.createElement('details'),label=doc.createElement('summary');label.textContent=t('citations');evidence.append(label);
  const note=doc.createElement('p');note.textContent=t('evidence_limit');evidence.append(note);
  for(const row of view.centers[center].records){
   const h=doc.createElement('h4');h.textContent=row.target+' · B: '+row.B.join(', ')+' · A: '+(row.A.join(', ')||'—');evidence.append(h);
   const quotes=row.citations.flatMap(c=>c.occurrences);
   if(!quotes.length){const p=doc.createElement('p');p.textContent=t('noquotes');evidence.append(p);}
   for(const quote of quotes){const p=doc.createElement('p');p.className=quote.exact?'demo-exact':'demo-unmatched';p.textContent='«'+quote.quote+'» — '+t(quote.exact?'literal':'unmatched')+(quote.sourceMessages.length?' · '+quote.sourceMessages.map(s=>s.id+' / '+s.author).join(', '):'');evidence.append(p);}
  }
  holder.append(evidence);
 }
 return dispose;
}
