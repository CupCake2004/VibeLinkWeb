param([switch]$PaidQa,[string]$ExpectedManifestSha256='',[long]$ApprovedCapMicroUSD=0)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../../..')).Path
$v1PairRunner=Join-Path $PSScriptRoot 'run.mjs'
if (-not $PaidQa) {
    & node $v1PairRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea offline nu a trecut.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul manifestului. Nicio cerere.' }
$v1PairMeta=& node $v1PairRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifest neverificat. Nicio cerere.' }
$v1PairMeta=$v1PairMeta | ConvertFrom-Json
if ($v1PairMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD -or $v1PairMeta.maxCalls -ne 2) { throw 'Plafon sau volum necorespunzator.' }
$v1PairCap='{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$v1PairReserve='{0:F6}' -f ($v1PairMeta.reserveMicroUSD / 1000000)
$v1PairApproval=Read-Host "Aprobi plafonul cumulat $v1PairCap USD si rezerva $v1PairReserve USD pentru maximum o cerere Llama si una Qwen? Scrie exact APROB"
if ($v1PairApproval -cne 'APROB') { throw 'Oprit fara aprobare. Nicio cerere.' }
$v1PairKeyAdded=$false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $v1PairSecret=Read-Host 'Introdu cheia DeepInfra numai in acest terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN=[System.Net.NetworkCredential]::new('', $v1PairSecret).Password
            $v1PairKeyAdded=$true
        } finally { $v1PairSecret.Dispose(); Remove-Variable v1PairSecret }
    }
    & node $v1PairRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa; verifica artefactele.' }
} finally {
    if ($v1PairKeyAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process') }
}
