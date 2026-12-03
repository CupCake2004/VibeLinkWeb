param(
    [switch]$PaidQa,
    [string]$ExpectedManifestSha256 = '',
    [long]$ApprovedCapMicroUSD = 0
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../..')).Path
$v1QaRunner = Join-Path $PSScriptRoot 'run.mjs'
if (-not $PaidQa) {
    & node $v1QaRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea offline nu a trecut.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul manifestului. Nicio cerere.' }
$v1QaMeta = & node $v1QaRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifestul nu a trecut verificarea. Nicio cerere.' }
$v1QaMeta = $v1QaMeta | ConvertFrom-Json
if ($v1QaMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD -or $v1QaMeta.maxCalls -ne 16) {
    throw 'Plafonul sau volumul nu coincid cu manifestul. Nicio cerere.'
}
$v1QaCapText = '{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$v1QaReserveText = '{0:F6}' -f ($v1QaMeta.reserveMicroUSD / 1000000)
$v1QaApproval = Read-Host "Aprobi plafonul cumulat $v1QaCapText USD si rezerva $v1QaReserveText USD pentru acest manifest si maximum 16 cereri fictive? Scrie exact APROB"
if ($v1QaApproval -cne 'APROB') { throw 'Oprit fara aprobare. Nicio cerere.' }
$v1QaKeyAdded = $false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $v1QaSecret = Read-Host 'Introdu cheia DeepInfra numai in acest terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $v1QaSecret).Password
            $v1QaKeyAdded = $true
        } finally { $v1QaSecret.Dispose(); Remove-Variable v1QaSecret }
    }
    & node $v1QaRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa; verifica artefactele incercarii.' }
} finally {
    if ($v1QaKeyAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN', $null, 'Process') }
}
