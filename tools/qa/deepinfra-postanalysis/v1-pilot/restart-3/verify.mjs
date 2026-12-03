import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';import {writeFile,mkdir} from 'node:fs/promises';import {join} from 'node:path';
import {provenance,verify,OUT} from './manifest.mjs';
await provenance();
const tests=['tools/qa/deepinfra-postanalysis/v1-main/test.mjs','tools/qa/deepinfra-postanalysis/v1-browser/test.mjs','tools/qa/deepinfra-postanalysis/v1-local/test.mjs','tools/qa/deepinfra-postanalysis/test-runtime-contract.mjs','functions/test/deepinfra_postanalysis.test.mjs','tools/qa/deepinfra-postanalysis/test.mjs','tools/qa/deepinfra-postanalysis/test-full-eight-parser-v3.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test-consent-recovery.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/restart-2/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/datamessage-3/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/restart-3/test.mjs'];
const r=spawnSync(process.execPath,['--test',...tests],{encoding:'utf8',windowsHide:true});
await mkdir(OUT,{recursive:true});const path=join(OUT,'offline-tests-'+Date.now()+'.tap');await writeFile(path,r.stdout+r.stderr,{flag:'wx'});
assert.equal(r.status,0,'offline-checks-failed');
console.log(JSON.stringify({offline:true,tests:Number(r.stdout.match(/# tests (\d+)/)?.[1]),failures:0,log:path,paidCalls:0}));
if(process.argv.includes('--frozen'))console.log(JSON.stringify({verified:true,...await verify()}));
