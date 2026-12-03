param([switch]$PaidQa,[string]$ExpectedManifestSha256='',[long]$ApprovedCapMicroUSD=0)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../../..')).Path
$qaMemoryRunner=Join-Path $PSScriptRoot 'trial.mjs'
if (-not $PaidQa) {
    & node $qaMemoryRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Manifestul nu a trecut verificarea offline.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul. Nicio cerere.' }
$qaMemoryMeta=& node $qaMemoryRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifestul nu a trecut verificarea offline.' }
$qaMemoryMeta=$qaMemoryMeta | ConvertFrom-Json
if ($qaMemoryMeta.maxCalls -ne 32 -or $qaMemoryMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD) { throw 'Volum sau plafon diferit. Nicio cerere.' }
$qaMemoryCap='{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$qaMemoryReserve='{0:F6}' -f ($qaMemoryMeta.reserveMicroUSD / 1000000)
if ((Read-Host "Aprobi plafonul cumulat $qaMemoryCap USD, rezerva $qaMemoryReserve USD si maximum 32 cereri Qwen (16 perechi)? Scrie exact APROB") -cne 'APROB') {
    throw 'Oprit fara aprobare. Nicio cerere.'
}
$qaMemoryKeyAdded=$false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaMemorySecret=Read-Host 'Introdu cheia DeepInfra in acest terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN=[System.Net.NetworkCredential]::new('', $qaMemorySecret).Password
            $qaMemoryKeyAdded=$true
        } finally { $qaMemorySecret.Dispose(); Remove-Variable qaMemorySecret }
    }
    & node $qaMemoryRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa; verifica artefactele.' }
} finally {
    if ($qaMemoryKeyAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process') }
}
