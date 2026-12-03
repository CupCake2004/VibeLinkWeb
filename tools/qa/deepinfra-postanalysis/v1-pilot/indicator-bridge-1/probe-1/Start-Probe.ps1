param([switch]$PaidQa,[string]$ExpectedManifestSha256='')
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Resolve-Path (Join-Path $PSScriptRoot '../../../../../..')).Path
$qaListeningRunner=Join-Path $PSScriptRoot 'run.mjs'
if(-not $PaidQa){
    & node $qaListeningRunner --verify
    if($LASTEXITCODE -ne 0){throw 'Verificarea offline nu a trecut.'}
    return
}
if($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$'){throw 'Lipsete hashul manifestului propus. Nicio cerere.'}
$qaListeningApproval=Read-Host 'Aprobi plafonul cumulat 3,397086 USD, supliment 0,000516 USD, rezerva 0,007987 USD, pentru exact acest manifest si maximum 3 cereri fictive (t11/t5/t9)? Scrie exact APROB'
if($qaListeningApproval -cne 'APROB'){throw 'Oprit fara aprobare. Nicio cerere.'}
$qaListeningKeyAdded=$false
try{
    if(-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY){
        $qaListeningSecret=Read-Host 'Introdu cheia DeepInfra pentru acest proces (nu o trimite in chat)' -AsSecureString
        $env:DEEPINFRA_QA_TOKEN=[System.Net.NetworkCredential]::new('', $qaListeningSecret).Password
        $qaListeningKeyAdded=$true
        Remove-Variable qaListeningSecret
    }
    & node $qaListeningRunner --paid-qa --expected-manifest-sha256 $ExpectedManifestSha256 --approved-cap-microusd 3397086
    if($LASTEXITCODE -ne 0){throw 'Oprit. Nu relansa; verifica artefactele acestei incercari.'}
}finally{
    if($qaListeningKeyAdded){[Environment]::SetEnvironmentVariable('DEEPINFRA_QA_TOKEN',$null,'Process')}
}
