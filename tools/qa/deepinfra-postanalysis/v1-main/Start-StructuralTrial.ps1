param(
    [ValidateSet('Start','Preflight','Stop')]
    [string]$Phase = 'Start'
)
$ErrorActionPreference = 'Stop'
$qaRunner = Join-Path $PSScriptRoot 'structural-cloud-ops.mjs'
if ($Phase -ne 'Start') {
    & node $qaRunner ($Phase.ToLowerInvariant())
    if ($LASTEXITCODE -ne 0) { throw 'Operatia QA nu a fost confirmata.' }
    return
}

Write-Host 'Proiect QA izolat: vibelink-structural-qa-7c92. Se activeaza numai P1/P2, pentru maximum 90 de minute.'
Write-Host 'Alege doua parole QA diferite (16-64 caractere ASCII, fara spatii). Nu reutiliza parole personale.'
$qaFirst = Read-Host 'Parola temporara P1' -AsSecureString
$qaSecond = Read-Host 'Parola temporara P2' -AsSecureString
try {
    $qaPasswords = @(
        [System.Net.NetworkCredential]::new('', $qaFirst).Password
        [System.Net.NetworkCredential]::new('', $qaSecond).Password
    )
    ConvertTo-Json -InputObject $qaPasswords -Compress | & node $qaRunner start
    if ($LASTEXITCODE -ne 0) { throw 'Operatia QA nu a fost confirmata. Nu relansa Start; verifica starea sau foloseste Stop daca exista receptia locala.' }
} finally {
    $qaPasswords = $null
    $qaFirst.Dispose()
    $qaSecond.Dispose()
}
