const identity=x=>typeof x==='string'&&/^[a-f0-9]{64}$/u.test(x);

// The backend must pin at enrollment one pseudonymous key and one analysis
// ID per distinct consenting participant. Neither is published in the summary.
// Never substitute a later, successful analysis for an enrolled failure.
export function pilotSummary({cohort,completed,expectedSize=100}){
 if(!Array.isArray(cohort)||cohort.length!==expectedSize||cohort.some(x=>!identity(x.participantKey)||!identity(x.analysisKey))||
  new Set(cohort.map(x=>x.participantKey)).size!==expectedSize||new Set(cohort.map(x=>x.analysisKey)).size!==expectedSize)
  throw Error('invalid-frozen-pilot-cohort');
 const enrolled=new Map(cohort.map(x=>[x.participantKey,x.analysisKey])),reports=new Map();
 for(const row of completed){
  if(enrolled.get(row.participantKey)!==row.analysisKey||reports.has(row.participantKey))throw Error('foreign-or-duplicate-pilot-result');
  if(typeof row.memoryVersion!=='string'||!row.memoryVersion||!Array.isArray(row.rows)||!row.rows.length||
   row.rows.some(r=>!Array.isArray(r.first)||!Array.isArray(r.final)||r.first.length!==6||r.final.length!==6))throw Error('invalid-pilot-result-shape');
  reports.set(row.participantKey,row);
 }
 const aggregate=phase=>{
  let integral=0,technicalCells=0,unverifiedCells=0,confirmedPartialCells=0,semanticErrorCells=0,technicalAnalyses=0,unverifiedAnalyses=0;
  for(const a of reports.values()){
   const all=a.rows.flatMap(r=>r[phase]).map(x=>x.grade);
   if(all.every(x=>x.score===1))integral++;
   if(all.some(x=>x.status.startsWith('technical-')))technicalAnalyses++;
   if(all.some(x=>x.status==='unverified'))unverifiedAnalyses++;
   for(const x of all){
    if(x.status.startsWith('technical-'))technicalCells++;
    if(x.status==='unverified')unverifiedCells++;
    if(x.score===0.5)confirmedPartialCells++;
    if(x.score===0)semanticErrorCells++;
   }
  }
  return {integral,technicalAnalyses,unverifiedAnalyses,technicalCells,unverifiedCells,confirmedPartialCells,semanticErrorCells,
   denominator:expectedSize,missingAnalyses:expectedSize-reports.size};
 };
 const versions=Object.fromEntries([...new Set([...reports.values()].map(r=>r.memoryVersion))]
  .map(version=>[version,[...reports.values()].filter(r=>r.memoryVersion===version).length]));
 return {reportReady:cohort.length===expectedSize,cohortSize:expectedSize,received:reports.size,before:aggregate('first'),after:aggregate('final'),versions,
  adaptive:Object.keys(versions).length>1,latestVersionQualityEstablished:false,requiresSeparateFrozenEvaluation:true,activateProduct:false};
}

// Backend-only service. The caller injects authorization based on the
// verified operator/service principal, never a role in the request body.
// Storage retains only QA grades/version, not any utterance or justification.
export function createPilotReportService({store,authorize,now=Date.now}){
 if(typeof authorize!=='function'||typeof store?.transact!=='function')throw Error('invalid-pilot-report-service');
 async function allowed(principal,action){if(await authorize(principal,action)!==true)throw Error('pilot-report-operator-required');}
 async function initialize(principal,cohort,closeAtMs){
  await allowed(principal,'cohort.freeze');pilotSummary({cohort,completed:[]});
  if(!Number.isSafeInteger(closeAtMs)||closeAtMs<=now())throw Error('invalid-pilot-close-deadline');
  return await store.transact(async tx=>{
   if(await tx.get('cohort'))throw Error('pilot-cohort-already-frozen');
   tx.set('cohort',{cohort:structuredClone(cohort.map(({participantKey,analysisKey})=>({participantKey,analysisKey}))),closeAtMs,closed:false});
  });
 }
 async function update(principal,input){
  await allowed(principal,input?'cohort.record':'cohort.close-scheduled');
  return store.transact(async tx=>{
   const state=await tx.get('cohort');if(!state)throw Error('pilot-cohort-not-frozen');
   if(state.closed){if(input)throw Error('pilot-report-already-closed');return tx.get('report');}
   if(input&&now()>=state.closeAtMs)throw Error('pilot-enrollment-window-ended');
   const current=(await tx.get('results'))?.completed??[];
   const slim=input?{participantKey:input.participantKey,analysisKey:input.analysisKey,memoryVersion:input.memoryVersion,
    rows:input.rows.map(row=>Object.fromEntries(['first','final'].map(phase=>[phase,row[phase].map(({grade})=>({
     grade:{score:grade.score,status:grade.status},
    }))])))}:null;
   const completed=slim?[...current,slim]:current,summary=pilotSummary({cohort:state.cohort,completed});
   if(input)tx.set('results',{completed});
   if(completed.length===state.cohort.length||!input&&now()>=state.closeAtMs){
    const final={...summary,closedAtMs:now(),closeReason:completed.length===state.cohort.length?'all-enrolled-received':'scheduled-deadline'};
    tx.set('report',final);tx.set('cohort',{...state,closed:true});return final;
   }
   return {pending:true,received:completed.length,denominator:state.cohort.length};
  });
 }
 return {initialize,record:(p,a)=>update(p,a),scheduledClose:p=>update(p,null)};
}
