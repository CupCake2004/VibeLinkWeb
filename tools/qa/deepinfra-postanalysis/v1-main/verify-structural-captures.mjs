import { readFile } from 'node:fs/promises';
import { compareStructuralCaptures } from './structural-online-trial.mjs';

const files = process.argv.slice(2);
if (files.length !== 6) throw Error('usage: node verify-structural-captures.mjs P1-A.json P1-B.json P1-C.json P2-A.json P2-B.json P2-C.json');
const captures = await Promise.all(files.map(async path => JSON.parse(await readFile(path,'utf8'))));
const result = compareStructuralCaptures({P1:captures.slice(0,3),P2:captures.slice(3)});
// This is the expected arithmetic from both minimized traces, not UI verification.
console.log(JSON.stringify({basis:'matched-captures',...result},null,2));
