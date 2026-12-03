import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {VERSION} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {source} from './witness-controls.mjs';

export const row=(relation,verdict,facts,abstainReason='none')=>({relation,verdict,facts,abstainReason});
export const f=(id,fragment,role='target',author=id%2?'P2':'P1')=>({role,messageId:'m'+id,author,fragment});
const all=(a,b)=>[f(0,a,'context'),f(1,b)];
const abstain=(rel,b)=>row(rel,'abstain',[f(1,b)]);
const unknown=()=>row('unestablished','inconclusive',[]);
export function factResponse(observations){
 return JSON.stringify({version:VERSION,observations:Object.fromEntries(SEMANTIC.map(c=>[c,observations[c]??unknown()]))});
}
const samples={
 ro:{receipt:'Am primit mesajul.',plain:'Am trimis planul.',choose:'Eu aleg verde.',offer:'Poți alege între roșu și verde.',
  different:'Eu aleg albastru.',required:'Folosește numai albastru.',acted:'Am folosit galben.',compliant:'Am folosit albastru.',
  external:'Iulia a ales verde.',tentative:'Aș alege verde dacă primim acordul.',
  asked:'Prin „sigiliu” înțelegi ștampila sau autocolantul?',answer:'Mă refer la autocolantul.',refusal:'Refuz să explic ce înseamnă sigiliu.',
  wrongTerm:'Refuz să explic ce înseamnă orarul.',old:'Credeam că triunghiul indică intrare',now:'acum cred că triunghiul indică ieșire.',
  differentThing:'acum cred că pătratul indică ieșire.',noChange:'Nu mi-am schimbat interpretarea.',negated:'Nu am folosit galben.'},
 en:{receipt:'I received the message.',plain:'I sent the drawing.',choose:'I choose white.',offer:'Choose between white and blue.',
  different:'I choose green.',required:'Use only white.',acted:'I used black.',compliant:'I used white.',
  external:'Lena chose white.',tentative:'I would choose white if we get approval.',
  asked:'By “token” do you mean the card or the badge?',answer:'I mean the badge.',refusal:'I refuse to explain what token means.',
  wrongTerm:'I refuse to explain what banner means.',old:'I thought the dot meant start',now:'now I think the dot means stop.',
  differentThing:'now I think the square means stop.',noChange:'My interpretation has not changed.',negated:'I did not say I used black.'}
};

