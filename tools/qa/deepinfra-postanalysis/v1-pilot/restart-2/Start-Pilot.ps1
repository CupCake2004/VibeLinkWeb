param(
    [ValidateSet('verify','retire','activate','status','ready','cleanup')][string]$Phase = 'retire',
    [string]$Room = ''
)
$ErrorActionPreference = 'Stop'
$qaRestartRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../../../..')).Path
Set-Location -LiteralPath $qaRestartRoot
$qaRestartOps = Join-Path $PSScriptRoot 'ops.mjs'
function Invoke-QaRestart([string[]]$QaArgs) {
    & node $qaRestartOps @QaArgs
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa automat si nu apasa Start. Verificam statusul.' }
}
function Confirm-QaRestart([string]$Message) {
    if ((Read-Host ($Message + ' Scrie exact APROB')) -cne 'APROB') { throw 'Oprit fara aprobare; nicio inferenta.' }
}
if ($Phase -eq 'verify') { Invoke-QaRestart -QaArgs @('verify') }
if ($Phase -eq 'retire') {
    Confirm-QaRestart 'Revoci NUMAI aprobarea si acordurile camerei vechi e1f09df6-d0c3-4f3e-b040-3325c7e66e34? Se sterg metadatele acordurilor si cheile publice ale lor, se pastreaza un tombstone si bugetul integral. Operatia se opreste daca exista orice job. Nu activeaza alta camera si nu apeleaza DeepInfra.'
    Invoke-QaRestart -QaArgs @('retire','--approval','APROB-REVOCARE-CAMERA-VECHE')
    Write-Host 'Camera veche este retrasa. Acum poti reincarca AMBELE file VibeLink pentru corectia locala si crea o singura camera fictiva noua.'
    Write-Host 'Nu schimba conturile QA si nu reseta identitatile E2EE. Dupa cele 12 mesaje, inchide camera si pastreaza filele deschise.'
}
if ($Phase -eq 'activate') {
    if (-not $Room) { $Room = Read-Host 'ID-ul EXACT al NOII camere incheiate, din panoul Snapshot / room' }
    Confirm-QaRestart ('Aprobi inlocuirea unica a aprobarii pe camera ' + $Room + ', cele doua conturi QA, maximum 12 apeluri seriale, rezerva maxima 0,035640 USD si plafon cumulat NESCHIMBAT 3,368401 USD, acces/acord maximum o ora si curatare explicita? Nu exista retry sau pornire automata.')
    Invoke-QaRestart -QaArgs @('activate','--room',$Room,'--approval','APROB-INLOCUIRE-UNICA-0.035640')
    Write-Host 'Activare limitata, fara inferenta. In AMBELE file: acord explicit. Verificam apoi -Phase ready cu acelasi ID.'
    Write-Host 'Doar dupa readyForManualStart:true, UN SINGUR participant poate apasa Start o data. Celalalt foloseste numai recuperarea.'
}
if ($Phase -eq 'status' -or $Phase -eq 'ready') {
    if (-not $Room) { $Room = Read-Host 'ID-ul EXACT al camerei QA' }
    Invoke-QaRestart -QaArgs @($Phase,'--room',$Room)
}
if ($Phase -eq 'cleanup') {
    if (-not $Room) { $Room = Read-Host 'ID-ul EXACT al NOII camere QA' }
    Confirm-QaRestart 'Dupa salvarea dovezilor, revoci aceasta camera noua si stergi relay-ul criptat, digesturile si cheile acordurilor? Contabilitatea, costurile necunoscute si tombstone-ul raman. Stergerea locala se face separat in ambele conturi.'
    Invoke-QaRestart -QaArgs @('cleanup','--room',$Room,'--approval','APROB-CURATARE-CAMERA-NOUA')
}
