// Deterministic presentation, NEVER a second semantic model/filter or a label predictor.
import {auditLiteralCitations} from './literal-citations.mjs';
export const SEMANTIC=['clarity','continuity','listening','expression','repair','reflection'];
export const NAMES={clarity:'Claritate',continuity:'Continuitate',listening:'Ascultare',expression:'Exprimare',repair:'Clarificare',reflection:'Reflecție',reciprocity:'Reciprocitate',rhythm:'Ritm'};

export function splitSix(analysis,messages){
 if(typeof analysis!=='string')return{status:'no-usable-analysis',sections:Object.fromEntries(SEMANTIC.map(c=>[c,{status:'technical-unavailable',fragments:[]}]))};
 const audit=auditLiteralCitations(analysis,messages),headings=[];
 const regex=/(?:La (?:centrul|centru) de |La |În ceea ce privește |Referitor la |Pentru |Din punct de vedere al |În sfârșit, la nivelul )(claritate(?:a)?|continuitate(?:a)?|continuității|ascultare(?:a)?|exprimare(?:a)?|exprimării|clarificare(?:a)?|clarificării|reflecție|reflecția|reflecției)|(?:^|\n)\s*(?:\*\*)?(Claritate|Continuitate|Ascultare|Exprimare|Clarificare|Reflecție)(?:\*\*)?\s*:|(?<!\p{L})(Claritatea|Continuitatea|Ascultarea|Exprimarea|Clarificarea|Reflecția)(?= este)/giu;
 for(const m of analysis.matchAll(regex)){
  if(audit.occurrences.some(q=>m.index>=q.analysisStartUTF16&&m.index<q.analysisEndUTF16))continue;
  const before=analysis.slice(0,m.index).trimEnd().replace(/["'»”’]+$/u,'');
  if(before&&!/[.!?]$/u.test(before)&&!/^\s*$/u.test(analysis.slice(analysis.lastIndexOf('\n',m.index-1)+1,m.index)))continue;
  const w=(m[1]??m[2]??m[3]).toLowerCase(),center=w.startsWith('clarific')?'repair':w.startsWith('clarit')?'clarity':w.startsWith('continuit')?'continuity':w.startsWith('ascult')?'listening':w.startsWith('exprim')?'expression':'reflection';
  headings.push({center,start:m.index});
 }
 const chunks=headings.map((h,i)=>({...h,end:headings[i+1]?.start??analysis.length,text:analysis.slice(h.start,headings[i+1]?.start??analysis.length)}));
 const sections=Object.fromEntries(SEMANTIC.map(center=>{const fragments=chunks.filter(x=>x.center===center);return[center,{status:fragments.length===1?'available':fragments.length?'ambiguous-duplicate-sections':'center-not-delimited',fragments}];}));
 return{status:SEMANTIC.every(c=>sections[c].status==='available')?'all-six-delimited':'attribution-incomplete-or-ambiguous',sections,
  unassignedPreamble:analysis.slice(0,headings[0]?.start??analysis.length),citationAudit:audit,semanticCorrectness:'not-inferred'};
}

export function presentAll(conversations,targets,requests,results,structural,{finished=false}={}){
 if(new Set(requests.map(q=>q.id)).size!==requests.length||new Set(targets.map(t=>t.key)).size!==targets.length)throw Error('duplicate-presentation-input');
 if(Array.isArray(results)&&new Set(results.map(r=>r.request)).size!==results.length)throw Error('duplicate-result-no-last-write-wins');
 const byId=results instanceof Map?results:new Map(results.map(r=>[r.request,r]));
 for(const[id,r]of byId){const q=requests.find(q=>q.id===id);if(!q||r.request!==id||r.target!==q.target||r.conversationId!==q.conversationId||r.participant!==q.author)throw Error('foreign-or-mismatched-presentation-result');}
 const presentations=[];
 for(const conv of conversations)for(const participant of ['P1','P2']){
  const own=targets.filter(t=>t.conversationId===conv.id&&t.author===participant),analyses=[];
  const entries=own.map(t=>{const q=requests.find(q=>q.target===t.key),r=byId.get(q.id),parsed=r?.usableAnalysis?splitSix(r.analysis,t.prefix):null;
   analyses.push({target:t.key,request:q.id,completeReply:r?.completeReply??false,JSONStatus:r?.jsonValidation?.status??'not-received',
    transport:r?.transport??null,rawReply:r?.reply??null,analysis:r?.analysis??null,parsed,sourceMessageIds:t.eligible_ids});return{t,q,r,parsed};});
  const centers=Object.fromEntries(SEMANTIC.map(center=>[center,{kind:'semantic-prose',planned:own.length,records:entries.map(({t,q,r,parsed})=>({target:t.key,request:q.id,
   status:!r?(finished?'not-attempted':'pending'):!r.usableAnalysis?'technical-unavailable':parsed.sections[center].status,
   fragments:parsed?.sections[center].fragments??[],analysisRef:t.key,reviewLabel:null,semanticReview:'pending-not-automatically-scored'})),
   semanticAcceptance:false}]));
  const st=structural.find(x=>x.conversationId===conv.id&&x.participant===participant);
  centers.reciprocity={kind:'local-structural-facts',provenance:st.provenance,observations:st.observations.reciprocity,
   denominator:{messages:conv.messages.length,turns:conv.targets.length},independentArithmeticAgreement:st.independentArithmeticAgreement,interpretationAccepted:false,score:null};
  centers.rhythm={kind:'local-structural-facts',provenance:st.provenance,observations:st.observations.rhythm,
   denominator:{activePositiveTransitions:st.observations.rhythm.activePositiveTransitions,ownReplies:st.observations.reciprocity.self.activeReplies},
   noReadingOrAvailabilityInference:true,missingTimestampControl:st.missingTimestampControl,interpretationAccepted:false,score:null};
  presentations.push({conversationId:conv.id,language:conv.language,participant,plannedContributions:own.length,centers,analyses,productScoresEnabled:false});
 }
 const total=targets.length*6,all=presentations.flatMap(p=>SEMANTIC.flatMap(c=>p.centers[c].records));
 return{version:'full-eight-deterministic-presentation-1',filterApplied:false,extraSynthesisCalls:0,plannedConversations:conversations.length,plannedContributions:targets.length,
  plannedSemanticJudgments:total,structuralIncludedInSemanticDenominator:false,
  coverage:{receivedResults:byId.size,completeReplies:[...byId.values()].filter(r=>r.completeReply).length,usableAnalyses:[...byId.values()].filter(r=>r.usableAnalysis).length,
   delimitedSemanticSections:all.filter(r=>r.status==='available').length,unattributedOrUnavailable:all.filter(r=>r.status!=='available').length},
  participants:presentations,semanticCorrectness:'requires-separate-rubric-review',productAccepted:false};
}

export function presentationMarkdown(view){
 const lines=['# Analiza completă QA — opt centre, fără filtrare','',
  'Textul semantic este produs de model și reunit determinist, NU o referință sau o validare semantică. Nu sunt prezise etichete prin regex. Relectura rubricilor este separată. Timpii structurali sunt sintetici din fixture-ul QA, nu trimitere/citire/disponibilitate reală.',
  '', 'Numitor semantic: '+view.plannedSemanticJudgments+' judecăți pentru '+view.plannedContributions+' contribuții. Reciprocitatea/Ritmul sunt excluse din procentul semantic. Secțiuni delimitate mecanic: '+view.coverage.delimitedSemanticSections+'/'+view.plannedSemanticJudgments+'.',''];
 for(const p of view.participants){
  lines.push('## '+p.conversationId+' — '+p.participant,'','Contribuții planificate: '+p.plannedContributions+'.');
  for(const c of SEMANTIC){lines.push('### '+NAMES[c],'');for(const r of p.centers[c].records){lines.push('**'+r.target+'** — '+r.status);
   for(const f of r.fragments)lines.push('',f.text);if(!r.fragments.length)lines.push('Textul nu este disponibil/atribuit sigur acestui centru; nu înseamnă abținere semantică.');lines.push('');}}
  const rec=p.centers.reciprocity,ry=p.centers.rhythm;
  lines.push('### Reciprocitate','',rec.provenance,'',JSON.stringify(rec.observations,null,2),
   '', 'Numitori: '+JSON.stringify(rec.denominator)+'. Fără interpretare de calitate sau scor.',
   '', '### Ritm','',JSON.stringify(ry.observations,null,2),
   '', 'Numitori: '+JSON.stringify(ry.denominator)+'. Timpi sintetici de trimitere; nu arată citirea, disponibilitatea sau personalitatea. Dacă timestampurile lipsesc, controlul calculatorului întoarce indisponibilitate, nu zero.','');
  const problem=p.analyses.filter(a=>a.parsed?.status!=='all-six-delimited');
  if(problem.length){lines.push('### Analize brute neseparate integral','');for(const a of problem)lines.push('**'+a.target+'**','',a.analysis??a.rawReply??'[niciun răspuns utilizabil]','');}
 }
 return lines.join('\n');
}
