param([switch]$PaidQa,[string]$ExpectedManifestSha256='',[long]$ApprovedCapMicroUSD=0)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../../../..')).Path
$qaTransferRunner=Join-Path $PSScriptRoot 'situational-transfer.mjs'
if (-not $PaidQa) {
    & node $qaTransferRunner --verify-protocol
    if ($LASTEXITCODE -ne 0) { throw 'Protocolul offline nu este verificat.' }
    return
}
if ($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Lipseste hashul manifestului final.' }
$qaMeta=& node $qaTransferRunner --verify $ExpectedManifestSha256
if ($LASTEXITCODE -ne 0) { throw 'Manifestul final nu este pregatit sau nu corespunde. Nicio cerere.' }
$qaMeta=$qaMeta | ConvertFrom-Json
if ($qaMeta.maxCalls -ne 32 -or $qaMeta.cumulativeCapMicroUSD -ne $ApprovedCapMicroUSD) { throw 'Volum sau plafon gresit. Nicio cerere.' }
$qaCap='{0:F6}' -f ($ApprovedCapMicroUSD / 1000000)
$qaReserve='{0:F6}' -f ($qaMeta.reserveMicroUSD / 1000000)
if ((Read-Host "Aprobi maximum 32 de prime raspunsuri Qwen pe cazuri noi? Plafon cumulat $qaCap USD, rezerva noua $qaReserve USD. Scrie exact APROB") -cne 'APROB') { throw 'Oprit fara aprobare. Nicio cerere.' }
$qaAdded=$false
try {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecure=Read-Host 'Introdu cheia DeepInfra doar in terminal' -AsSecureString
        try {
            $env:DEEPINFRA_QA_TOKEN=[System.Net.NetworkCredential]::new('', $qaSecure).Password
            $qaAdded=$true
        } finally { $qaSecure.Dispose(); Remove-Variable qaSecure }
    }
    & node $qaTransferRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd $ApprovedCapMicroUSD
    if ($LASTEXITCODE -ne 0) { throw 'Oprit. Nu relansa.' }
} finally {
    if ($qaAdded) { [Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process') }
}
