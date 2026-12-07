// Analytics overlay for account-synced summaries: patches the LIVE summary-reader.mjs and adds
// account-facts-sync.mjs. Writes <stage>/analytics-overlay.json + overlay files. No deploy.
// Usage: node tools/semantic-release/build-sync-overlay.mjs <stageDir>
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)),stage=resolve(process.argv[2]??'');
assert(process.argv.length===3,'stage directory required');
const P='analytics/v1-release/',sha=b=>createHash('sha256').update(b).digest('hex');
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 if(r.status===404)return null;assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
const one=(t,a,b)=>{assert.equal(t.split(a).length,2,'anchor: '+a.slice(0,80));return t.replace(a,()=>b);};
const files=[];
async function put(path,text){
 const before=await live(path),data=Buffer.from(text);
 if(before!==null&&sha(Buffer.from(before))===sha(data))return;
 await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),data);
 files.push({path,sha256:sha(data),bytes:data.length,liveSha256:before===null?null:sha(Buffer.from(before))});
}
let sync=await readFile(join(root,'frontend/analysis/account-facts-sync.mjs'),'utf8');
sync=one(sync,"from '../login/firebase-config.js';","from '/login/firebase-config.js';");
await put(P+'account-facts-sync.mjs',sync);
// Same shared-transcript module as Home (served to Analytics for pending-result recovery).
await put(P+'analysis/indicators/semantic-v2-summary.mjs',await readFile(join(root,'frontend/analysis/indicators/semantic-v2-summary.mjs'),'utf8'));
let reader=await live(P+'summary-reader.mjs');
assert(reader,'live summary-reader missing');
if(!reader.includes('account-facts-sync.mjs')){
 reader=one(reader,"export async function openReleaseSummaryReader(uid, current = () => false) {",
  "async function openLocalSummaryReader(uid, current = () => false) {");
 reader=one(reader,"const uidPattern = ","import {preferFacts,readAccountFacts,uploadAccountFacts} from './account-facts-sync.mjs?v=20261207-account-facts-v1';\nconst uidPattern = ");
 reader+=`
// Device copy first, account copy as fallback (new device, cleared browser). A local summary
// missing from the account, or richer than it, is uploaded. Never a transcript.
export async function openReleaseSummaryReader(uid, current = () => false) {
  if (!uidPattern.test(uid) || !current()) throw new Error('invalid-local-summary-owner');
  let local = null;
  try { local = await openLocalSummaryReader(uid, current); } catch { local = null; }
  if (!current()) { local?.close(); throw new Error('invalid-local-summary-owner'); }
  return {
    async getFacts(roomId) {
      if (!idPattern.test(roomId) || !current()) throw new Error('invalid-local-summary-room');
      const [own, account] = await Promise.all([local ? local.getFacts(roomId).catch(() => null) : null,
        readAccountFacts(uid, roomId).catch(() => null)]);
      if (!current()) return null;
      const best = preferFacts(own, account);
      if (own && best === own && (!account || (own.productSemanticV2 && !account.productSemanticV2)))
        void uploadAccountFacts(uid, own).catch(() => {});
      return best;
    },
    async attachSemanticV2(roomId, summary) {
      if (!idPattern.test(roomId) || !current()) return false;
      if (local && await local.attachSemanticV2(roomId, summary).catch(() => false)) {
        const facts = await local.getFacts(roomId).catch(() => null);
        if (facts) await uploadAccountFacts(uid, facts).catch(() => {});
        return true;
      }
      const remote = await readAccountFacts(uid, roomId).catch(() => null);
      if (!current() || remote?.status !== 'factual-only' || remote.productSemanticPendingV1 !== true || remote.productSemanticV2) return false;
      const verified = readSemanticV2Summary(summary, { roomId, owner: uid, maxMessages: remote.coverage?.messages });
      if (!verified) return false;
      const next = { ...remote, productSemanticV2: verified };
      delete next.productSemanticPendingV1;
      return uploadAccountFacts(uid, next).catch(() => false);
    },
    close() { local?.close(); },
  };
}
`;
}
await put(P+'summary-reader.mjs',reader);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({builtAt:new Date().toISOString(),files},null,2)+'\n');
console.log(JSON.stringify({files:files.map(f=>f.path)}));
