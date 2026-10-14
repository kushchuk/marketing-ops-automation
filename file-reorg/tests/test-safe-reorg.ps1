# Tests safe-reorg.ps1 end to end on a fake folder tree. Touches nothing real.
#   pwsh -File file-reorg/tests/test-safe-reorg.ps1
# (Windows PowerShell 5.1 works too: powershell -File ...)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$here    = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo    = Split-Path -Parent $here
$script  = Join-Path $repo 'safe-reorg.ps1'
$maker   = Join-Path $repo 'examples/make-demo-tree.ps1'
$shell   = (Get-Process -Id $PID).Path
$run     = Join-Path $here '_run'

$script:pass = 0; $script:fail = 0
function Check([string]$name, [bool]$ok) {
    if ($ok) { $script:pass++; Write-Host "  PASS  $name" -ForegroundColor Green }
    else     { $script:fail++; Write-Host "  FAIL  $name" -ForegroundColor Red }
}

function Reset-Demo {
    if (Test-Path -LiteralPath $run) { Remove-Item -LiteralPath $run -Recurse -Force }
    New-Item -ItemType Directory -Path $run | Out-Null
    Copy-Item (Join-Path $repo 'examples/demo-config.psd1') $run
    & $shell -NoProfile -File $maker -Root $run | Out-Null
}
function Invoke-Reorg([string[]]$extra) {
    $cfg = Join-Path $run 'demo-config.psd1'
    & $shell -NoProfile -File $script -Config $cfg @extra *> $null
    return $LASTEXITCODE
}
function Get-Snapshot {
    Get-ChildItem -LiteralPath (Join-Path $run 'demo') -Recurse -Force -File |
        Where-Object { $_.FullName -notlike '*_reorg*' } |
        ForEach-Object { $_.FullName.Substring($run.Length) } | Sort-Object
}
function Get-FileCount { @(Get-Snapshot).Count }

Write-Host "`nsafe-reorg.ps1 tests" -ForegroundColor White

# --- 1. Dry runs change nothing --------------------------------------------
Reset-Demo
$before = Get-Snapshot
Invoke-Reorg @('-Phase', 'Structure') | Out-Null
Invoke-Reorg @('-Phase', 'Quarantine') | Out-Null
Check 'dry run of Structure and Quarantine moves nothing' ((Compare-Object $before (Get-Snapshot)) -eq $null)

# --- 2. Full run: every phase, nothing lost or duplicated --------------------
$n0 = Get-FileCount
Check 'Scan exits cleanly' ((Invoke-Reorg @('-Phase', 'Scan')) -eq 0)
$draft = Join-Path $run 'demo/Assets/_reorg/manifest-draft.csv'
Check 'Scan writes manifest-draft.csv' (Test-Path -LiteralPath $draft)
Copy-Item $draft (Join-Path $run 'demo/Assets/_reorg/manifest.csv')
Check 'Structure -Execute exits cleanly' ((Invoke-Reorg @('-Phase', 'Structure', '-Execute')) -eq 0)
Check 'Import -Execute exits cleanly'    ((Invoke-Reorg @('-Phase', 'Import', '-Execute')) -eq 0)
Check 'Quarantine -Execute exits cleanly' ((Invoke-Reorg @('-Phase', 'Quarantine', '-Execute')) -eq 0)
Check "file count unchanged ($n0 -> $(Get-FileCount))" ((Get-FileCount) -eq $n0)

$a = Join-Path $run 'demo/Assets'
Check 'folders merge into place, not nested one level deeper' ((Test-Path -LiteralPath (Join-Path $a 'Brand/Logos/logo-colour.svg')) -and (Test-Path -LiteralPath (Join-Path $a 'Brand/Logos/logo-white.svg')) -and -not (Test-Path -LiteralPath (Join-Path $a 'Brand/Logos/Logos')))
Check 'InDesign package moved whole (.indd next to Links)' ((Test-Path -LiteralPath (Join-Path $a 'Published/Product brochure 2024/Product brochure 2024.indd')) -and (Test-Path -LiteralPath (Join-Path $a 'Published/Product brochure 2024/Links/cover-image.tif')))
Check 'imported InDesign package kept whole' (Test-Path -LiteralPath (Join-Path $a 'Published/Event brochure Folder/Links/photo.jpg'))
Check 'pattern rule filed the flyer' (Test-Path -LiteralPath (Join-Path $a 'Flyers/summer-flyer-2026.pdf'))
Check 'screenshots left where they were' (Test-Path -LiteralPath (Join-Path $run 'demo/Downloads/Screenshot 2026-03-01 101500.png'))
Check 'REVIEW rows not moved' (Test-Path -LiteralPath (Join-Path $run 'demo/Downloads/Untitled-3.png'))
Check 'duplicates quarantined, not deleted' (Test-Path -LiteralPath (Join-Path $run 'demo/Downloads/_to_delete/templates_copy/post-template.psd'))
Check 'loose file with no rule is reported, not moved' (Test-Path -LiteralPath (Join-Path $a 'Brand assets/old-logos.zip'))
$logs = @(Get-ChildItem -LiteralPath (Join-Path $a '_reorg') -Filter 'log_*.txt')
Check "every run wrote a log ($($logs.Count))" ($logs.Count -ge 5)

