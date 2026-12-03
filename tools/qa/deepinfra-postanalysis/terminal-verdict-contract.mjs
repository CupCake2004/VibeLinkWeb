// Text serialization only. Never infer semantic labels from prose or consult QA references.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {percentage} from './participant-indicator-qa.mjs';
import {betaUniform,wilson95} from './participant-indicator-uncertainty-qa.mjs';
export const VERSION='center-terminal-verdicts-1';
export const CENTERS=['clarity','continuity','listening','expression','repair','reflection'];
export const BEGIN='BEGIN_CENTER_VERDICTS_V1',END='END_CENTER_VERDICTS_V1';
export const INSTRUCTION=`

Serializare terminală CENTER_VERDICTS_V1 — singura excepție la cerința „fără coduri de verdict”:
Păstrează explicațiile obișnuite în română, pentru toate cele șase centre, fără coduri în proză. După proză, în același string analysis, încheie cu un singur bloc de verdicte. Pe o linie separată scrie BEGIN_CENTER_VERDICTS_V1, apoi exact șase linii cheie=valoare, câte una pentru clarity, continuity, listening, expression, repair și reflection, apoi pe o linie separată END_CENTER_VERDICTS_V1. Nu scrie text după bloc. Nu folosi delimitări Markdown sau alte chei. Sunt permise doar spații/taburi în jurul egalului și newline LF ori CRLF; nu pune linii goale în bloc.
Valorile permise sunt support, counter, abstain, inconclusive; pentru expression sunt permise numai support, abstain, inconclusive, niciodată counter. Cheile și valorile sunt exact cele de mai sus, cu litere mici. Blocul apare o singură dată, fără chei duplicate.
Aplică rubricile deja definite, fără schimbare: support înseamnă comportament susținut de contribuția evaluată și contextul eligibil; counter înseamnă comportament contrar rubricii existente; abstain înseamnă că nu există baza necesară pentru atribuirea support/counter. Lipsa unui support nu implică automat counter. inconclusive semnalează că analiza nu ajunge la o concluzie univocă sau formulează concluzii incompatibile; nu este un comportament nou al persoanei.
Verdictul terminal exprimă concluzia explicației pentru propriul centru. Nu atribui support dacă proza neagă comportamentul sau îl justifică numai prin criteriul altui centru. Nu adăuga procente, încredere numerică, alte câmpuri sau detalii obligatorii. Această excepție privește numai serializarea blocului terminal, nu rubricile sau regulile prozei.`;

