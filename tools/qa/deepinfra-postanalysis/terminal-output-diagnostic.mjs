// Offline prefix scanner. Never repairs JSON, closes an object, or extracts behavioral votes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
const ws=c=>c===' '||c==='\t'||c==='\r'||c==='\n';
export function location(s,offset){
 assert(Number.isInteger(offset)&&offset>=0&&offset<=s.length);
 const before=s.slice(0,offset),last=before.lastIndexOf('\n');
 return{utf16Offset:offset,utf8ByteOffset:Buffer.byteLength(before),line:before.split('\n').length,column:offset-last,offsetBase:0,lineColumnBase:1};
}
export function scanJSONPrefix(s,until=s.length){
 assert(typeof s==='string'&&Number.isInteger(until)&&until>=0&&until<=s.length);
 const stack=[],strings=[],issues=[];let root='value',activeString=null,lastToken=null;
 const top=()=>stack.at(-1);
 const path=()=>{const c=top();return!c?[]:c.type==='object'?[...c.path,c.key]:[...c.path,c.index];};
 const wantsValue=()=>!top()?root==='value':top().type==='object'?top().state==='value':['valueOrEnd','value'].includes(top().state);
 const consume=()=>{const c=top();if(!c){if(root!=='value')issues.push('unexpected-root-value');root='done';}
  else{if(!wantsValue())issues.push('unexpected-value');c.state='commaOrEnd';if(c.type==='array')c.index++;}};
 for(let i=0;i<until;){const c=s[i];if(ws(c)){i++;continue;}
  if(c==='"'){
   const ctx=top(),key=ctx?.type==='object'&&['keyOrEnd','key'].includes(ctx.state),p=key?[...ctx.path]:path(),start=i++;
   let closed=false;
   while(i<until){if(s[i]==='\\'){i+=Math.min(2,until-i);continue;}if(s[i]==='"'){i++;closed=true;break;}i++;}
   const token={start,end:i,role:key?'key':'value',path:p,closed,raw:s.slice(start,i)};
   if(!closed){activeString=token;strings.push(token);lastToken={type:'incomplete-string',start};break;}
   try{token.decoded=JSON.parse(token.raw);token.valid=true;}catch(e){token.valid=false;token.error=e.message;issues.push('invalid-string-literal');}
   strings.push(token);lastToken={type:key?'key':'string-value',start,end:i,path:p,valid:token.valid};
   if(key){ctx.key=token.decoded;ctx.state='colon';}else consume();continue;
  }
  if(c==='{'||c==='['){const p=path();consume();stack.push({type:c==='{'?'object':'array',path:p,state:c==='{'?'keyOrEnd':'valueOrEnd',key:null,index:0});lastToken={type:'open',start:i};i++;continue;}
  if(c==='}'||c===']'){
   const x=top(),type=c==='}'?'object':'array';if(!x||x.type!==type){issues.push('mismatched-close');i++;continue;}
   if(!['keyOrEnd','valueOrEnd','commaOrEnd'].includes(x.state))issues.push('unexpected-close');
   stack.pop();lastToken={type:'close',start:i};i++;continue;
  }
  if(c===':'){if(top()?.type!=='object'||top().state!=='colon')issues.push('unexpected-colon');else top().state='value';lastToken={type:'colon',start:i};i++;continue;}
  if(c===','){if(top()?.state!=='commaOrEnd')issues.push('unexpected-comma');else top().state=top().type==='object'?'key':'value';lastToken={type:'comma',start:i};i++;continue;}
  const start=i;while(i<until&&!ws(s[i])&&!['{','}','[',']',':',',','"'].includes(s[i]))i++;
  if(i===start){issues.push('unrecognized-character');i++;continue;}
  const raw=s.slice(start,i);if(!/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)$/u.test(raw))issues.push('invalid-nonstring-token');
  consume();lastToken={type:'primitive',start,end:i};
 }
 const ctx=top();let classification='other-syntactic-state';
 if(activeString)classification=activeString.role==='value'&&JSON.stringify(activeString.path)==='["analysis"]'?'inside-analysis-string':'inside-other-string';
 else if(!issues.length&&ctx?.type==='object'&&ctx.path.length===0&&ctx.state==='commaOrEnd'&&lastToken?.type==='string-value'&&lastToken.valid&&JSON.stringify(lastToken.path)==='["analysis"]')classification='after-analysis-string-before-object-close';
 else if(!issues.length&&root==='done'&&stack.length===0&&lastToken?.type==='close')classification='after-closed-root';
 return{classification,strings,activeString,lastToken,stack:structuredClone(stack),rootState:root,issues,scope:'syntax-only-no-JSON-repair-no-semantic-evaluation'};
}
export function inspectOutput(s){
 assert(typeof s==='string');let start=s.length;while(start>0&&ws(s[start-1]))start--;
 const tail=s.slice(start),types={space:0,LF:0,CR:0,TAB:0};for(const c of tail)types[c===' '?'space':c==='\n'?'LF':c==='\r'?'CR':'TAB']++;
 let parse;try{JSON.parse(s);parse={valid:true,error:null};}catch(e){const m=e.message.match(/position (\d+)/u),end=/Unexpected end of JSON input/u.test(e.message),at=m?Number(m[1]):end?s.length:null;
  parse={valid:false,error:{name:e.name,message:e.message,reportedPosition:m?Number(m[1]):null,...(at===null?{}:{location:location(s,at)}),runtime:process.version}};}
 const syntax=scanJSONPrefix(s,start),analysis=syntax.strings.find(t=>t.role==='value'&&JSON.stringify(t.path)==='["analysis"]');
 return{version:'terminal-output-syntax-diagnostic-1',sha256:sha(s),bytes:Buffer.byteLength(s),utf16Units:s.length,
  terminalWhitespace:{...location(s,start),utf16Length:tail.length,utf8Bytes:Buffer.byteLength(tail),types,tokenCount:null,tokenCountReason:'Not inferred from characters or bytes.'},
  parse,syntaxAtWhitespaceStart:syntax,partialStructure:{startsWithObject:s.trimStart().startsWith('{'),analysisKeyPresent:syntax.strings.some(t=>t.role==='key'&&t.decoded==='analysis'),
   analysisValueStringOpened:Boolean(analysis),analysisValueStringClosed:analysis?.closed??false,analysisValueStart:analysis?.start??null,analysisValueEnd:analysis?.end??null,
   literalCenterNames:['Claritate','Continuitate','Ascultare','Exprimare','Clarificare','Reflecție'].filter(x=>analysis?.decoded?.includes(x)),
   centerNameDetectionScope:'Literal name occurrence only, NOT section recovery, semantic judgment or votes.',
   beginMarkerPresent:s.includes('BEGIN_CENTER_VERDICTS_V1'),endMarkerPresent:s.includes('END_CENTER_VERDICTS_V1')},
  literalBeforeWhitespace:{start:Math.max(0,start-240),end:start,text:s.slice(Math.max(0,start-240),start)},
  escapedBoundaryPreview:JSON.stringify(s.slice(Math.max(0,start-120),Math.min(s.length,start+64))),
  noRepair:true,noRecoveredVotes:true,noSemanticScore:true};
}
