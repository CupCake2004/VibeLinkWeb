// Local only. Supersede the prior manifest without modifying its files.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir,mkdtemp,readFile,writeFile } from 'node:fs/promises';
import { dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';

const root=fileURLToPath(new URL('../../../../',import.meta.url));
const output=join(root,'output/private-evaluation/2026-11-30-analytics-v1-production-pilot');
const frozen=join(output,'structural-web-release-WznL2Z');
const hash=b=>createHash('sha256').update(b).digest('hex');
const gzipHash=b=>hash(gzipSync(b,{level:9}));
const manifestBytes=await readFile(join(frozen,'manifest.json'));
const supersedes=hash(manifestBytes);
assert.equal(supersedes,'4338f5216fa37858dbced4e606220e4b14516e676fdaf85291ba5647f19a5f0b');
const manifest=JSON.parse(manifestBytes);
const baseBytes=await readFile(join(frozen,'hosting-base.json'));
assert.equal(hash(baseBytes),manifest.hosting.baselineSha256);
const base=JSON.parse(baseBytes);
const path='home/home.script.js';
const original=await readFile(join(frozen,'reference',path));
const old=await readFile(join(frozen,'overlay',path));
assert.equal(gzipHash(original),base.files[path]);
const previous='wireStructuralHome(btn);';
const corrected="wireStructuralHome(document.getElementById('connect-now-btn'));";
assert.equal(old.toString().split(previous).length,2);
const fix=Buffer.from(old.toString().replace(previous,corrected));
const eol=original.toString().includes('\r\n')?'\r\n':'\n';
assert.equal(fix.toString().split(eol).slice(1).join(eol).replace(eol+'        '+corrected,''),original.toString());

function verifyStartup(bytes){
  const source=bytes.toString();
  const method=source.slice(source.indexOf('    initButtons: function()'),source.indexOf('    startCinematicExit: function()'));
  const startup=source.slice(source.indexOf('const waitForDOM = () => {'));
  assert.match(method,/connectBtn\.parentNode\.replaceChild\(newBtn, connectBtn\)/);
  assert.match(startup,/UserHomeLogic\.init\(\);/);
  let live, wired, menu=0, cinematic=0;
  const parent={ replaceChild(next, prior){assert.equal(prior,live);prior.isConnected=false;next.isConnected=true;live=next;} };
  const first={isConnected:true,parentNode:parent,cloneNode:()=>({isConnected:false,parentNode:parent})};
  live=first;
  const document={getElementById:id=>id==='connect-now-btn'?live:null,querySelectorAll:()=>[]};
  const ChatController={openTimeSelection(){menu++;}};
  runInNewContext(`const UserHomeLogic={${method}init(){this.initButtons()},startCinematicExit(){markCinematic()}};\n${startup}`,{
    document,ChatController,wireStructuralHome:node=>{wired=node;},markCinematic:()=>{cinematic++;},
    setTimeout:()=>{throw new Error('unexpected timer');},
  },{timeout:1000});
  assert.notEqual(live,first);
  assert.equal(first.isConnected,false);
  live.onclick();
  assert.equal(menu,1);assert.equal(cinematic,1);
  return {boundToLiveButton:wired===live&&wired.isConnected,legacyDurationSelection:menu===1};
}
const before=verifyStartup(old), after=verifyStartup(fix);
assert.equal(before.boundToLiveButton,false);
assert.deepEqual(after,{boundToLiveButton:true,legacyDurationSelection:true});
const stage=await mkdtemp(join(output,'structural-web-home-fix-'));
const save=async(p,b)=>{const file=join(stage,p);await mkdir(dirname(file),{recursive:true});await writeFile(file,b,{flag:'wx'});};
for(const [prefix,list] of [['backend',manifest.backend.files],['overlay',manifest.hosting.files]]){
  for(const row of list){
    const bytes=await readFile(join(frozen,prefix,row.path));assert.equal(hash(bytes),row.sha256,row.path);
    const changed=prefix==='overlay'&&row.path===path;
    if(changed){row.sha256=hash(fix);row.hostingHash=gzipHash(fix);}
    await save(prefix+'/'+row.path,changed?fix:bytes);
  }
}
for(const p of ['home/home.script.js','home/home.html','login/firebase-config.js','analytics/v1-release/summary-reader.mjs']){
  const b=await readFile(join(frozen,'reference',p));assert.equal(gzipHash(b),base.files[p]);await save('reference/'+p,b);
}
await save('hosting-base.json',baseBytes);
manifest.supersedesManifestSha256=supersedes;
manifest.replacementReason='Bind to the current Home button after legacy init replaces the original node.';
const sealed=JSON.stringify(manifest,null,2)+'\n';
await save('manifest.json',sealed);
await save('home-startup-verification.json',JSON.stringify({manifestSha256:hash(sealed),before,after,
  exactLegacyBodyUnchanged:true,backendByteIdentical:true,cloudWrites:0},null,2)+'\n');
console.log(JSON.stringify({stage,manifestSha256:hash(sealed),changed:path,backendByteIdentical:true,before,after,cloudWrites:0}));
