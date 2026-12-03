import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TARGET = 'vibelink-structural-qa-7c92';
export const CODEBASE = 'structural-qa';
export const V2 = Object.freeze(['getConversationHistoryV2', 'getConversationAnalysisPageV2',
  'resumeConversationV2', 'cancelConversationV2', 'endConversationV2']);
export const E2EE = Object.freeze(['startConversationE2eePilot', 'registerConversationE2eeDevicePilot',
  'uploadConversationE2eePreKeysPilot', 'getConversationE2eePreKeyInventoryPilot', 'getConversationE2eeDevicesPilot',
  'getConversationE2eeIdentityPilot', 'fetchConversationE2eePreKeyBundlePilot', 'sendConversationE2eeEnvelopePilot',
  'acknowledgeConversationE2eeEnvelopePilot', 'getConversationE2eeRecoveryStatePilot']);

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const source = join(root,'functions');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const moduleNames = ['conversation.functions.js','conversation.e2ee.functions.js','conversation.logic.js',
  'conversation.service.js','conversation.pilot.js','conversation.analysis.js','conversation.pulse.js','conversation.guess.js',
  'conversation.rewards.js','daily-riddle.logic.js','conversation.e2ee.authorization.js','conversation.e2ee.pilot.js',
  'conversation.e2ee.keys.js','conversation.e2ee.service.js','conversation.e2ee.recovery.js',
  'conversation.e2ee.generation-proof.js','conversation.e2ee-envelope.js'];

function stageSource(name, content) {
  if (!['conversation.functions.js','conversation.e2ee.functions.js'].includes(name)) return content;
  assert.equal(content.split('maxInstances: 10').length, 2, 'unexpected-instance-option');
  assert(content.includes('enforceAppCheck: true'), 'App Check is required');
  content = content.replace('maxInstances: 10', 'maxInstances: 1, minInstances: 0');
  if (name === 'conversation.functions.js') {
    assert.equal(content.split('CONVERSATION_V2_ENABLED.value()').length, 2);
    content = content.replace(/const \{ defineBoolean \} = require\('firebase-functions\/params'\);\r?\n/, '');
    content = content.replace(/const CONVERSATION_V2_ENABLED = defineBoolean\('CONVERSATION_V2_ENABLED', \{ default: false \}\);\r?\n/, '');
    content = content.replace('CONVERSATION_V2_ENABLED.value()', 'false');
    assert(!content.includes('CONVERSATION_V2_ENABLED'), 'unexpected-V2-flag');
  }
  return content;
}

export async function prepare() {
  const parent = join(root,'output','private-evaluation');
  await mkdir(parent,{recursive:true});
  const path = await mkdtemp(join(parent,'structural-qa-functions-'));
  const stage = join(path,'cloud');
  await mkdir(stage);
  const oldLock = JSON.parse(await readFile(join(source,'package-lock.json'),'utf8'));
  const deps = Object.fromEntries(['firebase-admin','firebase-functions','@open-e2ee/signal-protocol-sdk'].map(
    name => [name,oldLock.packages['node_modules/'+name].version]));
  const config = {functions:[{source:'cloud',codebase:CODEBASE,runtime:'nodejs22',ignore:['node_modules','firebase-debug.log','firebase-debug.*.log']}]};
  const pkg = {name:'vibelink-structural-qa-functions',version:'1.0.0',private:true,main:'index.js',
    engines:{node:'22'},dependencies:deps,overrides:{'@grpc/grpc-js':'1.14.6'}};
  const entry = `'use strict';\nconst assert = require('node:assert/strict');\n`+
    `const target = ${JSON.stringify(TARGET)};\n`+
    `if (process.env.GCLOUD_PROJECT) assert.equal(process.env.GCLOUD_PROJECT,target,'wrong cloud project');\n`+
    `if (process.env.FIREBASE_CONFIG?.startsWith('{')) assert.equal(JSON.parse(process.env.FIREBASE_CONFIG).projectId,target,'wrong Firebase project');\n`+
    `require('firebase-admin/app').initializeApp();\n`+
    [['conversation.functions.js',V2],['conversation.e2ee.functions.js',E2EE]].map(([module,names])=>
      `{const funcs=require('./${module}'); for(const name of ${JSON.stringify(names)}) { assert(funcs[name]?.__endpoint?.callableTrigger); exports[name]=funcs[name]; }}\n`).join('');
  await Promise.all(moduleNames.map(async name => {
    const raw = await readFile(join(source,name),'utf8');
    for (const match of raw.matchAll(/require\(['"]\.\/([^'"]+)['"]\)/g)) {
      assert(moduleNames.includes(match[1].endsWith('.js')?match[1]:match[1]+'.js'), 'unlisted package dependency: '+match[1]);
    }
    await writeFile(join(stage,name),stageSource(name,raw),{flag:'wx'});
  }));
  await Promise.all([
    writeFile(join(path,'firebase.json'),JSON.stringify(config,null,2)+'\n',{flag:'wx'}),
    writeFile(join(stage,'package.json'),JSON.stringify(pkg,null,2)+'\n',{flag:'wx'}),
    writeFile(join(stage,'package-lock.json'),JSON.stringify(oldLock,null,2)+'\n',{flag:'wx'}),
    writeFile(join(stage,'index.js'),entry,{flag:'wx'}),
  ]);
  const staged = await Promise.all([...moduleNames,'index.js','package.json'].map(async name =>
    ({name,sha256:sha256(await readFile(join(stage,name)))})));
  const manifest = {project:TARGET,codebase:CODEBASE,exports:[...V2,...E2EE],appCheck:true,globalV2:false,
    minInstances:0,maxInstances:1,deployRules:false,deployHosting:false,modelCalls:false,files:staged};
  await writeFile(join(path,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  return path;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(await prepare());
