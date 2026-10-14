# Rules for safe-reorg.ps1, demo version.
# Paths can be absolute, start with ~ (your home folder), or be relative to
# this file. Use forward slashes: they work on Windows too.
# Destinations are always relative to the Assets root.
@{
    Roots = @{
        Assets     = 'demo/Assets'
        Imports    = @('demo/Downloads', 'demo/Desktop files')
        Quarantine = 'demo/Downloads/_to_delete'
    }

    # The new structure, created first.
    TargetFolders = @(
        '_Archive', '_Archive/Legacy - predecessor', '_Archive/Superseded',
        'Banners', 'Brand', 'Brand/Backgrounds', 'Brand/Icons', 'Brand/Logos',
        'Flyers', 'Photos', 'Photos/Employees', 'Posters', 'Published',
        'Social', 'Social/LinkedIn posts', 'Social/Sources - Photoshop', 'Social/_Unsorted'
    )

    # Phase Structure: where each existing item inside Assets goes.
    # A FOLDER ends up AT 'To' (merged into it if that folder exists).
    # A FILE goes INTO the folder 'To'.
    StructureMap = @(
        @{ From = 'Brand assets/Backgrounds'; To = 'Brand/Backgrounds'; Note = 'merge' }
        @{ From = 'Brand assets/Logos';       To = 'Brand/Logos';       Note = 'merge' }
        @{ From = 'Brand assets/Icons';       To = 'Brand/Icons';       Note = 'merge' }
        @{ From = 'Brand assets/Employees';   To = 'Photos/Employees' }
        @{ From = 'Old banners and flyers/LinkedIn posts'; To = 'Social/LinkedIn posts'; Note = 'merge' }
        @{ From = 'Old banners and flyers/Photoshop';      To = 'Social/Sources - Photoshop'; Note = 'merge' }
        @{ From = 'Old banners and flyers/Product brochure 2024 Folder'; To = 'Published/Product brochure 2024'; Note = 'InDesign package, moved whole' }
        @{ From = 'Predecessor files';        To = '_Archive/Legacy - predecessor'; Note = 'whole legacy folder' }
        @{ From = 'Brand guidelines.pdf';     To = 'Brand' }
    )

    # After the map: loose FILES left in these folders are swept into one place.
    SweepRules = @(
        @{ From = 'Old banners and flyers'; To = 'Social/_Unsorted'; Note = 'loose files - sort these by eye' }
    )

    # Old containers to check are empty at the end of Phase Structure.
    EmptyCheck = @('Brand assets', 'Old banners and flyers')

    # Phase Quarantine: confirmed duplicates. Moved, never deleted.
    DuplicateSources = @(
        @{ Path = 'demo/Downloads/templates_copy'; Reason = 'identical copy of Social/Sources - Photoshop' }
    )

    # Phase Scan: exact filename -> destination. Checked first.
    Overrides = @{
        'Untitled-3.png' = 'REVIEW'
    }

    # Phase Scan: filename patterns, checked in order.
    # SKIP = leave where it is.  REVIEW = you decide in the manifest.
    PatternRules = @(
        @{ Pattern = '^Screenshot';                              Dest = 'SKIP'; Note = 'screenshots stay where they are' }
        @{ Pattern = '(?i)(invoice|receipt)';                    Dest = 'SKIP'; Note = 'admin / finance' }
        @{ Pattern = '\.(xlsx|csv|docx|txt|md|zip)$';            Dest = 'SKIP'; Note = 'not a design asset' }
        @{ Pattern = '(1080x1080|1080x1350|carousel)';           Dest = 'Social' }
        @{ Pattern = '(?i)banner';                               Dest = 'Banners' }
        @{ Pattern = '(?i)flyer';                                Dest = 'Flyers' }
        @{ Pattern = '(?i)poster';                               Dest = 'Posters' }
        @{ Pattern = '(?i)(technote|brochure|catalog)';          Dest = 'Published' }
        @{ Pattern = '(?i)logo';                                 Dest = 'Brand/Logos' }
        @{ Pattern = '\.(psd|psb|ai|indd|idml)$';                Dest = 'REVIEW'; Note = 'design source - which category?' }
        @{ Pattern = '\.(png|jpg|jpeg|svg|pdf)$';                Dest = 'REVIEW' }
    )
}
