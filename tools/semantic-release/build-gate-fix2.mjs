// Reveal the regular screen only after Firebase Auth has settled on the final user and the
// access decision for THAT user is done (an early "no user yet" event must not reveal it).
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');
const path='analytics/v1-release/gate.mjs';
const r=await fetch('https://vibelink3-888ba.web.app/'+path,{cache:'no-store'});assert.equal(r.status,200);const before=Buffer.from(await r.arrayBuffer()).toString('utf8');
const a="    const offAuth = onAuthStateChanged(auth, user => { void audience.setUser(user).finally(loaded); });";
assert.equal(before.split(a).length,2,'anchor');
const s=before.replace(a,`    const offAuth = onAuthStateChanged(auth, user => {
      void audience.setUser(user).finally(async () => {
        try { await auth.authStateReady?.(); } catch { /* reveal anyway */ }
        if ((user?.uid ?? null) === (auth.currentUser?.uid ?? null)) loaded();
      });
    });`);
await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),s);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files:[{path,sha256:sha(Buffer.from(s)),bytes:Buffer.byteLength(s),liveSha256:sha(Buffer.from(before))}]},null,2));
await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));console.log('ok');
