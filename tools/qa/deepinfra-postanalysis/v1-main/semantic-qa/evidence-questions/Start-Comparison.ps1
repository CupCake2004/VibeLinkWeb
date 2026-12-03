param(
    [switch]$PaidQa,
    [string]$ExpectedManifestSha256 = '',
    [long]$ApprovedCapMicroUSD = 0
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../../..')).Path
$qaComparisonRunner = Join-Path $PSScriptRoot 'run-qa.mjs'
if (-not $PaidQa) {
    & node $qaComparisonRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea offline nu a trecut.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul manifestului. Nicio cerere.' }
$qaComparisonMeta = & node $qaComparisonRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifestul nu a trecut verificarea. Nicio cerere.' }
$qaComparisonMeta = $qaComparisonMeta | ConvertFrom-Json
if ($qaComparisonMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD -or $qaComparisonMeta.maxCalls -ne 16) {
    throw 'Plafonul sau volumul nu coincid cu manifestul. Nicio cerere.'
}
$qaComparisonCap = '{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$qaComparisonReserve = '{0:F6}' -f ($qaComparisonMeta.reserveMicroUSD / 1000000)
$qaComparisonApproval = Read-Host "Aprobi plafonul cumulat $qaComparisonCap USD si rezerva noua $qaComparisonReserve USD pentru acest manifest si maximum 16 cereri fictive? Scrie exact APROB"
if ($qaComparisonApproval -cne 'APROB') { throw 'Oprit fara aprobare. Nicio cerere.' }
$qaComparisonKeyAdded = $false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaComparisonSecret = Read-Host 'Introdu cheia DeepInfra numai in acest terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $qaComparisonSecret).Password
            $qaComparisonKeyAdded = $true
        } finally { $qaComparisonSecret.Dispose(); Remove-Variable qaComparisonSecret }
    }
    & node $qaComparisonRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa; verifica artefactele incercarii.' }
} finally {
    if ($qaComparisonKeyAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN', $null, 'Process') }
}
