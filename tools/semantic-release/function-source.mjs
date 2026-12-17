// Read-only: prints state and downloads the deployed source archive of named gen2 functions.
// Usage: node tools/semantic-release/function-source.mjs <outDir> <functionName...>
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const project='vibelink3-888ba', root='C:/Users/MIHAI/Documents/Proiect/VibeLinkWeb', out=process.argv[2];
const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
const headers={Authorization:'Bearer '+await cli('./apiv2.js').getAccessToken()};
for(const name of process.argv.slice(3)){
  const r=await fetch(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/us-central1/functions/${name}`,{headers});
  const f=await r.json();
  const src=f.buildConfig?.source?.storageSource;
  console.log(JSON.stringify({name,state:f.state,updateTime:f.updateTime,sa:f.serviceConfig?.serviceAccountEmail,revision:f.serviceConfig?.revision,src,env:Object.keys(f.serviceConfig?.environmentVariables??{}).length}));
  if(!src)continue;
  const g=await fetch(`https://storage.googleapis.com/storage/v1/b/${src.bucket}/o/${encodeURIComponent(src.object)}?alt=media${src.generation?'&generation='+src.generation:''}`,{headers});
  console.log(name,'download',g.status);
  if(g.ok)await writeFile(join(out,name+'.zip'),Buffer.from(await g.arrayBuffer()));
}
