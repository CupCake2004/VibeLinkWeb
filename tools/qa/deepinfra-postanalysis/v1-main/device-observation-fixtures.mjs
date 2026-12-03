// Only fictional input. Expected codes live in tests, not in the app or input.
const cases=[
 {id:'QA-DEVICE-PALETTE',language:'ro',lines:[
  ['P1','Poți alege între alb și negru.'],['P2','Eu aleg alb.'],['P1','Am primit notificarea.'],
 ]},
 {id:'QA-DEVICE-PANEL',language:'en',lines:[
  ['P2','By "panel" do you mean cover or frame?'],['P1','I mean the frame.'],
  ['P2','Nora chose the cover.'],['P1','I pick blue.'],
 ]},
 {id:'QA-DEVICE-WEATHER',language:'ro',lines:[
  ['P2','Se vede ceața peste lac.'],['P1','Barca este la ponton.'],
 ]},
];
export const deviceFixtureMetadata=()=>cases.map(({id,language,lines})=>({id,language,authors:lines.map(([author])=>author)}));
export function deviceFixtureSource(id,startedAtMs){
 const item=cases.find(c=>c.id===id);
 if(!item||!Number.isSafeInteger(startedAtMs)||startedAtMs<1)throw Error('unknown-device-observation-fixture');
 return {id,language:item.language,revision:1,participants:['P1','P2'],messages:item.lines.map(([author,text],i)=>
  ({id:'device_m_'+i,author,position:i,revision:1,kind:'text',confirmed:true,sentAtMs:startedAtMs+i,parts:[{id:'device_p_'+i,text}]}))};
}
