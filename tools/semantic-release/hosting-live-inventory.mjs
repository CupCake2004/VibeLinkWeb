// Read-only: writes the live Hosting release, version config and file inventory (path -> hash).
// Usage: node tools/semantic-release/hosting-live-inventory.mjs <out.json>
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const project='vibelink3-888ba',root=fileURLToPath(new URL('../../',import.meta.url));
const hosting='https://firebasehosting.googleapis.com/v1beta1',site=hosting+'/sites/'+project;
const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
const headers={Authorization:'Bearer '+await cli('./apiv2.js').getAccessToken()};
const api=async url=>{const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(25000)});const v=await r.json();if(r.status!==200)throw Error(r.status+' '+url);return v;};
const release=(await api(site+'/releases?pageSize=1')).releases[0],name=release.version.name;
const v=await api(hosting+'/'+name+'?fields=name,status,config,fileCount');
const files={};let cursor;
do{const p=await api(hosting+'/'+name+'/files?pageSize=1000'+(cursor?'&pageToken='+encodeURIComponent(cursor):''));for(const f of p.files)files[f.path.replace(/^\//u,'')]=f.hash;cursor=p.nextPageToken;}while(cursor);
await writeFile(process.argv[2],JSON.stringify({project,release:release.name,releaseTime:release.releaseTime,version:name,status:v.status,config:v.config,fileCount:Object.keys(files).length,files},null,2)+'\n');
console.log(JSON.stringify({release:release.name,version:name,releaseTime:release.releaseTime,files:Object.keys(files).length}));
