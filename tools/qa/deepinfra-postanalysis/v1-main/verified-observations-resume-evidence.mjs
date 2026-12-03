import {sanitizeObservationQaTrace} from '../../../../frontend/analysis/indicators/verified-observations-trace.mjs';

export function resumeTracePassed(candidate){
 const {B}=sanitizeObservationQaTrace(candidate);
 const sequence=[
  ['route','observation-resume'],['claim','acquired'],['terminal','confirmed'],['input','verified'],
  ['request','invoked'],['network','fetch-invoked'],['network','http-200'],['response','accepted-observations'],
  ['storage','stored-observations'],['storage','erased'],['card-read','factual-record'],['card','observed'],['render','observed'],
 ];
 let cursor=0;
 for(const {stage,code} of B){
  if(stage==='route'&&code==='generic'&&cursor<10)return false;
  if(sequence[cursor]?.[0]===stage&&sequence[cursor][1]===code)cursor++;
 }
 return cursor===sequence.length;
}

export function firstObservationFailure(rows){
 const http=rows.find(r=>r.stage==='network'&&/^http-[345]/.test(r.code))?.code??null;
 const failure=rows.find(({stage,code})=>
  stage==='route'&&code==='generic'||
  stage==='drain'&&code==='failed'||
  stage==='claim'&&(code==='failed'||code==='already-claimed'&&!rows.some(r=>r.stage==='claim'&&r.code==='acquired'))||
  stage==='terminal'&&!['confirmed','read-started'].includes(code)||
  stage==='input'&&code!=='verified'||
  stage==='network'&&(code==='fetch-rejected'||/^http-[345]/.test(code))||
  stage==='request'&&!['invoked','sdk-ok'].includes(code)||
  stage==='response'&&!['accepted-observations','accepted-empty'].includes(code)||
  stage==='storage'&&!['stored-observations','stored-empty','erased'].includes(code));
 if(failure)return {...failure,http};
 const expected=['route','claim','terminal','input','request','network','response','storage','card-read','card','render'];
 const missing=expected.find(stage=>!rows.some(r=>r.stage===stage&&(stage!=='network'||/^http-/.test(r.code))));
 if(missing)return {stage:missing,code:'not-observed',http};
 const card=rows.find(({stage,code})=>stage==='card-read'&&code!=='factual-record'||
  stage==='card'&&!['observed','none'].includes(code)||stage==='render'&&code==='mismatch');
 return card?{...card,http}:{stage:'card',code:'unavailable-without-proven-cause',http};
}
