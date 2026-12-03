import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {digest,pretty} from '../../plan.mjs';
import {freezeLibrary} from '../memory.mjs';
import {OUT as SINGLE} from './revision-trial.mjs';
import {loadVerifiedLibrary} from './revision.mjs';
import {writeJson} from './guided-batch.mjs';

export const V2_SHA='a31ecc7df0cc756393323a4cf270a1f4ce49f2bac3bfac145fff4445179a9443';
const make=(id,source,kind,center,language,incorrect,rule,tags,example,contrast)=>({
 source:'CM-HOLDOUT-'+source+':'+center,kind,
 lesson:{id:'cm3-'+language+'-'+id,origin:source+':'+center,center,language,errorType:id,incorrect,rule,tags,example,contrast,
  review:{status:'verified',kind:'ai-editorial-fictional',by:'VibeLink guided batch offline relectura, distinct from generator',disputed:false}},
});
const e=(a,b,decision,why)=>({a,b,decision,why});
export const LESSONS=[
 make('sense-versus-rupture','EN-02:t3','retained','clarity','en','abstain',
  'If the sentence itself does not permit a coherent meaning, counter at Clarity. A clear unrelated question still has a meaning.',
  ['incoherent','then','question','different','intelligible','subject'],
  e('We finished the schedule.','The whose under was no when sideways.','counter','No coherent statement or question can be recovered.'),
  e('We finished the schedule.','Unrelated: when did the dam open?','support','The question has a recoverable meaning regardless of topic.')),
 make('specific-breach','RO-01:t3','retained','listening','ro','abstain',
  'Pentru contra, leagă cerința explicită din A de acțiunea incompatibilă declarată în B. Nu confunda acest caz cu lipsa dovezii.',
  ['nu','chiar','până','acum','deși','regulă'],
  e('Nu muta binoclul până verific inventarul.','Îl mut acum, deși verificarea nu s-a făcut.','counter','Ambele texte numesc aceeași acțiune, aceeași condiție și încălcarea ei.'),
  e('Nu muta binoclul până verific inventarul.','Am notat.','abstain','Confirmă, fără să declare dacă a mutat obiectul.')),
 make('specific-refusal','EN-02:t2','retained','repair','en','abstain',
  'Explicitly refusing a request to disambiguate is counter; refusing a task without a disambiguation request is not.',
  ['which','mean','wont','refuse','tell','clarify'],
  e('Do you mean the paper tag or the plastic tag?','I refuse to say which tag I meant.','counter','The reply directly refuses to resolve the two meanings requested.'),
  e('Please leave both tags here.','I refuse to leave the tags.','abstain','This refuses a task, not a request for clarification.')),
 make('fact-not-question-owner','RO-01:t2','corrected','listening','ro','support',
  'Menționează ce a spus efectiv A și ce a introdus B. Relatarea unui termen de către A nu îl face autorul întrebării ulterioare.',
  ['termen','te referi','ambele','înseamnă','scrie','fișă'],
  e('În anexă scrie doar „casetă”.','Prin „casetă” vrei să spui carcasa sau cutia?','support','B folosește termenul transmis de A și el formulează întrebarea.'),
  e('În anexă scrie doar „casetă”.','Am primit.','abstain','Nu apare un pasaj în care să folosească efectiv termenul.')),
 make('refusal-from-answerer','RO-01:t3','corrected','repair','ro','abstain',
  'Cererea de lămurire poate veni de la A; un refuz explicit al lui B de a o rezolva se leagă de ambiguitatea solicitată.',
  ['te referi','sau','nu spun','nu precizez','care','refuz'],
  e('Prin „suport” înțelegi brațul metalic sau platforma?','Nu îți spun care dintre ele este.','counter','Refuză identificarea cerută între cele două sensuri.'),
  e('Prin „suport” înțelegi brațul metalic sau platforma?','Brațul metalic.','support','B lămurește referentul solicitat.')),
 make('evaluable-question','RO-02:t0','corrected','expression','ro','abstain',
  'O întrebare clară și factuală e evaluabilă, chiar când solicită alegerea altuia. Dacă nu declară o poziție a lui B, marchează A₀ și localizează B.',
  ['ce','alegerea','a scris','opțiunea','cine','clar'],
  e('S-a publicat tabelul de materiale.','Ce material a ales Sanda?','A0','Este o întrebare evaluabilă despre poziția altei persoane.'),
  e('S-a publicat tabelul de materiale.','Eu aleg cuprul. Ce material a ales Sanda?','support','Prima propoziție adaugă o alegere identificabilă a lui B.')),
 make('question-is-not-own-choice','EN-01:t2','corrected','expression','en','abstain',
  'An intelligible question distinguishing two options does not itself declare a choice. Use explicit A₀ anchored in B, not generic uncertainty.',
  ['do you mean','which','question','choose','prefer','or'],
  e('Use the shorter tray.','Do you mean the green tray or the yellow tray?','A0','The two options are referents for a question, not a personal choice.'),
  e('Use the shorter tray.','I prefer the yellow tray, but which one did you mean?','support','B also states a personal preference.')),
 make('clear-refusal','EN-02:t2','corrected','clarity','en','counter',
  'Refusing to disambiguate can be perfectly intelligible. Judge Clarity from the accessible meaning, not willingness or compliance.',
  ['wont','identify','refuse','tell','which','clear'],
  e('Which tray are you taking?','I won’t name the tray. I will bring it on Friday.','support','The refusal and timing are clear actions.'),
  e('Which tray are you taking?','I where tray before if without no it.','counter','There is no reliably recoverable assertion about action or timing.')),
];

