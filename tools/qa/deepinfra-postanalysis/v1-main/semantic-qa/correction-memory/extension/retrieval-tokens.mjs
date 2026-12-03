import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ROOT,digest} from '../../plan.mjs';

export const TOKENIZER='frontend/models/qwen3-embedding-0.6b-c25a394d/tokenizer.json';
const raw=await readFile(join(ROOT,TOKENIZER)), config=JSON.parse(raw);
export const tokenAccounting={kind:'local-Qwen3-Embedding-BPE-proxy-system-text-delta',file:TOKENIZER,sha256:digest(raw),
 excludes:'DeepInfra chat/framing, schema serialization and server-specific tokenizer; not billed token usage'};
assert.equal(config.model.type,'BPE');assert.equal(config.normalizer.type,'NFC');
const [split,byte]=config.pre_tokenizer.pretokenizers;
assert.equal(split.type,'Split');assert.equal(split.behavior,'Isolated');
assert.equal(split.invert,false);assert.equal(byte.type,'ByteLevel');assert.equal(byte.use_regex,false);assert.equal(byte.add_prefix_space,false);
const regex=split.pattern.Regex;
const contractions="(?i:'s|'t|'re|'ve|'m|'ll|'d)";
assert(regex.startsWith(contractions));
const pattern=new RegExp("(?:'[sS]|'[tT]|'[rR][eE]|'[vV][eE]|'[mM]|'[lL][lL]|'[dD])"+regex.slice(contractions.length),'gu');
const mapped=new Set([...Array.from({length:94},(_,i)=>33+i),...Array.from({length:12},(_,i)=>161+i),...Array.from({length:82},(_,i)=>174+i)]);
let other=256;
const bytes=Array.from({length:256},(_,i)=>String.fromCharCode(mapped.has(i)?i:other++));
const ranks=new Map(config.model.merges.map(([a,b],i)=>[a+'\0'+b,i]));
const memo=new Map();
export function proxyTokens(text){
 let count=0;
 for(const {0:piece} of text.normalize('NFC').matchAll(pattern)){
  if(memo.has(piece)){count+=memo.get(piece);continue;}
  let chars=Array.from(Buffer.from(piece),x=>bytes[x]);
  while(chars.length>1){
   let rank=Infinity,key=null;
   for(let i=0;i<chars.length-1;i++){
    const k=chars[i]+'\0'+chars[i+1],r=ranks.get(k)??Infinity;
    if(r<rank){rank=r;key=k;}
   }
   if(key===null)break;
   const next=[];
   for(let i=0;i<chars.length;i++){
    if(i+1<chars.length&&chars[i]+'\0'+chars[i+1]===key){next.push(chars[i]+chars[i+1]);i++;}
    else next.push(chars[i]);
   }
   chars=next;
  }
  memo.set(piece,chars.length);count+=chars.length;
 }
 return count;
}
