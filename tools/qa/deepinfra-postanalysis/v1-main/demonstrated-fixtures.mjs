const rooms=[
 ['QA-OBS-CHOICE',[['P2','Poți alege între verde și galben.'],['P1','Eu aleg verde.']]],
 ['QA-OBS-REPAIR',[['P1','Prin „carcasă” te referi la înveliș sau la cutie?'],['P2','Mă refer la înveliș.'],['P1','Am primit mesajul.']]],
 ['QA-OBS-EMPTY',[['P1','Norii se adună.'],['P2','Poate plouă mai târziu.']]],
];
export const demonstratedFixtures=()=>rooms.map(([id,messages])=>({source:{id,language:'ro',revision:1,status:'ended',mode:'fictional-replay',
 participants:['P1','P2'],messages:messages.map(([author,text],position)=>({id:`m${position}`,author,position,revision:1,kind:'text',confirmed:true,
  sentAtMs:1700000000000+position*5000,parts:[{id:`p${position}-0`,text}]}))}}));
