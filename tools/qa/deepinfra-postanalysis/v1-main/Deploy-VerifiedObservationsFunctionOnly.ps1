[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$ApprovedManifestSha256,
    [switch]$VerifyOnly
)
$ErrorActionPreference = 'Stop'
$qaProject = 'vibelink-structural-qa-7c92'
$qaFunction = 'getVerifiedConversationObservationsQaV1'
$qaCodebase = 'verified-observations-qa'
$qaSelector = "functions:${qaCodebase}:${qaFunction}"
$qaRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..\..\..')).Path
$qaPackage = Join-Path $qaRoot 'output\private-evaluation\verified-observations-firebase-qa-standalone-01'
$qaInspect = Join-Path $PSScriptRoot 'verified-observations-cloud-inspect.mjs'
function Get-QaHash([string]$Path) { (Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash.ToLowerInvariant() }
function Read-QaCloud {
    $qaOutput = & node $qaInspect
    if ($LASTEXITCODE -ne 0) { throw 'Citirea cloud QA a esuat. Nu se face deploy.' }
    $qaOutput | ConvertFrom-Json
}
function Test-QaRules($QaCloud, [string]$Expected) {
    if ($QaCloud.project -cne $qaProject -or $QaCloud.checks.project.id -cne $qaProject -or
        $QaCloud.checks.project.state -cne 'ACTIVE' -or $QaCloud.checks.rules.http -ne 200 -or
        $QaCloud.checks.rules.compiled.http -ne 200 -or @($QaCloud.checks.rules.compiled.files).Count -ne 1 -or
        $QaCloud.checks.rules.compiled.files[0].sha256 -cne $Expected) {
        throw 'Proiectul sau regulile Firestore publicate nu coincid cu manifestul. Nu continua.'
    }
}
function Test-QaClosed($QaCloud) {
    if ($QaCloud.checks.getVerifiedConversationObservationsQaV1.state -cne 'FAILED') {
        throw 'Starea functiei s-a schimbat; nu relansa automat.'
    }
    foreach ($qaCheck in @('proposedP1-v2-grant','proposedP1-e2ee-grant','proposedP2-v2-grant','proposedP2-e2ee-grant','trialControl')) {
        if ($QaCloud.checks.PSObject.Properties[$qaCheck].Value.http -ne 404) { throw 'Accesul QA nu este in starea inchisa asteptata.' }
    }
    if ($QaCloud.checks.users.http -ne 200 -or $QaCloud.checks.users.returned -ne 2 -or
        $QaCloud.checks.users.hasMore -or -not $QaCloud.checks.users.known.legacyP1.disabled -or
        -not $QaCloud.checks.users.known.legacyP2.disabled) { throw 'Inventarul conturilor QA s-a schimbat.' }
}

$qaManifestPath = Join-Path $qaPackage 'manifest.json'
$qaHash = Get-QaHash $qaManifestPath
if ($qaHash -cne $ApprovedManifestSha256.ToLowerInvariant()) { throw 'Hashul manifestului nu coincide cu aprobarea.' }
$qaManifest = Get-Content -Raw -LiteralPath $qaManifestPath | ConvertFrom-Json
if ($qaManifest.project -cne $qaProject -or $qaManifest.codebase -cne $qaCodebase -or
    $qaManifest.selector -cne $qaSelector -or @($qaManifest.exports).Count -ne 1 -or
    $qaManifest.exports[0] -cne $qaFunction -or $qaManifest.deployAuthorized -ne $false -or
    $qaManifest.archive.name -cne 'functions-only.tar.gz') { throw 'Manifestul nu are tinta exacta.' }
$qaArchive = Join-Path $qaPackage 'functions-only.tar.gz'
if ((Get-QaHash $qaArchive) -cne $qaManifest.archive.sha256) { throw 'Hashul arhivei nu coincide.' }
$qaBefore = Read-QaCloud
Test-QaRules $qaBefore $qaManifest.approvedExistingRulesSha256
Test-QaClosed $qaBefore
if ($VerifyOnly) { Write-Host "Preflight read-only OK: $qaProject ; $qaSelector ; $qaHash"; return }

$qaApproval = Read-Host "Aprobi exact $qaHash, doar $qaFunction in $qaProject? Fara Firestore rules, acces QA sau Qwen. Scrie APROB"
if ($qaApproval -cne 'APROB') { throw 'Nu a fost aprobata publicarea. Oprit.' }

$qaStage = Join-Path ([IO.Path]::GetTempPath()) ('vibelink-qa-deploy-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $qaStage | Out-Null
& tar.exe -xzf $qaArchive -C $qaStage
if ($LASTEXITCODE -ne 0) { throw 'Extragerea arhivei a esuat.' }
foreach ($qaFile in $qaManifest.files) {
    if ((Get-QaHash (Join-Path $qaStage $qaFile.path)) -cne $qaFile.sha256) { throw ('Fisier diferit: ' + $qaFile.path) }
}
$qaConfig = Join-Path $qaStage 'firebase.json'
$qaConfigJson = Get-Content -Raw -LiteralPath $qaConfig | ConvertFrom-Json
if (@($qaConfigJson.PSObject.Properties.Name).Count -ne 1 -or @($qaConfigJson.functions).Count -ne 1 -or
    $qaConfigJson.functions[0].source -cne 'cloud' -or $qaConfigJson.functions[0].codebase -cne $qaCodebase) {
    throw 'Configuratia include altceva decat functia QA.'
}

$qaUserNpmConfig = Join-Path $qaStage 'empty-user.npmrc'
$qaGlobalNpmConfig = Join-Path $qaStage 'empty-global.npmrc'
New-Item -ItemType File -Path $qaUserNpmConfig,$qaGlobalNpmConfig | Out-Null
$qaDeployExit = 1
$qaSavedProject = $env:GCLOUD_PROJECT
$qaSavedUpdate = $env:FIREBASE_CLI_DISABLE_UPDATE_CHECK
try {
    Push-Location (Join-Path $qaStage 'cloud')
    try {
        & npm.cmd ci --workspaces=false --omit=dev --no-audit --no-fund --userconfig $qaUserNpmConfig --globalconfig $qaGlobalNpmConfig --registry 'https://registry.npmjs.org/'
        if ($LASTEXITCODE -ne 0) { throw 'npm ci a esuat. Functia nu se publica.' }
    } finally { Pop-Location }
    foreach ($qaFile in $qaManifest.files) {
        if ((Get-QaHash (Join-Path $qaStage $qaFile.path)) -cne $qaFile.sha256) { throw ('Instalarea a modificat fisierul sigilat: ' + $qaFile.path) }
    }
    $qaFinalGate = Read-QaCloud
    Test-QaRules $qaFinalGate $qaManifest.approvedExistingRulesSha256
    Test-QaClosed $qaFinalGate
    $env:GCLOUD_PROJECT = $qaProject
    $env:FIREBASE_CLI_DISABLE_UPDATE_CHECK = '1'
    Push-Location $qaStage
    try {
        & firebase.cmd deploy --only $qaSelector --project $qaProject --config $qaConfig --non-interactive
        $qaDeployExit = $LASTEXITCODE
    } finally { Pop-Location }
} finally {
    $env:GCLOUD_PROJECT = $qaSavedProject
    $env:FIREBASE_CLI_DISABLE_UPDATE_CHECK = $qaSavedUpdate
}

$qaAfter = Read-QaCloud
Test-QaRules $qaAfter $qaManifest.approvedExistingRulesSha256
$qaState = $qaAfter.checks.getVerifiedConversationObservationsQaV1.state
Write-Host "Firebase CLI exit: $qaDeployExit ; functie: $qaState ; reguli neschimbate. Fereastra QA nu a fost pornita."
if ($qaDeployExit -ne 0 -or $qaState -cne 'ACTIVE') { throw 'Nu relansa automat. Verifica rezultatul publicarii inainte de orice alta actiune.' }
