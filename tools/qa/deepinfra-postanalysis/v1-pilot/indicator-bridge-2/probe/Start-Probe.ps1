param(
    [switch]$PaidQa,
    [string]$ExpectedManifestSha256 = '',
    [long]$ApprovedCapMicroUSD = 0
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../../..')).Path
$qaRunner = Join-Path $PSScriptRoot 'run.mjs'
if (-not $PaidQa) {
    & node $qaRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea offline nu a trecut.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul manifestului. Nicio cerere.' }
$qaVerification = & node $qaRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifestul nu a trecut verificarea. Nicio cerere.' }
$qaVerified = $qaVerification | ConvertFrom-Json
if ($qaVerified.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD) { throw 'Plafonul nu coincide cu manifestul. Nicio cerere.' }
$qaCapText = '{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$qaReserveText = '{0:F6}' -f ($qaVerified.reserveMicroUSD / 1000000)
$qaApproval = Read-Host "Aprobi plafonul cumulat $qaCapText USD, supliment/rezerva $qaReserveText USD, pentru acest manifest si maximum 3 cereri fictive (t11/t5/t9)? Scrie exact APROB"
if ($qaApproval -cne 'APROB') { throw 'Oprit fara aprobare. Nicio cerere.' }
$qaKeyAdded = $false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaListeningSecret = Read-Host 'Introdu cheia DeepInfra numai in acest terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $qaListeningSecret).Password
            $qaKeyAdded = $true
        } finally { $qaListeningSecret.Dispose(); Remove-Variable qaListeningSecret }
    }
    & node $qaRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa; verifica artefactele incercarii.' }
} finally {
    if ($qaKeyAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN', $null, 'Process') }
}
