// Organization only. Keep the frozen v1 implementation and all semantic judgments.
import {SEMANTIC,presentAll,presentationMarkdown} from './full-eight-presentation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
export const VERSION='full-eight-section-parser-2';
const WORD='(?:claritate(?:a)?|clarității|continuitate(?:a)?|continuității|ascultare(?:a)?|ascultării|exprimare(?:a)?|exprimării|clarificare(?:a)?|clarificării|reflecție|reflecția|reflecției)';
const PREFIX='(?:(?:În sfârșit|În final),\\s*)?(?:La (?:centrul|centru) de|La nivelul|La|În ceea ce privește|Referitor la|Pentru|Din punct de vedere al|În centrul|În)\\s+';
const center=w=>/^clarific/iu.test(w)?'repair':/^clarit|^clarită/iu.test(w)?'clarity':/^continuit/iu.test(w)?'continuity':/^ascult/iu.test(w)?'listening':/^exprim/iu.test(w)?'expression':'reflection';
const fail=()=>{throw Error('incompatible-presentation-bindings');};

function quotedRanges(text){
 const pairs={'"':'"',"'":"'",'„':'”','“':'”','«':'»','‘':'’'},stack=[],ranges=[];
 for(let i=0;i<text.length;i++){
  const ch=text[i];if(ch==='\\'){i++;continue;}
  if(ch==="'"&&/\p{L}|\p{N}/u.test(text[i-1]??'')&&/\p{L}|\p{N}/u.test(text[i+1]??'')){
   if(stack.length)continue;
   let next=text.indexOf("'",i+1);
   while(next>=0&&/\p{L}|\p{N}/u.test(text[next-1]??'')&&/\p{L}|\p{N}/u.test(text[next+1]??''))next=text.indexOf("'",next+1);
   // Keep word apostrophes; also recognize an attached, closed quote such as
   // spune'ideea proprie'. Never infer a closing delimiter across sentences.
   if(next<0||/\p{L}|\p{N}/u.test(text[next+1]??'')||/[.!?\n]/u.test(text.slice(i+1,next)))continue;
  }
  if(stack.at(-1)?.close===ch){const q=stack.pop();if(!stack.length)ranges.push({start:q.start,end:i+1,closed:true});}
  else if(pairs[ch])stack.push({start:i,close:pairs[ch]});
 }
 if(stack.length)ranges.push({start:stack[0].start,end:text.length,closed:false});
 return ranges;
}
function boundary(text,index){
 const line=text.slice(text.lastIndexOf('\n',index-1)+1,index);
 if(/^\s*(?:[-*]|\d+[.)])?\s*$/u.test(line))return true;
 return /[.!?]["'»”’]*\s*$/u.test(text.slice(0,index));
}
export function splitSixV2(analysis,messages=[]){
 if(typeof analysis!=='string')return{version:VERSION,status:'no-usable-analysis',sections:Object.fromEntries(SEMANTIC.map(c=>[c,{status:'technical-unavailable',fragments:[]}]))};
 const quotes=quotedRanges(analysis),events=[],diagnostics=[];
 const blocked=i=>quotes.some(q=>i>=q.start&&i<q.end);
 const shared=new RegExp('(?:'+PREFIX+')?('+WORD+'(?:\\s+(?:și|sau)\\s+'+WORD+')+)\\s*[:,]','giu');
 for(const m of analysis.matchAll(shared))if(boundary(analysis,m.index)&&!blocked(m.index)){
  const candidates=[...new Set([...m[1].matchAll(new RegExp(WORD,'giu'))].map(x=>center(x[0])))];
  events.push({center:null,candidates,start:m.index,headingEnd:m.index+m[0].length});
  diagnostics.push({kind:'shared-heading-not-assigned',start:m.index,centers:candidates});
 }
 const re=new RegExp(PREFIX+'('+WORD+')(?!\\p{L})(?=\\s*[,;:])|(?:\\*\\*)?('+WORD+')(?:\\*\\*)?\\s*:|('+WORD+')(?=\\s+(?:este|nu este|asupra)\\b)','giu');
 for(const m of analysis.matchAll(re)){
  if(!boundary(analysis,m.index)||blocked(m.index)||events.some(e=>m.index>=e.start&&m.index<e.headingEnd))continue;
  events.push({center:center(m[1]??m[2]??m[3]),start:m.index,headingEnd:m.index+m[0].length});
 }
 events.sort((a,b)=>a.start-b.start);
 const chunks=events.map((e,i)=>({...e,end:events[i+1]?.start??analysis.length,text:analysis.slice(e.start,events[i+1]?.start??analysis.length)}));
 for(const q of quotes.filter(q=>!q.closed))diagnostics.push({kind:'unterminated-quote-no-inferred-boundaries',start:q.start,end:q.end});
 const sections=Object.fromEntries(SEMANTIC.map(c=>{
  const fragments=chunks.filter(x=>x.center===c),shared=events.some(e=>e.candidates?.includes(c));
  const unclosed=fragments.some(f=>quotes.some(q=>!q.closed&&q.start<f.end&&q.end>f.start));
  const status=shared?'ambiguous-shared-heading':fragments.length>1?'ambiguous-duplicate-sections':unclosed?'ambiguous-quote-boundary':fragments.length===1?'available':'center-not-delimited';
  if(fragments.length>1)diagnostics.push({kind:'duplicate-center-not-selected',center:c,starts:fragments.map(f=>f.start)});
  return[c,{status,fragments}];
 }));
 const preamble=analysis.slice(0,events[0]?.start??analysis.length);
 if(preamble.trim())diagnostics.push({kind:'unassigned-preamble',start:0,end:preamble.length});
 return{version:VERSION,status:SEMANTIC.every(c=>sections[c].status==='available')&&!preamble.trim()?'all-six-delimited':'attribution-incomplete-or-ambiguous',
  sections,chunks,unassignedPreamble:preamble,diagnostics,offsetUnit:'UTF-16-code-units',citationAudit:auditLiteralCitations(analysis,messages),semanticCorrectness:'not-inferred'};
}

