// One command starts the real Auth/Firestore emulators and local main-app gateway.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {startMainServer,PROJECT,AUTH,FIRESTORE} from './server.mjs';
const root=fileURLToPath(new URL('../../../../',import.meta.url));
const args=process.argv.slice(2),deviceObservations=args.includes('--device-observations'),
 observationsOnly=deviceObservations||args.includes('--observations'),portOverride=args.find(x=>x.startsWith('--port='));
const port=portOverride?Number(portOverride.slice(7)):deviceObservations?5522:observationsOnly?5521:5520;
if(portOverride&&(!observationsOnly||!Number.isSafeInteger(port)||port<5521||port>5530))throw Error('invalid-observation-qa-port');
const entry='/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1'+(observationsOnly?'&analyticsV1=1':'');
try{const active=await fetch(`http://127.0.0.1:${port}/__direct/config`,{signal:AbortSignal.timeout(1000)}).then(r=>r.json());if(active.qaOnly&&active.projectId===PROJECT&&Boolean(active.observationsOnly)===observationsOnly&&Boolean(active.deviceObservations)===deviceObservations){console.log(JSON.stringify({status:'already-running',url:`http://127.0.0.1:${port}`+entry}));process.exit(0);}}catch{}
process.env.FIREBASE_AUTH_EMULATOR_HOST=AUTH;process.env.FIRESTORE_EMULATOR_HOST=FIRESTORE;
const req=createRequire(import.meta.url);let cli;
try{cli=req.resolve('firebase-tools/lib/bin/firebase.js');}catch{cli='C:/Users/MIHAI/AppData/Roaming/npm/node_modules/firebase-tools/lib/bin/firebase.js';}
async function healthy(){try{const a=await fetch('http://'+AUTH+'/emulator/v1/projects/'+PROJECT+'/config',{signal:AbortSignal.timeout(800)});const f=await fetch('http://'+FIRESTORE+'/',{signal:AbortSignal.timeout(800)});return a.ok&&f.status<500;}catch{return false;}}
const reused=await healthy();
const childEnv={...process.env,FIREBASE_CLI_DISABLE_USAGE_ANALYTICS:'true',CI:'true'};
const javaBin='C:/Program Files/Java/jdk-25.0.4.1/bin';if(existsSync(javaBin+'/java.exe')){childEnv.Path=javaBin+';'+(process.env.Path||process.env.PATH||'');delete childEnv.PATH;}
const child=reused?null:spawn(process.execPath,[cli,'emulators:start','--only','auth,firestore','--project',PROJECT,'--config',fileURLToPath(new URL('./firebase.json',import.meta.url))],{cwd:fileURLToPath(new URL('./',import.meta.url)),env:childEnv,stdio:'ignore',windowsHide:true});
// Do not forward emulator request bodies, tokens or signed URLs into application logs.
let failure='See the local emulator debug log for startup diagnostics.';
let exited=false;child?.on('exit',()=>{exited=true;});
let ready=reused;
for(let i=0;i<90;i++){
 if(exited)throw Error('emulator-start-failed: '+failure.replace(/https?:\/\/\S+/g,'[url]').slice(-1400));
 if(await healthy()){ready=true;break;}
 await new Promise(r=>setTimeout(r,500));
}
if(!ready){child?.kill();throw Error('emulator-health-timeout-no-cloud-fallback');}
const {server,origin}=await startMainServer({port,observationsOnly,deviceObservations});
console.log(JSON.stringify({status:'ready',url:origin+entry,authEmulator:AUTH,firestoreEmulator:FIRESTORE,paidCalls:0,externalCallable:false}));
process.once('SIGINT',()=>{server.close();child?.kill();process.exit(0);});
