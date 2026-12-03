// QA-only deterministic organization. No prompt change, string repair or semantic decision.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {BEGIN,END,CENTERS} from './terminal-verdict-contract.mjs';
import {validateAnalysis} from './probe-minimal-analysis.mjs';
export const VERSION='center-terminal-verdict-parser-2';
const sha=s=>createHash('sha256').update(s).digest('hex');

// Same quote-pair/apostrophe/escape convention as the private quotedRanges helper
// in frozen full-eight-parser-v2.mjs. Kept here so that historical module is NOT edited.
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
function delimiterAmbiguity(text,start,stop){
 const ranges=quotedRanges(text),q=ranges.find(q=>[start,stop].some(i=>i>=q.start&&i<q.end));
 if(q)return{kind:q.closed?'quoted-delimiter':'unclosed-quote-at-delimiter',range:q};
 // Reject visible Markdown quote/fence/code contexts, not phrases or alleged semantics.
 const lineStart=text.lastIndexOf('\n',start-1)+1;
 if(/^[ \t]*>/u.test(text.slice(lineStart,start)))return{kind:'markdown-quoted-delimiter'};
 let fence=null,inline=null;
 const prefix=text.slice(0,start),lines=prefix.split('\n');let offset=0;
 for(const line of lines){
  const f=line.match(/^[ ]{0,3}(`{3,}|~{3,})(.*)$/u);
  if(f&&!ranges.some(q=>offset+line.indexOf(f[1])>=q.start&&offset+line.indexOf(f[1])<q.end)){
   if(!fence){fence={char:f[1][0],length:f[1].length,start:offset};inline=null;}
   else if(f[1][0]===fence.char&&f[1].length>=fence.length&&/^[ \t\r]*$/u.test(f[2]))fence=null;
  }else if(!fence){
   for(let i=0;i<line.length;i++){
    if(line[i]==='\\'){i++;continue;}if(line[i]!=='`'||ranges.some(q=>offset+i>=q.start&&offset+i<q.end))continue;
    let end=i+1;while(line[end]==='`')end++;const n=end-i;
    if(inline===n)inline=null;else if(inline===null)inline=n;i=end-1;
   }
  }
  offset+=line.length+1;
 }
 return fence?{kind:'fenced-code-delimiter',start:fence.start}:inline!==null?{kind:'inline-code-delimiter'}:null;
}
export function parseTerminalV2(analysis){
 const invalid=(...errors)=>({version:VERSION,status:'invalid',errors,votes:null,prose:null,block:null,semanticConsistency:'not-inferred'});
 if(typeof analysis!=='string')return invalid('analysis-not-string');
 const occurrences=marker=>[...analysis.matchAll(new RegExp(marker,'gu'))].map(m=>m.index),begins=occurrences(BEGIN),ends=occurrences(END);
 if(begins.length!==1||ends.length!==1)return invalid(begins.length===0||ends.length===0?'missing-marker':'multiple-markers');
 const start=begins[0],stop=ends[0];if(stop<=start)return invalid('reversed-markers');
 const lineStart=analysis.lastIndexOf('\n',start-1)+1,ownLine=/^[ \t]*$/u.test(analysis.slice(lineStart,start));
 // Sole acceptance relaxation: horizontal separator before BEGIN may follow prose.
 if(!ownLine&&!/[ \t]/u.test(analysis[start-1]??''))return invalid('begin-marker-not-distinct');
 const afterBegin=start+BEGIN.length,head=analysis.slice(afterBegin).match(/^[ \t]*(\r?\n)/u);if(!head)return invalid('begin-marker-not-complete-line');
 const endLineStart=analysis.lastIndexOf('\n',stop-1)+1;
 if(!/^[ \t]*$/u.test(analysis.slice(endLineStart,stop)))return invalid('end-marker-not-on-own-line');
 if(!/^[ \t\r\n]*$/u.test(analysis.slice(stop+END.length)))return invalid('text-after-terminal-block');
 const ambiguity=delimiterAmbiguity(analysis,start,stop);if(ambiguity)return{...invalid('ambiguous-delimiter:'+ambiguity.kind),ambiguity};
 const blockStart=ownLine?lineStart:start,prose=analysis.slice(0,blockStart);if(!prose.trim())return invalid('no-prose-before-block');
 const contentStart=afterBegin+head[0].length,raw=analysis.slice(contentStart,endLineStart),lines=raw.split(/\r?\n/u);
 if(lines.at(-1)==='')lines.pop();if(lines.length!==6)return invalid('expected-six-verdict-lines');
 const votes=[],seen=new Set();let offset=contentStart;
 for(const line of lines){
  const m=line.match(/^[ \t]*([a-z]+)[ \t]*=[ \t]*([a-z]+)[ \t]*$/u);if(!m)return invalid('invalid-verdict-line');
  const [,center,label]=m;if(!CENTERS.includes(center))return invalid('unknown-center');if(seen.has(center))return invalid('duplicate-center');seen.add(center);
  if(!['support','counter','abstain','inconclusive'].includes(label)||center==='expression'&&label==='counter')return invalid('class-not-permitted');
  const valueStart=offset+line.lastIndexOf(label);votes.push({center,label,rawLine:line,start:offset,end:offset+line.length,valueStart,valueEnd:valueStart+label.length});
  offset+=line.length+(analysis.slice(offset+line.length,offset+line.length+2)==='\r\n'?2:1);
 }
 if(CENTERS.some(c=>!seen.has(c)))return invalid('missing-center');
 return{version:VERSION,status:'valid',errors:[],acceptanceReason:ownLine?'original-own-line-form':'horizontal-separator-before-BEGIN',votes,
  prose:{text:prose,start:0,end:blockStart},block:{text:analysis.slice(blockStart,stop+END.length),start:blockStart,end:stop+END.length,beginStart:start,endMarkerStart:stop},
  trailingWhitespace:analysis.slice(stop+END.length),analysisSha256:sha(analysis),offsetUnit:'UTF-16-code-units',semanticConsistency:'not-inferred',
  sourceModified:false,limitation:'Recognizes declared textual delimiters and conventional quote/code contexts, not intent. An unmarked example identical to a terminal block cannot be semantically distinguished; prose/label correctness requires separate review.'};
}
export function decodeTerminalReceiptV2(r){
 const unavailable=reason=>({version:VERSION,status:'technical-unavailable',reason,votes:null,prose:null});
 if(!r?.completeReply||!r?.usableAnalysis)return unavailable(r?.transport?.error??(!r?.completeReply?'incomplete-or-no-response':'invalid-json-analysis'));
 if(r.finishReason!==undefined&&r.finishReason!=='stop')return unavailable('generation-not-stopped-normally');
 if(typeof r.reply!=='string')return unavailable('raw-json-reply-required');
 const v=validateAnalysis(r.reply);if(v.status!=='valid')return unavailable('invalid-minimal-json-analysis');
 if(v.analysis!==r.analysis)return unavailable('saved-analysis-does-not-match-json');
 return parseTerminalV2(r.analysis);
}
export function adaptVotesV2(bindings,receipts){
 assert.equal(new Set(bindings.map(b=>b.key)).size,bindings.length,'duplicate-target-binding');assert.equal(new Set(bindings.map(b=>b.request)).size,bindings.length,'duplicate-request-binding');assert.equal(new Set(receipts.map(r=>r.request)).size,receipts.length,'duplicate-receipt');
 const byRequest=new Map(receipts.map(r=>[r.request,r]));assert(receipts.every(r=>bindings.some(b=>b.request===r.request)),'foreign-receipt');const rows=[];
 for(const b of bindings){assert(['P1','P2'].includes(b.author)&&['ro','en'].includes(b.language));assert.equal(b.key,b.conversationId+':'+b.turnId,'invalid-target-binding');const r=byRequest.get(b.request);
  if(r){assert.equal(r.target,b.key,'wrong-target-receipt');assert.equal(r.participant,b.author,'wrong-participant-receipt');assert.equal(r.conversationId,b.conversationId,'wrong-conversation-receipt');assert.equal(r.requestSha256,b.requestSha256,'wrong-request-bytes');}
  const p=r?decodeTerminalReceiptV2(r):{status:'technical-unavailable',reason:'not-attempted',votes:null};
  for(const center of CENTERS){const v=p.status==='valid'?p.votes.find(v=>v.center===center):null;
   rows.push({id:b.key+':'+center,conversationId:b.conversationId,participant:b.author,language:b.language,contribution:b.turnId,center,terminalLabel:v?.label??null,
    voteAvailable:v!==null,providerComplete:r?.completeReply??false,jsonUsable:r?.usableAnalysis??false,terminalBlockStatus:p.status,
    unavailableReason:v?null:p.status==='invalid'?'invalid-terminal-block:'+p.errors.join(','):p.reason,
    provenance:{request:b.request,requestSha256:b.requestSha256,manifestSha256:r?.manifestSha256??null,targetKey:b.key,
     BMessageIds:b.BIds??null,AMessageIds:b.AIds??null,eligibleMessageIds:b.eligibleIds??null,sourceReceiptFile:b.sourceReceiptFile??null,
     rawEnvelopeSha256:typeof r?.rawEnvelope==='string'?sha(r.rawEnvelope):null,replySha256:typeof r?.reply==='string'?sha(r.reply):null,analysisSha256:typeof r?.analysis==='string'?sha(r.analysis):null,
     terminalBlock:p.status==='valid'?{start:p.block.start,end:p.block.end,beginStart:p.block.beginStart,endMarkerStart:p.block.endMarkerStart}:null,
     terminalLine:v?{start:v.start,end:v.end,valueStart:v.valueStart,valueEnd:v.valueEnd}:null,
     parserVersion:VERSION,acceptanceReason:p.acceptanceReason??null,labelOrigin:'Explicit original model token parsed by QA v2; no reference, rereading, repair or prose keyword inference.'},
    scope:'indicator-on-selected-contribution-subset-not-whole-conversation',proseConsistency:'not-verified-by-parser'});
  }
 }
 return rows;
}
