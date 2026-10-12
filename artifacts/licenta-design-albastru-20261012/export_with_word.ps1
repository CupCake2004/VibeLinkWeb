param([Parameter(Mandatory=$true)][string]$InputDocx, [Parameter(Mandatory=$true)][string]$OutputPdf)
$ErrorActionPreference = 'Stop'
$taskWord = $null
$taskDocument = $null
$taskCanQuit = $false
$taskOriginalAlerts = $null
try {
    $taskResolvedInput = (Resolve-Path -LiteralPath $InputDocx).Path
    $taskResolvedOutput = [IO.Path]::GetFullPath($OutputPdf)
    $taskWord = New-Object -ComObject Word.Application
    $taskCanQuit = ($taskWord.Documents.Count -eq 0)
    if ($taskCanQuit) { $taskWord.Visible = $false }
    $taskOriginalAlerts = $taskWord.DisplayAlerts
    $taskWord.DisplayAlerts = 0
    $taskDocument = $taskWord.Documents.Open($taskResolvedInput, $false, $false)
    $taskDocument.Fields.Update() | Out-Null
    $taskDocument.Repaginate()
    $taskDocument.Save()
    $taskPageCount = $taskDocument.ComputeStatistics(2)
    $taskDocument.ExportAsFixedFormat($taskResolvedOutput, 17)
    Write-Output "Word PDF export pages: $taskPageCount"
} finally {
    if ($null -ne $taskDocument) {
        try { $taskDocument.Close(0) } catch {}
        try { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($taskDocument) } catch {}
    }
    if ($null -ne $taskWord) {
        try { if ($null -ne $taskOriginalAlerts) { $taskWord.DisplayAlerts = $taskOriginalAlerts } } catch {}
        try { if ($taskCanQuit) { $taskWord.Quit(0) } } catch {}
        try { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($taskWord) } catch {}
    }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
}
