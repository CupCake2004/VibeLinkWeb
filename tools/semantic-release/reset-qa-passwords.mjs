// Password-only administrator operation for the two synthetic live QA users.
// No account creation, activation, email, deploy, rollout write or inference.
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';

const root=fileURLToPath(new URL('../../',import.meta.url));
const project='vibelink3-888ba';
const accounts=[1,2].map(n=>({label:'P'+n,uid:`qa-structural-web-p${n}-20261202`,
 email:`qa.structural.web.p${n}@vibelink-release.example`}));
const requireState=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
const snapshot=u=>({uid:u.uid,email:u.email,disabled:u.disabled,emailVerified:u.emailVerified});
const same=(a,b)=>Object.keys(a).every(k=>a[k]===b[k]);
const exact=(u,a)=>u?.uid===a.uid&&u.email===a.email&&Array.isArray(u.providerData)&&
 u.providerData.every(p=>p.providerId==='password')&&!u.multiFactor?.enrolledFactors?.length;
const print=row=>console.log(JSON.stringify({project,...row}));

export function validPasswords(values,policy){
 return values.length===2&&values[0]!==values[1]&&values.every(x=>typeof x==='string'&&
  x.length>=policy.min&&x.length<=policy.max&&/^[A-Za-z0-9!@#$%&*?_.,]+$/u.test(x)&&
  /[a-z]/u.test(x)&&/[A-Z]/u.test(x)&&/[0-9]/u.test(x)&&/[!@#$%&*?_.,]/u.test(x));
}

async function readPair(auth){
 const users=await Promise.all(accounts.map(a=>auth.getUser(a.uid)));
 requireState(users.every((u,i)=>exact(u,accounts[i])),'identitate-qa-neasteptata');
 return users.map(snapshot);
}

export async function resetPair(auth,before,passwords,policy,{signal,report=()=>{}}={}){
 requireState(validPasswords(passwords,policy),'alege-doua-parole-valide-si-diferite');
 const current=await readPair(auth);
 requireState(before.length===2&&current.every((u,i)=>same(u,before[i])),'starea-conturilor-s-a-schimbat');
 for(const [i,a] of accounts.entries()){
  requireState(!signal?.aborted,'anulat');
  // Only the credential is changed. Never send disabled, email or emailVerified.
  report({phase:'password-update',account:a.label,uid:a.uid});
  const updated=await auth.updateUser(a.uid,{password:passwords[i]});
  passwords[i]='';
  requireState(exact(updated,a)&&same(current[i],snapshot(updated)),'starea-contului-nu-coincide');
  report({phase:'password-updated',account:a.label,...snapshot(updated)});
 }
}

async function main(mode){
 requireState(['--check','--reset'].includes(mode)&&process.argv.length===3,'folosire-check-sau-reset');
 if(mode==='--reset')requireState(process.stdin.isTTY&&process.stdout.isTTY,'ruleaza-intr-un-terminal-interactiv');
 requireState(!process.env.FIREBASE_AUTH_EMULATOR_HOST,'configuratie-emulator-neasteptata');
 const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
 await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
 const token=cli('./apiv2.js').getAccessToken;
 const sdk=createRequire(join(root,'functions-semantic/package.json'));
 const {initializeApp,deleteApp}=sdk('firebase-admin/app'),{getAuth}=sdk('firebase-admin/auth');
 const app=initializeApp({projectId:project,credential:{getAccessToken:async()=>({access_token:await token(),expires_in:300})}},'reset-synthetic-qa-passwords');
 const stop=new AbortController(),passwords=[];
 const interrupt=()=>stop.abort();
 let rl,output,muted=false;
 try{
  const auth=getAuth(app);
  const url=`https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config?fields=signIn(email(enabled)),passwordPolicyConfig`;
  const response=await fetch(url,{headers:{Authorization:'Bearer '+await token()},redirect:'error',signal:AbortSignal.timeout(15000)});
  requireState(response.ok,'politica-parole-indisponibila-http-'+response.status);
  const config=await response.json(),versions=config.passwordPolicyConfig?.passwordPolicyVersions??[];
  requireState(config.signIn?.email?.enabled===true&&versions.length<=1,'configuratie-autentificare-neasteptata');
  const rules=versions[0]?.customStrengthOptions??{};
  const policy={min:Math.max(10,rules.minPasswordLength??6),max:Math.min(64,rules.maxPasswordLength??64)};
  requireState(Number.isSafeInteger(policy.min)&&Number.isSafeInteger(policy.max)&&policy.max>=policy.min,'limite-parola-incompatibile');
  const before=await readPair(auth);
  print({phase:'checked',accounts:before,limits:policy});
  if(mode==='--check')return;
  process.on('SIGINT',interrupt);process.on('SIGTERM',interrupt);
  output=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk,encoding);callback();}});
  rl=createInterface({input:process.stdin,output,terminal:true,historySize:0});
  rl.on('SIGINT',interrupt);
  process.stdout.write(`Două parole diferite, ${policy.min}–${policy.max} caractere: literă mică, majusculă, cifră și simbol (de exemplu . sau ,).\n`);
  for(const a of accounts){
   process.stdout.write(`Parola nouă ${a.label} (nu se afișează): `);
   muted=true;
   try{passwords.push(await rl.question('',{signal:stop.signal}));}
   finally{muted=false;process.stdout.write('\n');}
  }
  await resetPair(auth,before,passwords,policy,{signal:stop.signal,report:print});
  print({phase:'done',accounts:await readPair(auth),accessChanged:false});
 }finally{
  passwords.fill('');rl?.close();output?.end();
  process.off('SIGINT',interrupt);process.off('SIGTERM',interrupt);await deleteApp(app);
 }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{await main(process.argv[2]);}
 catch(error){
  const code=/^[a-z0-9/-]{1,110}$/iu.test(error?.code??'')?error.code:'verificare-sau-operatie-esuata';
  print({phase:'stopped',code,notice:'Dacă vezi password-updated doar pentru un cont, doar acel reset a fost confirmat.'});
  process.exitCode=1;
 }
}
