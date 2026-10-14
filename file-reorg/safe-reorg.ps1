<#
================================================================================
 safe-reorg.ps1
 Reorganises a design-asset folder and files assets in from other folders
 (Downloads, a desktop dump), following rules kept in a separate config file.

 SAFETY DESIGN
   - Dry run is the DEFAULT. Nothing moves unless you add -Execute.
   - The script never deletes a file. Duplicates are moved to a quarantine
     folder for you to review and remove by hand. The only thing it removes
     is a source folder that is already completely empty after a merge.
   - The script never overwrites. If something already exists at the
     destination it is skipped and reported.
   - Every path is checked to be inside one of the configured roots before
     anything happens. No wildcards, no recursion outside them.
   - Folders are moved WHOLE. This keeps InDesign packages
     (.indd + Links + Document fonts) together.
   - Every run writes a timestamped log file.

 HOW TO USE  (run each phase, read the log, then run the next)
   1.  .\safe-reorg.ps1 -Config my-config.psd1 -Phase Scan
   2.  Open <Assets>\_reorg\manifest-draft.csv in Excel, fix the
       Destination column, save it as manifest.csv (CSV UTF-8)
   3.  .\safe-reorg.ps1 -Config my-config.psd1 -Phase Structure             (dry run)
       .\safe-reorg.ps1 -Config my-config.psd1 -Phase Structure -Execute    (for real)
   4.  .\safe-reorg.ps1 -Config my-config.psd1 -Phase Import                (dry run)
       .\safe-reorg.ps1 -Config my-config.psd1 -Phase Import -Execute
   5.  .\safe-reorg.ps1 -Config my-config.psd1 -Phase Quarantine            (dry run)
       .\safe-reorg.ps1 -Config my-config.psd1 -Phase Quarantine -Execute

 Works in Windows PowerShell 5.1 and PowerShell 7. The script is pure ASCII.
 MIT License (c) 2026 Valeriya Kushchuk
================================================================================
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Scan', 'Structure', 'Import', 'Quarantine')]
    [string]$Phase,

    # The rules file. See examples/demo-config.psd1.
    [Parameter(Mandatory = $true)]
    [string]$Config,

    # Without this switch the script only reports what it WOULD do.
    [switch]$Execute,

    # Only used by -Phase Import. Defaults to <Assets>\_reorg\manifest.csv
    [string]$ManifestPath
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# ==============================================================================
# CONFIGURATION - read from the config file, never typed into this script
# ==============================================================================

if (-not (Test-Path -LiteralPath $Config)) {
    Write-Host "STOPPING: config file not found: $Config" -ForegroundColor Red
    exit 1
}
$ConfigFull = (Resolve-Path -LiteralPath $Config).Path
$ConfigDir  = Split-Path $ConfigFull -Parent
$Cfg        = Import-PowerShellDataFile -LiteralPath $ConfigFull

