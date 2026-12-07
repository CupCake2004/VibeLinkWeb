// Keep the loading state until the access check has decided (new screen or regular one).
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');
const path='analytics/v1-release/gate.mjs';
const r=await fetch('https://vibelink3-888ba.web.app/'+path,{cache:'no-store'});assert.equal(r.status,200);const before=Buffer.from(await r.arrayBuffer()).toString('utf8');
const one=(t,a,b)=>{assert.equal(t.split(a).length,2,'anchor: '+a);return t.replace(a,()=>b);};
let s=one(before,"      mountRegular() { loaded(); if (active()) initLegacy(); return disposeLegacy; },","      mountRegular() { if (active()) initLegacy(); return disposeLegacy; },");
s=one(s,"    const offAuth = onAuthStateChanged(auth, user => { void audience.setUser(user); });",
 "    // Reveal only after the decision: the new screen replaces this root, otherwise the regular one shows.\n    const offAuth = onAuthStateChanged(auth, user => { void audience.setUser(user).finally(loaded); });");
await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),s);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files:[{path,sha256:sha(Buffer.from(s)),bytes:Buffer.byteLength(s),liveSha256:sha(Buffer.from(before))}]},null,2));
await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));
console.log('ok');
