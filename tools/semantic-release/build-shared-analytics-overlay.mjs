// Stage narrow changes over the current six-center Analytics Hosting release. No deploy.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';

assert.equal(process.argv.length,3,'stage directory required');
const stage=resolve(process.argv[2]),prefix='analytics/v1-release/';
const base='https://vibelink3-888ba.web.app/'+prefix;
const old='20261206-semantic-v1',version='20261207-semantic-room-v1';
const sha=data=>createHash('sha256').update(data).digest('hex');
function replace(text,from,to){assert.equal(text.split(from).length,2,'drift: '+from.slice(0,100));return text.replace(from,()=>to);}
async function live(name){
 const res=await fetch(base+name,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
 assert.equal(res.status,200,name);
 return res.text();
}
const files=[];
async function stageFile(name,before,after){
 const path=prefix+name,target=join(stage,'overlay',path);
 await mkdir(dirname(target),{recursive:true});await writeFile(target,after);
 files.push({path,sha256:sha(after),bytes:Buffer.byteLength(after),liveSha256:sha(before)});
}
const baseRelease=await live('release.mjs');
let release=baseRelease;
release=replace(release,"'./summary-reader.mjs'",`'./summary-reader.mjs?v=${version}'`);
release=replace(release,`import { projectSixCenters } from './analysis/indicators/six-centers.mjs?v=${old}';`,
 `import { projectSixCenters,readLatestSemanticFacts,recoverPendingSemanticFact } from './analysis/indicators/six-centers.mjs?v=${version}';`);
release=replace(release,'  let facts = [];','  let facts = [],semanticFacts = [],recoveredAI=false;');
const structure='      facts = (await Promise.all(progress.roomIds.map(id => store.getFacts(id).catch(() => null)))).filter(Boolean);';
release=replace(release,structure,`${structure}
      if(product){
        const status=httpsCallable(getFunctions(getApp(),'us-central1'),'analyzeProductConversationSemanticsV1',{timeout:3500});
        semanticFacts=await readLatestSemanticFacts({sources:progress.sources,owner,
          isCurrent:current,getFacts:id=>store.getFacts(id),recover:consent!==false?async id=>{
            const fact=await recoverPendingSemanticFact({id,owner,store,isCurrent:current,call:async d=>(await status(d)).data});
            if(fact?.productSemanticV2)recoveredAI=true;
            return fact;
          }:null});
      }`);
release=replace(release,'localFacts: facts, consent })','localFacts: facts, semanticFacts, consent })');
release=replace(release,'semanticFacts, consent }) : view };','semanticFacts, consent }) : view, recoveredAI };');
release=replace(release,"{ mode: 'set', enabled: consentState !== true }","{ mode: 'set', enabled: consentState !== true, policy: 'ai-semantic-v2' }");
release=replace(release,
 "    productScope: 'Ascultarea, Exprimarea, Curiozitatea și Flexibilitatea vin din analiza AI a conversațiilor în care ambii participanți au activat-o. Descriu doar răspunsurile tale evaluabile, nu persoana ta.',",
 "    productScope: 'Centrele AI folosesc până la trei conversații recente cu rezultate AI valide pe acest dispozitiv. Reciprocitatea și Ritmul rămân pe primele trei conversații eligibile.',");
release=replace(release,
 "    productScope: 'Listening, Expression, Curiosity and Flexibility come from the AI analysis of conversations where both participants turned it on. They describe only your evaluable replies, not you as a person.',",
 "    productScope: 'AI centers use up to the three most recent conversations with valid AI results on this device. Reciprocity and Rhythm still use the first three eligible conversations.',");
for(const [before,after] of [
 ['VibeLink nu salvează textul; rămân doar numerele, criptate pe acest dispozitiv.',
  'VibeLink nu salvează textul. Fiecare participant are 24 de ore să preia numerele proprii, care se salvează criptat pe dispozitiv. După preluare sau expirare, numerele sunt șterse de pe server.'],
 ['VibeLink does not store the text; only the numbers remain, encrypted on this device.',
  'VibeLink does not store the text. Each participant has 24 hours to retrieve their own numbers, which are saved encrypted on their device. The server deletes the numbers after retrieval or expiry.'],
])release=replace(release,before,after);
release=replace(release,"    aiError: 'Setarea nu poate fi încărcată acum.',",
 "    aiReconsent: 'Confirmă din nou: de acum, rezultatele tale numerice sunt păstrate temporar pe server până le preiei pe dispozitiv.', aiSaved: 'Analiza AI a fost salvată pe acest dispozitiv.',\n    aiError: 'Setarea nu poate fi încărcată acum.',");
release=replace(release,"    aiError: 'The setting cannot be loaded right now.',",
 "    aiReconsent: 'Please confirm again: your numeric results are now temporarily held on the server until your device retrieves them.', aiSaved: 'The AI analysis was saved on this device.',\n    aiError: 'The setting cannot be loaded right now.',");
release=replace(release,"      status.textContent = data?.available === false ? copy.aiClosed : '';",
 "      status.textContent = data?.available === false ? copy.aiClosed : data?.reconsentRequired === true ? copy.aiReconsent : '';");
release=replace(release,"  const details = add(root, 'section', null, 'direct-analysis-window');",
 `  const savedNotice=product?add(root,'p','', 'ai-semantic-saved'):null;
  savedNotice?.setAttribute('role','status');
  const details = add(root, 'section', null, 'direct-analysis-window');`);
release=replace(release,'      render(phase, result?.view);',
 `      render(phase, result?.view);
      if(savedNotice&&phase==='ready'&&result?.recoveredAI)savedNotice.textContent=copy.aiSaved;
      if(savedNotice&&['denied','signed-out'].includes(phase))savedNotice.textContent='';`);
await stageFile('release.mjs',baseRelease,release);

const reader=await live('summary-reader.mjs');
let writer=replace(reader,'// Reader for the existing encrypted facts format, with no chat/message stores,',
 `import {readSemanticV2Summary} from './analysis/indicators/semantic-v2-summary.mjs?v=${version}';
// Existing encrypted facts only; no transcript access, key creation or upgrades.`);
writer=replace(writer,'// key creation, upgrades, or writes. Opening an unknown DB aborts the upgrade.','// Opening an unknown DB aborts the upgrade.');
writer=replace(writer,"      close() { database.close(); },",`      async attachSemanticV2(roomId,summary) {
        if(!idPattern.test(roomId)||!current())return false;
        const row=await result(database.transaction('facts','readonly').objectStore('facts').get(roomId));
        if(!row||row.roomId!==roomId||!current())return false;
        const additionalData=encode(\`vibelink-facts-v1\\0\${uid}\\0\${roomId}\`);
        const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData},key,row.ciphertext);
        const facts=JSON.parse(new TextDecoder().decode(bytes));
        if(!current()||facts?.schemaVersion!==1||facts.roomId!==roomId||facts.status!=='factual-only'||
           facts.productSemanticPendingV1!==true||facts.productSemanticV2)return false;
        const verified=readSemanticV2Summary(summary,{roomId,owner:uid,maxMessages:facts.coverage?.messages});
        if(!verified)return false;
        facts.productSemanticV2=verified;delete facts.productSemanticPendingV1;
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,encode(JSON.stringify(facts))));
        if(!current())return false;
        const tx=database.transaction('facts','readwrite'),store=tx.objectStore('facts');
        return new Promise((resolve,reject)=>{
          let updated=false;
          tx.oncomplete=()=>resolve(updated);tx.onabort=tx.onerror=()=>reject(new Error('local-summary-write-failed'));
          const existing=store.get(roomId);
          existing.onsuccess=()=>{
            const currentRow=existing.result;
            if(!current()||!currentRow||currentRow.iv.length!==row.iv.length||!currentRow.iv.every((b,i)=>b===row.iv[i]))return;
            store.put({roomId,iv,ciphertext});updated=true;
          };
        });
      },
      close() { database.close(); },`);
await stageFile('summary-reader.mjs',reader,writer);
for(const name of ['six-centers.mjs','semantic-v2-summary.mjs']){
 const path='analysis/indicators/'+name;
 const input=await readFile(new URL('../../frontend/'+path,import.meta.url),'utf8');
 await stageFile(path,await live(path),name==='six-centers.mjs'?replace(input,
  "from './semantic-v2-summary.mjs';",`from './semantic-v2-summary.mjs?v=${version}';`):input);
}
const gate=await live('gate.mjs');
await stageFile('gate.mjs',gate,replace(gate,`import('./release.mjs?v=${old}')`,`import('./release.mjs?v=${version}')`));
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({version,files},null,2)+'\n');
console.log(JSON.stringify({version,files:files.length,stage}));
