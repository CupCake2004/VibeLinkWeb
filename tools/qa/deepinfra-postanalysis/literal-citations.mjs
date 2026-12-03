// Offline observation only. Never rewrite analysis, quotes, labels or source text.
export function auditLiteralCitations(analysis,messages){
 if(typeof analysis!=='string')return{version:'literal-citations-1',status:'not-measured',occurrences:[],semanticValidity:'not-inferred'};
 const sources=messages.map(m=>({id:m.id,author:m.author,text:typeof m.text==='string'?m.text:m.parts.map(p=>p.text).join('')}));
 const pattern=/"([^"]+)"|«([^»]+)»|„([^”]+)”|“([^”]+)”|‘([^’]+)’|(?<![\p{L}\p{N}])'([\s\S]*?)'(?![\p{L}\p{N}])/gu;
 const occurrences=[];
 for(const match of analysis.matchAll(pattern)){
  const quote=match.slice(1).find(s=>s!==undefined),matching=sources.filter(s=>s.text.includes(quote));
  occurrences.push({index:occurrences.length+1,quote,analysisStartUTF16:match.index,analysisEndUTF16:match.index+match[0].length,
   exact:matching.length>0,sourceMessages:matching.map(s=>({id:s.id,author:s.author})),
   status:matching.length?'literal-match':'no-literal-match'});
 }
 return{version:'literal-citations-1',status:'measured',occurrences,total:occurrences.length,exact:occurrences.filter(q=>q.exact).length,
  distinctQuotes:new Set(occurrences.map(q=>q.quote)).size,noQuotedText:occurrences.length===0,
  sourceScope:'Only the supplied eligible prefix, within one original message. No case/Unicode/space normalization, translation, cross-message stitching or quote repair.',
  limits:'Recognizes paired straight/curly double, guillemet, Romanian double, curly single and non-word-delimited straight single quotes. No quoted text and unmatched delimiters are not proof of citation compliance.',
  semanticValidity:'not-inferred',analysisModified:false};
}
