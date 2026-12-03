param([switch]$PaidQa,[switch]$Novel,[string]$ExpectedManifestSha256='',[long]$ApprovedCapMicroUSD=0)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../../../..')).Path
$qaRunner=Join-Path $PSScriptRoot 'guided-batch.mjs'
if ($Novel) { $qaRunner=Join-Path $PSScriptRoot 'guided-novel.mjs' }
if (-not $PaidQa) {
    if ($Novel) { & node $qaRunner --verify-protocol } else { & node $qaRunner --verify }
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea offline a esuat.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul manifestului aprobat.' }
$qaMeta=& node $qaRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifestul final nu a fost verificat. Nicio cerere.' }
$qaMeta=$qaMeta | ConvertFrom-Json
$qaExpectedCount=6
if ($Novel) { $qaExpectedCount=32 }
if ($qaMeta.maxCalls -ne $qaExpectedCount -or $qaMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD) {
    throw 'Plafon sau volum necorespunzator. Nicio cerere.'
}
$qaCap='{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$qaReserve='{0:F6}' -f ($qaMeta.reserveMicroUSD / 1000000)
if ((Read-Host "Aprobi plafon cumulat $qaCap USD si rezerva $qaReserve USD pentru maximum $qaExpectedCount apeluri Qwen? Scrie exact APROB") -cne 'APROB') {
    throw 'Oprit fara aprobare. Nicio cerere.'
}
$qaAdded=$false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecure=Read-Host 'Introdu cheia DeepInfra doar in terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN=[System.Net.NetworkCredential]::new('', $qaSecure).Password
            $qaAdded=$true
        } finally { $qaSecure.Dispose(); Remove-Variable qaSecure }
    }
    & node $qaRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa.' }
} finally {
    if ($qaAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process') }
}
