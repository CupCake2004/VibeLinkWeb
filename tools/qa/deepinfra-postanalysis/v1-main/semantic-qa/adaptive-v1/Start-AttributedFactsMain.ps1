param([switch]$PaidQa,[string]$ExpectedManifestSha256='',[long]$ApprovedCapMicroUSD=0)
$ErrorActionPreference='Stop'
$afRepo=(Resolve-Path (Join-Path $PSScriptRoot '../../../../../..')).Path
Set-Location -LiteralPath $afRepo
$afRunner=Join-Path $PSScriptRoot 'run-attributed-facts-main.mjs'
if (-not $PaidQa) {
    & node $afRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea offline a esuat.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul manifestului nou.' }
$afMeta=& node $afRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifest neverificat. Nicio cerere.' }
$afMeta=$afMeta | ConvertFrom-Json
if ($afMeta.maxCalls -ne 16 -or $afMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD) {
    throw 'Volum sau plafon gresit. Nicio cerere.'
}
$afAttempt=Join-Path $afRepo 'output/private-evaluation/2026-11-23-analysis-v1-attributed-facts-pair-3/attempt.json'
if (Test-Path -LiteralPath $afAttempt) { throw 'Exista deja o incercare pentru manifestul nou. Nu relansa.' }
if ($env:VIBELINK_ATTRIBUTED_MAIN_CONSENT -or $env:VIBELINK_ATTRIBUTED_RELAUNCH_CONSENT -or $env:VIBELINK_ATTRIBUTED_FACTS_CONSENT) {
    throw 'Exista deja o aprobare de proces. Nu porni alt proces.'
}
$afCap='{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$afReserve='{0:F6}' -f ($afMeta.reserveMicroUSD / 1000000)
if ((Read-Host "Aprobi manifestul nou pentru testul principal, maximum 16 apeluri Qwen? Plafon cumulat $afCap USD; rezerva $afReserve USD. Scrie exact APROB") -cne 'APROB') {
    throw 'Oprit fara aprobare. Nicio cerere.'
}
$afAdded=$false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $afSecure=Read-Host 'Introdu cheia DeepInfra numai in terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN=[System.Net.NetworkCredential]::new('', $afSecure).Password
            $afAdded=$true
        } finally { $afSecure.Dispose(); Remove-Variable afSecure }
    }
    $env:VIBELINK_ATTRIBUTED_MAIN_CONSENT=('{0}:{1}' -f $ExpectedManifestSha256,$ApprovedCapMicroUSD)
    & node $afRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa; verificam receptiile.' }
} finally {
    [Environment]::SetEnvironmentVariable('VIBELINK_ATTRIBUTED_MAIN_CONSENT',$null,'Process')
    if ($afAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process') }
}
