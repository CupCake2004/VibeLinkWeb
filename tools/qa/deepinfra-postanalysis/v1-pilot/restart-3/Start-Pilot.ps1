param(
    [ValidateSet('verify','activate','status','ready','cleanup')][string]$Phase = 'verify',
    [string]$Room = '',
    [string]$ChromeDigest = '',
    [string]$CodexDigest = ''
)
$ErrorActionPreference = 'Stop'
$qaDataRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../../../..')).Path
Set-Location -LiteralPath $qaDataRoot
$qaDataOps = Join-Path $PSScriptRoot 'ops.mjs'
function Invoke-QaData([string[]]$QaArgs) {
    & node $qaDataOps @QaArgs
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa si nu apasa Start. Pastram dovezile si verificam statusul.' }
}
function Confirm-QaData([string]$Message) {
    if ((Read-Host ($Message + ' Scrie exact APROB')) -cne 'APROB') { throw 'Oprit fara aprobare; nicio inferenta.' }
}
if ($Phase -eq 'verify') { Invoke-QaData -QaArgs @('verify'); return }
if (-not $Room) { $Room = Read-Host 'ID-ul EXACT al NOII camere incheiate, identic in ambele file' }
if ($Phase -eq 'activate') {
    if (-not $ChromeDigest) { $ChromeDigest = Read-Host 'Digestul capturat independent in Chrome' }
    if (-not $CodexDigest) { $CodexDigest = Read-Host 'Digestul capturat independent in Codex' }
    if ($ChromeDigest -cnotmatch '^[a-f0-9]{64}$' -or $CodexDigest -cnotmatch '^[a-f0-9]{64}$' -or $ChromeDigest -cne $CodexDigest) { throw 'Digesturile lipsesc sau difera. Oprit fara activare; nu copia un digest peste celalalt.' }
    Confirm-QaData ('Aprobi camera ' + $Room + ' cu transport direct-pilot-datamessage-1, numai cele doua conturi QA, maximum 12 apeluri seriale, rezerva maxima 0,035640 USD si plafon cumulat NESCHIMBAT 3,368401 USD? Acorduri noi, acces maximum o ora, fara retry/fallback, curatare explicita. Comanda nu porneste inferenta.')
    Invoke-QaData -QaArgs @('activate','--room',$Room,'--chrome-digest',$ChromeDigest,'--codex-digest',$CodexDigest,'--approval','APROB-PILOT-DATAMESSAGE-0.035640')
    Write-Host 'Activare limitata. Fara refresh dupa captura: confirma manual acordul in AMBELE file, apoi ruleaza -Phase ready.'
    Write-Host 'Numai dupa readyForManualStart:true, UN participant apasa Start o singura data; celalalt foloseste recuperarea.'
}
if ($Phase -eq 'status' -or $Phase -eq 'ready') { Invoke-QaData -QaArgs @($Phase,'--room',$Room) }
if ($Phase -eq 'cleanup') {
    Confirm-QaData 'Dupa salvarea dovezilor, revoci aceasta camera si stergi relay-ul criptat si metadatele acordurilor? Contabilitatea si costurile necunoscute raman. Stergerea locala se face separat in ambele conturi.'
    Invoke-QaData -QaArgs @('cleanup','--room',$Room,'--approval','APROB-CURATARE-PILOT-DATAMESSAGE')
}
