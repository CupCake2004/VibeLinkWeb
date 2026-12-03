import {CENTERS} from './calculator.mjs';
import {DEMONSTRATED_CODES} from './demonstrated-observations-v1.mjs';
import {presentIndicator} from './presentation.mjs';

const copy={
 ro:{heading:'Reflecția finală',notValidated:'Indicatori semantici în validare',room:'Conversația',
  none:'Analizat, fără observații.',unavailable:'Rezultatul observațiilor este indisponibil.'},
 en:{heading:'Final reflection',notValidated:'Semantic indicators awaiting validation',room:'Conversation',
  none:'Analyzed, no observations.',unavailable:'The observation result is unavailable.'},
};

// Only shared presentation values and fixed strings enter the reflection.
// Neither the evidence transcript nor model explanations are inputs here.
export function composeFinalReflection(view,language='ro'){
 if(!view?.unlocked||!view.result?.centers)return null;
 const lang=language==='en'?'en':'ro',t=copy[lang],centers=view.result.centers;
 const entries=CENTERS.filter(id=>centers[id]).map(id=>{
  const {name,label,description,note,status}=presentIndicator(centers[id],lang);
  return {id,name,status,label,text:[label,description,note].filter(Boolean).join(' · ')};
 });
 const unvalidated=entries.filter(row=>row.status==='not-validated').map(row=>row.name);
 const rooms=(view.demonstrated??[]).map(room=>({
  number:room.number,status:room.status,
  observations:room.status==='observed'?room.codes.filter(code=>Object.hasOwn(DEMONSTRATED_CODES,code)).map(code=>DEMONSTRATED_CODES[code][lang]):
   [room.status==='none'?t.none:t.unavailable],
 }));
 return {heading:t.heading,entries:entries.filter(row=>row.status!=='not-validated'),
  notValidated:unvalidated.length?t.notValidated+': '+unvalidated.join(', ')+'.':null,roomLabel:t.room,rooms};
}