# --- 3. Re-running is safe -----------------------------------------------------
$after = Get-Snapshot
Invoke-Reorg @('-Phase', 'Structure', '-Execute') | Out-Null
Check 're-running Structure moves nothing twice' ((Compare-Object $after (Get-Snapshot)) -eq $null)

# --- 4. Guards ----------------------------------------------------------------
Reset-Demo
Invoke-Reorg @('-Phase', 'Scan') | Out-Null
$rows = Import-Csv (Join-Path $run 'demo/Assets/_reorg/manifest-draft.csv')
$m = Join-Path $run 'demo/Assets/_reorg/manifest.csv'

# 4a. collision: same name already at the destination -> skipped, source kept
New-Item -ItemType Directory -Path (Join-Path $run 'demo/Assets/Flyers') -Force | Out-Null
Set-Content -LiteralPath (Join-Path $run 'demo/Assets/Flyers/summer-flyer-2026.pdf') -Value 'already here'
$rows | Export-Csv -LiteralPath $m -NoTypeInformation -Encoding UTF8
Invoke-Reorg @('-Phase', 'Import', '-Execute') | Out-Null
Check 'collision: existing file not overwritten' ((Get-Content -LiteralPath (Join-Path $run 'demo/Assets/Flyers/summer-flyer-2026.pdf')) -eq 'already here')
Check 'collision: source left in place' (Test-Path -LiteralPath (Join-Path $run 'demo/Downloads/summer-flyer-2026.pdf'))

# 4b. a row pointing outside the roots is refused
Reset-Demo
Invoke-Reorg @('-Phase', 'Scan') | Out-Null
$outside = Join-Path $run 'outside.txt'; Set-Content -LiteralPath $outside -Value 'not yours'
@([pscustomobject]@{ Name = 'outside.txt'; Destination = 'Social'; FullPath = $outside }) |
    Export-Csv -LiteralPath $m -NoTypeInformation -Encoding UTF8
Invoke-Reorg @('-Phase', 'Import', '-Execute') | Out-Null
Check 'out-of-bounds path refused' (Test-Path -LiteralPath $outside)

# 4c. a folder and something inside it in the same manifest -> stops
$pkg = Join-Path $run 'demo/Downloads/Event brochure Folder'
@([pscustomobject]@{ Name = 'pkg'; Destination = 'Published'; FullPath = $pkg },
  [pscustomobject]@{ Name = 'photo'; Destination = 'Social'; FullPath = (Join-Path $pkg 'Links/photo.jpg') }) |
    Export-Csv -LiteralPath $m -NoTypeInformation -Encoding UTF8
Check 'nested rows: stops with exit code 1' ((Invoke-Reorg @('-Phase', 'Import', '-Execute')) -eq 1)
Check 'nested rows: nothing moved' (Test-Path -LiteralPath $pkg)

# 4d. semicolon CSV (European Excel) is read correctly
$flyer = Join-Path $run 'demo/Downloads/summer-flyer-2026.pdf'
"Name;Destination;FullPath`r`nsummer-flyer-2026.pdf;Flyers;$flyer" | Set-Content -LiteralPath $m -Encoding UTF8
Invoke-Reorg @('-Phase', 'Import', '-Execute') | Out-Null
Check 'semicolon CSV: row applied' (Test-Path -LiteralPath (Join-Path $run 'demo/Assets/Flyers/summer-flyer-2026.pdf'))

# 4e. broken header -> readable stop, nothing moved
"Nimi,Kohde,Polku`r`nx,Social,$flyer" | Set-Content -LiteralPath $m -Encoding UTF8
Check 'broken CSV header: stops with exit code 1' ((Invoke-Reorg @('-Phase', 'Import', '-Execute')) -eq 1)

# 4f. a root that does not exist -> stops before doing anything
Remove-Item -LiteralPath (Join-Path $run 'demo/Desktop files') -Recurse -Force
Check 'missing root: stops with exit code 1' ((Invoke-Reorg @('-Phase', 'Structure', '-Execute')) -eq 1)

Remove-Item -LiteralPath $run -Recurse -Force
Write-Host ""
Write-Host "$($script:pass) passed, $($script:fail) failed" -ForegroundColor $(if ($script:fail) { 'Red' } else { 'Green' })
exit $script:fail
