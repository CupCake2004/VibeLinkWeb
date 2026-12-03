param([switch]$PaidQa,[string]$ExpectedManifestSha256='',[long]$ApprovedCapMicroUSD=0)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../../..')).Path
$v1FullRunner=Join-Path $PSScriptRoot 'run.mjs'
if (-not $PaidQa) {
    & node $v1FullRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea offline nu a trecut.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul manifestului. Nicio cerere.' }
$v1FullMeta=& node $v1FullRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifest neverificat. Nicio cerere.' }
$v1FullMeta=$v1FullMeta | ConvertFrom-Json
if ($v1FullMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD -or $v1FullMeta.maxCalls -ne 32 -or $v1FullMeta.callsPerModel -ne 16) { throw 'Plafon sau volum necorespunzator.' }
$v1FullCap='{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$v1FullReserve='{0:F6}' -f ($v1FullMeta.reserveMicroUSD / 1000000)
$v1FullApproval=Read-Host "Aprobi plafonul cumulat $v1FullCap USD si rezerva $v1FullReserve USD pentru 16 cereri Llama si 16 Qwen, maximum doua simultane? Scrie exact APROB"
if ($v1FullApproval -cne 'APROB') { throw 'Oprit fara aprobare. Nicio cerere.' }
$v1FullKeyAdded=$false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $v1FullSecret=Read-Host 'Introdu cheia DeepInfra numai in acest terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN=[System.Net.NetworkCredential]::new('', $v1FullSecret).Password
            $v1FullKeyAdded=$true
        } finally { $v1FullSecret.Dispose(); Remove-Variable v1FullSecret }
    }
    & node $v1FullRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa; verifica artefactele.' }
} finally {
    if ($v1FullKeyAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process') }
}
