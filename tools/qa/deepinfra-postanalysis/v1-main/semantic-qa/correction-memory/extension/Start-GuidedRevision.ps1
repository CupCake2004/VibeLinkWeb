param([switch]$PaidQa,[string]$ExpectedManifestSha256='',[long]$ApprovedCapMicroUSD=0)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../../../..')).Path
$qaRevisionRunner=Join-Path $PSScriptRoot 'revision-trial.mjs'
if (-not $PaidQa) {
    & node $qaRevisionRunner --verify
    if ($LASTEXITCODE -ne 0) { throw 'Manifestul reviziei nu a trecut verificarea.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul cererii aprobate.' }
$qaRevisionMeta=& node $qaRevisionRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifest neverificat. Nicio cerere.' }
$qaRevisionMeta=$qaRevisionMeta | ConvertFrom-Json
if ($qaRevisionMeta.maxNewCalls -ne 1 -or $qaRevisionMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD) { throw 'Volum sau plafon necorespunzator.' }
$qaRevisionCap='{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$qaRevisionReserve='{0:F6}' -f ($qaRevisionMeta.reserveMicroUSD / 1000000)
if ((Read-Host "Aprobi plafonul cumulat $qaRevisionCap USD si rezerva $qaRevisionReserve USD pentru o singura revizie Qwen? Scrie exact APROB") -cne 'APROB') {
    throw 'Oprit fara aprobare. Nicio cerere.'
}
$qaRevisionKeyAdded=$false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaRevisionSecret=Read-Host 'Introdu cheia DeepInfra doar in terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN=[System.Net.NetworkCredential]::new('', $qaRevisionSecret).Password
            $qaRevisionKeyAdded=$true
        } finally { $qaRevisionSecret.Dispose(); Remove-Variable qaRevisionSecret }
    }
    & node $qaRevisionRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Revizie oprita. Nu relansa.' }
} finally {
    if ($qaRevisionKeyAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process') }
}
