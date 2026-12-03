// Mechanical packaging only: unchanged shared runtime, contained inside Firebase functions source.
// No credentials, cloud reads, deployment or inference.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dest=resolve(root,'functions/postanalysis-direct/runtime');
export const files=['frontend/analysis/direct-base/results.mjs','frontend/analysis/direct-base/profile.mjs','frontend/analysis/direct-base/parser-v3.mjs','frontend/analysis/direct-base/literal-citations.mjs','frontend/analysis/structural-observations.mjs','frontend/analysis/dialogue-observations.mjs','frontend/analysis/revealed-game-events.mjs'];
export async function packageRuntime(checkOnly=false){
 const pins=[];for(const path of files){const source=await readFile(resolve(root,path)),target=resolve(dest,path);if(!target.startsWith(dest+'/')&&!target.startsWith(dest+'\\'))throw Error('runtime-path-invalid');
  if(checkOnly){const saved=await readFile(target);if(!source.equals(saved))throw Error('runtime-copy-stale:'+path);}else{await mkdir(dirname(target),{recursive:true});await writeFile(target,source);}
  pins.push({path,packaged:relative(root,target).replaceAll('\\','/'),sha256:createHash('sha256').update(source).digest('hex'),bytes:source.length});
 }if(!(await readFile(resolve(root,'functions/postanalysis-direct/profile.mjs'))).equals(await readFile(resolve(root,'frontend/analysis/direct-base/profile.mjs'))))throw Error('profile-copies-diverged');return pins;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify({mode:process.argv.includes('--check')?'verified':'packaged',files:await packageRuntime(process.argv.includes('--check')),paidCalls:0}));
