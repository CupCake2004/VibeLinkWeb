// Offline, transport/condition inspection ONLY. No inference or semantic grading.
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {frozen,RUN} from './run.mjs';
import {FIRST_CHOICE} from './contract.mjs';
import {assessCondition} from './condition.mjs';
import {inspectResponse,bytes} from '../wire.mjs';
import {validateAnalysis} from '../../probe-minimal-analysis.mjs';
import {splitSixV3} from '../../full-eight-parser-v3.mjs';
import {SEMANTIC} from '../../full-eight-presentation.mjs';
import {sha} from '../../prepare-paired-details.mjs';
const EXPECTED='a22b0faa6ed8c2b8c9d3330ea6041998ec8121808e698d1c6342b1e3c632fa9f';
export const OUT=join(RUN,'offline-transport-inspection-1');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
export async function inspect(){
 const c=await frozen();assert.equal(c.manifestSha256,EXPECTED);const inventory=[];
 const read=async n=>{const b=await readFile(join(RUN,n));inventory.push({path:n,bytes:b.length,sha256:sha(b)});return JSON.parse(b);};
 const attempt=await read('attempt.json'),completion=await read('completion.json');assert.equal(attempt.manifestSha256,EXPECTED);assert.equal(attempt.capMicroUSD,2693303);assert.equal(attempt.reservedMicroUSD,93327);
 const rows=[];let endpointCalls=0,toolExecutions=0,rawSections=0,eligibleSections=0,cost=0;
 for(const p of c.plans){
  const r=await read('session-'+p.id+'.json');assert.equal(r.session,p.id);assert.equal(r.target,p.target.key);assert.equal(r.manifestSha256,EXPECTED);assert.equal(r.fatal,null);assert.equal(r.sdkResult.error,null);assert.equal(r.endpointCalls,r.rounds.length);assert.equal(r.sdkResult.toolCalls,r.toolExecutions);
  assert.deepEqual(r.condition,assessCondition(p.target,r.rounds,r.toolCalls,r.finalText));assert.deepEqual(r.validation,validateAnalysis(r.finalText));assert.equal(r.validation.status,'valid');assert.equal(r.completeFinal,true);assert.equal(r.sdkResult.final,r.finalText);assert(!r.sdkEvents.some(e=>e.subtype==='api_retry'));
  assert.deepEqual(r.parsed,splitSixV3(r.validation.analysis,p.target.prefix));assert.equal(r.usableMechanismAnalysis,r.completeFinal&&r.validation.status==='valid'&&r.condition.met);assert.deepEqual(r.conditionEligibleParsed,splitSixV3(r.usableMechanismAnalysis?r.validation.analysis:null,p.target.prefix));
  assert.deepEqual(r.deniedLocalRequests,[{path:'/api/hello',reason:'not-a-generation-route'}]);
  const rounds=[];
  for(const a of r.rounds){
   const wire=await readFile(join(RUN,'wire-'+p.id+'-round-'+a.round+'.json'));inventory.push({path:'wire-'+p.id+'-round-'+a.round+'.json',bytes:wire.length,sha256:sha(wire)});assert.deepEqual(wire,bytes(a.body));assert.equal(sha(wire),a.bodySha256);
   const d=await read('dispatch-'+p.id+'-round-'+a.round+'.json'),receipt=await read('receipt-'+p.id+'-round-'+a.round+'.json');assert.equal(d.manifestSha256,EXPECTED);assert.equal(d.body.sha256,sha(wire));assert.equal(d.reservedMicroUSD,p.rounds[a.round-1].reservationMicroUSD);assert.equal(receipt.manifestSha256,EXPECTED);for(const [k,v]of Object.entries(a))assert.deepEqual(receipt[k],v);
   if(a.round===1){assert.equal(sha(wire),p.initialBodySha256);assert.deepEqual(a.body,p.initialBody);assert.deepEqual(a.body.tool_choice,FIRST_CHOICE);}else assert(!Object.hasOwn(a.body,'tool_choice'));
   const reproduced=inspectResponse({...a.transport,raw:a.rawEnvelope},'offline-inspection-sentinel-only',p.rounds[a.round-1].inputGuard,p.rounds[a.round-1].reservationMicroUSD);for(const [k,v]of Object.entries(reproduced))assert.deepEqual(a[k],v,'receipt-revalidation:'+k);assert.equal(a.complete,true);assert.equal(a.error,null);assert.equal(a.transport.httpStatus,200);
   rounds.push({round:a.round,bodySha256:sha(wire),toolChoice:a.body.tool_choice??null,HTTP:a.transport.httpStatus,requestId:a.transport.requestId,providerModel:JSON.parse(a.rawEnvelope).model,stopReason:a.stopReason,contentTypes:a.content.map(b=>b.type),providerGenerationMs:a.transport.timing.elapsedMs,usage:a.usage,costFromUsageUSD:a.conservativeKnownUSD});cost+=a.conservativeKnownUSD;
  }
  for(const call of r.toolCalls){const saved=await read('tool-'+p.id+'-round-'+call.round+'.json');assert.deepEqual(saved,call);}
  const gaps=SEMANTIC.filter(center=>r.parsed.sections[center].status!=='available').map(center=>({center,status:r.parsed.sections[center].status}));
  const row={session:p.id,target:p.target.key,language:p.target.language,endpointCalls:r.endpointCalls,toolExecutions:r.toolExecutions,condition:r.condition,SDKError:r.sdkResult.error,HTTPOrTransportError:false,rounds,trace:r.trace,parserGaps:gaps,rawAnalysis:r.validation.analysis,sessionMs:r.elapsedMs,semanticReview:'NOT performed by this technical inspection'};rows.push(row);
  endpointCalls+=r.endpointCalls;toolExecutions+=r.toolExecutions;rawSections+=6-gaps.length;if(r.usableMechanismAnalysis)eligibleSections+=6-gaps.length;
 }
 assert.equal(endpointCalls,completion.endpointGenerations);assert.equal(toolExecutions,completion.toolExecutions);assert.equal(rawSections,completion.rawAvailableSections);assert.equal(eligibleSections,completion.conditionEligibleSections);assert.equal(rows.filter(r=>r.condition.met).length,completion.conditionMetSessions);assert(Math.abs(cost-completion.knownEstimatedCostUSD)<1e-12);
 assert.equal(endpointCalls,7);assert.equal(toolExecutions,1);assert.equal(rows.filter(r=>r.condition.met).length,1);assert.equal(rows.find(r=>r.condition.met).session,'05');assert.equal(rawSections,35);assert.equal(eligibleSections,6);
 const summary={version:'required-tool-execution-inspection-1',manifestSha256:EXPECTED,paidCallsByThisInspection:0,sessions:6,endpointGenerations:endpointCalls,HTTP200Responses:7,transportErrors:0,SDKExecutionErrors:0,validJSONFinals:6,toolExecutions,conditionMet:1,directFinalWithoutTool:5,firstRoundChoicePresentAndExact:6,rawSections,conditionEligibleSections:eligibleSections,costFromUsageUSD:cost,actualInvoiceUSD:null,totalBatchMs:completion.elapsedMs,
  observed:'All six initial wires exactly match their approved hashes and carry the same named tool_choice. Five provider responses are text-only end_turn; no tool_use was emitted. Session05 returned tool_use, MCP executed m9/m10, exact tool_result went in round2 and final followed. No missing A/B read explains the other failures: they had zero reads.',
  conclusion:'The requested mandatory choice was not fulfilled in5/6 observed executions. Its presence in accepted JSON did not guarantee enforcement. The local tool and real SDK/provider round-trip worked in1/6, which does NOT prove named forcing caused the call or is reliable.',
  internalCause:'UNKNOWN: these records cannot identify whether upstream parameter handling,per-request backend behavior or model/tool selection caused the non-enforcement. No demonstrated forwarding/stripping defect in the saved request path. Do not invent a provider/model-internal cause.',
  parserIssue:'Separate from tool condition: Clarity session06 begins «La capitolul Claritate», not recognized by frozen parser v3. Text remains in raw; no parser patch or retrospective credit added.',
  limits:'Only1 session/6 cells condition-eligible: not a complete comparative semantic assessment. No retries/fallback/new requests. Historical and current outputs unchanged.',inventory,rows};return summary;
}
function markdown(x){return ['# Consultarea obligatorie — ce s-a executat efectiv','',
 '**Inspecție exclusiv offline.0 apeluri noi.** Au existat6 răspunsuri finale valide JSON, nu5 erori HTTP. Cinci sesiuni au eșuat CONDIȚIA experimentală deoarece au răspuns direct, fără apel al uneltei.','',
 '|Sesiune|Țintă|Apeluri furnizor|Apeluri unealtă|Condiție|Primul stop_reason|','|---|---|---:|---:|---|---|',...x.rows.map(r=>`|${r.session}|${r.target}|${r.endpointCalls}|${r.toolExecutions}|${r.condition.met?'ÎNDEPLINITĂ':'EȘEC — analiză directă'}|${r.rounds[0].stopReason}|`),'',
 '## Solicitarea a fost transmisă?','',
 'Da: toate6 corpuri inițiale sunt identice cu hashurile aprobate, iar dispatch/receipt/session corespund. Fiecare conține exact:','',
 '```json',JSON.stringify(FIRST_CHOICE,null,2),'```','',
 'Toate cele7 răspunsuri au HTTP200 și modelul Llama fixat. Nu există eroare de autentificare,timeout,salvare ori SDK, și nu a fost epuizată limita de3 generații. În sesiunile01/02/03/04/06, plicul brut are numai content.type=text și stop_reason=end_turn. Nu a existat tool_use pe care MCP să-l poată executa. Programul nu a inventat sau extras apeluri din proză și nu a relansat cererile.','',
 '## Traseul real din sesiunea05','',
 '1. Prima cerere a cerut aceeași unealtă prin tool_choice.','2. Providerul a emis tool_use pentru lookup_messages, cu ID-urile m9,m10.','3. MCP a returnat textul exact al lui m9(P2,poziția9) și m10(P1,poziția10).','4. Același tool_result a fost inclus în corpul celei de-a doua cereri, hash7637d3e5c5e3b0c69fafa39a9f6019d4c472e019cc98de651d4c967bb76ffd0e.','5. Providerul a returnat finalul end_turn. Această sesiune îndeplinește condiția tehnică, nu automat criteriul semantic.','',
 '## Ce explică rezultatul','',
 'Nu este contradictoriu: disponibilitatea unei unelte nu garantează că ea este apelată. În configurația testată, nici solicitarea named tool_choice acceptată în request nu a asigurat apelarea. A fost îndeplinită într-o sesiune și neîndeplinită în cinci. Unicul succes arată că unealta și traseul real pot funcționa; nu dovedește că forțarea este implementată/fiabilă universal sau că acel apel s-a datorat parametrului, nu instrucțiunii.','',
 'În verificarea locală a corpurilor/transportului nu a fost identificat un câmp lipsă ori eliminat înainte de trimitere. Din aceste urme NU putem determina cauza internă: tratarea parametrului upstream,comportamentul backendului pe fiecare cerere sau selecția modelului. Acestea rămân posibilități, nu explicații demonstrate.','',
 '## Limite distincte','',
 'Parserul v3 a separat35/36 secțiuni. Claritatea sesiunii06 începe cu «La capitolul Claritate» și rămâne în textul brut, dar nu a fost delimitată automat. Această lipsă NU a produs eșecul consultării și nu este reparată aici.','',
 'Numai6/36 celule aparțin unei sesiuni cu consultare reală completă; nu declarăm întregul lot o măsurare a efectului uneltei. Relectura semantică a noilor texte nu este realizată de această inspecție tehnică. Nu reetichetăm și nu rescriem scoruri.','',
 `Au fost7 generații plătite și1 execuție de unealtă. Durată lot:${(x.totalBatchMs/1000).toFixed(2)}s. Cost calculat din usage și tariful înghețat:${x.costFromUsageUSD.toFixed(8)}USD; factura efectivă nu este confirmată. Fără retry/fallback sau apeluri din audit.`,``,
 '## Concluzie','',
 'Traseul MCP real funcționează în sesiunea05. Obligativitatea NU este garantată pe combinația testată. Nu acceptăm5 analize directe ca rezultate cu consultare și nu lansăm alte apeluri sau schimbări de cod pentru a le transforma în reușite.',''].join('\n');}
export async function write(){const x=await inspect();await mkdir(OUT,{recursive:true});assert.equal((await readdir(OUT)).length,0,'inspection-already-written');const save=async(n,b)=>{const f=await open(join(OUT,n),'wx');try{await f.writeFile(b);}finally{await f.close();}};await save('inspection.json',JSON.stringify(x,null,2)+'\n');await save('report.md',markdown(x));for(const f of x.inventory){const b=await readFile(join(RUN,f.path));assert.equal(sha(b),f.sha256);assert.equal(b.length,f.bytes);}return {report:join(OUT,'report.md'),paidCalls:0,sessions:6,conditionMet:1,directFinalWithoutTool:5,bodyHashesVerified:7};}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await write(),null,2));
