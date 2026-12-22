# Build inside the dedicated project cache, outside any document workspace.
# -ProvisionTools is the only option that performs downloads.
[CmdletBinding()]
param([switch]$ProvisionTools)
$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$root=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'LocalMarkdownReader'
$build=Join-Path $root 'build'
$tools=Join-Path $build 'node-v22.24.0-win-x64'
$node=Join-Path $tools 'node.exe'
$npm=Join-Path $tools 'npm.cmd'
$python=Join-Path $root 'venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $python)) {throw 'First provision the engine.'}
$null=New-Item -ItemType Directory -Path $build -Force
function Assert-BuildResult { if ($LASTEXITCODE -ne 0) {throw "Build command failed with exit code $LASTEXITCODE"} }
Push-Location -LiteralPath $build
try {
    if ($ProvisionTools -and -not (Test-Path -LiteralPath $node)) {
        $zip=Join-Path $build 'node.zip'
        Invoke-WebRequest -Uri 'https://nodejs.org/dist/v22.24.0/node-v22.24.0-win-x64.zip' -OutFile $zip
        if ((Get-FileHash $zip).Hash -ne '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366') {throw 'Node checksum mismatch'}
        Expand-Archive -LiteralPath $zip -DestinationPath $build
    }
    $signature=Get-AuthenticodeSignature $node
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike 'CN=OpenJS Foundation,*') {throw 'Invalid Node signature'}
    $env:PATH="$tools;$env:SystemRoot\System32;$env:SystemRoot"
    $env:NODE_OPTIONS=''
    $env:NODE_PATH=''
    $env:NPM_CONFIG_USERCONFIG="$build\empty.npmrc"
    $env:NPM_CONFIG_GLOBALCONFIG="$build\global.npmrc"
    $env:NPM_CONFIG_REGISTRY='https://registry.npmjs.org/'
    $env:NPM_CONFIG_CACHE="$build\npm-cache"
    $env:NPM_CONFIG_IGNORE_SCRIPTS='true'
    $env:NPM_CONFIG_UPDATE_NOTIFIER='false'
    $env:NPM_CONFIG_FUND='false'
    Copy-Item "$project\package.json","$project\package-lock.json","$project\tsconfig.json" -Destination $build
    if ($ProvisionTools) {
        & $npm audit --package-lock-only --ignore-scripts
        Assert-BuildResult
        Copy-Item "$PSScriptRoot\verify.cjs" -Destination $build
        & $node verify.cjs
        Assert-BuildResult
        & $npm ci --ignore-scripts --no-audit
        Assert-BuildResult
        & $npm audit signatures
        Assert-BuildResult
    }
    Copy-Item "$project\src" -Destination $build -Recurse -Force
    & $node node_modules\typescript\bin\tsc
    Assert-BuildResult
    & "$PSScriptRoot\windows\build.ps1" -Helper
    Assert-BuildResult
    & $node "$PSScriptRoot\package.cjs"
    Assert-BuildResult
    & $node "$project\tests\markdown.cjs" (Get-Content stage.txt)
    Assert-BuildResult
    & $node "$project\tests\runtime.cjs" (Get-Content stage.txt)
    Assert-BuildResult
    & $node "$project\tests\setup.cjs" (Get-Content stage.txt)
    Assert-BuildResult
    & $python -I "$PSScriptRoot\inspect.py"
    Assert-BuildResult
} finally {
    Pop-Location
}
