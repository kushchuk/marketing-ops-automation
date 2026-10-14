# Builds a small fake folder tree next to a config file, for trying
# safe-reorg.ps1 without touching real files.
#   .\make-demo-tree.ps1 -Root .\examples
param([Parameter(Mandatory = $true)][string]$Root)
$ErrorActionPreference = 'Stop'
$base = Join-Path $Root 'demo'
if (Test-Path -LiteralPath $base) { throw "Demo folder already exists: $base (delete it first)" }

$files = @(
    'Assets/Brand assets/Backgrounds/gradient-blue.png',
    'Assets/Brand assets/Logos/logo-colour.svg',
    'Assets/Brand assets/Logos/logo-mono.svg',
    'Assets/Brand assets/Icons/icon-cardiac.svg',
    'Assets/Brand assets/Employees/team-photo-2025.jpg',
    'Assets/Brand assets/old-logos.zip',
    'Assets/Brand/Logos/logo-white.svg',
    'Assets/Old banners and flyers/LinkedIn posts/product-launch_1080x1080.png',
    'Assets/Old banners and flyers/Photoshop/post-template.psd',
    'Assets/Old banners and flyers/Product brochure 2024 Folder/Product brochure 2024.indd',
    'Assets/Old banners and flyers/Product brochure 2024 Folder/Links/cover-image.tif',
    'Assets/Old banners and flyers/Product brochure 2024 Folder/Document fonts/Serif-Regular.otf',
    'Assets/Old banners and flyers/Untitled-1(1).png',
    'Assets/Old banners and flyers/web-banner-728x90.png',
    'Assets/Predecessor files/2019 campaign/ad-1.png',
    'Assets/Predecessor files/2019 campaign/ad-2.png',
    'Assets/Predecessor files/notes.docx',
    'Assets/Brand guidelines.pdf',
    'Downloads/new-product_1080x1080.png',
    'Downloads/summer-flyer-2026.pdf',
    'Downloads/conference-poster-2025.pdf',
    'Downloads/Screenshot 2026-03-01 101500.png',
    'Downloads/invoice 1042.pdf',
    'Downloads/Untitled-3.png',
    'Downloads/budget.xlsx',
    'Downloads/templates_copy/post-template.psd',
    'Downloads/Event brochure Folder/Event brochure.indd',
    'Downloads/Event brochure Folder/Links/photo.jpg',
    'Desktop files/logo-partner.png',
    'Desktop files/meeting notes.docx',
    'Desktop files/Screenshot 2026-04-02 090000.png'
)
foreach ($f in $files) {
    $p = Join-Path $base $f
    New-Item -ItemType Directory -Path (Split-Path $p -Parent) -Force | Out-Null
    Set-Content -LiteralPath $p -Value "demo file: $f" -Encoding UTF8
}
Write-Host "Created $($files.Count) demo files under $base"
