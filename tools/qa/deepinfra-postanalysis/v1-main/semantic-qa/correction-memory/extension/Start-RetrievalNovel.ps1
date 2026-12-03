param([switch]$PaidQa,[string]$ExpectedManifestSha256='',[long]$ApprovedCapMicroUSD=0)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../../../..')).Path
$qaRetrievalRunner=Join-Path $PSScriptRoot 'retrieval-experiment.mjs'
if (-not $PaidQa) {
    & node $qaRetrievalRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Verificarea offline a esuat.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul noului manifest.' }
$qaMeta=& node $qaRetrievalRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifest neverificat. Nicio cerere.' }
$qaMeta=$qaMeta | ConvertFrom-Json
if ($qaMeta.maxCalls -ne 32 -or $qaMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD) {
    throw 'Volum sau plafon necorespunzator. Nicio cerere.'
}
$qaCap='{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$qaReserve='{0:F6}' -f ($qaMeta.reserveMicroUSD / 1000000)
if ((Read-Host "Aprobi plafonul cumulat $qaCap USD si rezerva $qaReserve USD pentru maximum 32 apeluri Qwen cu selectorul nou? Scrie exact APROB") -cne 'APROB') {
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
    & node $qaRetrievalRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa.' }
} finally {
    if ($qaAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process') }
}
