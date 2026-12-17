$ErrorActionPreference = 'Stop'

if (-not (Test-Path '.git')) {
  throw 'Run this script from the root of the dehaat-website Git repository.'
}

$branch = (git branch --show-current).Trim()
if ($branch -ne 'main') {
  throw "Current branch is '$branch'. Switch to main before running this script."
}

$source = Join-Path $PSScriptRoot 'public/images'
$target = Join-Path (Get-Location) 'public/images'
New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item (Join-Path $source 'hero-grocery.jpg') $target -Force
Copy-Item (Join-Path $source 'bananas.jpg') $target -Force
Copy-Item (Join-Path $source 'herbs.jpg') $target -Force
Copy-Item (Join-Path $source 'milk.jpg') $target -Force

git add public/images/hero-grocery.jpg public/images/bananas.jpg public/images/herbs.jpg public/images/milk.jpg
if (-not (git diff --cached --quiet)) {
  git commit -m "assets(storefront): replace sample photos with generated produce imagery"
  git push origin main
  Write-Host 'Storefront images committed and pushed.' -ForegroundColor Green
} else {
  Write-Host 'No image changes detected; nothing to commit.' -ForegroundColor Yellow
}
