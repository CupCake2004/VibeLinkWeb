// The editorial archive is independent of whether enough verified lessons
// can be exposed in both languages to justify the paid transfer comparison.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {ROOT,digest,pretty,missing} from '../../plan.mjs';
import {PROTOCOL,protocolInputs} from './situational-transfer.mjs';
import {reviewedRevision} from './situational-revision.mjs';
import {DRAFTS,buildVerifiedV4} from './situational-transfer-lessons.mjs';
import {exact,loadManifest,writeJson} from './guided-batch.mjs';

assert.equal(resolve('.'),resolve(ROOT));
assert.deepEqual(process.argv.slice(2),['--archive-qa-only']);
const {manifest,sha}=await loadManifest(PROTOCOL),v=await protocolInputs();
assert.equal(digest(pretty(v.base)),manifest.baseLibrarySha256);
await exact(PROTOCOL,'proposed-lessons-not-for-inference.json',digest(pretty(DRAFTS)));
const {p,r,report}=await reviewedRevision();
await exact(p.dir,'report-offline.json',digest(pretty(report)));
const result=buildVerifiedV4(v.base,report);
if(result.library){
 const out=join(p.dir,'verified-library-qa');await missing(out);await mkdir(out);
 await writeJson(out,'library-v4-qa-candidate.json',result.library);
 await writeJson(out,'receipt.json',{sha256:digest(pretty(result.library)),protocolSha256:sha,
  baseLibrarySha256:manifest.baseLibrarySha256,revisionSealSha256:r.sealSha,revisionReviewSha256:digest(pretty(report)),
  sources:result.sources,rejected:result.rejected,promoted:false,defaultUnchanged:true,providerCalls:0});
}
console.log(JSON.stringify({archived:result.sources.length,notVerified:result.rejected.length,promoted:false,providerCalls:0}));
