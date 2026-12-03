import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';import {writeFile} from 'node:fs/promises';import {join} from 'node:path';import {verify,OUT} from './manifest.mjs';
const pinned=await verify();
const tests=['tools/qa/deepinfra-postanalysis/v1-main/test.mjs','tools/qa/deepinfra-postanalysis/v1-browser/test.mjs','tools/qa/deepinfra-postanalysis/v1-local/test.mjs','tools/qa/deepinfra-postanalysis/test-runtime-contract.mjs','functions/test/deepinfra_postanalysis.test.mjs','tools/qa/deepinfra-postanalysis/test.mjs','tools/qa/deepinfra-postanalysis/test-full-eight-parser-v3.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test-consent-recovery.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/restart-2/test.mjs'];
const r=spawnSync(process.execPath,['--test',...tests],{encoding:'utf8',windowsHide:true});
await writeFile(join(OUT,'offline-tests-'+Date.now()+'.tap'),r.stdout+r.stderr,{flag:'wx'});assert.equal(r.status,0,'offline-restart-checks-failed');
const total=Number(r.stdout.match(/# tests (\d+)/)?.[1]);assert.equal(total,188,'missing-restart-tests');
const report={version:'direct-pilot-restart-2-offline-checks',at:new Date().toISOString(),manifestSha256:pinned.manifestSha256,totalTests:total,failures:0,cloudMutations:0,providerCalls:0,browserControlVerified:false,realApiTrialCompleted:false};
await writeFile(join(OUT,'checks.json'),JSON.stringify(report,null,2),{flag:'wx'});console.log(JSON.stringify(report));
