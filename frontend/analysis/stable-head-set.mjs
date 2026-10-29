import {contextualHeadVersion,TEXTUAL_CENTERS,contextualLabels} from './contextual-linear-head.mjs';
import {validateBindingSet,validateBindingForHead} from './center-release-contract.mjs';
const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
export async function stableHeadSetDigest(value){
 const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(value)));
 return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function validateStableHeadSet(artifact,manifest){
 if(artifact?.schemaVersion!==2||artifact.qaOnly!==true||artifact.productScoresEnabled!==false||
   artifact.encodingProfile?.digest!==manifest.profile?.digest||await stableHeadSetDigest(artifact.encodingProfile.spec)!==manifest.profile.digest||
   JSON.stringify(Object.keys(artifact.heads??{}).sort())!==JSON.stringify([...TEXTUAL_CENTERS].sort()))throw Error('stable-head-set-profile');
 const versions={},models={};
 if(manifest.centerBindings)await validateBindingSet(manifest.centerBindings);
 for(const center of TEXTUAL_CENTERS){
  const a=artifact.heads[center],h=manifest.headInventory?.[center];
  if(a?.qaOnly!==true||a.encodingProfile?.digest!==manifest.profile.digest||JSON.stringify(a.encodingProfile)!==JSON.stringify(artifact.encodingProfile)||
    JSON.stringify(Object.keys(a.headModel?.heads??{}))!==JSON.stringify([center])||await contextualHeadVersion(a.headModel)!==a.headModelVersion||
    h?.modelVersion!==a.headModelVersion||h.profileDigest!==manifest.profile.digest||h.quality!=='unvalidated'||
    JSON.stringify(a.headModel.heads[center].activeLabels)!==JSON.stringify(contextualLabels(center,a.headModel.rubricVersion))||
    JSON.stringify(h.activeLabels)!==JSON.stringify(a.headModel.heads[center].activeLabels))throw Error('stable-head-set-incompatible-head');
  versions[center]=a.headModelVersion;models[center]=a.headModel;
  if(manifest.centerBindings)await validateBindingForHead(manifest.centerBindings[center],a.headModel,manifest.profile,manifest.formatter);
 }
 const version='qwen-stable-six-'+await stableHeadSetDigest({profileDigest:manifest.profile.digest,versions});
 if(version!==artifact.version||manifest.version!==version)throw Error('stable-head-set-version');
 return {version,models};
}
