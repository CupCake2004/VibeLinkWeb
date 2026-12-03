param([ValidateSet('verify','deploy')][string]$Phase='verify')
$ErrorActionPreference='Stop'
$qaDeployRepairRoot=(Resolve-Path (Join-Path $PSScriptRoot '../../../../..')).Path
Set-Location -LiteralPath $qaDeployRepairRoot
$qaDeployRepairOps=Join-Path $PSScriptRoot 'ops.mjs'
if($Phase -eq 'deploy'){
 $qaDeployRepairApproval=Read-Host 'Aprobi o singura reluare a deploy-ului DOAR pentru postanalyseDirectQaPilot in vibelink3-888ba, dupa repararea dependintelor si verificarea read-only ca functia nu s-a schimbat? Pastram lockul vechi ca dovada. Fara Hosting/rules, secrete, granturi, schimbare de buget sau inferenta. Scrie exact APROB'
 if($qaDeployRepairApproval -cne 'APROB'){throw 'Oprit fara aprobare.'}
 & node $qaDeployRepairOps deploy --approval APROB-DEPLOY-DEPENDENCIES-1230
}else{
 & node $qaDeployRepairOps verify
}
if($LASTEXITCODE -ne 0){throw 'Oprit. Nu relansa si nu apasa Start. Verificam jurnalul si statusul.'}
