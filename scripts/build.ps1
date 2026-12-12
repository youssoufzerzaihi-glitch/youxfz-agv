# Build the 3 example simulators from the installed teardown skill into .\dist
# Run from anywhere:  powershell -File .\scripts\build.ps1
$ErrorActionPreference = 'Stop'

$SkillDir    = Join-Path $HOME '.config\opencode\skills\teardown'
$ProjectDir  = Split-Path $PSScriptRoot -Parent
$BuiltDist   = Join-Path $ProjectDir 'teardown-out\dist'
$ProjectDist = Join-Path $ProjectDir 'dist'

if (-not (Test-Path (Join-Path $SkillDir 'sims\build.mjs'))) {
    throw "teardown skill not found at $SkillDir - re-run the install first."
}

Push-Location $ProjectDir
try {
    node (Join-Path $SkillDir 'sims\build.mjs') v8-live cessna-live strandbeest-live
    if ($LASTEXITCODE -ne 0) { throw "build.mjs failed with exit code $LASTEXITCODE" }
    # our own machines (source in .\machines\<name>\ with a main.js)
    node (Join-Path $SkillDir 'sims\build.mjs') (Join-Path $ProjectDir 'machines\agv')
    if ($LASTEXITCODE -ne 0) { throw "build.mjs (agv) failed with exit code $LASTEXITCODE" }

    New-Item -ItemType Directory -Force $ProjectDist | Out-Null
    Copy-Item (Join-Path $BuiltDist '*.html') $ProjectDist -Force
    # sidecar assets (external models / *.assets.json) if the build produced any
    Get-ChildItem $BuiltDist | Where-Object { $_.Name -notlike '*.html' } |
        Copy-Item -Destination $ProjectDist -Force

    Write-Host ''
    Write-Host 'Done. Site pages:'
    Get-ChildItem (Join-Path $ProjectDist '*.html') |
        ForEach-Object { Write-Host "  dist\$($_.Name)" }
}
finally {
    Pop-Location
}