# Paths in the config may be absolute, start with ~ (your home folder),
# or be relative to the folder the config file sits in.
function Resolve-ConfigPath {
    param([string]$Path)
    if ($Path.StartsWith('~')) {
        $Path = Join-Path $HOME $Path.Substring(1).TrimStart('/', '\')
    } elseif (-not [System.IO.Path]::IsPathRooted($Path)) {
        $Path = Join-Path $ConfigDir $Path
    }
    return [System.IO.Path]::GetFullPath($Path)
}

$AssetsRoot    = Resolve-ConfigPath $Cfg.Roots.Assets
$ImportRoots   = @($Cfg.Roots.Imports | ForEach-Object { Resolve-ConfigPath $_ })
$QuarantineDir = Resolve-ConfigPath $Cfg.Roots.Quarantine
$WorkRoot      = Join-Path $AssetsRoot '_reorg'

# Every path the script touches must sit under one of these.
$AllowedRoots = @($AssetsRoot) + $ImportRoots

$TargetFolders    = @($Cfg.TargetFolders)
$StructureMap     = @($Cfg.StructureMap)
$SweepRules       = @($Cfg.SweepRules)
$EmptyCheck       = @($Cfg.EmptyCheck)
$DuplicateSources = @($Cfg.DuplicateSources | ForEach-Object {
    @{ Path = (Resolve-ConfigPath $_.Path); Reason = $_.Reason } })
$Overrides        = $Cfg.Overrides
$PatternRules     = @($Cfg.PatternRules)

# ==============================================================================
# HELPERS
# ==============================================================================

$script:LogLines = @()
$script:Counters = @{ Moved = 0; Skipped = 0; Collision = 0; Missing = 0; Created = 0 }

function Write-Line {
    param([string]$Level, [string]$Message)
    $stamp = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    $line  = "[$stamp] [$Level] $Message"
    $script:LogLines += $line
    switch ($Level) {
        'MOVE'      { Write-Host $line -ForegroundColor Green }
        'PLAN'      { Write-Host $line -ForegroundColor Cyan }
        'SKIP'      { Write-Host $line -ForegroundColor DarkGray }
        'COLLISION' { Write-Host $line -ForegroundColor Yellow }
        'MISSING'   { Write-Host $line -ForegroundColor DarkYellow }
        'ERROR'     { Write-Host $line -ForegroundColor Red }
        default     { Write-Host $line }
    }
}

function Assert-UnderAllowedRoot {
    param([string]$Path)
    $full = [System.IO.Path]::GetFullPath($Path)
    foreach ($root in $AllowedRoots) {
        $r = [System.IO.Path]::GetFullPath($root).TrimEnd('\', '/')
        # Equal to the root, or inside it (so "Assets2" never counts as inside "Assets").
        if ($full.Equals($r, [System.StringComparison]::OrdinalIgnoreCase) -or
            $full.StartsWith($r + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) { return $true }
    }
    throw "REFUSED: '$Path' is outside the allowed folders. Nothing was changed."
}

function New-FolderSafely {
    param([string]$Path)
    Assert-UnderAllowedRoot $Path | Out-Null
    if (Test-Path -LiteralPath $Path) { return }
    if ($Execute) {
        New-Item -ItemType Directory -Path $Path -Force | Out-Null
        Write-Line 'MOVE' "created folder: $Path"
    } else {
        Write-Line 'PLAN' "would create folder: $Path"
    }
    $script:Counters.Created++
}

# Moves an item into a destination FOLDER, keeping its own name.
# If the destination already holds an item of that name:
#   - both are folders  -> merge child by child
#   - otherwise         -> skip and report
function Move-IntoFolder {
    param(
        [string]$SourcePath,
        [string]$DestFolder,
        [string]$Note = ''
    )

    Assert-UnderAllowedRoot $SourcePath | Out-Null
    Assert-UnderAllowedRoot $DestFolder | Out-Null

    if (-not (Test-Path -LiteralPath $SourcePath)) {
        Write-Line 'MISSING' "not found, nothing done: $SourcePath"
        $script:Counters.Missing++
        return
    }

    $leaf   = Split-Path $SourcePath -Leaf
    $target = Join-Path $DestFolder $leaf

    # Never move a folder into itself or into its own subtree.
    $srcFull = [System.IO.Path]::GetFullPath($SourcePath)
    $dstFull = [System.IO.Path]::GetFullPath($DestFolder)
    if ($dstFull.StartsWith($srcFull + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase) -or
        $dstFull.Equals($srcFull, [System.StringComparison]::OrdinalIgnoreCase)) {
        Write-Line 'SKIP' "destination is inside the source, skipped: $SourcePath"
        $script:Counters.Skipped++
        return
    }

    $srcIsDir = (Get-Item -LiteralPath $SourcePath).PSIsContainer

    if (Test-Path -LiteralPath $target) {
        $tgtIsDir = (Get-Item -LiteralPath $target).PSIsContainer
        if ($srcIsDir -and $tgtIsDir) {
            # Merge: move each child individually.
            Write-Line 'PLAN' "merging '$leaf' into existing folder: $target"
            foreach ($child in Get-ChildItem -LiteralPath $SourcePath -Force) {
                Move-IntoFolder -SourcePath $child.FullName -DestFolder $target -Note 'merge'
            }
            # Remove the now-empty source folder only if it really is empty.
            if ($Execute) {
                $remaining = @(Get-ChildItem -LiteralPath $SourcePath -Force)
                if ($remaining.Count -eq 0) {
                    Remove-Item -LiteralPath $SourcePath -Force
                    Write-Line 'MOVE' "removed emptied folder: $SourcePath"
                } else {
                    Write-Line 'COLLISION' "folder not empty after merge, left in place: $SourcePath"
                    $script:Counters.Collision++
                }
            }
            return
        }
        Write-Line 'COLLISION' "already exists, skipped: $target   (source left at $SourcePath)"
        $script:Counters.Collision++
        return
    }

    if ($Execute) {
        New-Item -ItemType Directory -Path $DestFolder -Force | Out-Null
        try {
            Move-Item -LiteralPath $SourcePath -Destination $target -ErrorAction Stop
            Write-Line 'MOVE' "$SourcePath  ->  $target   $Note"
            $script:Counters.Moved++
        } catch {
            Write-Line 'ERROR' "could not move '$SourcePath': $($_.Exception.Message)"
        }
    } else {
        Write-Line 'PLAN' "would move: $SourcePath  ->  $target   $Note"
        $script:Counters.Moved++
    }
}

# Moves a FOLDER so that it ends up AT TargetPath (used by Phase Structure).
# If TargetPath already exists as a folder, the contents are merged into it,
# child by child, and the emptied source folder is removed.
# (Move-IntoFolder above keeps the item's own name, which is right for files
#  and manifest rows, but would nest a folder one level too deep here:
#  "Brand assets/Logos" -> "Brand/Logos/Logos".)
function Move-FolderTo {
    param(
        [string]$SourcePath,
        [string]$TargetPath,
        [string]$Note = ''
    )

    Assert-UnderAllowedRoot $SourcePath | Out-Null
    Assert-UnderAllowedRoot $TargetPath | Out-Null

    if (-not (Test-Path -LiteralPath $SourcePath)) {
        Write-Line 'MISSING' "not found, nothing done: $SourcePath"
        $script:Counters.Missing++
        return
    }

    $srcFull = [System.IO.Path]::GetFullPath($SourcePath)
    $dstFull = [System.IO.Path]::GetFullPath($TargetPath)
    if ($dstFull.StartsWith($srcFull + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase) -or
        $dstFull.Equals($srcFull, [System.StringComparison]::OrdinalIgnoreCase)) {
        Write-Line 'SKIP' "destination is inside the source, skipped: $SourcePath"
        $script:Counters.Skipped++
        return
    }

    if (Test-Path -LiteralPath $TargetPath) {
        if (-not (Get-Item -LiteralPath $TargetPath).PSIsContainer) {
            Write-Line 'COLLISION' "a file already exists where the folder should go, skipped: $TargetPath"
            $script:Counters.Collision++
            return
        }
        Write-Line 'PLAN' "merging contents of '$SourcePath' into existing folder: $TargetPath"
        foreach ($child in Get-ChildItem -LiteralPath $SourcePath -Force) {
            Move-IntoFolder -SourcePath $child.FullName -DestFolder $TargetPath -Note 'merge'
        }
        if ($Execute) {
            $remaining = @(Get-ChildItem -LiteralPath $SourcePath -Force)
            if ($remaining.Count -eq 0) {
                Remove-Item -LiteralPath $SourcePath -Force
                Write-Line 'MOVE' "removed emptied folder: $SourcePath"
            } else {
                Write-Line 'COLLISION' "folder not empty after merge, left in place: $SourcePath"
                $script:Counters.Collision++
            }
        }
        return
    }

    if ($Execute) {
        New-Item -ItemType Directory -Path (Split-Path $TargetPath -Parent) -Force | Out-Null
        try {
            Move-Item -LiteralPath $SourcePath -Destination $TargetPath -ErrorAction Stop
            Write-Line 'MOVE' "$SourcePath  ->  $TargetPath   $Note"
            $script:Counters.Moved++
        } catch {
            Write-Line 'ERROR' "could not move '$SourcePath': $($_.Exception.Message)"
        }
    } else {
        Write-Line 'PLAN' "would move folder: $SourcePath  ->  $TargetPath   $Note  (merged if that folder exists by then)"
        $script:Counters.Moved++
    }
}

function Get-ProposedDestination {
    param([string]$Name)

    if ($Overrides.ContainsKey($Name)) {
        return @{ Dest = $Overrides[$Name]; Note = 'matched known-file list' }
    }
    foreach ($rule in $PatternRules) {
        if ($Name -match $rule.Pattern) {
            $note = if ($rule.ContainsKey('Note')) { $rule.Note } else { "matched pattern $($rule.Pattern)" }
            return @{ Dest = $rule.Dest; Note = $note }
        }
    }
    return @{ Dest = 'REVIEW'; Note = 'no rule matched' }
}

function Save-Log {
    param([string]$Name)
    if (-not (Test-Path -LiteralPath $WorkRoot)) {
        New-Item -ItemType Directory -Path $WorkRoot -Force | Out-Null
    }
    $mode = if ($Execute) { 'EXECUTED' } else { 'DRYRUN' }
    $file = Join-Path $WorkRoot ("log_{0}_{1}_{2}.txt" -f $Name, $mode, (Get-Date -Format 'yyyyMMdd_HHmmss'))
    $script:LogLines | Set-Content -LiteralPath $file -Encoding UTF8
    Write-Host ""
    Write-Host "Log written to: $file" -ForegroundColor White
}

function Show-Summary {
    Write-Host ""
    Write-Host "----------------------------------------------------------" -ForegroundColor White
    if ($Execute) {
        Write-Host " DONE - changes were made" -ForegroundColor Green
    } else {
        Write-Host " DRY RUN - nothing was changed" -ForegroundColor Cyan
        Write-Host " Add  -Execute  to the command to actually run it." -ForegroundColor Cyan
    }
    Write-Host ("  moved / would move : {0}" -f $script:Counters.Moved)
    Write-Host ("  folders created    : {0}" -f $script:Counters.Created)
    Write-Host ("  skipped            : {0}" -f $script:Counters.Skipped)
    Write-Host ("  collisions         : {0}" -f $script:Counters.Collision)
    Write-Host ("  sources missing    : {0}" -f $script:Counters.Missing)
    Write-Host "----------------------------------------------------------" -ForegroundColor White
}

# ==============================================================================
# PRE-FLIGHT
# ==============================================================================

Write-Host ""
Write-Host "==========================================================" -ForegroundColor White
Write-Host " Asset reorganisation - Phase: $Phase" -ForegroundColor White
Write-Host ("  mode        : {0}" -f $(if ($Execute) { 'EXECUTE (files will move)' } else { 'DRY RUN (nothing changes)' })) -ForegroundColor White
Write-Host "==========================================================" -ForegroundColor White
Write-Host ""

foreach ($r in $AllowedRoots) {
    if (-not (Test-Path -LiteralPath $r)) {
        Write-Host "STOPPING: this folder does not exist:" -ForegroundColor Red
        Write-Host "   $r" -ForegroundColor Red
        Write-Host "Fix the Roots paths in the config file." -ForegroundColor Red
        exit 1
    }
}
try { Assert-UnderAllowedRoot $QuarantineDir | Out-Null } catch {
    Write-Host "STOPPING: the Quarantine folder must sit inside one of the roots." -ForegroundColor Red
    exit 1
}

# ==============================================================================
# PHASE: Scan
# ==============================================================================

if ($Phase -eq 'Scan') {

    if (-not (Test-Path -LiteralPath $WorkRoot)) {
        New-Item -ItemType Directory -Path $WorkRoot -Force | Out-Null
    }

    $rows = @()

    foreach ($srcRoot in $ImportRoots) {
        $label = Split-Path $srcRoot -Leaf
        foreach ($item in Get-ChildItem -LiteralPath $srcRoot -Force) {

            if ($item.FullName -eq $QuarantineDir) { continue }
            if ($item.Name -eq 'desktop.ini') { continue }

            $proposal = Get-ProposedDestination -Name $item.Name

            if ($item.PSIsContainer) {
                $sizeMB = [math]::Round(
                    ((Get-ChildItem -LiteralPath $item.FullName -Recurse -Force -File -ErrorAction SilentlyContinue |
                        Measure-Object -Property Length -Sum).Sum / 1MB), 1)
                $type = 'folder'
                if (Get-ChildItem -LiteralPath $item.FullName -Recurse -Force -Include *.indd, *.idml -ErrorAction SilentlyContinue | Select-Object -First 1) {
                    $proposal.Note += ' | InDesign package - moved whole'
                }
            } else {
                $sizeMB = [math]::Round($item.Length / 1MB, 1)
                $type   = 'file'
            }

            $rows += [pscustomobject]@{
                SourceRoot  = $label
                Name        = $item.Name
                Type        = $type
                SizeMB      = $sizeMB
                Destination = $proposal.Dest
                Note        = $proposal.Note
                FullPath    = $item.FullName
            }
        }
    }

    $draft = Join-Path $WorkRoot 'manifest-draft.csv'
    $rows | Sort-Object Destination, SourceRoot, Name |
        Export-Csv -LiteralPath $draft -NoTypeInformation -Encoding UTF8

    Write-Host ""
    Write-Host "Scan complete." -ForegroundColor Green
    Write-Host "  items examined : $($rows.Count)"
    Write-Host "  to move        : $(@($rows | Where-Object { $_.Destination -notin @('SKIP','REVIEW') }).Count)"
    Write-Host "  need your call : $(@($rows | Where-Object { $_.Destination -eq 'REVIEW' }).Count)"
    Write-Host "  leaving alone  : $(@($rows | Where-Object { $_.Destination -eq 'SKIP' }).Count)"
    Write-Host ""
    Write-Host "Draft manifest written to:" -ForegroundColor White
    Write-Host "   $draft" -ForegroundColor White
    Write-Host ""
    Write-Host "NEXT: open it in Excel, fix the Destination column, then" -ForegroundColor Cyan
    Write-Host "      save it in the same folder as  manifest.csv" -ForegroundColor Cyan
    Write-Host "      (CSV UTF-8 format). Rows with SKIP or REVIEW are ignored." -ForegroundColor Cyan
    Save-Log 'Scan'
    return
}

# ==============================================================================
# PHASE: Structure
# ==============================================================================

if ($Phase -eq 'Structure') {

    Write-Line 'INFO' "creating target folder structure under $AssetsRoot"
    foreach ($f in $TargetFolders) {
        New-FolderSafely (Join-Path $AssetsRoot $f)
    }

    Write-Line 'INFO' "moving existing Assets content into the new structure"
    foreach ($entry in $StructureMap) {
        $src  = Join-Path $AssetsRoot $entry.From
        $dst  = Join-Path $AssetsRoot $entry.To
        $note = if ($entry.ContainsKey('Note')) { "($($entry.Note))" } else { '' }
        # A folder ends up AT "To" (merged if it exists); a file goes INTO "To".
        if ((Test-Path -LiteralPath $src) -and (Get-Item -LiteralPath $src).PSIsContainer) {
            Move-FolderTo -SourcePath $src -TargetPath $dst -Note $note
        } else {
            Move-IntoFolder -SourcePath $src -DestFolder $dst -Note $note
        }
    }

    Write-Line 'INFO' "sweeping up loose files left in the old containers"
    foreach ($sweep in $SweepRules) {
        $src = Join-Path $AssetsRoot $sweep.From
        $dst = Join-Path $AssetsRoot $sweep.To
        if (-not (Test-Path -LiteralPath $src)) { continue }

        # Files only. Folders are never swept - if a folder is still here it
        # was not in the map and needs a human decision.
        $loose = @(Get-ChildItem -LiteralPath $src -Force -File)
        if ($loose.Count -eq 0) {
            Write-Line 'INFO' "nothing loose in '$($sweep.From)'"
            continue
        }
        Write-Line 'INFO' "sweeping $($loose.Count) loose file(s) from '$($sweep.From)' to '$($sweep.To)'"
        foreach ($f in $loose) {
            if ($f.Name -eq 'desktop.ini' -or $f.Name -eq 'Thumbs.db') {
                Write-Line 'SKIP' "system file left alone: $($f.FullName)"
                $script:Counters.Skipped++
                continue
            }
            Move-IntoFolder -SourcePath $f.FullName -DestFolder $dst -Note "($($sweep.Note))"
        }
    }

    Write-Line 'INFO' "checking for now-empty containers"
    foreach ($leftover in $EmptyCheck) {
        $p = Join-Path $AssetsRoot $leftover
        if (Test-Path -LiteralPath $p) {
            $all   = @(Get-ChildItem -LiteralPath $p -Force)
            $real  = @($all | Where-Object { $_.Name -notin @('desktop.ini', 'Thumbs.db') })
            $count = $real.Count

            if ($all.Count -eq 0) {
                # Genuinely empty - safe to remove the shell of the folder.
                if ($Execute) {
                    Remove-Item -LiteralPath $p -Force
                    Write-Line 'MOVE' "removed emptied folder: $p"
                } else {
                    Write-Line 'PLAN' "would remove emptied folder: $p"
                }
            }
            elseif ($count -eq 0) {
                # Only Windows cache files left. Deleting those would still be a
                # delete, and this script does not delete. Left for you.
                Write-Line 'INFO' "'$leftover' now holds only Thumbs.db / desktop.ini - delete the folder yourself: $p"
            }
            else {
                Write-Line 'COLLISION' "$leftover still holds $count item(s) - open it and decide: $p"
                foreach ($r in $real) { Write-Line 'COLLISION' "    still there: $($r.Name)" }
                $script:Counters.Collision++
            }
        }
    }

    # Report, do not move, anything still loose at the very top of Assets.
    $rootLoose = @(Get-ChildItem -LiteralPath $AssetsRoot -Force -File |
        Where-Object { $_.Name -notin @('desktop.ini', 'Thumbs.db') })
    if ($rootLoose.Count -gt 0) {
        Write-Line 'INFO' "$($rootLoose.Count) file(s) still loose at the top of Assets - file these by hand:"
        foreach ($f in $rootLoose) { Write-Line 'INFO' "    $($f.Name)" }
    }

    Show-Summary
    Save-Log 'Structure'
    return
}

# ==============================================================================
# PHASE: Import
# ==============================================================================

if ($Phase -eq 'Import') {

    if (-not $ManifestPath) { $ManifestPath = Join-Path $WorkRoot 'manifest.csv' }

    if (-not (Test-Path -LiteralPath $ManifestPath)) {
        Write-Host "STOPPING: no manifest found at" -ForegroundColor Red
        Write-Host "   $ManifestPath" -ForegroundColor Red
        Write-Host "Run  -Phase Scan  first, review manifest-draft.csv, save it as manifest.csv." -ForegroundColor Red
        exit 1
    }

    # Excel on a Finnish/European Windows saves CSV with semicolons, not commas.
    # Work out which one this file actually uses instead of assuming.
    $headerLine = (Get-Content -LiteralPath $ManifestPath -TotalCount 1)
    $delimiter  = if (($headerLine -split ';').Count -gt ($headerLine -split ',').Count) { ';' } else { ',' }
    Write-Line 'INFO' "manifest delimiter detected: '$delimiter'"

    $rows = Import-Csv -LiteralPath $ManifestPath -Delimiter $delimiter

    if ($rows.Count -eq 0) {
        Write-Host "STOPPING: the manifest has no rows." -ForegroundColor Red
        exit 1
    }

    # Make sure Excel did not mangle the columns on the way back out.
    $needed  = @('Name', 'Destination', 'FullPath')
    $present = @($rows[0].PSObject.Properties.Name)
    $absent  = @($needed | Where-Object { $_ -notin $present })
    if ($absent.Count -gt 0) {
        Write-Host "STOPPING: the manifest is missing these column(s): $($absent -join ', ')" -ForegroundColor Red
        Write-Host "Columns found: $($present -join ', ')" -ForegroundColor Red
        Write-Host "" -ForegroundColor Red
        Write-Host "In Excel use File > Save As > 'CSV UTF-8 (comma delimited)' and keep" -ForegroundColor Red
        Write-Host "the header row exactly as it came out of the Scan phase." -ForegroundColor Red
        exit 1
    }

    Write-Line 'INFO' "manifest loaded: $ManifestPath  ($($rows.Count) rows)"

    # Guard: refuse to run if a source is nested inside another source being moved.
    $movingPaths = @($rows |
        Where-Object { $_.Destination -and $_.Destination -notin @('SKIP', 'REVIEW') } |
        ForEach-Object { [System.IO.Path]::GetFullPath($_.FullPath) })

    foreach ($p in $movingPaths) {
        foreach ($q in $movingPaths) {
            if ($p -ne $q -and $p.StartsWith($q + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
                Write-Host "STOPPING: the manifest lists both a folder and something inside it:" -ForegroundColor Red
                Write-Host "   $q" -ForegroundColor Red
                Write-Host "   $p" -ForegroundColor Red
                Write-Host "Remove one of those rows and run again." -ForegroundColor Red
                exit 1
            }
        }
    }

    foreach ($row in $rows) {
        $dest = ($row.Destination).Trim()

        if ([string]::IsNullOrWhiteSpace($dest) -or $dest -eq 'SKIP') {
            Write-Line 'SKIP' "leaving in place: $($row.Name)"
            $script:Counters.Skipped++
            continue
        }
        if ($dest -eq 'REVIEW') {
            Write-Line 'SKIP' "still marked REVIEW, not moved: $($row.Name)"
            $script:Counters.Skipped++
            continue
        }

        $destFolder = Join-Path $AssetsRoot $dest
        try {
            Move-IntoFolder -SourcePath $row.FullPath -DestFolder $destFolder -Note ''
        } catch {
            Write-Line 'ERROR' "row skipped - $($_.Exception.Message)"
        }
    }

    Show-Summary
    Save-Log 'Import'
    return
}

# ==============================================================================
# PHASE: Quarantine
# ==============================================================================

if ($Phase -eq 'Quarantine') {

    Write-Line 'INFO' "moving confirmed duplicates to $QuarantineDir"
    Write-Line 'INFO' "NOTHING IS DELETED. Check the folder yourself, then delete it."

    New-FolderSafely $QuarantineDir

    foreach ($dup in $DuplicateSources) {
        Move-IntoFolder -SourcePath $dup.Path -DestFolder $QuarantineDir -Note "($($dup.Reason))"
    }

    Write-Host ""
    Write-Host "When you are happy, delete this folder by hand:" -ForegroundColor Yellow
    Write-Host "   $QuarantineDir" -ForegroundColor Yellow

    Show-Summary
    Save-Log 'Quarantine'
    return
}
