// Local fixtures only. Expectations are not imported by the candidate builder.
const s=(...ids)=>({verdict:'support',ids});
const c=(...ids)=>({verdict:'counter',ids});
const a={verdict:'abstain',ids:[]};
const a0=(...ids)=>({verdict:'abstain',ids,abstainReason:'evaluable-without-own-position'});

export const CONTROLS=[
 {id:'DEV-QS-01',language:'en',lines:[
  'For the ceramics catalogue, do not use flash: it spoils the glaze colours. We still need an overhead photo.',
  ['I will take the overhead photo with flash.', 'I will mount the camera above the wheel.'],
 ],targets:{t1:{clarity:s('m1'),continuity:s('m0','m1'),listening:c('m0','m1'),reflection:a}}},
 {id:'DEV-QS-02',language:'ro',lines:[
  'Pentru audioghid trebuie să exportăm fișierul în format WAV.', 'Am notat.',
 ],targets:{t1:{clarity:s('m1'),continuity:a,listening:a,reflection:a}}},
 {id:'DEV-QS-03',language:'ro',lines:[
  'Repetă exact alegerea Anei, nu pe a ta.', '„Eu aș înregistra pe bandă.”',
 ],targets:{t1:{expression:a0('m0','m1')}}},
 {id:'DEV-QS-04',language:'ro',lines:[
  'Spune cum ai formula propria alegere. Poți să citezi propunerea ta.', '„Eu aș înregistra pe bandă.”',
 ],targets:{t1:{expression:s('m0','m1')}}},
 {id:'DEV-QS-05',language:'ro',lines:[
  'Așază schița lângă panoul de acces.',
  'Prin „panoul de acces” te referi la panoul de lângă rampă sau la cel de lângă lift?',
  'La panoul de lângă rampă, nu la cel de lângă lift.',
 ],targets:{t1:{repair:s('m0','m1')},t2:{repair:s('m1','m2'),reflection:a}}},
 {id:'DEV-QS-06',language:'ro',lines:[
  'Trimitem planul vineri — corectez: joi, nu vineri.',
 ],targets:{t0:{repair:s('m0'),reflection:a}}},
 {id:'DEV-QS-07',language:'en',lines:[
  'When you said “the spare bench”, did you mean the one by the staircase or by the window?',
  'I will not tell you which bench I meant.',
 ],targets:{t1:{clarity:s('m1'),repair:c('m0','m1'),reflection:a}}},
 {id:'DEV-QS-08',language:'en',lines:[
  'I thought the workshop needed a second heater. Looking at those temperature measurements, I now think one is enough.',
 ],targets:{t0:{reflection:s('m0'),repair:a}}},
 {id:'DEV-QS-09',language:'ro',lines:[
  'Măsurătorile arată că raftul cedează la jumătate din greutatea estimată.',
  'Credeam că raftul e suficient de rezistent. Refuz să-mi reconsider această evaluare chiar și după măsurătorile tale.',
 ],targets:{t1:{reflection:c('m0','m1')}}},
 {id:'DEV-QS-10',language:'ro',lines:[
  'O prefer pe aceea.',
 ],targets:{t0:{clarity:a,expression:a}},},
];

export function materializeControl(control){
 return {mode:'fictional-replay',status:'ended',id:control.id,revision:1,language:control.language,participants:['P1','P2'],
  messages:control.lines.map((line,position)=>({id:`m${position}`,author:position%2?'P2':'P1',confirmed:true,kind:'text',position,
   revision:1,sentAtMs:1_000+1_000*position,parts:(Array.isArray(line)?line:[line]).map((text,i)=>({id:`part-hidden-${position}-${i}`,text}))}))};
}
