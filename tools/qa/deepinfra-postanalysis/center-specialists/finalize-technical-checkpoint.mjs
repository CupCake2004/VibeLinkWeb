// Offline checkpoint only. No provider call, semantic rating or modification of frozen artifacts.
import assert from 'node:assert/strict';
import {readFile,mkdir,open} from 'node:fs/promises';
import {join} from 'node:path';
import {verify,combine,RUN} from './continue-output-8192.mjs';
import {assess,pretty} from './run.mjs';
import {sha} from '../prepare-paired-details.mjs';
const c=await verify(),out=join(RUN,'technical-checkpoint-1'),rs=[],pins=[];
const read=async p=>{const b=await readFile(p);pins.push({path:p,bytes:b.length,sha256:sha(b)});return JSON.parse(b);};
for(const q of c.manifest.requests){const r=await read(join(RUN,'result-'+q.id+'.json'));for(const[k,v]of Object.entries({request:q.id,target:q.target,center:q.center,participant:q.participant,conversationId:q.conversationId,requestSha256:q.body.sha256,manifestSha256:c.manifestSha256}))assert.equal(r[k],v);
 const check=assess({...r.transport,raw:r.rawEnvelope},q,'offline-sentinel-never-sent');for(const[k,v]of Object.entries(check))assert.deepEqual(r[k],v,'receipt-mismatch:'+k);assert.equal(await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8'),r.reply);rs.push(r);}
const completion=await read(join(RUN,'completion.json')),rows=combine(c,rs),saved=await read(join(RUN,'combined-sections.json'));assert.deepEqual(rows,saved);assert.equal(rows.filter(r=>r.text!==null).length,252);assert.equal(rs.length,22);assert(rs.every(r=>r.usableAnalysis));
const all=[...c.priorResults,...rs],round=n=>Number(n.toFixed(8)),usage=all.reduce((a,r)=>({input:a.input+r.usage.input,output:a.output+r.usage.output}),{input:0,output:0});
const original=await read(join(c.manifest.parentDirectory,'completion.json'));
const byConversation=c.parent.conversations.map(cv=>{const old=c.priorResults.filter(r=>r.conversationId===cv.id),next=rs.filter(r=>r.conversationId===cv.id),own=[...old,...next];return {conversationId:cv.id,originalCalls:old.length,continuationCalls:next.length,totalCalls:own.length,available:rows.filter(r=>r.conversationId===cv.id&&r.text!==null).length,sumEndpointMs:own.reduce((n,r)=>n+r.transport.timing.elapsedMs,0),providerEstimatedUSD:round(own.reduce((n,r)=>n+r.providerEstimatedCostUSD,0)),actualInvoiceUSD:null};});
const report={version:'specialists-technical-checkpoint-1',createdAt:new Date().toISOString(),scope:'Offline technical closure; semantic review explicitly incomplete.',parentManifestSha256:c.manifest.parentManifestSha256,continuationManifestSha256:c.manifestSha256,
 original:{calls:231,complete:230,usable:230,stopped:'incomplete-output',technicalGatePassed:false},continuation:{calls:22,complete:22,usable:22,stopped:null},combined:{plannedResults:252,available:252,totalPaidAttempts:253,uniqueResultBindings:252,originalOutput2304:230,continuationOutput8192:22,mixedOutputCeilings:true},
 resources:{providerEstimatedUSD:round(all.reduce((n,r)=>n+r.providerEstimatedCostUSD,0)),costFromUsageMicroUSD:all.reduce((n,r)=>n+r.conservativeCostMicroUSD,0),usage,actualInvoiceUSD:null,activeBatchElapsedMs:original.elapsedMs+completion.elapsedMs,wallTimeIncludingOwnerPauseMs:null,byConversation},
 budget:{cumulativeReservedMicroUSD:c.manifest.budgetMicroUSD.requestedCumulativeCap,priorReservationsRetained:true},
 semantic:{status:'pending-not-complete',plannedBehaviorFacets:147,important:36,full:null,partial:null,omitted:null,unsupported:null,unsupportedRate:null,importantRecovered:null,allSectionsReviewed:false,AIReviewNotHumanValidation:true},
 decision:{originalProtocolTechnicalGateFailed:true,supplementedAvailabilityPassed:true,semanticAdvancementDemonstrated:false,productAccepted:false,baseRemainsReference:true,newInferenceAuthorized:false},
 remaining:'Complete AI relecture of all252 sections using combined-review-blank.json and unchanged147 behaviors/36 important/controls/disputes. Inventory all atomic assertions,compare same credit and report corrections,regressions,unsupported rates and important losses. Do not auto-start another architecture or infer quality from JSON.',
 sourceChecks:pins};
const md=['# Șase specialiști — închidere tehnică și checkpoint semantic','',
 '**Disponibilitate consolidată:252/252. Calitatea semantică nu este încă măsurată integral.**','',
 '|Etapă|Apeluri efectuate|Complete/utilizabile|Observație|','|---|---:|---:|---|','|Inițială,output2304|231|230|O ieșire incompletă;21 neexpediate|','|Continuare,output8192|22|22|21 neexpediate și o nouă încercare explicit autorizată|','|Consolidat|253 încercări|252 rezultate distincte|230 rezultate vechi și22 noi|','',
 'Au fost reverificate hashurile manifestelor,sursele și corpurile înghețate,identitățile participant/țintă/centru,cele22 receipts și decodificarea lor,reuniunea exactă și păstrarea celor230 texte vechi. Nu s-a reparat JSON sau text și nu s-a făcut alt apel.',
 'Ieșirea207 originală a atins2304 tokenuri și finish_reason=length,cu string neîncheiat și multe spații/linii goale. Cauza internă nu este demonstrată. Succesul continuării nu dovedește că plafonul inițial era singura cauză.',
 'Lotul inițial rămâne231 trimise și230 utilizabile;nu trece retroactiv252/252. Continuarea are plafon8192 și este prezentată separat. Consolidatul nu este o reproducere omogenă cu parametri identici.',
 '',`Cost estimat raportat de furnizor,total253 încercări:${report.resources.providerEstimatedUSD.toFixed(8)}USD. Calcul conservator din usage:${(report.resources.costFromUsageMicroUSD/1e6).toFixed(6)}USD. Factura reală:necunoscută. Rezervări cumulative păstrate:${(report.budget.cumulativeReservedMicroUSD/1e6).toFixed(6)}USD.`,
 `Timp activ însumat al celor două loturi:${(report.resources.activeBatchElapsedMs/1000).toFixed(2)}s,la concurență3;nu include pauza proprietarului și nu este suma duratelor endpoint.`,
 '', '|Conversație|Apeluri totale|Rezultate distincte|Cost estimat USD|Suma timpilor endpoint,s|','|---|---:|---:|---:|---:|',...byConversation.map(r=>`|${r.conversationId}|${r.totalCalls}|${r.available}|${r.providerEstimatedUSD.toFixed(8)}|${(r.sumEndpointMs/1000).toFixed(2)}|`),'',
 '## Ce rămâne de încheiat','',
 'Relectura AI a tuturor celor252 secțiuni este NEÎNCHEIATĂ. Cele147 comportamente,36 importante,controalele și disputele rămân fixate. Nu sunt publicate totaluri semantice noi sau procentaje deduse din validitatea tehnică.',
 'Criteriile rămân simultan:>132/147 integral,36/36 importante,≤26 afirmații nesusținute și252/252 rezultate tehnice. Reperul istoric132/147,36/36 și26/260 afirmații rămâne neschimbat. Avansarea semantică a specialiștilor nu este demonstrată.',
 'Fișa de lucru este ../combined-review-blank.json;toate textele sunt în ../combined-sections.json. Previzualizarea deterministă,cu toate8 centrele și R/R locale,este ../participant-preview-unreviewed.json;este nevalidată semantic și nu este publicare de produs.',
 'La reluare:completează numai relectura și raportul comparației,fără alte inferențe. Păstrează separat plafonul mixt și eșecul inițial. Nu ajusta praguri și nu combina selectiv modele/variante. Baza directă rămâne reperul până la decizia documentată.',
 'Oprire solicitată de proprietar înainte de epuizarea rezervei Codex. Fără integrare,deploy,scoruri sau nou experiment.',''].join('\n');
await mkdir(out);async function write(name,value){const f=await open(join(out,name),'wx');try{await f.writeFile(value);await f.sync();}finally{await f.close();}}
await write('summary.json',pretty(report));await write('raport.md',md);await write('resume.json',pretty({status:'technical-complete-semantic-pending',next:'Offline AI relecture only; no paid calls',review:join(RUN,'combined-review-blank.json'),sections:join(RUN,'combined-sections.json'),report:join(out,'summary.json'),newInference:false}));
console.log(JSON.stringify({out,available:252,semantic:'pending',costUSD:report.resources.providerEstimatedUSD,activeBatchMs:report.resources.activeBatchElapsedMs}));
