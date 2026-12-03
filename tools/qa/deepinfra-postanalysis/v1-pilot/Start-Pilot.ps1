param(
    [ValidateSet('setup','activate','status','cleanup')][string]$Phase = 'setup',
    [string]$Room = ''
)
$ErrorActionPreference = 'Stop'
$qaRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../../..')).Path
Set-Location -LiteralPath $qaRoot
$qaOps = Join-Path $PSScriptRoot 'ops.mjs'
$qaOut = Join-Path $qaRoot 'output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1'
function Invoke-QaNode([string[]]$QaArgs) {
    & node $qaOps @QaArgs
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa automat; verificam eroarea.' }
}
function Confirm-Qa([string]$Message) {
    if ((Read-Host ($Message + ' Scrie exact APROB')) -cne 'APROB') { throw 'Oprit fara aprobare.' }
}
if ($Phase -in @('setup','activate')) { Invoke-QaNode -QaArgs @('verify') }
if ($Phase -eq 'setup') {
    & node (Join-Path $PSScriptRoot 'cloud-readonly.mjs') --cloud-readonly
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea cloud nu a reusit.' }
    $qaCloud = Get-Content -LiteralPath (Join-Path $qaOut 'cloud-readonly.json') -Raw | ConvertFrom-Json
    if (@($qaCloud.checks.authAccounts | Where-Object { $_.exists -and -not $_.disabled }).Count -ne 2) { throw 'Cele doua conturi QA nu sunt verificate.' }
    if (-not $qaCloud.checks.appCheckConfig.configured) { throw 'Configuratia App Check nu este verificata. Nu o ocolim.' }
    if (-not $qaCloud.checks.secretMetadata.available) {
        if ($qaCloud.checks.secretMetadata.http -ne 404) { throw 'Accesul la metadatele secretului este blocat; nu incercam crearea.' }
        Confirm-Qa 'Creezi numai secretul backend DEEPINFRA_API_KEY in proiectul vibelink3-888ba, fara rotirea altor chei?'
        $qaPilotSecret = Read-Host 'Introdu cheia DeepInfra DOAR aici, nu in chat' -AsSecureString
        try {
            $env:DEEPINFRA_SETUP_VALUE = [System.Net.NetworkCredential]::new('', $qaPilotSecret).Password
            Invoke-QaNode -QaArgs @('create-secret','--approval','APROB-CREARE-SECRET-BACKEND')
        } finally {
            Remove-Item Env:DEEPINFRA_SETUP_VALUE -ErrorAction SilentlyContinue
            Remove-Variable qaPilotSecret -ErrorAction SilentlyContinue
        }
    }
    if (@($qaCloud.checks.grants | Where-Object { -not $_.validNow }).Count -gt 0) {
        Confirm-Qa 'Reinnoiesti NUMAI cele patru granturi v2/E2EE ale celor doua UID-uri QA pentru minimum 48 de ore, fara activare globala?'
        Invoke-QaNode -QaArgs @('renew-grants','--approval','APROB-4-GRANTURI-QA-48H')
    }
    Confirm-Qa 'Aprobi dependintele din lockfile si deploy-ul DOAR postanalyseDirectQaPilot? Nu Hosting/rules/alte functii. Costurile Firebase sunt separate de rezerva DeepInfra.'
    $qaFunctionsStage = Join-Path $qaOut 'deploy/functions'
    if (-not $qaFunctionsStage.StartsWith($qaRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Cale staging invalida.' }
    & npm.cmd ci --prefix $qaFunctionsStage --omit=dev --ignore-scripts
    if ($LASTEXITCODE -ne 0) { throw 'Instalarea exacta din lockfile nu a reusit. Fara fallback.' }
    Invoke-QaNode -QaArgs @('deploy','--approval','APROB-DEPLOY-DOAR-PILOT')
    Write-Host 'Setup terminat. Proba platita NU a pornit. Deschide pilotul 5501 cu directPilot=1 in cele doua conturi QA.'
    Write-Host 'Foloseste numai replici fictive. Dupa captura pastreaza filele deschise; activarea se leaga de ID-ul acelei camere.'
}
if ($Phase -eq 'activate') {
    if (-not $Room) { $Room = Read-Host 'ID-ul EXACT al singurei camere QA (din panoul snapshot)' }
    Confirm-Qa 'Aprobi aceasta camera, maximum 12 mesaje/contributii si 12 apeluri seriale, rezerva NOUA 0,035640 USD, plafon comun 3,368401 USD, acord/acces maximum o ora si curatare explicita la final?'
    Invoke-QaNode -QaArgs @('activate','--room',$Room,'--approval','APROB-PROBA-0.035640')
    Write-Host 'Activare limitata terminata, fara apel DeepInfra. In fiecare fila: acord explicit; apoi UN SINGUR participant apasa pornirea manuala o data.'
    Write-Host 'Nu da refresh inainte de pornire. Dupa dispatch, recuperarea este numai status, niciodata o noua generare.'
}
if ($Phase -eq 'status') {
    if (-not $Room) { $Room = Read-Host 'ID-ul camerei QA' }
    Invoke-QaNode -QaArgs @('status','--room',$Room)
}
if ($Phase -eq 'cleanup') {
    if (-not $Room) { $Room = Read-Host 'ID-ul camerei QA' }
    Confirm-Qa 'Dupa salvarea rezultatului QA, dezactivezi aceasta proba si stergi relay-ul, amprentele snapshot/cereri si cheile acordurilor, pastrand contabilitatea si tombstone-ul?'
    Invoke-QaNode -QaArgs @('cleanup','--room',$Room,'--approval','APROB-CURATARE-ACEASTA-CAMERA')
    Write-Host 'Curatarea server este consemnata. Separat, in AMBELE file QA: Revoca si sterge rezultatul local.'
    Write-Host 'Copiile deja exportate nu pot fi retrase; expirarea accesului nu garanteaza stergerea fizica.'
}
