// Organization of saved analysis strings only. No references, expected verdicts,
// fixture IDs, model identity, class prediction, quote repair or text rewriting.
import {SEMANTIC} from './full-eight-presentation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
export const VERSION='full-eight-section-parser-3';
const WORD='(?:claritate(?:a)?|clarității|continuitate(?:a)?|continuității|ascultare(?:a)?|ascultării|exprimare(?:a)?|exprimării|expresie|expresia|expresiei|clarificare(?:a)?|clarificării|reflecție|reflecția|reflecției)';
const PREFIX='(?:(?:În sfârșit|În final),\\s*)?(?:La (?:centrul|centru) de|La nivelul|La|În ceea ce privește|În privința|Referitor la|Pentru|Din punct de vedere al|În centrul|În)\\s+';
const PREDICATE='(?:este|nu\\s+este|nu\\s+poate\\s+fi\\s+(?:stabilită|evaluată|judecată|confirmată|susținută|demonstrată)|lipsește|asupra)';
const center=w=>/^clarific/iu.test(w)?'repair':/^clarit|^clarită/iu.test(w)?'clarity':/^continuit/iu.test(w)?'continuity':/^ascult/iu.test(w)?'listening':/^exprim|^expres/iu.test(w)?'expression':'reflection';
function quotedRanges(text){
 const pairs={'"':'"',"'":"'",'„':'”','“':'”','«':'»','‘':'’'},stack=[],ranges=[];
 for(let i=0;i<text.length;i++){
  const ch=text[i];if(ch==='\\'){i++;continue;}
  if(ch==="'"&&/\p{L}|\p{N}/u.test(text[i-1]??'')&&/\p{L}|\p{N}/u.test(text[i+1]??'')){
   if(stack.length)continue;let next=text.indexOf("'",i+1);
   while(next>=0&&/\p{L}|\p{N}/u.test(text[next-1]??'')&&/\p{L}|\p{N}/u.test(text[next+1]??''))next=text.indexOf("'",next+1);
   if(next<0||/\p{L}|\p{N}/u.test(text[next+1]??'')||/[.!?\n]/u.test(text.slice(i+1,next)))continue;
  }
  if(stack.at(-1)?.close===ch){const q=stack.pop();if(!stack.length)ranges.push({start:q.start,end:i+1,closed:true});}
  else if(pairs[ch])stack.push({start:i,close:pairs[ch]});
 }
 if(stack.length)ranges.push({start:stack[0].start,end:text.length,closed:false});return ranges;
}
function boundary(text,index){
 const line=text.slice(text.lastIndexOf('\n',index-1)+1,index);
 return /^\s*(?:[-*]|\d+[.)])?\s*$/u.test(line)||/[.!?]["'»”’]*\s*$/u.test(text.slice(0,index));
}
export function splitSixV3(analysis,messages=[]){
 if(typeof analysis!=='string')return{version:VERSION,status:'no-usable-analysis',sections:Object.fromEntries(SEMANTIC.map(c=>[c,{status:'technical-unavailable',fragments:[]}]))};
 const quotes=quotedRanges(analysis),events=[],diagnostics=[];
 const blocked=i=>quotes.some(q=>i>=q.start&&i<q.end);
 const shared=new RegExp('(?:'+PREFIX+')?('+WORD+'(?:\\s+(?:și|sau)\\s+'+WORD+')+)\\s*(?:[:,]|(?=\\s+(?:sunt|nu\\s+sunt)\\b))','giu');
 for(const m of analysis.matchAll(shared))if(boundary(analysis,m.index)&&!blocked(m.index)){
  const candidates=[...new Set([...m[1].matchAll(new RegExp(WORD,'giu'))].map(x=>center(x[0])))];
  events.push({center:null,candidates,start:m.index,headingEnd:m.index+m[0].length,headingKind:'shared-heading'});
  diagnostics.push({kind:'shared-heading-not-assigned',start:m.index,centers:candidates});
 }
 const add=(m,w,kind)=>{
  if(!boundary(analysis,m.index)||blocked(m.index)||events.some(e=>m.index>=e.start&&m.index<e.headingEnd))return;
  // "expresie" is also an ordinary linguistic noun. Accept the alias only
  // with explicit section framing/colon, never infer a center from that noun.
  if(/^expresi/iu.test(w)&&['declarative-center-heading','existence-center-heading'].includes(kind))return;
  if(kind==='declarative-center-heading'&&new RegExp('^'+WORD+'\\s+(?:este|nu este)\\s+(?:doar\\s+)?(?:un|o)\\s+(?:nume|denumire|etichetă|termen|titlu)(?!\\p{L})','iu').test(analysis.slice(m.index))){
   diagnostics.push({kind:'metalinguistic-center-mention-not-heading',start:m.index,center:center(w)});return;
  }
  events.push({center:center(w),start:m.index,headingEnd:m.index+m[0].length,headingKind:kind});
 };
 // Explicit framing, aliases and inflections; names inside ordinary sentences
 // or quoted material do not constitute a heading.
 for(const m of analysis.matchAll(new RegExp(PREFIX+'('+WORD+')(?!\\p{L})(?=\\s*[,;:])|(?:\\*\\*)?('+WORD+')(?:\\*\\*)?\\s*:','giu')))add(m,m[1]??m[2],'explicit-center-heading');
 // Declarative headings such as "Reflecția nu poate fi stabilită" and
 // "Claritatea contribuției lui ... este ...". Bounded grammatical suffix,
 // no dependency on model, participant IDs, label or the expected center order.
 for(const m of analysis.matchAll(new RegExp('('+WORD+')(?!\\p{L})(?=\\s+(?:(?:contribuției|mesajului|replicii)\\b(?:\\s+[\\p{L}\\p{N}-]+){0,4}\\s+)?'+PREDICATE+'(?!\\p{L}))','giu')))add(m,m[1],'declarative-center-heading');
 // A center can be explicitly named after the opening evaluation phrase.
 for(const m of analysis.matchAll(new RegExp('Nu există\\s+(?:(?:o|nicio|nici o)\\s+)?('+WORD+')(?!\\p{L})','giu')))add(m,m[1],'existence-center-heading');
 for(const m of analysis.matchAll(new RegExp('Deoarece\\s+(?:intervenția|replica)\\s+A\\s+(?:lipsește|este absentă),\\s*(?:nu\\s+)?(?:putem|se poate)\\s+evalua\\s+('+WORD+')(?!\\p{L})','giu')))add(m,m[1],'evaluation-center-heading');
 events.sort((a,b)=>a.start-b.start);
 // Some answers begin with an explicit intelligibility assessment instead of
 // the noun "Claritate". Use only its unquoted evaluation wording; do not infer
 // clarity from being the first of six expected sections or from its truth.
 const prefixEnd=events[0]?.start??analysis.length,masked=analysis.slice(0,prefixEnd).split('');
 for(const q of quotes)for(let i=q.start;i<Math.min(q.end,masked.length);i++)masked[i]=' ';
 const intro=masked.join(''),names=[...intro.matchAll(new RegExp(WORD,'giu'))].map(m=>center(m[0]));
 if(prefixEnd>0&&/^\s*Autorul\s+(?:replicii|contribuției)\s+B\b/u.test(intro)&&names.every(c=>c==='clarity')&&
  (names.includes('clarity')||/\b(?:vorbește|se exprimă)\s+(?:ne)?clar(?!\p{L})/iu.test(intro))&&
  /\b(?:clar(?:ă)?|neclar(?:ă)?|inteligibil(?:ă)?|incoerent(?:ă)?)(?!\p{L})/iu.test(intro)&&/\b(?:mesaj(?:ul)?|sens|inteligibil(?:ă)?|ambiguități)(?!\p{L})/iu.test(intro)){
  events.unshift({center:'clarity',start:0,headingEnd:0,headingKind:'explicit-intelligibility-introduction'});
 }
 const chunks=events.map((e,i)=>({...e,end:events[i+1]?.start??analysis.length,text:analysis.slice(e.start,events[i+1]?.start??analysis.length)}));
 for(const q of quotes.filter(q=>!q.closed))diagnostics.push({kind:'unterminated-quote-no-inferred-boundaries',start:q.start,end:q.end});
 const sections=Object.fromEntries(SEMANTIC.map(c=>{
  const fragments=chunks.filter(x=>x.center===c),shared=events.some(e=>e.candidates?.includes(c)),unclosed=fragments.some(f=>quotes.some(q=>!q.closed&&q.start<f.end&&q.end>f.start));
  const status=shared?'ambiguous-shared-heading':fragments.length>1?'ambiguous-duplicate-sections':unclosed?'ambiguous-quote-boundary':fragments.length===1?'available':'center-not-delimited';
  if(fragments.length>1)diagnostics.push({kind:'duplicate-center-not-selected',center:c,starts:fragments.map(f=>f.start)});return[c,{status,fragments}];
 }));
 const preamble=analysis.slice(0,events[0]?.start??analysis.length);if(preamble.trim())diagnostics.push({kind:'unassigned-preamble',start:0,end:preamble.length});
 return{version:VERSION,status:SEMANTIC.every(c=>sections[c].status==='available')&&!preamble.trim()?'all-six-delimited':'attribution-incomplete-or-ambiguous',sections,chunks,unassignedPreamble:preamble,diagnostics,offsetUnit:'UTF-16-code-units',citationAudit:auditLiteralCitations(analysis,messages),semanticCorrectness:'not-inferred'};
}
