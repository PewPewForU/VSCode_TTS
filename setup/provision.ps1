# Run manually from reviewed source. Never invoked by the extension.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'LocalMarkdownReader'
if (Test-Path -LiteralPath $root) {
    throw 'An engine directory already exists. Use a clean location after following the uninstall instructions.'
}
$uv = (Get-Command uv.exe -CommandType Application).Source
$python = & $uv python find 3.12.16 --managed-python --offline --no-config
if ($LASTEXITCODE -ne 0 -or -not ([IO.Path]::IsPathRooted($python) -and (Test-Path -LiteralPath $python -PathType Leaf))) { throw 'Expected uv-managed CPython 3.12.16.' }
$null = New-Item -ItemType Directory -Path $root
$wheels = Join-Path $root 'wheels'
$venv = Join-Path $root 'venv'
$oldCache = $env:UV_CACHE_DIR
$oldEpoch = $env:SOURCE_DATE_EPOCH
Push-Location -LiteralPath $root
try {
    $env:UV_CACHE_DIR = Join-Path $root 'cache'
    $env:SOURCE_DATE_EPOCH = '1704067200'
    & $python -I (Join-Path $PSScriptRoot 'fetch.py')
    if ($LASTEXITCODE -ne 0) { throw 'Download or integrity check failed.' }
    & $uv build --no-config --offline --no-index --find-links $wheels --wheel --out-dir $wheels --python $python (Join-Path $root 'docopt-0.6.2.tar.gz')
    if ($LASTEXITCODE -ne 0) { throw 'Offline docopt build failed.' }
    & $uv venv --no-config --offline --python $python $venv
    if ($LASTEXITCODE -ne 0) { throw 'Environment creation failed.' }
    $exe = Join-Path $venv 'Scripts\python.exe'
    & $uv pip sync --no-config --offline --no-index --find-links $wheels --require-hashes --no-build --link-mode copy --python $exe (Join-Path $PSScriptRoot 'requirements.lock')
    if ($LASTEXITCODE -ne 0) { throw 'Locked installation failed.' }
    & $uv pip check --no-config --offline --python $exe
    if ($LASTEXITCODE -ne 0) { throw 'Dependency check failed.' }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'assets.json') -Destination $root
    foreach ($file in 'engine.py','player.py','reader.py') {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot "..\worker\$file") -Destination $root
    }
    Write-Output 'Local engine provisioned. No VS Code settings were changed.'
} finally {
    Pop-Location
    $env:UV_CACHE_DIR = $oldCache
    $env:SOURCE_DATE_EPOCH = $oldEpoch
}
