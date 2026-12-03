// Read-only reconstruction by default. --write creates NEW derived artifacts only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,mkdir,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SEMANTIC,presentAll} from './full-eight-presentation.mjs';
import {VERSION,presentAllV2,presentationMarkdownV2} from './full-eight-parser-v2.mjs';
export const SOURCE=resolve('output/private-evaluation/2026-11-08-postanalysis-full-eight-1');
export const OUT=resolve('output/private-evaluation/2026-11-08-postanalysis-full-eight-parser-2');
const EXPECTED='bf72c28a2065bb1a95756112a5a67254aa1f3e540086dfdccb1ed3eaae05505f';
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const bytes=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const records=v=>v.participants.flatMap(p=>SEMANTIC.flatMap(c=>p.centers[c].records.map(r=>({...r,center:c,participant:p.participant}))));

export async function build(){
 const files=await readdir(SOURCE,{withFileTypes:true}),sourceHashes=[];
 for(const f of files.filter(f=>f.isFile()).sort((a,b)=>a.name.localeCompare(b.name)))sourceHashes.push({path:f.name,sha256:sha(await readFile(join(SOURCE,f.name)))});
 assert.equal(sha(await readFile(join(SOURCE,'manifest.json'))),EXPECTED);
 const m=await json(join(SOURCE,'manifest.json')),oldProof=await json(join(SOURCE,'verification.json'));
 for(const f of [...m.artifacts,...m.sourceArtifacts])assert.equal(sha(await readFile(f.path.includes(':')?f.path:join(SOURCE,f.path))),f.sha256);
 for(const f of oldProof.outputs)assert.equal(sha(await readFile(join(SOURCE,f.path))),f.sha256);
 const convs=await json(join(SOURCE,'conversations.json')),targets=await json(join(SOURCE,'targets.json'));
 const structural=await json(join(SOURCE,'structural-facts.json')),results=[];
 for(const q of m.requests){const r=await json(join(SOURCE,'result-'+q.id+'.json'));
  assert.equal(r.analysis,await readFile(join(SOURCE,'analysis-'+q.id+'.txt'),'utf8'));
  assert.equal(r.reply,await readFile(join(SOURCE,'reply-'+q.id+'.txt'),'utf8'));
  assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,EXPECTED);results.push(r);}
 const old=await json(join(SOURCE,'participant-presentation.json'));
 assert.deepEqual(presentAll(convs,targets,m.requests,results,structural,{finished:true}),old);
 const view=presentAllV2(convs,targets,m.requests,results,structural,{finished:true,sourceDirectory:SOURCE.replace(/\\/gu,'/')});
 const originalReview=await json(join(SOURCE,'semantic-judgments.json')),originalSummary=await json(join(SOURCE,'summary.json'));
 const before=records(old),after=records(view),changes=[];
 assert.equal(before.length,144);assert.equal(after.length,144);
 for(const r of after){const prev=before.find(p=>p.target===r.target&&p.center===r.center),review=originalReview.rows.find(p=>p.target===r.target&&p.center===r.center);
  assert.equal(r.participant,prev.participant);assert.equal(r.status,'available');assert.equal(r.fragments.length,1);
  const f=r.fragments[0];assert.equal(f.text,review.claimAsWritten);assert.equal(f.start,review.claimStartUTF16);assert.equal(f.end,review.claimEndUTF16);
  const oldF=prev.fragments[0],same=prev.status==='available'&&oldF.start===f.start&&oldF.end===f.end&&oldF.text===f.text;
  if(prev.status==='available'){assert.equal(prev.fragments.length,1);assert.equal(oldF.start,f.start);assert(f.end<=oldF.end);assert(oldF.text.startsWith(f.text));}
  changes.push({target:r.target,participant:r.participant,center:r.center,beforeStatus:prev.status,afterStatus:r.status,
   kind:prev.status!=='available'?'recovered':same?'unchanged':'previous-merged-suffix-separated',
   before:prev.fragments.map(({start,end,text})=>({start,end,text})),after:[{start:f.start,end:f.end,text:f.text}],
   removedFromPreviousSection:oldF&&!same?oldF.text.slice(f.text.length):null});
 }
 for(const p of view.participants){const prev=old.participants.find(x=>x.conversationId===p.conversationId&&x.participant===p.participant);
  for(const c of ['reciprocity','rhythm'])assert.deepEqual(p.centers[c],prev.centers[c]);
  for(const a of p.analyses){const raw=results.find(r=>r.target===a.target);assert.equal(a.analysis,raw.analysis);
   assert.equal(a.parsed.unassignedPreamble+a.parsed.chunks.map(f=>f.text).join(''),raw.analysis);
   assert.equal(a.parsed.diagnostics.length,0);assert.deepEqual(a.parsed.citationAudit,raw.citationAudit);}
 }
 const recovered=changes.filter(c=>c.kind==='recovered'),shortened=changes.filter(c=>c.kind==='previous-merged-suffix-separated');
 assert.equal(recovered.length,12);assert.equal(changes.filter(c=>c.kind==='unchanged').length,121);assert.equal(shortened.length,11);
 assert.equal(view.coverage.delimitedSemanticSections,144);
 const summary={version:VERSION,sourceManifestSha256:EXPECTED,sourceDirectory:SOURCE,newPaidCalls:0,promptChanged:false,referencesChanged:false,
  beforeCoverage:old.coverage,afterCoverage:view.coverage,reviewAlreadyCoveredAll144:true,semanticCorrectionsFromParsing:0,
  sectionOrganization:{recovered:12,previouslyAvailable:132,unchanged:121,mergedSuffixesSeparated:11},
  originalSemanticTotals:{n:144,verdict:originalSummary.aggregate.conclusionAgreement,grounded:originalSummary.aggregate.correctGroundedConclusionAndExplanation,full:originalSummary.aggregate.fullySupported},
  participants:view.participants.map(p=>({conversation:p.conversationId,participant:p.participant,contributions:p.plannedContributions,
   semanticSections:SEMANTIC.map(c=>({center:c,available:p.centers[c].records.filter(r=>r.status==='available').length,planned:6})),structuralCenters:2})),
  recovered:recovered.map(c=>({target:c.target,center:c.center,heading:c.after[0].text.split(',')[0],start:c.after[0].start,end:c.after[0].end})),
  semanticAcceptance:false,productScoresEnabled:false};
 const lines=['# Parser v2 — recuperare tehnică, nu corecții ale modelului','',
  '132/144 → 144/144 secțiuni. Cele 12 erau deja incluse în relectură. Punctajele rămân 130/144 verdicte, 125/144 cu explicație susținută și 113/144 integral corecte.',
  '', 'Cauze: „Reflecția asupra…” (4); „În final, la…” (1); „În sfârșit, la…” (3); „În sfârșit, pentru…” (1); „În centrul Ascultării”, „În Exprimare”, „În Reflecție” (câte 1).',
  'Dintre cele 132 secțiuni disponibile anterior, 121 sunt identice. Alte 11 conțineau și sufixul secțiunilor nerecunoscute; acum sunt scurtate exact la delimitarea reală. Textul extras din ele este păstrat în centrele corecte, nu șters sau duplicat.',
  '', 'organizational-diff.json păstrează toate cele 144 comparații, textele și intervalele înainte/după. participant-presentation.json/md arată toate opt centrele pentru fiecare participant, fără sinteză sau verdict inventat.',
  '', 'Rămân erorile semantice raportate anterior: fapte confundate cu poziții proprii, confirmare generică luată drept Ascultare, explicații pe criteriul greșit, deraiere atribuită nejustificat și autorepararea RO t8 ratată/explicată contradictoriu. Cinci referințe sunt disputate; nu există counter în acest lot.',
  'Reciprocitatea și Ritmul sunt copiate din calculatoarele existente și verificate identic cu prezentarea originală. Timestampurile sunt sintetice; nu se deduce citirea, disponibilitatea sau personalitatea.',
  '', 'Fără API, modificări de prompt/model/schemă/referințe/criterii/buget, relectură nouă, filtru, scoruri, integrare sau deploy. Parserul păstrează duplicatele și ambiguitățile ca probleme tehnice; nu stabilește corectitudinea semantică.',
  '', '## Cele 12 recuperări','',...summary.recovered.map(r=>'- '+r.target+' / '+r.center+': '+r.heading+' ['+r.start+','+r.end+').')];
 const data={'participant-presentation.json':bytes(view),'participant-presentation.md':Buffer.from(presentationMarkdownV2(view)),
  'organizational-diff.json':bytes(changes),'summary.json':bytes(summary),'report.md':Buffer.from(lines.join('\n')+'\n')};
 const verification={version:VERSION,sourceManifestSha256:EXPECTED,sourceFiles:sourceHashes,newPaidCalls:0,all144MatchOriginalReviewSpans:true,
  losslessSourcePartition:true,participantsAndTurnsUnchanged:true,structuralResultsUnchanged:true,semanticTotalsUnchanged:true,
  code:await Promise.all(['full-eight-parser-v2.mjs','rebuild-full-eight-parser-v2.mjs','test-full-eight-parser-v2.mjs'].map(async path=>({path,sha256:sha(await readFile(resolve('tools/qa/deepinfra-postanalysis',path)))}))),
  outputs:Object.entries(data).map(([path,b])=>({path,sha256:sha(b),bytes:b.length}))};
 data['verification.json']=bytes(verification);return{view,summary,changes,verification,data,convs,targets,requests:m.requests,results,structural};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert(['','--write'].includes(process.argv.slice(2).join(' ')),'offline-only-no-other-arguments');
 const c=await build();if(process.argv.includes('--write')){await mkdir(OUT,{recursive:true});for(const[n,b]of Object.entries(c.data)){
  const f=await open(join(OUT,n),'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}}
 console.log(JSON.stringify({state:process.argv.includes('--write')?'new-derived-presentation-written':'offline-calculated-no-write',output:OUT,organization:c.summary.sectionOrganization,
  coverage:c.view.coverage,semanticTotalsUnchanged:c.summary.originalSemanticTotals,newPaidCalls:0}));
}
