import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

export const namespace='home/encrypted-v1/';
const sdk='/'+namespace+'e2ee/conversation-e2ee.mjs';
const version='20261204-encrypted-home';
const bytes=x=>Buffer.from(x);
export function one(text,from,to){
  assert.equal(text.split(from).length,2,'Unexpected source anchor: '+from.slice(0,100));
  return text.replace(from,()=>to);
}
function range(text,start,end,insert=''){
  const a=text.indexOf(start),b=text.indexOf(end,a+start.length);
  assert(a>=0&&b>a&&text.indexOf(start,a+start.length)===-1,'Unexpected source region: '+start);
  return text.slice(0,a)+insert+text.slice(b);
}
const eol=s=>s.replace(/\r\n/gu,'\n');

export function patchLiveHome(source){
  const nl=source.includes('\r\n')?'\r\n':'\n';
  const added=[
    `import {prepareEncryptedHome} from './encrypted-v1/entry.mjs?v=${version}';`,
    "import {app as encryptedHomeApp} from '../login/firebase-config.js';",
    'const encryptedHome = await prepareEncryptedHome({app:encryptedHomeApp, auth});',
  ];
  const marker='const AppConfig = {';
  let patched=one(source,marker,added.join(nl)+nl+nl+marker);
  patched=one(patched,'        ChatController.init(() => this.restoreDashboard());',
    '        (encryptedHome ?? ChatController).init(() => this.restoreDashboard());');
  patched=one(patched,['                this.startCinematicExit();','                ChatController.openTimeSelection();'].join(nl),
    ['                if (encryptedHome) return encryptedHome.openTimeSelection(() => this.startCinematicExit());',
      '                this.startCinematicExit();','                ChatController.openTimeSelection();'].join(nl));
  return patched;
}

function applicationOnly(source){
  let s=eol(source);
  const drop=[
   '../analysis/direct-base/main-app/gate.mjs','../analysis/direct-base/pilot/gate.mjs',
   '../analysis/analysis-session.runtime.mjs','../analysis/contextual-session.runtime.mjs',
   '../crypto/e2ee-gate.mjs','../analysis/qwen-semantic-evaluator.mjs','../analysis/incremental-contextual-evaluator.mjs',
   '../analysis/e2ee-semantic-candidates.mjs','../analysis/stable-contextual-pilot.mjs','../analytics/analytics.factual.mjs',
   '../app/structural-cloud-qa.mjs','../analysis/indicators/verified-observations-cloud-qa.mjs',
   '../analysis/indicators/verified-observations-trace.mjs',
  ];
  s=s.replace(/^import\s+[\s\S]*?;\n/gmu,statement=>{
    const ref=statement.match(/['"]([^'"]+)['"];\n$/u)?.[1];
    if(drop.includes(ref)){drop.splice(drop.indexOf(ref),1);return '';}
    return statement;
  });
  assert.deepEqual(drop,[],'Expected development imports changed');
  const allowed=['getConversationE2eeRecoveryStatePilot','replaceConversationE2eeIdentityPilot','startConversationE2eePilot',
   'resumeConversationV2','cancelConversationV2','endConversationV2','extendConversationV2','moderateConversationV2'];
  if(s.includes("call('conversationActivityV1',"))allowed.push('conversationActivityV1');
  s=range(s,'const call = async (name','const node = id',
    `const permitted=new Set(${JSON.stringify(allowed)});\nconst call=async(name,data={})=>{\n`+
    ` if(!permitted.has(name))throw Error('encrypted-home-command-not-allowed');\n return (await httpsCallable(functions,name)(data)).data;\n};\n`);
  s=range(s,'  // Uses the existing endSession','  init(callback,');
  s=one(s,"  init(callback, {encryptedHome=null} = {}) {",
    "  init(callback, {encryptedHome=null} = {}) {\n    if(encryptedHome?.kind!=='encrypted'||encryptedHome.uid!==auth.currentUser?.uid)throw Error('encrypted-home-not-admitted');");
  s=range(s,"    if(['127.0.0.1','localhost'].includes(location.hostname)",'    for (const control of');
  s=range(s,'      this.structuralQaCapture?.reset();','      this.cryptoGeneration += 1;');
  s=range(s,'      if(directPilotRequested()&&directQaOwner(uid)){',"      document.body.dataset.e2eePilotStatus = 'relay-keys-ready';");
  s=range(s,'      const qaEnd=chooseVerifiedQaResumeEnd','      if (this.encryptedChatRequested() && this.localCrypto?.contentStore)', '      this.applyState(state);\n');
  s=range(s,'        const semanticContext = this.semanticContextForRoom','        await this.pendingRoomDrain;');
  s=range(s,'        let directCaptured=null;','      }\n      return true;\n    }');
  s=range(s,'  publishObservation() {','  async openEncryptedRoom(room)',`  publishObservation() {},\n  updateAnalysisConsent() {},\n  renderAnalysisConsent() {\n    for (const id of ['menu-analysis-consent','e2ee-analysis-consent-toggle']){\n      const button=node(id); if(button)button.hidden=button.disabled=true;\n    }\n  },\n  openRoom(){throw Error('plaintext-home-room-disabled');},\n\n`);
  s=range(s,'    const selectedSemanticEvaluator =','    this.roomServerConfirmed = true; // The initial room');
  s=range(s,'          if (main) return; // Structural finalization','        },\n        onError:');
  s=range(s,'  async refreshVerifiedQaFixtureNotice() {','  renderPeerSecurity(state)');
  s=one(s,"call(encrypted ? 'startConversationE2eePilot' : 'startConversationV2',","call('startConversationE2eePilot',");
  s=range(s,"    const input = node('message-input'), text = input?.value.trim();\n    if (!text || !this.roomId",
    '  async endSession()', '  },\n\n');
  s=range(s,'  async finishVerifiedObservationForRoom(','  clearMainAnalysisHandoff()');
  s=range(s,'    const semanticContext = endedEncryptedRoomId','    this.cleanupRoom();\n    if (mainAnalysis)',[
    '    const localCrypto = this.localCrypto;',
    '    const observationOwner=this.uid, observationGeneration=this.cryptoGeneration;',
    '',
  ].join('\n'));
  s=range(s,'      retainedEvaluator?.close();\n    } else if (endedEncryptedRoomId',
    '    this.requestId = null; this.setStatus(message);','    }\n');
  s=range(s,'  semanticContextForRoom(room, serverConfirmed) {','  cleanupRoom()');
  s=one(s,"    node('qa-verified-fixture-status')?.remove();\n",'');
  s=one(s,"    if (this.room?.encryptionMode === 'e2ee-v1') clearDialogueRoom(this.uid, this.roomId);\n",'');
  s=one(s,'    clearContextualRoom(this.uid, this.roomId);\n','');
  s=s.split('\n').filter(line=>!/^[ ]+(?:qwenWarmRoomId|structuralQaCapture|directPilotClient|directPostanalysis):/u.test(line)&&
    !line.includes('this.qwenWarmRoomId = null;')).join('\n');
  for(const name of ['structuralQaOrigin','verifiedObservationsCloudQaRequested','deviceObservationsCloudQaRequested',
      'directPilotRequested'])s=s.replaceAll(name+'()','false');
  for(const method of ['encryptedChatRequested','mainAnalysisEnabled']){
    s=s.replaceAll('this.'+method+'()','true');
    s=s.replace(new RegExp('^  '+method+'\\(\\) \\{[^\\n]*\\},\\n','mu'),'');
  }
  s=one(s,'          if (false) void this.refreshVerifiedQaFixtureNotice();\n','');
  s=s.replaceAll('../vendor/open-e2ee-10.1.0/conversation-e2ee.mjs?v=20261203-analysis-handoff',sdk);
  assert(!s.includes('../vendor/open-e2ee-10.1.0/conversation-e2ee.mjs'),'Unexpected stale SDK import');
  return {source:s,allowed};
}

