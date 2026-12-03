param([switch]$PaidQa,[string]$ExpectedManifestSha256='',[long]$ApprovedCapMicroUSD=0)
$ErrorActionPreference='Stop'
$qaRepo=(Resolve-Path (Join-Path $PSScriptRoot '../../../../../..')).Path
Set-Location -LiteralPath $qaRepo
$qaRunner=Join-Path $PSScriptRoot 'run-pair.mjs'
if (-not $PaidQa) {
    & node $qaRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea offline a esuat.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul manifestului fixat.' }
$qaMeta=& node $qaRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifest neverificat. Nicio cerere.' }
$qaMeta=$qaMeta | ConvertFrom-Json
if ($qaMeta.maxCalls -ne 32 -or $qaMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD) { throw 'Volum sau plafon gresit. Nicio cerere.' }
$qaAttempt=Join-Path $qaRepo 'output/private-evaluation/2026-11-21-analysis-v1-adaptive-paired-first-1/attempt.json'
if (Test-Path -LiteralPath $qaAttempt) { throw 'Exista deja o incercare. Nu relansa. Verificam receptiile.' }
if ($env:VIBELINK_ADAPTIVE_QA_CONSENT) { throw 'Exista deja o aprobare de proces. Nu porni alt proces.' }
$qaCap='{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$qaReserve='{0:F6}' -f ($qaMeta.reserveMicroUSD / 1000000)
if ((Read-Host "Aprobi maximum 32 de apeluri Qwen DOAR pentru proba pereche? Plafon cumulat $qaCap USD; rezerva noua $qaReserve USD. Scrie exact APROB") -cne 'APROB') { throw 'Oprit fara aprobare. Nicio cerere.' }
$qaAdded=$false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecure=Read-Host 'Introdu cheia DeepInfra doar in terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN=[System.Net.NetworkCredential]::new('', $qaSecure).Password
            $qaAdded=$true
        } finally { $qaSecure.Dispose(); Remove-Variable qaSecure }
    }
    $env:VIBELINK_ADAPTIVE_QA_CONSENT="${ExpectedManifestSha256}:${ApprovedCapMicroUSD}"
    & node $qaRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa; verificam statusul.' }
} finally {
    [Environment]::SetEnvironmentVariable('VIBELINK_ADAPTIVE_QA_CONSENT',$null,'Process')
    if ($qaAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process') }
}
