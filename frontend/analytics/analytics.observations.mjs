// Shared factual copy for the real Analytics route and the existing QA page.
export function formatEightCenterObservation(center,language='ro'){
 const en=language==='en';if(!center||!center.observedSessions)return en?'Local observations unavailable; missing data are not zero.':'Observații locale indisponibile; datele lipsă nu înseamnă zero.';
 const missing=center.missingSessions?(en?` ${center.missingSessions} sessions lack these observations.`:` ${center.missingSessions} conversații nu au aceste observații.`):'';
 if(center.mixedConfigurations&&center.groups?.length>1){
  const groups=center.groups.map((g,i)=>{
   let view={...center,...g,mixedConfigurations:false,groups:undefined,missingSessions:0};
   if(center.kind==='structural'){
    const a=g.aggregate;view.observedSessions=a.observedSessions;
    view.observations=center.id==='reciprocity'?{selfTurns:a.totals.selfTurns,partnerTurns:a.totals.partnerTurns,selfMessages:a.totals.selfMessages,partnerMessages:a.totals.partnerMessages}:
     {activePositiveTransitions:a.totals.activePositiveTransitions,excludedInactive:a.totals.inactiveCrossSpeakerBoundaries,simultaneous:a.totals.simultaneousCrossSpeakerBoundaries,timing:a.timing};
    view.denominator={turns:a.totals.selfTurns+a.totals.partnerTurns,messages:a.totals.selfMessages+a.totals.partnerMessages};
   }
   const identity=g.binding?`${g.binding.policy.id}; ${g.binding.bindingDigest.slice(0,12)}`:'legacy-unbound';
   return `${i+1}. ${identity}. ${formatEightCenterObservation(view,language)}`;
  });
  return (en?'Separate configurations; no combined semantic value. ':'Configurații separate; fără valoare semantică combinată. ')+groups.join(' ')+missing;
 }
 if(center.kind==='semantic'){
  const c=center,negative=c.activeLabels.includes('counter')?(en?`, counter ${c.counter}`:`, contrazice ${c.counter}`):'';
  const reasons=Object.entries(c.technicalReasons).map(([r,n])=>`${r}: ${n}`).join(', ');
  return (en?`${c.opportunities} of your opportunities: support ${c.support}${negative}; ${c.abstentions} abstentions; ${c.technical} technically unavailable.`:
   `${c.opportunities} oportunități ale tale: susține ${c.support}${negative}; ${c.abstentions} abțineri; ${c.technical} neanalizabile tehnic.`)+
   (reasons?' '+reasons+'.':'')+(en?' Candidate observations, not a validated score.':' Observații candidate, nu un scor validat.')+
   (c.binding?(en?' Policy: ':' Politică: ')+c.binding.policy.id+'.':(en?' Legacy result without full artifact binding.':' Rezultat vechi fără legături complete la artefacte.'))+
   (c.mixedModels?(en?' Multiple model versions; no combined score.':' Versiuni diferite de model; fără scor combinat.'):'')+missing;
 }
 const o=center.observations;
 if(center.id==='reciprocity')return (en?`Your/partner turns: ${o.selfTurns}/${o.partnerTurns}; total ${center.denominator.turns}. Messages: ${o.selfMessages}/${o.partnerMessages}. These counts do not establish interaction quality.`:
  `Ture proprii/partener: ${o.selfTurns}/${o.partnerTurns}; total ${center.denominator.turns}. Mesaje: ${o.selfMessages}/${o.partnerMessages}. Numărătorile nu stabilesc calitatea reciprocității.`)+missing;
 const sessions=o.timing.sessions.filter(r=>r.pooled?.samples>0),values=sessions.slice(0,3).map(r=>`${r.pooled.medianMs} ms (n=${r.pooled.samples})`).join('; ');
 return (en?`${o.activePositiveTransitions} positive intervals; ${o.excludedInactive} long gaps excluded; ${o.simultaneous} simultaneous boundaries. Session medians: ${values||'unavailable'}. No pooled median. Send timing does not establish availability or coordination.`:
  `${o.activePositiveTransitions} intervale pozitive; ${o.excludedInactive} pauze lungi excluse; ${o.simultaneous} granițe simultane. Mediane pe conversații: ${values||'indisponibile'}. Fără mediană cumulată. Timpii trimiterii nu dovedesc disponibilitatea sau coordonarea.`)+missing;
}

export function formatCenterAvailability(value,language='ro'){
 const en=language==='en',reason=value?.reason??'source-unavailable';
 if(value?.kind==='structural'&&['accepted','verified-arithmetic'].includes(value.arithmeticAcceptance?.status)){
  const complete=value.arithmeticAcceptance.status==='accepted';
  return en?(complete?'Factual arithmetic and QA flow verified. Quality interpretation remains unvalidated.':
   'Arithmetic verified on controlled cases; real QA flow pending. Quality interpretation remains unvalidated.'):
   (complete?'Aritmetică factuală și flux QA verificate. Interpretarea calității rămâne nevalidată.':
   'Aritmetică verificată pe cazuri controlate; fluxul QA real este în așteptare. Interpretarea calității rămâne nevalidată.');
 }
 const copy={
  'legacy-unbound':['Rezultat vechi fără contract complet; indicator indisponibil.','Legacy result without complete binding; indicator unavailable.'],
  'binding-incompatible':['Contractul artefactului este incompatibil; indicator indisponibil.','Artifact binding is incompatible; indicator unavailable.'],
  'mixed-configurations':['Politici sau versiuni diferite; rezultatele sunt prezentate separat, fără scor combinat.','Different policies or versions; separate results, no combined score.'],
  'source-unavailable':['Date indisponibile; nu înseamnă zero.','Data unavailable; this is not zero.'],
  'acceptance-not-accepted':['Raportul legat de acest centru nu îndeplinește acceptarea; fără scor validat.','The report bound to this center does not meet acceptance; no validated score.'],
 };
 if(copy[reason])return copy[reason][en?1:0];
 if(reason.startsWith('acceptance-report-'))return en?'Acceptance report missing or incompatible; indicator unavailable.':'Raport de acceptare lipsă sau incompatibil; indicator indisponibil.';
 if(reason.startsWith('interpretation-')||reason.startsWith('arithmetic-'))return en?'Factual observations only; structural/interpretation report is unavailable.':'Doar observații factuale; raportul structural/de interpretare este indisponibil.';
 return en?'Analytics mapping is not validated; numeric indicator unavailable.':'Maparea Analytics nu este validată; indicator numeric indisponibil.';
}
