import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

export const deployedTarget=Object.freeze({
 project:'vibelink-structural-qa-7c92',region:'us-central1',function:'getVerifiedConversationObservationsQaV1',
 service:'projects/vibelink-structural-qa-7c92/locations/us-central1/services/getverifiedconversationobservationsqav1',
 sourceBucket:'gcf-v2-sources-825874147388-us-central1',
 sourceObject:'getVerifiedConversationObservationsQaV1/function-source.zip',
 origin:'http://127.0.0.1:5542',
});
export const proofHash=bytes=>createHash('sha256').update(bytes).digest('hex');
const fail=code=>Object.assign(Error(code),{code});
const need=(ok,code)=>{if(!ok)throw fail(code);};
const limit=5*1024*1024;

// Bounded, in-memory inspection of the two ZIP methods emitted by the deployer.
// No extraction, arbitrary file writes, or execution of the downloaded source.
export function readPublishedZip(b){
 const files=new Map();
 need(Buffer.isBuffer(b)&&b.length>=22&&b.length<=limit,'published-zip-size-invalid');
 let end=b.length-22;
 while(end>=Math.max(0,b.length-65557)&&b.readUInt32LE(end)!==0x06054b50)end--;
 need(end>=Math.max(0,b.length-65557)&&end+22+b.readUInt16LE(end+20)===b.length,'published-zip-directory-missing');
 need(b.readUInt32LE(end+4)===0&&b.readUInt16LE(end+8)===b.readUInt16LE(end+10),'published-zip-segmented');
 const count=b.readUInt16LE(end+10);
 let central=b.readUInt32LE(end+16),expanded=0;
 need(count>0&&count<=64&&central+b.readUInt32LE(end+12)===end,'published-zip-directory-invalid');
 for(let i=0;i<count;i++){
  need(central+46<=end&&b.readUInt32LE(central)===0x02014b50,'published-zip-entry-invalid');
  const flags=b.readUInt16LE(central+8),method=b.readUInt16LE(central+10),compressed=b.readUInt32LE(central+20),size=b.readUInt32LE(central+24);
  const nameSize=b.readUInt16LE(central+28),local=b.readUInt32LE(central+42);
  const name=b.toString('utf8',central+46,central+46+nameSize);
  central+=46+nameSize+b.readUInt16LE(central+30)+b.readUInt16LE(central+32);
  need(central<=end&&!name.startsWith('/')&&/^[a-zA-Z0-9_.@/-]+$/.test(name)&&!name.split('/').includes('..')&&!files.has(name),
   'published-zip-path-invalid');
  need(!(flags&1)&&[0,8].includes(method)&&size<=limit&&expanded+size<=limit&&
   local+30<=end&&b.readUInt32LE(local)===0x04034b50,'published-zip-compression-invalid');
  const start=local+30+b.readUInt16LE(local+26)+b.readUInt16LE(local+28);
  need(start+compressed<=end,'published-zip-entry-range-invalid');
  expanded+=size;
  const data=method===0?b.subarray(start,start+compressed):inflateRawSync(b.subarray(start,start+compressed),{maxOutputLength:Math.max(1,size)});
  need(data.length===size,'published-zip-length-invalid');
  if(!name.endsWith('/'))files.set(name,data);
 }
 need(central===end,'published-zip-directory-mismatch');
 return files;
}

export async function verifyDeployedObservations({get,standaloneManifest}){
 const {project,region,service,sourceBucket,sourceObject}=deployedTarget;
 const endpoint=deployedTarget.function;
 const f=await get('https://cloudfunctions.googleapis.com/v2/projects/'+project+'/locations/'+region+'/functions/'+endpoint);
 const src=f.buildConfig?.sourceProvenance?.resolvedStorageSource;
 const revision=f.serviceConfig?.revision;
 need(f.state==='ACTIVE'&&f.serviceConfig?.service===service&&/^[a-z0-9-]{8,90}$/.test(revision??'')&&
  src?.bucket===sourceBucket&&src.object===sourceObject&&/^\d{10,30}$/.test(src.generation??''),'published-source-not-pinned');
 const binary=await get('https://storage.googleapis.com/storage/v1/b/'+sourceBucket+'/o/'+encodeURIComponent(sourceObject)+
  '?alt=media&generation='+src.generation,{binary:true,maxBytes:limit});
 const files=readPublishedZip(binary);
 const certified=standaloneManifest.files.filter(x=>x.path.startsWith('cloud/'));
 need(files.size===certified.length&&certified.every(x=>{
  const body=files.get(x.path.slice('cloud/'.length));return body&&proofHash(body)===x.sha256;
 }),'published-bytes-do-not-match-approved-package');
 const core=files.get('tools/qa/deepinfra-postanalysis/v1-main/verified-observations-cloud-candidate.mjs').toString('utf8');
 const wrapper=files.get('index.cjs').toString('utf8');
 need(/registerVerifiedObservationsQaRead/.test(wrapper)&&/enforceAppCheck:\s*true/.test(core)&&/auth\?\.uid&&request\.app\?\.appId===APP_ID/.test(core)&&
  /read\(`conversation_memberships\/\$\{uid\}\/analysis_sources\/\$\{data.roomId\}`\)/.test(core)&&
  /receipt\.uid===uid&&receipt\.roomId===data\.roomId/.test(core)&&/exactPair\(room\.participants\)/.test(core)&&
  /mappings\.find\(\(\[,id\]\)=>id===data\.roomId\)/.test(core),'published-security-guards-not-confirmed');
 return {revision,sourceGeneration:src.generation,sourceSha256:proofHash(binary),filesMatched:files.size,
  authRequired:true,appCheckEnforced:true,roomEntitlementRequired:true};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)&&process.argv[2]==='--inspect'){
 const {getToken}=await import('./structural-cloud-ops.mjs');
 const {readFile}=await import('node:fs/promises');
 const manifest=JSON.parse(await readFile(new URL('../../../../output/private-evaluation/verified-observations-firebase-qa-standalone-01/manifest.json',import.meta.url),'utf8'));
 const tokenFor=await getToken();
 try{
  const get=async (url,{binary=false,maxBytes=limit}={})=>{
   const res=await fetch(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+await tokenFor()}});
   need(res.ok,'published-proof-read-http-'+res.status);
   if(!binary)return res.json();
   const size=Number(res.headers.get('content-length'));need(size>0&&size<=maxBytes,'published-proof-download-size-unverified');
   const data=Buffer.from(await res.arrayBuffer());need(data.length===size,'published-proof-download-size-mismatch');return data;
  };
  console.log(JSON.stringify(await verifyDeployedObservations({get,standaloneManifest:manifest})));
 }catch(e){console.log(JSON.stringify({failure:e?.code??e?.name}));process.exitCode=1;}
}
