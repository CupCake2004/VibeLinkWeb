param([switch]$PaidQa,[string]$ExpectedManifestSha256='',[long]$ApprovedCapMicroUSD=0)
$ErrorActionPreference='Stop'
$qaRepo=(Resolve-Path (Join-Path $PSScriptRoot '../../../../../..')).Path
Set-Location -LiteralPath $qaRepo
$qaRunner=Join-Path $PSScriptRoot 'run-attributed-verdict-first-holdout.mjs'
if (-not $PaidQa) {
    & node $qaRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea offline a esuat.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul manifestului.' }
$qaMeta=& node $qaRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifest neverificat. Nicio cerere.' }
$qaMeta=$qaMeta | ConvertFrom-Json
if ($qaMeta.maxCalls -ne 12 -or $qaMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD) { throw 'Volum sau plafon gresit. Nicio cerere.' }
$qaAttempt=Join-Path $qaRepo 'output/private-evaluation/2026-11-23-analysis-v1-attributed-verdict-first-holdout-1/attempt.json'
if (Test-Path -LiteralPath $qaAttempt) { throw 'Exista deja o incercare pentru acest manifest. Nu relansa.' }
if ($env:VIBELINK_VERDICT_FIRST_HOLDOUT_CONSENT -or (Get-ChildItem env:VIBELINK_ATTRIBUTED*CONSENT)) { throw 'Exista deja o aprobare de proces. Nu porni alt proces.' }
$qaCap='{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$qaReserve='{0:F6}' -f ($qaMeta.reserveMicroUSD / 1000000)
if ((Read-Host "Aprobi comparatia V2 verdictul intai, maximum 12 apeluri Qwen? Plafon cumulat $qaCap USD; rezerva $qaReserve USD. Scrie exact APROB") -cne 'APROB') {
    throw 'Oprit fara aprobare. Nicio cerere.'
}
$qaAdded=$false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecure=Read-Host 'Introdu cheia DeepInfra numai in terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN=[System.Net.NetworkCredential]::new('', $qaSecure).Password
            $qaAdded=$true
        } finally { $qaSecure.Dispose(); Remove-Variable qaSecure }
    }
    $env:VIBELINK_VERDICT_FIRST_HOLDOUT_CONSENT=('{0}:{1}' -f $ExpectedManifestSha256,$ApprovedCapMicroUSD)
    & node $qaRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa; verificam receptiile.' }
} finally {
    [Environment]::SetEnvironmentVariable('VIBELINK_VERDICT_FIRST_HOLDOUT_CONSENT',$null,'Process')
    if ($qaAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process') }
}