const readLocal=(root,path)=>readFile(join(root,'frontend',path),'utf8');
const replacements=['time-selection-overlay','matchmaking-overlay','local-chat-view','leave-chat-modal','report-user-modal'];
const insertions=['home-encryption-status','conversation-analysis-handoff','e2ee-pilot-recovery','e2ee-identity-recovery-form',
 'e2ee-pilot-replace-identity'];
function element(source,id){
  const tags=[...source.matchAll(/<!--[^]*?-->|<\/?([a-z][a-z0-9-]*)(?:"[^"]*"|'[^']*'|[^'">])*?>/giu)];
  const start=tags.findIndex(m=>m[1]&&m[0].includes('id="'+id+'"'));
  assert(start>=0,'Missing Home element: '+id);
  const tag=tags[start][1];
  for(let i=start,depth=0;i<tags.length;i++){
    const tok=tags[i];if(tok[1]!==tag)continue;
    if(tok[0].startsWith('</'))depth--;else if(!tok[0].endsWith('/>'))depth++;
    if(!depth)return source.slice(tags[start].index,tok.index+tok[0].length);
  }
  throw Error('Unclosed Home element '+id);
}

export async function buildHomeAssets(root,liveHomeJs,liveHomeHtml,{productRelease=false,bundler=null,referenceSources=null}={}){
  const {build}=bundler??await import('../../../../e2ee/node_modules/esbuild/lib/main.js');
  const put=(name,data)=>assets.set(name,bytes(data)),assets=new Map();
  const runtime=applicationOnly(referenceSources?.chatController??await readLocal(root,'home/chat-v2.script.js'));
  const front=join(root,'frontend');
  const firebaseExternal={name:'reuse-live-firebase',setup(builder){
    builder.onResolve({filter:/\/login\/firebase-config\.js$/},()=>({path:'/login/firebase-config.js',external:true}));
    builder.onResolve({filter:/^\.\/emoji-catalog\.generated\.mjs$/},
      ()=>({path:'/'+namespace+'emoji-catalog.mjs',external:true}));
  }};
  const compile=async(entry,result)=>{
    const built=await build({absWorkingDir:root, bundle:true,platform:'browser',format:'esm',target:'es2022',
      legalComments:'none',minify:true,write:false,metafile:true,
      external:['https://www.gstatic.com/firebasejs/10.11.1/*',sdk],
      plugins:[firebaseExternal],...(typeof entry==='string'?{entryPoints:[entry]}:{stdin:entry})});
    assert.equal(built.outputFiles.length,1);
    const inputs=Object.keys(built.metafile.inputs);
    assert(!inputs.some(path=>/direct-base|postanalysis|qwen|structural-cloud-qa|\/tools\/qa|semantic-candidates/iu.test(path)));
    const out=built.outputFiles[0].text;
    const forbidden=out.match(/qwen|deepinfra|postanalysis|directPilot(?!Text)|structuralQa|\/__device-observation|verifiedObservationsCloudQa|sendConversationMessageV2|startConversationV2/giu);
    assert(!forbidden,'Unexpected controller markers: '+[...new Set(forbidden??[])].join(', '));
    put(namespace+result,out);
    return inputs;
  };
  const controllerInputs=await compile({contents:runtime.source,sourcefile:'encrypted-home-controller.js',
    resolveDir:join(front,'home'),loader:'js'},'controller.mjs');
  const vaultInputs=await compile(join(front,'crypto','encrypted-home-store.mjs'),'vault.mjs');
  const sdkSource=await readLocal(root,'vendor/open-e2ee-10.1.0/conversation-e2ee.mjs');
  assert(sdkSource.includes('finishConfirmedRoom'));
  put(namespace+'e2ee/conversation-e2ee.mjs',
    one(one(one(sdkSource,'../../crypto/local-conversation-store.mjs','../vault.mjs'),
      './sqlite-worker.mjs','/vendor/open-e2ee-10.1.0/sqlite-worker.mjs'),
    './sqlite3.wasm','/vendor/open-e2ee-10.1.0/sqlite3.wasm'));
  put('home/home.script.js',productRelease?
    one(liveHomeJs,`./encrypted-v1/entry.mjs?v=${version}`,'./encrypted-v1/entry.mjs?v=20261204-product-v1'):
    patchLiveHome(liveHomeJs));
  put(namespace+'entry.mjs',await readFile(new URL('entry.mjs',import.meta.url)));
  const route=await readLocal(root,'home/encrypted-home-route.mjs');
  assert.match(route,/HOME_ENCRYPTED_ANALYSIS_ENABLED = false;/u);
  assert.match(route,/HOME_ENCRYPTED_RHYTHM_RETENTION_ENABLED = false;/u);
  put(namespace+'route.mjs',productRelease?
    one(one(route,'HOME_ENCRYPTED_ANALYSIS_ENABLED = false;',
      'HOME_ENCRYPTED_ANALYSIS_ENABLED = true;'),'HOME_ENCRYPTED_PRODUCT_ONLY = false;',
      'HOME_ENCRYPTED_PRODUCT_ONLY = true;'):route);
  put(namespace+'emoji-catalog.mjs',await readLocal(root,'home/emoji-catalog.generated.mjs'));
  const localHtml=referenceSources?.homeHtml??await readLocal(root,'home/home.html');
  for(const id of [...replacements,'connect-now-btn'])element(liveHomeHtml,id);
  let shell=[...replacements,...insertions].map(id=>element(localHtml,id)).join('\n');
  shell=one(shell,'../home/anonymous-partner-avatar.png','/'+namespace+'anonymous-partner-avatar.png');
  put(namespace+'anonymous-partner-avatar.png',await readFile(join(front,'home','anonymous-partner-avatar.png')));
  shell=one(shell,'Test: înlocuiește identitatea E2EE','Înlocuiește identitatea criptată');
  shell=one(shell,'Mesajele sunt criptate între dispozitive. Analiza opțională rulează local după permisiunea ambilor participanți; textul nu este trimis unui server de analiză. Jocurile și scorurile validate nu sunt încă active.',
   'Mesajele sunt criptate între dispozitive. La încheiere, pe acest dispozitiv rămâne un rezumat criptat, fără transcript.');
  assert.doesNotMatch(shell,/<script\b|on(?:click|load|error)=|Copiază ID test/u);
  put(namespace+'shell.html',shell);
  const homeStyle=await readLocal(root,'home/home.css');
  const styles=(start,end)=>{
    const a=homeStyle.indexOf(start),b=homeStyle.indexOf(end,a+start.length);
    assert(a>=0&&b>a);return homeStyle.slice(a,b);
  };
  put(namespace+'chat.css',(referenceSources?.chatCss??await readLocal(root,'home/chat.css'))+'\n'+
    styles('#conversation-analysis-handoff {','.connect-btn-large {')+
    styles('.e2ee-pilot-recovery[hidden]','.mode-mini-selector {')+
    'button#e2ee-pilot-replace-identity { font: inherit; margin: .5rem auto; }\n');
  return {assets,audit:{controllerInputs,vaultInputs,callables:runtime.allowed}};
}
