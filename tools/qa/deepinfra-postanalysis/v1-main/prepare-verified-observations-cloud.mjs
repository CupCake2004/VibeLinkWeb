import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PROJECT,OPTIONS} from './verified-observations-cloud-candidate.mjs';

const root=fileURLToPath(new URL('../../../../',import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const base='tools/qa/deepinfra-postanalysis/v1-main/';
const callable='getVerifiedConversationObservationsQaV1';
const codebase='verified-observations-qa';
const productionFiles=[
 `${base}verified-observations-cloud-candidate.mjs`,`${base}demonstrated-fixtures.mjs`,
 'functions/conversation.logic.js','functions/postanalysis-direct/plan.mjs','functions/postanalysis-direct/profile.mjs',
 'functions/postanalysis-direct/demonstrated-observations-qa.mjs','functions/postanalysis-adaptive/attributed-facts-qa.mjs',
 'functions/postanalysis-adaptive/evidence.mjs','frontend/analysis/indicators/demonstrated-observations-v1.mjs',
];
const entry=`'use strict';
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {PROJECT,registerVerifiedObservationsQaRead}=require('./${productionFiles[0]}');
const projectIds=[process.env.GCLOUD_PROJECT,process.env.GOOGLE_CLOUD_PROJECT,
 process.env.FIREBASE_CONFIG && JSON.parse(process.env.FIREBASE_CONFIG).projectId].filter(Boolean);
if (!projectIds.length || projectIds.some(id=>id!==PROJECT)) throw Error('wrong-or-missing-qa-project');
initializeApp({projectId:PROJECT});
module.exports=registerVerifiedObservationsQaRead({projectId:PROJECT,db:getFirestore(),onCall,HttpsError});
`;

export async function prepare() {
 const memo=JSON.parse(await readFile(join(root,base,'demonstrated-firebase-qa-plan.json'),'utf8'));
 const oldRules=await readFile(join(root,base,'structural-cloud.firestore.rules'),'utf8');
 const normalize=s=>s.replace(/\r\n/g,'\n');
 assert.equal(sha(normalize(oldRules)),memo.firebaseQa.proposedTargetedDeploy.firestoreRulesBaselineSha256,'local rules baseline drift');
 const lock=JSON.parse(await readFile(join(root,'functions/package-lock.json'),'utf8'));
 const dependencies=Object.fromEntries(['firebase-admin','firebase-functions'].map(key=>[key,lock.packages[`node_modules/${key}`].version]));
 const pkg={name:'vibelink-verified-observations-qa',version:'1.0.0',private:true,main:'index.cjs',engines:{node:'22'},dependencies,
  overrides:{'@grpc/grpc-js':'1.14.6'}};
 const files=new Map(await Promise.all(productionFiles.map(async path=>['cloud/'+path,await readFile(join(root,path))])));
 for(const [path,bytes] of files){
  const source=bytes.toString('utf8');
  for(const m of source.matchAll(/(?:from\s*|require\(\s*)['"](\.[^'"]+)['"]/g)){
   const target=join(dirname(path),m[1]).replaceAll('\\','/');
   assert(files.has(target)||files.has(target+'.js'),'source import not staged: '+target);
  }
 }
 const json=value=>JSON.stringify(value,null,2)+'\n';
 files.set('cloud/index.cjs',entry);
 files.set('cloud/package.json',json(pkg));
 files.set('firebase.json',json({functions:[{source:'cloud',codebase,runtime:'nodejs22',ignore:['node_modules']}],
  firestore:{rules:'firestore.qa.rules'}}));
 files.set('firestore.qa.rules',normalize(await readFile(join(root,base,'verified-observations-cloud.firestore.rules'),'utf8')));
 const {name,version,private:unused,main,engines,...metadata}=pkg;
 // Seed npm's offline pruning with the existing lock (same checked-in versions + integrity).
 const lockRoot={name,version,engines,dependencies:metadata.dependencies};
 const seededLock={...lock,name,version,packages:{...lock.packages,'':lockRoot}};
 files.set('cloud/package-lock.json',json(seededLock));
 const parent=join(root,'output/private-evaluation');
 await mkdir(parent,{recursive:true});
 const stage=await mkdtemp(join(parent,'verified-observations-firebase-qa-'));
 await Promise.all([...files].map(async ([path,bytes])=>{
  const destination=join(stage,path);await mkdir(dirname(destination),{recursive:true});await writeFile(destination,bytes,{flag:'wx'});
 }));
 return stage;
}

export async function seal(stage) {
 const dir=resolve(stage), stageRoot=join(root,'output/private-evaluation');
 assert.equal(dirname(dir).toLowerCase(),resolve(stageRoot).toLowerCase());
 assert(/^verified-observations-firebase-qa-[A-Za-z0-9]+$/.test(dir.slice(dirname(dir).length+1)));
 const paths=['firebase.json','firestore.qa.rules','cloud/index.cjs','cloud/package.json','cloud/package-lock.json',...productionFiles.map(f=>'cloud/'+f)];
 const inventory=await Promise.all(paths.map(async path=>({path,sha256:sha(await readFile(join(dir,path)))})));
 const lock=JSON.parse(await readFile(join(dir,'cloud/package-lock.json'),'utf8'));
 assert(lock.packages[''].dependencies['firebase-admin']&&!lock.packages['node_modules/stripe'],'lock still contains unrelated dependencies');
 const record={project:PROJECT,exports:[callable],codebase,node:22,options:OPTIONS,
  deployAuthorized:false,cloudWrites:0,modelCalls:0,files:inventory};
 const bytes=JSON.stringify(record,null,2)+'\n';await writeFile(join(dir,'manifest.json'),bytes,{flag:'wx'});
 return {path:dir,manifestSha256:sha(bytes)};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length===2)console.log(await prepare());
 else if(process.argv.length===4&&process.argv[2]==='--seal')console.log(JSON.stringify(await seal(process.argv[3])));
 else throw Error('expected no arguments or --seal <stage>');
}
