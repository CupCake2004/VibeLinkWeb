// QA-only, bounded proof of a selection. Not a general evaluator of Listening.
const roCounts = {un:1,o:1,unu:1,două:2,doi:2,trei:3,patru:4,cinci:5,șase:6,șapte:7,opt:8,nouă:9,zece:10};
const enCounts = {one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
const positions = {primul:1,prima:1,'al doilea':2,'a doua':2,'al treilea':3,'a treia':3,
  'al patrulea':4,'a patra':4,'al cincilea':5,'a cincea':5,'al șaselea':6,'a șasea':6,
  first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,ultimul:-1,ultima:-1,last:-1};
const normalize = s => s.normalize('NFC').toLowerCase().replace(/[’ʼ]/gu,"'").replace(/\s+/gu,' ').trim();
const sentence = s => normalize(s).replace(/[.!]$/u,'');
const own = (obj, k) => Object.hasOwn(obj, k) ? obj[k] : undefined;
function count(word, lexicon) {
  if (/^(?:[1-9]|10)$/u.test(word)) return Number(word);
  return own(lexicon, word) ?? null;
}
const plainName = /^[\p{L}\p{N}][\p{L}\p{N} -]{0,39}$/u;
const option = s => s.replace(/^(?:«([^»]+)»|„([^”]+)”|“([^”]+)”|"([^"]+)")$/u, (_, ...matched) => matched.slice(0,4).find(x=>x!==undefined)).trim();

function namedOffer(s) {
  // Two named options only. Commas, ellipses, negations and conditions fail closed.
  const [ro,en] = [/^(?:(?:poți|putem) )?alege (?:între|dintre) (.+)$/u, /^(?:(?:you|we) can )?choose between (.+)$/u];
  const m=ro.exec(s), n=m?null:en.exec(s);
  if (!m&&!n) return null;
  const options=(m||n)[1].split(m?/ (?:și|sau) /u:/ (?:and|or) /u).map(option);
  const unsafe = /(?:^| )(?:dacă|decât|numai|fără|nu|altfel|exceptând|if|unless|except|not|only|without)(?: |$)/u;
  if (options.length!==2||new Set(options).size!==2||!options.every(x=>plainName.test(x)&&!unsafe.test(x))) return null;
  return {lang:m?'ro':'en',options};
}

function countedOffer(s) {
  // Temporal adjuncts and a narrowly defined noncompletion disclaimer do not change the set.
  let m=/^(?:atunci )?(?:putem|poți) alege ([\p{L}\p{N}]+)(?: (?:pentru|la) (?:o|prima|a doua|următoarea) (?:încercare|rundă|sesiune))?(?:, fără să (?:promitem|garantăm) că (?:le )?terminăm pe toate)?$/u.exec(s);
  if(m)return {lang:'ro',choose:count(m[1],roCounts)};
  m=/^(?:then )?(?:we|you) can choose ([a-z0-9]+)(?: for (?:a first|the first|the next) (?:try|round|session))?$/u.exec(s);
  return m?{lang:'en',choose:count(m[1],enCounts)}:null;
}

function catalogue(text) {
  const s=sentence(text);
  const ro=/^(?:în|pe) (?:lista|programul|cuprinsul|tabelul)(?: [\p{L}\p{N}-]+){0,5} (?:sunt|există) ([\p{L}\p{N}]+) ([\p{L}][\p{L}-]{1,30})$/u.exec(s);
  const en=ro?null:/^there are ([a-z0-9]+) ([a-z][a-z-]{1,30}) in the (?:list|schedule|table|outline)$/u.exec(s);
  if(!ro&&!en)return null;
  const m=ro||en,total=count(m[1],ro?roCounts:enCounts);
  return total>=2?{lang:ro?'ro':'en',total,kind:m[2]}:null;
}

function selection(s, lang) {
  // Match the whole B part. A quoted, negated, or revoked choice is not a witness.
  let first=s, after=null;
  if(lang==='ro'&&s.includes(';')) {
    const pieces=s.split(';'); if(pieces.length!==2)return null; first=pieces[0].trim();
    const m=/^la (.+?) (?:încă )?nu (?:m-am dumirit|m-am lămurit)$/u.exec(pieces[1].trim());
    if(!m||(after=own(positions,m[1]))===undefined)return null;
  }
  const named=lang==='ro'?/^(?:eu )?aleg (.+)$/u.exec(first):/^i (?:choose|pick) (.+)$/u.exec(first);
  const ordinal=lang==='ro'?/^pe (.+?) (?:îl (?:aleg|iau)|l-aș lua)(?: eu)?$/u.exec(first):/^i(?:'ll| will) take the (.+)$/u.exec(first);
  if(ordinal) {
    const index=own(positions,ordinal[1]); return index===undefined?null:{kind:'ordinal',index,after};
  }
  if(!named||after!==null)return null;
  const name=option(named[1]);
  if(!plainName.test(name))return null;
  const index=own(positions, name);
  return index===undefined?{kind:'named',name}:{kind:'ordinal',index,after:null};
}

// Arguments come from an already validated, authoritative A/B binding; not from prose.
export function proveSelection(a,b,history,context) {
  const fail = reason => ({verified:false,reason});
  const offered=namedOffer(sentence(a.text));
  if(offered) {
    if(context)return fail('unexpected-context-for-named-offer');
    const picked=selection(sentence(b.text),offered.lang);
    if(!picked)return fail('b-selection-not-explicit-or-ambiguous');
    const at=picked.kind==='named'?offered.options.indexOf(picked.name)+1:(picked.index===-1?offered.options.length:picked.index);
    const after=picked.after===-1?offered.options.length:picked.after;
    if(at<1||at>offered.options.length||(after!==undefined&&after!==null&&(after===at||after>offered.options.length)))return fail('b-not-uniquely-in-a-set');
    return {verified:true,kind:'named-set-in-a',selected:offered.options[at-1],selectedPosition:at,setSize:offered.options.length};
  }
  const offer=countedOffer(sentence(a.text));
  if(!offer?.choose)return fail('a-does-not-propose-supported-choice');
  const picked=selection(sentence(b.text),offer.lang);
  if(picked?.kind!=='ordinal')return fail('b-ordinal-not-explicit-or-ambiguous');
  const candidates=history.flatMap(m=>{
    const value=catalogue(m.parts.map(p=>p.text).join(''));
    return value?[{id:m.id,value}]:[];
  });
  if(candidates.length!==1||candidates[0].id!==history.at(-1)?.id)return fail('no-unique-adjacent-set-in-history');
  if(!context)return fail('missing-catalogue-witness');
  if(context.id!==candidates[0].id)return fail('context-is-not-the-adjacent-set');
  const {lang,total,kind}=candidates[0].value;
  const index=picked.index===-1?total:picked.index,after=picked.after===-1?total:picked.after;
  if(lang!==offer.lang||offer.choose>total||index>total||(after!==null&&(after===index||after>total)))return fail('b-not-uniquely-in-a-set');
  return {verified:true,kind:'ordinal-in-adjacent-counted-set',selectedPosition:index,setSize:total,itemKind:kind};
}
