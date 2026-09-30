$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$workspace = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$source = Join-Path $workspace 'frontend/analytics/neural'
$destination = Join-Path $workspace 'artifacts/neural-web-final.zip'
$files = @(Get-ChildItem -LiteralPath $source -File -Force | Where-Object { $_.Name -notlike '*.log' })
foreach ($directory in @('vendor', 'licenses', 'tools', 'tests')) {
  $files += Get-ChildItem -LiteralPath (Join-Path $source $directory) -File -Recurse
}
$stream = [System.IO.File]::Open($destination, [System.IO.FileMode]::Create)
$archive = [System.IO.Compression.ZipArchive]::new($stream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
try {
  foreach ($file in $files) {
    $relative = [System.IO.Path]::GetRelativePath($source, $file.FullName).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, "neural-web/$relative", [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  }
} finally { $archive.Dispose(); $stream.Dispose() }
$zip = [System.IO.Compression.ZipFile]::OpenRead($destination)
try {
  if ($zip.Entries.Count -ne $files.Count) { throw 'Archive file count mismatch' }
  if ($zip.Entries.FullName -match 'node_modules|firebase-tools|\.env') { throw 'Unexpected private or development dependency in archive' }
  foreach ($entry in $zip.Entries) {
    $relative = $entry.FullName.Substring('neural-web/'.Length)
    $entryStream = $entry.Open()
    $memory = [System.IO.MemoryStream]::new()
    try { $entryStream.CopyTo($memory); $bytes = $memory.ToArray() } finally { $entryStream.Dispose(); $memory.Dispose() }
    $original = [System.IO.File]::ReadAllBytes((Join-Path $source $relative))
    $hash = [System.Security.Cryptography.SHA256]::Create()
    try {
      if ([Convert]::ToHexString($hash.ComputeHash($bytes)) -ne [Convert]::ToHexString($hash.ComputeHash($original))) { throw "Archive content mismatch: $relative" }
    } finally { $hash.Dispose() }
  }
} finally { $zip.Dispose() }
$sha = (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath (Join-Path $workspace 'artifacts/neural-web-final.sha256') -Value "$sha  neural-web-final.zip" -Encoding ascii
[pscustomobject]@{ Archive = $destination; Files = $files.Count; Bytes = (Get-Item $destination).Length; SHA256 = $sha } | ConvertTo-Json
