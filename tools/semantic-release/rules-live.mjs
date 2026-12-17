// Read-only: compares the live Firestore ruleset with local firestore.rules and saves the live copy.
// Usage: node tools/semantic-release/rules-live.mjs <out.rules>
import {createRequire} from 'node:module';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const project='vibelink3-888ba', root='C:/Users/MIHAI/Documents/Proiect/VibeLinkWeb';
const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
const headers={Authorization:'Bearer '+await cli('./apiv2.js').getAccessToken()};
const rel=await (await fetch(`https://firebaserules.googleapis.com/v1/projects/${project}/releases/cloud.firestore`,{headers})).json();
const rs=await (await fetch(`https://firebaserules.googleapis.com/v1/${rel.rulesetName}`,{headers})).json();
const live=rs.source.files[0].content, local=await readFile(join(root,'firestore.rules'),'utf8');
const h=s=>createHash('sha256').update(s.replace(/\r\n/g,'\n')).digest('hex').slice(0,12);
await writeFile(process.argv[2], live);
console.log(JSON.stringify({ruleset:rel.rulesetName,updateTime:rel.updateTime,live:h(live),local:h(local),same:h(live)===h(local)}));
