// Same existing QA page; no provider connection, credentials or auto-inference.
const root='/output/private-evaluation/2026-10-28-deepinfra-postanalysis-1/';
const section=document.createElement('section');section.id='deepinfra-postanalysis';
const title=document.createElement('h2');title.textContent='Analiză după conversație — DeepInfra, numai QA fictivă';
const note=document.createElement('p');note.textContent='Llama 3.3 70B Turbo. Pornirea plătită se face explicit din terminalul local; nicio cheie în browser. Plafon aprobat: 1 USD. Nicio conversație reală și niciun scor de produs.';
const button=document.createElement('button');button.textContent='Citește pregătirea / rezultatele QA salvate';
const result=document.createElement('pre');result.textContent='Nicio inferență pornește prin deschiderea paginii sau apăsarea acestui buton.';
button.onclick=async()=>{button.disabled=true;try{
 const p=await fetch(root+'plan.json',{cache:'no-store'});if(!p.ok)throw Error('Pregătirea offline nu este disponibilă.');
 const plan=await p.json();let results=null;
 const r=await fetch(root+'results.json',{cache:'no-store'});if(r.ok)results=await r.json();
 result.textContent=JSON.stringify({model:plan.model,scope:plan.scope,approvedBudgetUSD:plan.approvedBudgetUSD,
  results:results??'Nu există rezultate API. Configurarea secretului și pornirea explicită sunt necesare.',
  manualCommand:'node tools/qa/deepinfra-postanalysis/run.mjs --paid-qa',
  structural:'Calculatoarele existente rămân neschimbate; acest lot A+B nu are timestampuri reale.'},null,2);
 }catch(e){result.textContent=e.message;}finally{button.disabled=false;}};
section.append(title,note,button,result);document.body.append(section);