const sha=s=>createHash('sha256').update(s).digest('hex');
export function candidateBody(base){
 assert(base.messages.length===2&&base.messages[0].role==='system'&&base.messages[1].role==='user','unexpected-base-message-layout');
 assert(base.messages[0].content.includes('Judecă cele șase centre independent'));assert(!base.messages[0].content.includes(BEGIN),'terminal-instruction-already-present');
 const x=structuredClone(base);x.messages[0].content+=INSTRUCTION;return x;
}
export function parseTerminal(analysis){
 const invalid=(...errors)=>({version:VERSION,status:'invalid',errors,votes:null,prose:null,block:null,semanticConsistency:'not-inferred'});
 if(typeof analysis!=='string')return invalid('analysis-not-string');
 const occurrences=marker=>[...analysis.matchAll(new RegExp(marker,'gu'))].map(m=>m.index),begins=occurrences(BEGIN),ends=occurrences(END);
 if(begins.length!==1||ends.length!==1)return invalid(begins.length===0||ends.length===0?'missing-marker':'multiple-markers');
 const start=begins[0],stop=ends[0];if(stop<=start)return invalid('reversed-markers');
 const lineStart=analysis.lastIndexOf('\n',start-1)+1;
 if(!/^[ \t]*$/u.test(analysis.slice(lineStart,start)))return invalid('begin-marker-not-on-own-line');
 const afterBegin=start+BEGIN.length,head=analysis.slice(afterBegin).match(/^[ \t]*(\r?\n)/u);if(!head)return invalid('begin-marker-not-complete-line');
 const endLineStart=analysis.lastIndexOf('\n',stop-1)+1;
 if(!/^[ \t]*$/u.test(analysis.slice(endLineStart,stop)))return invalid('end-marker-not-on-own-line');
 if(!/^[ \t\r\n]*$/u.test(analysis.slice(stop+END.length)))return invalid('text-after-terminal-block');
 const prose=analysis.slice(0,lineStart);if(!prose.trim())return invalid('no-prose-before-block');
 const contentStart=afterBegin+head[0].length,contentEnd=endLineStart,raw=analysis.slice(contentStart,contentEnd),lines=raw.split(/\r?\n/u);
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
 return{version:VERSION,status:'valid',errors:[],votes,prose:{text:prose,start:0,end:lineStart},block:{text:analysis.slice(lineStart,stop+END.length),start:lineStart,end:stop+END.length},
  trailingWhitespace:analysis.slice(stop+END.length),analysisSha256:sha(analysis),offsetUnit:'UTF-16-code-units',semanticConsistency:'not-inferred'};
}
export function decodeTerminalReceipt(receipt){
 if(!receipt?.completeReply||!receipt?.usableAnalysis)return{version:VERSION,status:'technical-unavailable',reason:receipt?.transport?.error??(!receipt?.completeReply?'incomplete-or-no-response':'invalid-json-analysis'),votes:null,prose:null};
 return parseTerminal(receipt.analysis);
}
export function adaptVotes(bindings,receipts){
 assert.equal(new Set(bindings.map(b=>b.key)).size,bindings.length,'duplicate-target-binding');assert.equal(new Set(bindings.map(b=>b.request)).size,bindings.length,'duplicate-request-binding');assert.equal(new Set(receipts.map(r=>r.request)).size,receipts.length,'duplicate-receipt');
 const byRequest=new Map(receipts.map(r=>[r.request,r]));assert(receipts.every(r=>bindings.some(b=>b.request===r.request)),'foreign-receipt');
 const rows=[];
 for(const b of bindings){
  assert(['P1','P2'].includes(b.author)&&['ro','en'].includes(b.language));assert.equal(b.key,b.conversationId+':'+b.turnId,'invalid-target-binding');const r=byRequest.get(b.request);
  if(r){assert.equal(r.target,b.key,'wrong-target-receipt');assert.equal(r.participant,b.author,'wrong-participant-receipt');assert.equal(r.conversationId,b.conversationId,'wrong-conversation-receipt');assert.equal(r.requestSha256,b.requestSha256,'wrong-request-bytes');}
  const parsed=r?decodeTerminalReceipt(r):{status:'technical-unavailable',reason:'not-attempted',votes:null};
  for(const center of CENTERS){const v=parsed.status==='valid'?parsed.votes.find(v=>v.center===center):null;
   rows.push({id:b.key+':'+center,conversationId:b.conversationId,participant:b.author,language:b.language,contribution:b.turnId,center,terminalLabel:v?.label??null,
    voteAvailable:v!==null,providerComplete:r?.completeReply??false,jsonUsable:r?.usableAnalysis??false,terminalBlockStatus:parsed.status,
    unavailableReason:v?null:parsed.status==='invalid'?'invalid-terminal-block:'+parsed.errors.join(','):parsed.reason,
    provenance:{request:b.request,requestSha256:b.requestSha256,targetKey:b.key,analysisSha256:typeof r?.analysis==='string'?sha(r.analysis):null,
     terminalLine:v?{start:v.start,end:v.end,valueStart:v.valueStart,valueEnd:v.valueEnd}:null,
     labelOrigin:'Explicit model terminal token; no QA reference, prose classifier or rereading used for this vote.',parserVersion:VERSION},
    scope:'indicator-on-selected-contribution-subset-not-whole-conversation',proseConsistency:'not-verified-by-parser'});
  }
 }
 return rows;
}
export function calculateModelSubset(rows){
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length,'duplicate-statistical-vote');
 assert.equal(new Set(rows.map(r=>[r.conversationId,r.participant,r.center,r.contribution].join('|'))).size,rows.length,'duplicate-contribution-vote');const groups=new Map();
 for(const r of rows){assert(CENTERS.includes(r.center));if(r.voteAvailable)assert(['support','counter','abstain','inconclusive'].includes(r.terminalLabel));else assert.equal(r.terminalLabel,null);
  if(r.center==='expression')assert(r.terminalLabel!=='counter');const k=r.conversationId+'|'+r.participant+'|'+r.center;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
 return[...groups.values()].map(rs=>{
  const first=rs[0];assert(rs.every(r=>r.language===first.language));const valid=rs.filter(r=>r.voteAvailable),n=label=>valid.filter(r=>r.terminalLabel===label).length;
  const realCounts={support:n('support'),counter:n('counter'),abstain:n('abstain'),inconclusive:n('inconclusive')};
  const common={conversationId:first.conversationId,participant:first.participant,language:first.language,center:first.center,plannedSubsetContributions:rs.length,validVotes:valid.length,
   unavailable:rs.length-valid.length,counts:realCounts,provenance:rs.map(r=>r.provenance),scope:'selected-contribution-subset-only',productScore:false,referencesUsed:false,semanticValidity:'not-established-by-format'};
  if(first.center==='expression')return{...common,identifiedOwnContributions:valid.length?realCounts.support:null,percentage:null,reason:'binary-expression-counts-only'};
  const raw=percentage(realCounts.support,realCounts.counter);if(!valid.length)raw.undefinedReason='no-eligible-measured-cells';
  return{...common,raw,betaUniform:betaUniform(realCounts.support,realCounts.counter,{measured:valid.length}),wilson95:wilson95(realCounts.support,realCounts.counter,{measured:valid.length})};
 });
}
