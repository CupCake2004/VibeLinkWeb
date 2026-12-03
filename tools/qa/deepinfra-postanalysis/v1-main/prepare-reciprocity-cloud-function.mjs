import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../../../',import.meta.url));
const source=join(root,'functions');
const PROJECT='vibelink-structural-qa-7c92', CODEBASE='reciprocity-qa';
const ACTION='getConversationReciprocityPageV1';
const entry='conversation.reciprocity-pilot.functions.js';
const digest=value=>createHash('sha256').update(value).digest('hex');
const allowed=new Set([entry,'conversation.reciprocity-pilot.js','conversation.logic.js','conversation.pilot.js',
  'conversation.service.js','conversation.analysis.js','conversation.pulse.js','conversation.guess.js',
  'conversation.rewards.js','daily-riddle.logic.js','conversation.e2ee.authorization.js']);

async function collect(){
 const result=new Map();
 async function visit(name){
  assert(allowed.has(name),'unexpected-function-dependency: '+name);
  if(result.has(name))return;
  const raw=await readFile(join(source,name),'utf8');
  result.set(name,raw);
  for(const [,dependency] of raw.matchAll(/require\(['"]\.\/([a-z0-9.-]+)['"]\)/g))
   await visit(dependency.endsWith('.js')?dependency:dependency+'.js');
 }
 await visit(entry);
 assert.equal(result.size,allowed.size,'staged-dependency-inventory-changed');
 const literal=result.get(entry);
 assert.match(literal,/enforceAppCheck:\s*true/);
 assert.equal(literal.split('maxInstances: 2').length,2);
 assert(!literal.includes('secrets:'));
 result.set(entry,literal.replace('maxInstances: 2','maxInstances: 1, minInstances: 0'));
 return result;
}

export async function prepare(){
 const raw=await collect();
 const oldLock=JSON.parse(await readFile(join(source,'package-lock.json'),'utf8'));
 const deps=Object.fromEntries(['firebase-admin','firebase-functions']
  .map(name=>[name,oldLock.packages['node_modules/'+name].version]));
 const pkg={name:'vibelink-reciprocity-qa-function',version:'1.0.0',private:true,main:'index.js',
  engines:{node:'22'},dependencies:deps,overrides:{'@grpc/grpc-js':'1.14.6'}};
 const app=
  `'use strict';\nconst assert = require('node:assert/strict');\nconst target = ${JSON.stringify(PROJECT)};\n`+
  `if (process.env.GCLOUD_PROJECT) assert.equal(process.env.GCLOUD_PROJECT,target,'wrong cloud project');\n`+
  `if (process.env.FIREBASE_CONFIG?.startsWith('{')) assert.equal(JSON.parse(process.env.FIREBASE_CONFIG).projectId,target,'wrong Firebase project');\n`+
  `require('firebase-admin/app').initializeApp();\n`+
  `exports.${ACTION} = require('./${entry}').${ACTION};\nassert(exports.${ACTION}?.__endpoint?.callableTrigger);\n`;
 const config={functions:[{source:'cloud',codebase:CODEBASE,runtime:'nodejs22',
  ignore:['node_modules','firebase-debug.log','firebase-debug.*.log']}]};
 const parent=join(root,'output','private-evaluation');
 await mkdir(parent,{recursive:true});
 const stage=await mkdtemp(join(parent,'reciprocity-qa-functions-'));
 await mkdir(join(stage,'cloud'));
 raw.set('index.js',app);
 raw.set('package.json',JSON.stringify(pkg,null,2)+'\n');
 for(const [name,value] of raw)await writeFile(join(stage,'cloud',name),value,{flag:'wx'});
 await writeFile(join(stage,'cloud','package-lock.json'),JSON.stringify(oldLock,null,2)+'\n',{flag:'wx'});
 const configBody=JSON.stringify(config,null,2)+'\n';
 await writeFile(join(stage,'firebase.json'),configBody,{flag:'wx'});
 await writeFile(join(stage,'manifest.json'),JSON.stringify({project:PROJECT,codebase:CODEBASE,
  exports:[ACTION],region:'us-central1',node:'22',enforceAppCheck:true,minInstances:0,maxInstances:1,timeoutSeconds:15,
  deployRules:false,deployHosting:false,modelCalls:false,configSha256:digest(configBody),
  files:[...raw].map(([name,value])=>({path:'cloud/'+name,sha256:digest(value)})),
 },null,2)+'\n',{flag:'wx'});
 return stage;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(await prepare());
