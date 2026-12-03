import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseTerminal as oldParse,decodeTerminalReceipt as oldDecode,calculateModelSubset,BEGIN,END,CENTERS} from './terminal-verdict-contract.mjs';
import {parseTerminalV2,decodeTerminalReceiptV2,adaptVotesV2,VERSION} from './terminal-verdict-parser-v2.mjs';
import {derive,modelOnly,verifyOriginals,SOURCE_SHA} from './reprocess-terminal-parser-v2.mjs';
import {sha} from './prepare-paired-details.mjs';
let c;test.before(async()=>{c=await derive();});
const block=(labels={},nl='\n',keys=CENTERS)=>BEGIN+nl+keys.map(k=>k+'='+(labels[k]??'support')).join(nl)+nl+END;
const text=(sep='\n',labels={},nl='\n')=>'Explicație în proză.'+sep+block(labels,nl);
const bind={key:'c:t1',request:'01',requestSha256:'hash',conversationId:'c',turnId:'t1',author:'P1',language:'ro',AIds:['m0'],BIds:['m1'],eligibleIds:['m0','m1']};
const receipt=(analysis=text())=>({request:'01',requestSha256:'hash',manifestSha256:'manifest',target:'c:t1',participant:'P1',conversationId:'c',finishReason:'stop',completeReply:true,usableAnalysis:true,analysis,reply:JSON.stringify({analysis}),rawEnvelope:'original-envelope'});
test('original own-line form and exact partition remain accepted without rewriting',()=>{
 const a=text(),p=parseTerminalV2(a),old=oldParse(a);assert.equal(p.status,'valid');assert.equal(p.acceptanceReason,'original-own-line-form');assert.deepEqual(p.votes,old.votes);assert.deepEqual(p.prose,old.prose);assert.equal(p.prose.text+p.block.text+p.trailingWhitespace,a);assert.equal(p.sourceModified,false);
});
test('observed inline space and inline tab are the only added separator acceptance',()=>{
 for(const sep of [' ','\t','  ',' \t']){const a=text(sep),p=parseTerminalV2(a);assert.equal(oldParse(a).status,'invalid');assert.equal(p.status,'valid');assert.equal(p.acceptanceReason,'horizontal-separator-before-BEGIN');assert.equal(p.block.start,a.indexOf(BEGIN));assert.equal(p.prose.end,p.block.start);assert.equal(p.prose.text+p.block.text+p.trailingWhitespace,a);}
});
test('LF and CRLF, indentation, equals spacing and reordered keys retain the original grammar',()=>{
 for(const nl of ['\n','\r\n'])for(const sep of [nl,' ', '\t']){
  const a=('Proză.'+sep+block({},nl,[...CENTERS].reverse())).replace('clarity=support','\tclarity = support\t').replace(nl+END,nl+' \t'+END)+' \r\n',p=parseTerminalV2(a);assert.equal(p.status,'valid');assert.equal(p.prose.text+p.block.text+p.trailingWhitespace,a);
  for(const v of p.votes){assert.equal(a.slice(v.start,v.end),v.rawLine);assert.equal(a.slice(v.valueStart,v.valueEnd),v.label);}
 }
});
test('a marker glued to a word or nonpermitted separator is rejected, not repaired',()=>{
 for(const sep of ['','_','ș','字','\u00a0','\r'])assert.equal(parseTerminalV2(text(sep)).status,'invalid');
 for(const suffix of ['word',' ','\t']){const a=text(' ').replace(BEGIN+'\n',BEGIN+suffix);assert.equal(parseTerminalV2(a).status,'invalid');}
});
test('all absent/incomplete/reversed delimiters fail without choosing any partial block',()=>{
 for(const a of [text().replace(BEGIN,''),text().replace(END,''),text().replace(BEGIN,BEGIN.slice(0,-1)),text().replace(END,END.slice(0,-1)),text().replace(BEGIN,'TEMP').replace(END,BEGIN).replace('TEMP',END)]){
  const p=parseTerminalV2(a);assert.equal(p.status,'invalid');assert.equal(p.votes,null);
 }
});
test('two blocks or even an extra marker in quoted prose are rejected, never first/last selected',()=>{
 for(const a of [text()+'\n'+block(), 'Se citează „'+BEGIN+'”.\n'+text(),text().replace(END,END+'\n'+BEGIN)])assert.equal(parseTerminalV2(a).status,'invalid');
});
test('exactly six unique permitted keys and no added/deleted/duplicate key',()=>{
 const bad=[text().replace('repair=support\n',''),text().replace('repair=support','clarity=support'),text().replace('repair=support','other=support'),text().replace(END,'other=support\n'+END)];
 for(const a of bad)assert.equal(parseTerminalV2(a).status,'invalid');
});
test('labels stay exact and Expression counter invalidates the whole block',()=>{
 for(const label of ['neutral','Support','support counter','<verdict>','support; explanation'])assert.equal(parseTerminalV2(text(' ',{repair:label})).status,'invalid');
 const p=parseTerminalV2(text(' ',{expression:'counter'}));assert.equal(p.status,'invalid');assert.deepEqual(p.errors,['class-not-permitted']);assert.equal(p.votes,null);
});
test('BEGIN still needs newline, END its own line; no blank lines or extra text inside/after block',()=>{
 for(const a of [text().replace(BEGIN+'\n',BEGIN+' clarity=support\n'),text().replace('\n'+END,' '+END),text().replace('repair=support','repair=support\n'),text()+'\nExtra',text()+'\n```',text().replace('repair=support','repair=support # note')])assert.equal(parseTerminalV2(a).status,'invalid');
 assert.equal(parseTerminalV2(text()+' \t\r\n').status,'valid');
});
test('closed straight/curly/guillemet quoted blocks are not terminal declarations',()=>{
 for(const [open,close]of [['"','"'],["'","'"],['„','”'],['“','”'],['«','»'],['‘','’']]){
  const a='Proză: '+open+'exemplu '+block()+close;assert.equal(parseTerminalV2(a).status,'invalid');
 }
});
test('unterminated quotes reaching a terminal-shaped suffix are ambiguous and rejected',()=>{
 for(const open of ['"',"'",'„','“','«','‘']){const p=parseTerminalV2('Proză: '+open+'exemplu\n'+block());assert.equal(p.status,'invalid');assert(p.errors[0].startsWith('ambiguous-delimiter:'));}
});
test('marked Markdown quotes/fences/unclosed inline code cannot supply a terminal block',()=>{
 for(const prefix of ['Proză.\n> ','Proză.\n```text\n','Proză.\n~~~\n','Proză `exemplu ','Proză ``exemplu '])assert.equal(parseTerminalV2(prefix+block()).status,'invalid');
 for(const prefix of ['Proză.\n```text\nînchis\n```\n','Proză `cod` ','Proză ``cod`` '])assert.equal(parseTerminalV2(prefix+block()).status,'valid');
});
test('closed quotes, nested quotes and word apostrophes before the block do not hide it',()=>{
 for(const prose of ['Proză cu "citat închis".','Proză cu „citat «imbricat» închis”.',"I'm checking the author's text.","Proză cu 'citat'.",'Proză cu „un ` în citat”.'])assert.equal(parseTerminalV2(prose+' '+block()).status,'valid');
});
test('no prose is still rejected and prose keywords never create or replace votes',()=>{
 assert.equal(parseTerminalV2(block()).status,'invalid');assert.equal(parseTerminalV2('Proză support counter fără bloc.').status,'invalid');
 const p=parseTerminalV2('Proza neagă Ascultarea, dar parserul nu decide sensul. '+block());assert.equal(p.status,'valid');assert.equal(p.votes.find(x=>x.center==='listening').label,'support');assert.equal(p.semanticConsistency,'not-inferred');
});
test('completed original JSON is required; incomplete JSON or mismatching analysis cannot supply votes',()=>{
 const r=receipt(text(' '));assert.equal(decodeTerminalReceiptV2(r).status,'valid');
 for(const x of [{...r,completeReply:false},{...r,usableAnalysis:false},{...r,reply:r.reply.slice(0,-1)},{...r,reply:'{"analysis":"unfinished'},{...r,analysis:r.analysis+'changed'},{...r,finishReason:'length'}])assert.equal(decodeTerminalReceiptV2(x).status,'technical-unavailable');
});
test('missing/incomplete old 2304 response remains rejected, with no recovery or abstention',()=>{
 assert.equal(c.source.old2304.finishReason,'length');assert.equal(decodeTerminalReceiptV2(c.source.old2304).status,'technical-unavailable');assert.equal(parseTerminalV2(c.source.old2304.reply).status,'invalid');assert.equal(oldDecode(c.source.old2304).status,'technical-unavailable');
});
test('actual original 8192 text: old rejection unchanged, new six tokens and exact offsets',()=>{
 const r=c.source.r,p=c.parsed;assert.equal(oldParse(r.analysis).status,'invalid');assert.deepEqual(oldParse(r.analysis).errors,['begin-marker-not-on-own-line']);assert.equal(p.status,'valid');assert.equal(p.block.start,1272);assert.equal(p.prose.end,1272);assert.equal(p.block.end,r.analysis.length);assert.equal(p.votes.length,6);
 for(const v of p.votes){assert.equal(r.analysis.slice(v.start,v.end),v.rawLine);assert.equal(r.analysis.slice(v.valueStart,v.valueEnd),v.label);}assert.equal(p.prose.text+p.block.text+p.trailingWhitespace,r.analysis);assert.equal(sha(r.analysis),'1ba5e908fc517632621ba95bc3075249b3e31c31e46cbf9f82f83f691ab12acd');
});
test('adapter/calculator read no references or QA fields, preserve every vote and source identity',()=>{
 const r=receipt(text(' ',{repair:'inconclusive',reflection:'abstain'}));Object.defineProperty(r,'references',{get(){throw Error('no-QA-access');}});Object.defineProperty(r,'review',{get(){throw Error('no-review-access');}});
 const x=modelOnly([bind],[r]);assert.equal(x.referencesRead,false);assert.equal(x.qualityFiltering,false);assert.equal(x.votes.length,6);assert(x.votes.every(v=>v.voteAvailable&&v.provenance.parserVersion===VERSION));assert.deepEqual(x.votes[0].provenance.BMessageIds,['m1']);
 assert.equal(x.votes.find(v=>v.center==='repair').terminalLabel,'inconclusive');assert.equal(x.votes.find(v=>v.center==='reflection').terminalLabel,'abstain');
});
test('duplicates or wrong request/participant/conversation/hash bindings fail closed',()=>{
 const r=receipt(text(' '));assert.throws(()=>adaptVotesV2([bind,bind],[r]));assert.throws(()=>adaptVotesV2([bind],[r,r]));assert.throws(()=>adaptVotesV2([bind,{...bind,key:'c:t2',turnId:'t2'}],[]));
 for(const fields of [{target:'c:t2'},{participant:'P2'},{conversationId:'other'},{requestSha256:'other'}])assert.throws(()=>adaptVotesV2([bind],[{...r,...fields}]));
});
test('invalid/missing outputs do not turn into abstain or inconclusive; valid ones remain distinct',()=>{
 for(const rs of [[],[receipt('Proză fără bloc')],[{...receipt(),completeReply:false}]]){const votes=adaptVotesV2([bind],rs),stats=calculateModelSubset(votes);assert(votes.every(v=>!v.voteAvailable&&v.terminalLabel===null));assert(stats.every(x=>x.counts.abstain===0&&x.counts.inconclusive===0&&x.validVotes===0));}
 const stats=modelOnly([bind],[receipt(text(' ',{repair:'abstain',reflection:'inconclusive'}))]).indicators;assert.equal(stats.find(x=>x.center==='repair').counts.abstain,1);assert.equal(stats.find(x=>x.center==='reflection').counts.inconclusive,1);
});
test('existing calculator v2 gets four support outcomes, one abstain, and the wrong Expression support unchanged',()=>{
 const gs=c.model.indicators;assert.equal(gs.length,6);for(const k of ['clarity','continuity','listening','repair']){const g=gs.find(x=>x.center===k);assert.equal(g.counts.support,1);assert.equal(g.raw.percentage,100);assert.equal(g.betaUniform.percentage,200/3);assert.equal(g.wilson95.observations,1);assert(g.wilson95.lowerPercent>20&&g.wilson95.lowerPercent<21);}
 const reflection=gs.find(x=>x.center==='reflection');assert.equal(reflection.counts.abstain,1);assert.equal(reflection.raw.percentage,null);assert.equal(reflection.betaUniform.percentage,null);assert.equal(reflection.wilson95.intervalPercent,null);
 const expr=gs.find(x=>x.center==='expression');assert.equal(expr.identifiedOwnContributions,1);assert.equal(expr.percentage,null);assert(!('betaUniform'in expr));assert.equal(c.referenceIndicators.find(x=>x.center==='expression').identifiedOwnContributions,0);
});
test('frozen re-reading and semantic error are not overwritten or used to filter model counts',()=>{
 assert.equal(c.summary.quality.labelAgreement,5);assert.equal(c.summary.quality.existingSupportedExplanations,4);assert.equal(c.summary.quality.existingUnjustifiedObservations,1);assert(c.summary.quality.explicitlyWrongExpressionVoteKept);assert(c.comparison.every(x=>x.reviewChanged===false&&x.qualityUsedToSelectVote===false));
 assert.equal(c.summary.sourceManifestSha256,SOURCE_SHA);assert.equal(c.summary.budget.newCalls,0);assert.equal(c.summary.budget.newReservationMicroUSD,0);
});
test('many synthetic old-safe grammar variants retain labels, ordering and line/value offsets',()=>{
 for(const nl of ['\n','\r\n'])for(const labels of [{},{listening:'counter',expression:'abstain'},{repair:'inconclusive',reflection:'abstain'}])for(const padding of ['',' \t']){
  const a='Proză. Citat "închis".'+nl+padding+block(labels,nl)+padding,old=oldParse(a),p=parseTerminalV2(a);assert.equal(old.status,'valid');assert.equal(p.status,'valid');assert.deepEqual(old.votes,p.votes);assert.deepEqual(old.prose,p.prose);assert.equal(old.block.text,p.block.text);
 }
});
test('all originals, re-reading, old parser, arithmetic and ledger files remain byte-identical',async()=>{
 await verifyOriginals(c.provenance);const again=await derive();assert.deepEqual(again.files,c.files);assert.equal(c.summary.budget.conservativeRecordedCapMicroUSD,2044774);
 for(const f of c.provenance.sources)assert.equal(sha(await readFile(f.path)),f.sha256);
});