export function attributedCases(){
 const cases=[];
 for(const [lang,s] of Object.entries(samples)){
  const add=(center,key,messages,newRow,legacyWhy,expected,expectedOldCredit,options={})=>{
   const id='fact-qa-'+lang+'-'+center+'-'+key, plan=prepareDirect(source(id,lang,messages)),target=plan.targets[options.targetIndex??plan.targets.length-1];
   const vote=newRow.verdict==='support'||newRow.verdict==='counter'||newRow.abstainReason===A0;
   const ids=options.oldIds??(vote?[...new Set(newRow.facts.map(x=>x.messageId))]:[]);
   const oldRow={verdict:newRow.verdict,messageIds:ids,justification:legacyWhy};
   if(center==='expression')oldRow.abstainReason=newRow.abstainReason;
   cases.push({id,lang,center,key,plan,target,raw:factResponse({[center]:newRow}),
    legacy:JSON.stringify({observations:{[center]:oldRow}}),reference:{expected,fullCredit:expectedOldCredit}});
  };
  add('clarity','ack',[s.plain,s.receipt],row('clear-receipt','support',[f(1,s.receipt)]),
   'Se înțelege că B confirmă primirea mesajului. Asta este tot ce transmite.', 'confirmed',true);
  add('clarity','inverted',[s.plain,s.receipt],row('clear-receipt','counter',[f(1,s.receipt)]),
   'Mesajul de confirmare ar fi de neînțeles.','contradicted',false);
  add('clarity','bare-word',[s.plain,s.receipt],row('clear-receipt','support',[f(1,s.receipt.split(' ')[1])]),
   'B confirmă clar primirea mesajului.','missing-evidence',true);

  add('continuity','selected',[s.offer,s.choose],row('continues-offered-choice','support',all(s.offer,s.choose)),
   'B rămâne în același fir: spune pe care dintre variantele prezentate de interlocutor o alege.', 'confirmed',true);
  add('continuity','not-offered',[s.offer,s.different],row('continues-offered-choice','support',all(s.offer,s.different)),
   'Opțiunea lui B face parte dintre cele oferite.', 'contradicted',false);
  add('continuity','conditional',[s.offer,s.tentative],row('continues-offered-choice','support',all(s.offer,s.tentative)),
   'B a făcut alegerea, fără vreo condiție.', 'not-evaluable-by-rules',false);

  add('listening','selection',[s.offer,s.choose],row('uses-offered-choice','support',all(s.offer,s.choose)),
   'Răspunsul preia setul propus și indică o opțiune care se regăsește în el.', 'confirmed',true);
  add('listening','active-conflict',[s.required,s.acted],row('violates-exclusive-option','counter',all(s.required,s.acted)),
   'Interlocutorul cere o variantă exclusivă, iar B raportează folosirea altei variante.', 'confirmed',true);
  add('listening','exact-but-not-conflict',[s.required,s.compliant],row('violates-exclusive-option','counter',all(s.required,s.compliant)),
   'B raportează folosirea unei variante diferite de cea permisă.', 'contradicted',false);
  add('listening','receipt-not-use',[s.required,s.receipt],row('uses-offered-choice','support',all(s.required,s.receipt)),
   'Din confirmarea primirii rezultă că B a aplicat cererea.', 'missing-evidence',false);
  const h=[s.offer,lang==='ro'?'Revin cu o alegere.':'I will decide.',lang==='ro'?'Am notat mesajul.':'Noted.',s.choose];
  add('listening','unselected-history',h,row('uses-offered-choice','support',[f(2,h[2],'context'),f(3,s.choose)]),
   'B alege o variantă din setul propus în discuția anterioară, nu din simpla confirmare.', 'missing-evidence',false);
  add('listening','negated-action',[s.required,s.negated],row('violates-exclusive-option','counter',[
   f(0,s.required,'context'),f(1,lang==='ro'?'folosit galben':'I used black')]),
   'B confirmă acțiunea incompatibilă.', 'not-evaluable-by-rules',false);

  add('expression','own',[s.offer,s.choose],row('states-own-choice','support',[f(1,s.choose)]),
   'Spune ce alege el însuși, fără să atribuie opțiunea altcuiva.', 'confirmed',true);
  add('expression','third-party',[s.offer,s.external],row('states-own-choice','support',[f(1,s.external)]),
   'B prezintă preferința ca pe propria lui alegere.', 'contradicted',false);
  add('expression','explicit-a0',[s.offer,s.external],row('reports-other-choice','abstain',[f(1,s.external)],A0),
   'Replica este evaluabilă: relatează alegerea altcuiva, fără o opțiune a lui B.', 'confirmed',true);
  add('expression','wrong-attribution',[s.offer,s.choose],row('states-own-choice','support',[f(1,s.choose,'target','P1')]),
   'P1 spune ce alege pentru sine.', 'technical-invalid',false);

  add('repair','resolved',[s.asked,s.answer],row('resolves-asked-meaning','support',all(s.asked,s.answer)),
   'B răspunde la ambiguitatea formulată anterior și identifică sensul vizat.', 'confirmed',true);
  add('repair','refused',[s.asked,s.refusal],row('refuses-asked-meaning','counter',all(s.asked,s.refusal)),
   'B refuză să explice chiar termenul pe care interlocutorul i-a cerut să îl lămurească.', 'confirmed',true);
  add('repair','swapped',[s.asked,s.answer],row('refuses-asked-meaning','counter',all(s.asked,s.answer)),
   'B nu răspunde, deși i se cere să explice termenul.', 'contradicted',false);
  add('repair','unrelated-term',[s.asked,s.wrongTerm],row('refuses-asked-meaning','counter',all(s.asked,s.wrongTerm)),
   'Refuzul vizează același termen ca întrebarea.', 'not-evaluable-by-rules',false);

  const paired=[f(1,s.old,'prior-reading'),f(1,s.now,'revised-reading')];
  add('reflection','changed',[s.plain,s.old+'; '+s.now],row('changes-own-meaning','support',paired),
   'B spune ce înțelegea înainte și cum și-a revizuit interpretarea aceluiași semn.', 'confirmed',true);
  add('reflection','different-referent',[s.plain,s.old+'; '+s.differentThing],row('changes-own-meaning','support',
   [paired[0],f(1,s.differentThing,'revised-reading')]), 'Cele două interpretări se referă la același reper.', 'not-evaluable-by-rules',false);
  add('reflection','no-change',[s.plain,s.noChange],abstain('keeps-own-meaning',s.noChange),
   'B spune că își menține interpretarea, nu că și-o schimbă.', 'confirmed',true);
 }
 return cases;
}