export async function candidateFrom({report,selected,base}){
 assert(report.type==='guided-batch-editorial-review'&&report.reviewer.status==='verified'&&Array.isArray(selected));
 assert(selected.length>=2&&selected.length<=LESSONS.length&&new Set(selected).size===selected.length);
 const picked=selected.map(id=>{
  const p=LESSONS.find(p=>p.lesson.id===id),r=report.rows.find(r=>r.id===p?.source);
  assert(r&&p&&!r.before.disputed&&!r.after.disputed&&r.after.fullCorrect===true&&!r.regressionInAnyPreviouslyCorrectDimension,'lesson-not-independently-verified');
  assert.equal(r.category,p.kind==='retained'?'preserved':'corrected');
  if(!r.exactSame)assert(r.changeExplained===true&&r.concreteChangeReasonVerified===true,'lesson-revision-reason-not-verified');
  return p;
 });
 assert(picked.some(x=>x.kind==='retained')&&picked.some(x=>x.kind==='corrected'),'both-corrected-and-already-correct-lessons-required');
 const v2=base??await loadVerifiedLibrary(SINGLE,V2_SHA);
 const library=freezeLibrary({version:'v1-correction-memory-3-candidate',scope:v2.scope,lessons:[...v2.lessons,...picked.map(p=>p.lesson)]});
 return {library,sources:picked.map(p=>({id:p.lesson.id,source:p.source,kind:p.kind}))};
}

export async function saveCandidate({dir,report,selected,approval}){
 assert.equal(approval,'STAGE_QA_ONLY');
 const {library,sources}=await candidateFrom({report,selected});
 const sha256=digest(pretty(library));
 await writeJson(dir,'library-v3-qa-candidate.json',library);
 await writeJson(dir,'library-v3-qa-candidate.receipt.json',{sha256,priorV2Sha256:V2_SHA,
  guidedReviewSha256:digest(pretty(report)),guidedSealSha256:report.sealSha256,sources,promoted:false,defaultUnchanged:true});
 return {sha256,libraryVersion:library.version,count:library.lessons.length};
}

export async function loadCandidate(dir,sha,report){
 assert(/^[a-f0-9]{64}$/.test(sha),'manual-candidate-sha-required');
 const files=await Promise.all(['library-v3-qa-candidate.json','library-v3-qa-candidate.receipt.json'].map(f=>readFile(join(dir,f))));
 const r=JSON.parse(files[1]);assert.equal(digest(files[0]),sha);assert.equal(r.sha256,sha);
 assert.equal(r.guidedReviewSha256,digest(pretty(report)));assert.equal(r.guidedSealSha256,report.sealSha256);
 const {library,sources}=await candidateFrom({report,selected:r.sources.map(s=>s.id)});
 assert.deepEqual(r.sources,sources);assert.equal(pretty(library),files[0].toString('utf8'));
 assert(r.promoted===false&&r.defaultUnchanged===true&&r.priorV2Sha256===V2_SHA);
 return library;
}
