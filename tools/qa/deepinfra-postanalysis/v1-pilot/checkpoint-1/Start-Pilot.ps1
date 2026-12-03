param(
 [ValidateSet('verify','deploy','activate','ready','status','cleanup','cleanupOld')][string]$Phase='verify',
 [string]$Room='', [string]$ChromeDigest='', [string]$CodexDigest=''
)
$ErrorActionPreference='Stop'
$qaCheckpointRoot=(Resolve-Path (Join-Path $PSScriptRoot '../../../../..')).Path
Set-Location -LiteralPath $qaCheckpointRoot
$qaCheckpointOps=Join-Path $PSScriptRoot 'ops.mjs'
function Invoke-QaCheckpoint([string[]]$QaArgs) { & node $qaCheckpointOps @QaArgs; if($LASTEXITCODE -ne 0){throw 'Oprit. Nu relansa automat si nu apasa Start. Verificam statusul.'} }
function Confirm-QaCheckpoint([string]$Message) {if((Read-Host ($Message+' Scrie exact APROB')) -cne 'APROB'){throw 'Oprit fara aprobare.'}}
if($Phase -eq 'verify'){Invoke-QaCheckpoint -QaArgs @('verify');return}
if($Phase -eq 'deploy'){
 Confirm-QaCheckpoint 'Aprobi deploy DOAR pentru postanalyseDirectQaPilot in vibelink3-888ba, cu backend 1230 s si validator job 1200 s? Fara Hosting/rules, secrete, granturi sau activare globala. Nicio inferenta si nicio majorare de buget prin deploy.'
 Invoke-QaCheckpoint -QaArgs @('deploy','--approval','APROB-DEPLOY-CHECKPOINT-20M');return
}
if($Phase -eq 'cleanupOld'){$Room='e5650b5d-be30-446d-bf7d-cdac1373239f'}
if(-not $Room){$Room=Read-Host 'ID-ul EXACT al NOII camere incheiate, identic in ambele file'}
if($Phase -eq 'activate'){
 if(-not $ChromeDigest){$ChromeDigest=Read-Host 'Digestul capturat independent in Chrome'}
 if(-not $CodexDigest){$CodexDigest=Read-Host 'Digestul capturat independent in Codex'}
 if($ChromeDigest -cnotmatch '^[a-f0-9]{64}$' -or $ChromeDigest -cne $CodexDigest){throw 'Digesturi lipsa sau diferite. Nu copia unul peste celalalt; nu activam.'}
 Confirm-QaCheckpoint ('Aprobi camera NOUA '+$Room+', o proba fictiva noua de cel mult 12 apeluri seriale, rezerva maxima 0,035640 USD, supliment plafon 0,028169 USD si plafon cumulat 3,396570 USD? Nu este continuarea celor 7 vechi. Job 20 minute, 390 s/apel, checkpoint local criptat maximum o ora, acorduri manuale noi. Fara retry/fallback sau pornire automata. Aprobarea camerei vechi devine inactiva; originalele si contabilitatea raman pastrate.')
 Invoke-QaCheckpoint -QaArgs @('activate','--room',$Room,'--chrome-digest',$ChromeDigest,'--codex-digest',$CodexDigest,'--approval','APROB-CAMERA-CHECKPOINT-0.035640')
 Write-Host 'Activare fara inferenta. Confirma manual acordul in AMBELE file, apoi -Phase ready. Numai dupa readyForManualStart:true, Start o singura data intr-un singur cont.';return
}
if($Phase -eq 'ready' -or $Phase -eq 'status'){Invoke-QaCheckpoint -QaArgs @($Phase,'--room',$Room);return}
if($Phase -eq 'cleanup' -or $Phase -eq 'cleanupOld'){
 Confirm-QaCheckpoint ('Dupa pastrarea dovezilor, aprobi revocarea si stergerea relay-ului criptat si metadatelor acordurilor camerei '+$Room+'? Contabilitatea si tombstone-ul raman; arhiva QA criptata locala ramane. Stergerea locala in browsere se face independent. Aceasta nu porneste alta proba.')
 $qaCheckpointApproval=if($Phase -eq 'cleanupOld'){'APROB-CURATARE-PROBA-PARTIALA'}else{'APROB-CURATARE-CHECKPOINT'}
 Invoke-QaCheckpoint -QaArgs @($Phase,'--room',$Room,'--approval',$qaCheckpointApproval)
}
