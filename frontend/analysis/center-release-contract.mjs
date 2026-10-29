// Artifact identities and report binding, not a semantic evaluator or score.
// Persist only public algorithm/configuration metadata, never content digests.
import {TEXTUAL_CENTERS,contextualHeadVersion} from './contextual-linear-head.mjs';
import {STRUCTURAL_OBSERVATION_VERSION} from './structural-observations.mjs';
import {STRUCTURAL_ARITHMETIC_REPORT,structuralArithmeticReportStatus} from './structural-arithmetic-contract.mjs';
export const TYPED_CENTER_RELEASE='typed-center-release-1';
export const BOUND_EIGHT_CENTER_CONTRACT='eight-center-typed-2';
export const REPORT_KINDS=Object.freeze(['acceptance','arithmetic','interpretation','analytics']);
const centers=[...TEXTUAL_CENTERS,'reciprocity','rhythm'],hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9._:/+-]{1,160}$/.test(x);
const only=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&Object.keys(o).every(k=>keys.includes(k));
export const canonicalCenterValue=v=>Array.isArray(v)?'['+v.map(canonicalCenterValue).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonicalCenterValue(v[k])).join(',')+'}':JSON.stringify(v);
export async function centerContractDigest(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonicalCenterValue(value)));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
export function centerConfiguration(binding){
  const {schemaVersion,center,kind,policy,rubricVersion,formatter,profile,weights,calibration,observationVersion}=binding;
  return structuredClone({schemaVersion,center,kind,policy,rubricVersion,formatter,profile,weights,calibration,observationVersion});
}
function checkRef(ref){return ref===null||only(ref,['id','version','digest'])&&id(ref.id)&&id(ref.version)&&hex(ref.digest);}
export function checkCenterBindingShape(b){
  if(!only(b,['schemaVersion','center','kind','policy','rubricVersion','formatter','profile','weights','calibration','observationVersion','reports','configurationDigest','bindingDigest'])||
    b.schemaVersion!==1||!centers.includes(b.center)||!hex(b.configurationDigest)||!hex(b.bindingDigest)||
    !only(b.policy,['id','version','digest'])||!id(b.policy.id)||!Number.isSafeInteger(b.policy.version)||b.policy.version<1||!hex(b.policy.digest)||
    !only(b.reports,REPORT_KINDS)||!Object.values(b.reports).every(checkRef))throw TypeError('invalid-center-binding');
  if(TEXTUAL_CENTERS.includes(b.center)){
    if(b.kind!==(b.center==='expression'?'semantic-binary':'semantic-ternary')||!id(b.rubricVersion)||b.observationVersion!==null||
      !only(b.formatter,['id','sha256'])||!id(b.formatter.id)||!hex(b.formatter.sha256)||
      !only(b.profile,['id','digest'])||!id(b.profile.id)||!hex(b.profile.digest)||
      !only(b.weights,['modelVersion','sha256'])||!/^qwen-contextual-[a-f0-9]{64}$/.test(b.weights.modelVersion)||!hex(b.weights.sha256))throw TypeError('invalid-semantic-binding');
    const c=b.calibration,t=c?.thresholds;
    if(!only(c,['applied','algorithmVersion','sourceModelVersion','artifactSha256','thresholds'])||typeof c.applied!=='boolean'||
      !only(t,['minimumProbability','minimumMargin','temperature'])||!Number.isFinite(t.minimumProbability)||t.minimumProbability<.5||t.minimumProbability>=1||
      !Number.isFinite(t.minimumMargin)||t.minimumMargin<=0||t.minimumMargin>=1||!Number.isFinite(t.temperature)||t.temperature<.05||t.temperature>10||
      (c.applied? !id(c.algorithmVersion)||!/^qwen-contextual-[a-f0-9]{64}$/.test(c.sourceModelVersion)||!hex(c.artifactSha256):
        c.algorithmVersion!==null||c.sourceModelVersion!==null||c.artifactSha256!==null||t.temperature!==1))throw TypeError('invalid-calibration-binding');
    if(b.reports.arithmetic!==null||b.reports.interpretation!==null)throw TypeError('semantic-structural-report-mix');
  }else if(b.kind!=='structural'||b.observationVersion!==STRUCTURAL_OBSERVATION_VERSION||
    [b.rubricVersion,b.formatter,b.profile,b.weights,b.calibration,b.reports.acceptance].some(x=>x!==null))throw TypeError('invalid-structural-binding');
  return true;
}
export async function createCenterBinding(configuration,reports=Object.fromEntries(REPORT_KINDS.map(k=>[k,null]))){
  const config=structuredClone(configuration),refs=structuredClone(reports);
  const payload={...config,reports:refs,configurationDigest:await centerContractDigest(config)};
  const binding={...payload,bindingDigest:await centerContractDigest(payload)};await validateCenterBinding(binding);return binding;
}
export async function validateCenterBinding(b){
  checkCenterBindingShape(b);
  if(await centerContractDigest(centerConfiguration(b))!==b.configurationDigest)throw TypeError('center-configuration-digest');
  const {bindingDigest,...payload}=b;if(await centerContractDigest(payload)!==bindingDigest)throw TypeError('center-binding-digest');
  return true;
}
export async function validateBindingForHead(b,model,profile,formatter){
  await validateCenterBinding(b);const h=model.heads[b.center],c=model.calibration,t=model.thresholds.byCenter?.[b.center]??model.thresholds;
  if(!h||b.weights.modelVersion!==await contextualHeadVersion(model)||b.weights.sha256!==await centerContractDigest(h)||
    b.rubricVersion!==model.rubricVersion||b.profile.id!==profile.id||b.profile.digest!==profile.digest||
    canonicalCenterValue(b.formatter)!==canonicalCenterValue(formatter)||b.calibration.applied!==model.thresholds.calibrated||
    canonicalCenterValue(b.calibration.thresholds)!==canonicalCenterValue({minimumProbability:t.minimumProbability,minimumMargin:t.minimumMargin,temperature:t.temperature??1})||
    (c&&(b.calibration.artifactSha256!==await centerContractDigest(c)||b.calibration.algorithmVersion!==c.algorithmVersion||b.calibration.sourceModelVersion!==c.sourceModelVersion)))throw TypeError('center-head-binding-mismatch');
  return true;
}
// The envelope binds an existing typed report to one exact configuration. It
// never changes thresholds, metrics, provenance or the report's acceptance.
export async function bindTypedCenterReport(binding,report,{id:reportId,sourceSha256,independentValidation=false}={}){
  await validateCenterBinding(binding);
  if(!id(reportId)||!hex(sourceSha256)||report?.rubricVersion!=='contextual-acceptance-typed-3'||
    !['ro','en'].every(l=>report.byLanguage?.[l]?.centers?.[binding.center]))throw TypeError('invalid-typed-center-report');
  const receipt={schemaVersion:1,kind:'typed-center-report-binding-1',reportKind:'acceptance',id:reportId,
    version:report.rubricVersion,center:binding.center,configurationDigest:binding.configurationDigest,
    sourceSha256,independentValidation,report:structuredClone(report)};
  const digest=await centerContractDigest(receipt);return {reference:{id:reportId,version:receipt.version,digest},receipt};
}
export async function bindStructuralArithmeticReport(binding,report,{id:reportId,sourceSha256}={}){
  await validateCenterBinding(binding);
  if(!id(reportId)||!hex(sourceSha256)||structuralArithmeticReportStatus(report,binding).status==='unavailable')throw TypeError('invalid-structural-arithmetic-report');
  const receipt={schemaVersion:1,kind:'structural-arithmetic-report-binding-1',reportKind:'arithmetic',id:reportId,
    version:STRUCTURAL_ARITHMETIC_REPORT,center:binding.center,configurationDigest:binding.configurationDigest,
    sourceSha256,report:structuredClone(report)};
  const digest=await centerContractDigest(receipt);return{reference:{id:reportId,version:receipt.version,digest},receipt};
}
export async function centerReportStatus(binding,registry,kind,language='ro'){
  try{await validateCenterBinding(binding);}catch(_){return {status:'unavailable',reason:'binding-incompatible'};}
  const ref=binding.reports[kind];if(!ref)return {status:'unavailable',reason:kind+'-report-missing'};
  const receipt=registry?.[ref.digest];if(!receipt)return {status:'unavailable',reason:kind+'-report-unavailable'};
  if(await centerContractDigest(receipt)!==ref.digest||receipt.id!==ref.id||receipt.version!==ref.version||
    receipt.center!==binding.center||receipt.configurationDigest!==binding.configurationDigest||receipt.reportKind!==kind)
    return {status:'unavailable',reason:kind+'-report-incompatible'};
  if(kind==='acceptance'){
    const r=receipt.report,m=r?.byLanguage?.[language]?.centers?.[binding.center],labels=binding.kind==='semantic-binary'?['support','abstain']:['support','counter'];
    if(receipt.kind!=='typed-center-report-binding-1'||r?.rubricVersion!=='contextual-acceptance-typed-3'||
      canonicalCenterValue(m?.activeLabels)!==canonicalCenterValue(labels))return {status:'unavailable',reason:'acceptance-report-incompatible'};
    // Keep the existing typed acceptance conditions; do not trust only a flag.
    const common=r.byLanguage[language];
    const valid=m.cases>0&&m.independentlyAdjudicated===m.cases&&m.evaluable>=30&&m.macroF1>=.65&&
      labels.every(l=>m.f1ByLabel?.[l]?.support>=5);
    if(receipt.independentValidation!==true||m.accepted!==true||common.accepted!==true||!valid||
      m.reasons?.length||common.reasons?.length)return {status:'not-accepted',reason:'acceptance-not-accepted',
        reasons:[...(m.reasons??[]),...(common.reasons??[])]};
    return {status:'accepted',reason:null};
  }
  if(kind==='arithmetic')return receipt.kind==='structural-arithmetic-report-binding-1'&&receipt.version===STRUCTURAL_ARITHMETIC_REPORT?
    structuralArithmeticReportStatus(receipt.report,binding):{status:'unavailable',reason:'arithmetic-report-incompatible'};
  // Interpretative/Analytics approval still needs a separate versioned validator.
  return {status:'unavailable',reason:kind+'-validator-unavailable'};
}
export async function validateBindingSet(bindings){
  if(!bindings||canonicalCenterValue(Object.keys(bindings).sort())!==canonicalCenterValue([...centers].sort()))throw TypeError('incomplete-center-binding-set');
  for(const c of centers){if(bindings[c]?.center!==c)throw TypeError('wrong-center-binding');await validateCenterBinding(bindings[c]);}
  return true;
}