export function presentAllV2(conversations,targets,requests,results,structural,{finished=false,sourceDirectory=null}={}){
 if(new Set(requests.map(q=>q.target)).size!==requests.length||requests.length!==targets.length)fail();
 if(new Set(conversations.map(c=>c.id)).size!==conversations.length)fail();
 const planned=conversations.flatMap(c=>c.targets.map(t=>c.id+':'+t.id));
 if(planned.length!==targets.length||planned.some(k=>!targets.some(t=>t.key===k)))fail();
 for(const t of targets){
  const q=requests.find(q=>q.target===t.key),conv=conversations.find(c=>c.id===t.conversationId);
  if(!q||!conv||!['P1','P2'].includes(t.author)||q.author!==t.author||q.conversationId!==t.conversationId||q.turnId!==t.id||q.ordinal!==t.ordinal||q.inputLanguage!==t.language)fail();
  if(JSON.stringify(t.prefix)!==JSON.stringify(conv.messages.slice(0,t.ordinal+1)))fail();
  if(t.prefix.at(-1)?.author!==t.author||JSON.stringify(q.B)!==JSON.stringify([t.prefix.at(-1)?.id]))fail();
  if(JSON.stringify(q.A)!==JSON.stringify(t.ordinal?[t.prefix.at(-2)?.id]:[])||JSON.stringify(q.A)!==JSON.stringify(t.A)||JSON.stringify(q.B)!==JSON.stringify(t.B))fail();
  if(JSON.stringify(q.visibleMessages)!==JSON.stringify(t.prefix.map(m=>m.id))||JSON.stringify(q.visibleMessages)!==JSON.stringify(t.eligible_ids))fail();
  if(structural.filter(s=>s.conversationId===t.conversationId&&s.participant===t.author).length!==1)fail();
 }
 const view=presentAll(conversations,targets,requests,results,structural,{finished});
 for(const p of view.participants)for(const a of p.analyses){
  const t=targets.find(t=>t.key===a.target),q=requests.find(q=>q.target===t.key);
  if(a.parsed)a.parsed=splitSixV2(a.analysis,t.prefix);
  const source={request:q.id,requestSha256:q.body.sha256,analysisRef:t.key,conversationId:p.conversationId,participant:p.participant,A:t.A,B:t.B,eligibleMessageIds:t.eligible_ids,
   sourceDirectory,analysisFile:'analysis-'+q.id+'.txt',replyFile:'reply-'+q.id+'.txt'};
  a.source=source;
  for(const c of SEMANTIC){const r=p.centers[c].records.find(r=>r.target===t.key);r.source=source;
   if(a.parsed){r.status=a.parsed.sections[c].status;r.fragments=a.parsed.sections[c].fragments.map(f=>({...f,source,
    citations:a.parsed.citationAudit.occurrences.filter(x=>x.analysisStartUTF16>=f.start&&x.analysisStartUTF16<f.end)}));}
  }
 }
 const records=view.participants.flatMap(p=>SEMANTIC.flatMap(c=>p.centers[c].records));
 view.version='full-eight-deterministic-presentation-2';view.parserVersion=VERSION;
 view.coverage.delimitedSemanticSections=records.filter(r=>r.status==='available').length;
 view.coverage.unattributedOrUnavailable=records.filter(r=>r.status!=='available').length;
 return view;
}
export function presentationMarkdownV2(view){
 const lines=[presentationMarkdown(view),'','## Legături cu răspunsurile și dovezile originale','',
  'Offseturile secțiunilor sunt UTF-16 în analysis. Citatele sunt păstrate literal, inclusiv cele neexacte; potrivirea nu validează relevanța sau verdictul. Nu se inventează locatori pentru citatele fără potrivire.',''];
 for(const p of view.participants)for(const c of SEMANTIC)for(const r of p.centers[c].records){
  const file=r.source.sourceDirectory?r.source.sourceDirectory.replace(/[\\/]$/u,'')+'/'+r.source.analysisFile:r.source.analysisFile;
  lines.push('- '+r.target+' / '+p.participant+' / '+c+' — request-'+r.request+'.json; ['+r.source.analysisFile+'](<'+file+'>); A='+r.source.A.join(',')+'; B='+r.source.B.join(',')+'.');
  for(const f of r.fragments)lines.push('  - Secțiune ['+f.start+','+f.end+'); citate: '+JSON.stringify(f.citations.map(q=>({quote:q.quote,exact:q.exact,messages:q.sourceMessages,start:q.analysisStartUTF16,end:q.analysisEndUTF16})))+'.');
 }
 return lines.join('\n');
}
