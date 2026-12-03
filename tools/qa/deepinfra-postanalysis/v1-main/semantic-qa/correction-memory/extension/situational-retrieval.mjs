import assert from 'node:assert/strict';
import {COMMON_SYSTEM,MODELS,buildMemoryRequest,selectLessons} from '../memory.mjs';
import {digest} from '../../plan.mjs';
import {proxyTokens,tokenAccounting} from './retrieval-tokens.mjs';

export const RETRIEVAL=Object.freeze({id:'qa-center-situation-1',maxLessons:3,maxPerCenter:1,maxExtraProxyTokens:560,
 maxInputGuard:32768,tokenAccounting});
const banner='\n\nExemple fictive de calibrare; nu cita și nu copia concluzia lor dacă relația din B diferă. A0 în exemple înseamnă abstain cu evaluable-without-own-position, nu counter.\n';
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
const tokenize=s=>normalize(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const ws=s=>' '+tokenize(s)+' ';
const at=(target,ids)=>target.prefix.filter(m=>ids.includes(m.id)).flatMap(m=>m.parts.map(p=>p.text)).join('\n');
const lex=(sentence)=>new Set(tokenize(sentence).split(' ').filter(w=>w.length>=5));
const ack=/^(?:da |yes )?(?:am inteles|am notat|notat|in regula|bine|am luat la cunostinta|multumesc|got it|noted|understood|received|okay|ok|thanks|thank you)(?:[ ,.!;]+(?:multumesc|thanks|thank you))*[.!;, ]*$/u;
const shift=/(?:^|[.!;]\s*)(?:schimb(?:am)? subiectul|trec la alt subiect|apropo de (?:ceva )?fara legatura|fara legatura(?: cu|:)|unrelated(?: question| topic)?\b|on an unrelated note\b|changing (?:the )?subject\b|off.topic\b|new topic\b)/u;
const clarQuestion=/(?:\b(?:te referi la|ce inseamna|ce vrei sa spui|pe care dintre|care dintre|do you mean|what do you mean|what does .{1,60} mean|does .{1,70} mean|which .{1,50} (?:or|of the two))\b)/u;
const refuse=/\b(?:nu (?:iti |va )?(?:spun|precizez|identific|clarific|dezambiguizez)|refuz sa (?:spun|precizez|identific)|i (?:won.t|will not|refuse to) (?:identify|name|tell|say|specify|clarify|disambiguate))\b/u;
const temporal=/\b(?:until|while|before|as long as|cat timp|pana(?: cand)?|inainte)\b/u;
const condition=/\b(?:do not|don.t|keep|leave|must|nu (?:muta|porni|opri|deschide|scoate|atinge|sterge)|tine|lasa|sa ramana)\b/u;
const action=/\b(?:i(?:.ll| will| decided to| did)|i (?:took|opened|moved|kept|left)|aleg sa|am (?:scos|mutat|deschis|pornit|oprit)|(?:deschid|pornesc|mut|scot|opresc|las|tin)\b|chiar daca|even though)\b/u;
const reported=/(?:\b(?:a scris|a spus|a ales|in (?:fisa|anexa|ghid|nota) scrie|wrote|said|text reads|says|according to)\b)/u;
const quoted=/[“”„«»"]/u;
const own=/\b(?:(?:eu )?(?:prefer|aleg|m-am hotarat|vreau)|my preference|i (?:prefer|choose|want|decided)|as for me)\b/u;
const factQuestion=/\b(?:ce|cine|cate|cati|cand|unde|cat|what|which|how many|where|when|who|does|did|can)\b/u;
const prior=/\b(?:initial|credeam|planuisem|ma gandeam|i thought|used to|i planned|at first|i originally|originally meant)\b/u;
const revise=/\b(?:acum|imi schimb|mi-am schimbat|refuz explicit sa|reconsider|eram in eroare|am gresit|now|i was wrong|no longer|i have changed|i changed my mind)\b/u;
const alternative=/\b(?:in loc(?: de|ul)?|o (?:varianta|alternativa) ar fi|alternativa (?:este|e sa)|mai potrivit|instead of|an alternative|another option|would work better)\b/u;
const enFunction=new Set('the a an with by under no was across then where thus in at if of before to and for from whom whose sideways'.split(' '));
const roFunction=new Set('cu de dupa peste in este era care cine cand atunci apoi pe sa si nu lui la intre fara cum'.split(' '));
function functionWordString(b,language){
 const t=tokenize(b).split(' ').filter(Boolean),s=language==='ro'?roFunction:enFunction;
 return t.length>=7&&!b.includes('?')&&t.filter(w=>s.has(w)).length/t.length>=.83;
}
export function situationTypes(plan,target){
 assert(plan.source.mode==='fictional-replay'&&plan.targets.includes(target));
 const a=normalize(at(target,target.A)),b=normalize(at(target,target.B));
 const history=target.prefix.filter(m=>target.eligibleIds.includes(m.id)&&m.author!==target.author&&!target.A.includes(m.id))
  .map(m=>normalize(m.parts.map(p=>p.text).join('\n')));
 const clues=new Set(),hasA=Boolean(a.trim()),isShift=shift.test(b),q=b.includes('?'),isRefuse=refuse.test(b),
  clarA=a.includes('?')&&clarQuestion.test(a),clarB=q&&clarQuestion.test(b),
  hasCondition=action.test(b)&&[a,...history].some(s=>condition.test(s)&&temporal.test(s)&&[...lex(s)].some(w=>lex(b).has(w)));
 if(functionWordString(b,plan.source.language))clues.add('clarity-no-sense');
 if(isShift){clues.add('clarity-clear-shift');if(hasA)clues.add('continuity-shift');}
 if(hasA&&alternative.test(b)&&!isShift)clues.add('continuity-alternative');
 if(hasA&&ack.test(b.trim())){clues.add('listening-ack');clues.add('continuity-ack');}
 if(hasA&&ack.test(a.trim())&&isShift)clues.add('listening-shift-after-ack');
 if(hasCondition){clues.add('listening-condition-action');clues.add('clarity-condition-not-sense');}
 if(hasA&&clarA&&isRefuse){clues.add('repair-refusal');clues.add('clarity-clear-refusal');}
 if(clarB){clues.add('repair-disambiguation');if(hasA&&reported.test(a))clues.add('listening-report-and-question');}
 // Outside quotations only. A personal choice in B is not converted into
 // an absence merely because B also asks a question.
 const unquoted=b.replace(/[“„«"][^”»"\n]+[”»"]/gu,' ');
 if(reported.test(b)&&quoted.test(b))clues.add('expression-attributed');
 if((clarB||q&&factQuestion.test(b))&&!own.test(unquoted))clues.add(clarB?'expression-disambiguating-question':'expression-factual-question');
 if(prior.test(b)&&revise.test(b))clues.add('reflection-explicit-revision');
 return [...clues];
}

const tags=(...pairs)=>Object.fromEntries(pairs.map(s=>{const [kind,score]=s.split(':');return [kind,Number(score)];}));
// Curated index of lesson scope, not a router keyed by fixture IDs or labels.
// More specific examples win only when that situation is actually detected.
export const lessonScope={
 'cm1-ro-clarity':tags('clarity-clear-shift:6','clarity-condition-not-sense:5','clarity-clear-refusal:5'),
 'cm1-en-clarity':tags('clarity-condition-not-sense:5','clarity-clear-shift:5','clarity-clear-refusal:5'),
 'cm1-ro-continuity':tags('continuity-alternative:5','continuity-ack:5'),
 'cm1-en-continuity':tags('continuity-shift:5','continuity-alternative:5'),
 'cm1-ro-listening':tags('listening-ack:7','listening-condition-action:6','listening-shift-after-ack:4'),
 'cm1-en-listening':tags('listening-ack:7','listening-condition-action:6','listening-shift-after-ack:5'),
 'cm1-ro-expression':tags('expression-attributed:8','expression-factual-question:4','expression-disambiguating-question:4'),
 'cm1-en-expression':tags('expression-attributed:8','expression-factual-question:7','expression-disambiguating-question:5'),
 'cm1-ro-repair':tags('repair-disambiguation:7','repair-refusal:6'),
 'cm1-en-repair':tags('repair-refusal:6'),
 'cm1-ro-reflection':tags('reflection-explicit-revision:7'),
 'cm1-en-reflection':tags('reflection-explicit-revision:7'),
 'cm2-ro-listening-context':tags('listening-shift-after-ack:10'),
 'cm3-en-sense-versus-rupture':tags('clarity-no-sense:10','clarity-clear-shift:9'),
 'cm3-en-specific-refusal':tags('repair-refusal:10'),
 'cm3-ro-fact-not-question-owner':tags('listening-report-and-question:10'),
 'cm3-ro-refusal-from-answerer':tags('repair-refusal:10'),
 'cm3-ro-evaluable-question':tags('expression-factual-question:10'),
 'cm3-en-question-is-not-own-choice':tags('expression-disambiguating-question:9'),
 'cm3-en-clear-refusal':tags('clarity-clear-refusal:9'),
};
const modelLesson=({center,rule,example,contrast})=>({center,rule,example,contrast});
const render=entries=>COMMON_SYSTEM+(entries.length?banner+JSON.stringify(entries.map(x=>modelLesson(x.lesson))):'');
const extra=entries=>proxyTokens(render(entries))-proxyTokens(COMMON_SYSTEM);
function pack(entries,{bodyLimit=RETRIEVAL.maxExtraProxyTokens}={}){
 assert(Number.isSafeInteger(bodyLimit)&&bodyLimit>=0&&bodyLimit<=RETRIEVAL.maxExtraProxyTokens);
 const packed=[],skipped=[],used=new Set();
 for(const e of entries){
  const why=used.has(e.lesson.center)?'same-center':packed.length===RETRIEVAL.maxLessons?'top-k':
   extra([...packed,e])>bodyLimit?'memory-context-limit':null;
  if(why){skipped.push({id:e.lesson.id,reason:why,score:e.score});continue;}
  const marginal=extra([...packed,e])-extra(packed);
  packed.push({...e,marginalProxyTokens:marginal});used.add(e.lesson.center);
 }
 return {packed,skipped,extraProxyTokens:extra(packed)};
}
export function inspectLexical(plan,target,library){
 const a=ws(at(target,target.A)),b=ws(at(target,target.B)),
  h=ws(at(target,target.eligibleIds.filter(id=>!target.A.includes(id)&&!target.B.includes(id))));
 const ranked=library.lessons.filter(x=>x.language===plan.source.language).map(lesson=>{
  const matches=lesson.tags.map(tag=>({tag,weight:(b.includes(ws(tag))?4:0)+(a.includes(ws(tag))?2:0)+(h.includes(ws(tag))?1:0)})).filter(x=>x.weight);
  return {lesson,matches,score:matches.reduce((s,x)=>s+x.weight,0)};
 }).sort((a,b)=>b.score-a.score||(a.lesson.id<b.lesson.id?-1:1));
 const positive=ranked.filter(x=>x.score>0);
 const original=selectLessons(plan,target,{library}).map(x=>x.lesson.id);
 const lost=positive.map(x=>({...x,reason:original.includes(x.lesson.id)?'selected':
  positive.find(a=>a.lesson.center===x.lesson.center)!==x?'same-center':'top-k'}));
 return {original,eligible:positive,trace:[...lost,...ranked.filter(x=>!x.score).map(x=>({...x,reason:'no-exact-tag-match'}))].map(x=>
  ({id:x.lesson.id,center:x.lesson.center,score:x.score,reason:x.reason,matches:x.matches}))};
}

export function retrieve(plan,target,library,{method='situation',bodyLimit=RETRIEVAL.maxExtraProxyTokens}={}){
 assert(['situation','lexical'].includes(method));
 // Existing gate validates both frozen libraries and target binding.
 selectLessons(plan,target,{library,limit:0});
 const clues=situationTypes(plan,target);
 const rank=method==='lexical'?inspectLexical(plan,target,library).eligible:library.lessons
  .filter(l=>l.language===plan.source.language).map(lesson=>{
   const scopes=lessonScope[lesson.id];assert(scopes,'lesson-without-curated-scope:'+lesson.id);
   const matches=clues.filter(c=>Object.hasOwn(scopes,c));return {lesson,matches,score:Math.max(0,...matches.map(c=>scopes[c]))};
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||(a.lesson.id<b.lesson.id?-1:1));
 return {...pack(rank,{bodyLimit}),clues};
}
export function requestWithRetrieval(plan,target,library){
 const original=buildMemoryRequest(plan,target,{model:'qwen',arm:'control',library}).body;
 const choice=retrieve(plan,target,library);
 const body={...original,model:MODELS.qwen,messages:[{role:'system',content:render(choice.packed)},original.messages[1]]};
 const bytes=Buffer.from(JSON.stringify(body));
 assert(bytes.length+4096<=RETRIEVAL.maxInputGuard);
 return {body,sha256:digest(bytes),selected:choice.packed.map(({lesson,matches,score,marginalProxyTokens})=>
  ({id:lesson.id,center:lesson.center,matches,score,marginalProxyTokens})),
  skipped:choice.skipped,clues:choice.clues,extraProxyTokens:choice.extraProxyTokens};
}
