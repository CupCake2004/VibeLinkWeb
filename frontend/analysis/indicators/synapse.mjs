import {mount} from '../../analytics/neural/index.js';
import {CENTERS,centerHubs} from '../../analytics/analytics.model.mjs';
import {COPY,presentIndicator} from './presentation.mjs';

export function indicatorNode(row,lang='ro'){
  if(!row)return {tone:-1,value:null,status:'locked',label:null,description:null};
  const p=presentIndicator(row,lang);
  if(p.bar!==null)return {tone:p.bar/100,value:p.bar,status:'measured',label:p.label,description:p.description,...(p.note?{note:p.note}:{})};
  if(row.center==='rhythm'&&row.status==='visible')return {tone:-1,value:null,status:'timing',label:p.label,description:p.description};
  return {tone:-2,value:null,status:row.status,label:null,description:p.description,...(p.note?{note:p.note}:{})};
}

// Uses the original network, center coordinates and viewport. Personal data
// scales nucleus light/radius and pulses on its rooted filaments. Selection
// highlights existing filaments independently of that value.
export function mountIndicatorSynapse(scene,{labels,detail,controls={},onSelect=()=>{}}){
  const svg=mount(scene,{hubs:centerHubs(),density:.72,glow:.8,speed:.35,fit:'contain',interactive:true});
  const controller=new AbortController(),signal=controller.signal,doc=scene.ownerDocument;
  let selected=0,rows=null,lang='ro',drag=null;
  const on=(target,event,handler,options={})=>target?.addEventListener(event,handler,{...options,signal});
  function place(){
    for(const [i,c] of CENTERS.entries()){
      const p=svg.project(c);buttons[i].style.left=p.x*100+'%';buttons[i].style.top=p.y*100+'%';
      buttons[i].hidden=p.x<.035||p.x>.965||p.y<.025||p.y>.94;
    }
    controls.motion?.setAttribute('aria-pressed',String(!svg.getState().playing));
  }
  const buttons=CENTERS.map((c,index)=>{
    const b=doc.createElement('button');b.type='button';b.className='analytics-center-label indicator-synapse-node';b.dataset.center=c.id;
    on(b,'click',()=>select(index));return b;
  });
  scene.classList.add('indicator-synapse');labels.classList.add('indicator-synapse-labels');labels.replaceChildren(...buttons);
  function render(){
    const names=COPY[lang].names,nodes=CENTERS.map(c=>indicatorNode(rows?.[c.id],lang));
    svg.setHighlight({tones:nodes.map(n=>n.tone),selected});scene.dataset.selectedCenter=CENTERS[selected].id;
    for(const [i,b] of buttons.entries()){
      const {id}=CENTERS[i],n=nodes[i];
      b.textContent=names[id]+(n.value===null?'':' · '+n.label.split(' ')[0]);
      b.dataset.state=n.status;b.dataset.tone=String(n.tone);
      if(n.value!==null)b.dataset.value=String(n.value);else delete b.dataset.value;
      b.setAttribute('aria-pressed',String(i===selected));
      b.setAttribute('aria-label',[names[id],n.label,n.description].filter(Boolean).join(' · '));
      if(rows)b.setAttribute('aria-controls','indicator-card-'+id);else b.removeAttribute('aria-controls');
    }
    const n=nodes[selected];detail?.({id:CENTERS[selected].id,name:names[CENTERS[selected].id],...n});place();
  }
  function select(index){
    selected=index;
    if(buttons[index].hidden)svg.setView({x:(CENTERS[index].x-.5)*1800,y:(.5-CENTERS[index].y)*760});
    render();onSelect(CENTERS[index].id);
  }
  const zoom=amount=>svg.setView({zoom:svg.getView().zoom+amount});
  on(scene,'neural:change',place);
  on(controls.in,'click',()=>zoom(.2));on(controls.out,'click',()=>zoom(-.2));
  on(controls.reset,'click',()=>svg.setView({zoom:1,x:0,y:0}));
  on(controls.motion,'click',()=>svg.getState().playing?svg.pause():svg.play());
  on(controls.next,'click',()=>select((selected+1)%CENTERS.length));
  on(scene,'wheel',e=>{if(e.ctrlKey)return;e.preventDefault();svg.setView({zoom:svg.getView().zoom*Math.exp(-e.deltaY*.0015)});},{passive:false});
  on(scene,'pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};scene.setPointerCapture(e.pointerId);});
  on(scene,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return;const v=svg.getView();
    svg.setView({x:v.x-(e.clientX-drag.x)*(v.right-v.left)/Math.max(1,scene.clientWidth),
      y:v.y+(e.clientY-drag.y)*(v.top-v.bottom)/Math.max(1,scene.clientHeight)});
    drag.x=e.clientX;drag.y=e.clientY;
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])on(scene,event,()=>{drag=null;});
  render();
  return {setResult(result,language='ro'){rows=result?.centers??null;lang=language==='en'?'en':'ro';render();},destroy(){controller.abort();svg.destroy();}};
}
