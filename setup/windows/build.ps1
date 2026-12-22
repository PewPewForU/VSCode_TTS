# Compile with Windows .NET Framework. This step does not install or download anything.
[CmdletBinding()]
param([switch]$TestBuild,[switch]$BundleExtension,[switch]$Helper)
$ErrorActionPreference='Stop'
$setup=Split-Path -Parent $PSScriptRoot
$project=Split-Path -Parent $setup
$pins=Get-Content "$PSScriptRoot\pins.json" -Raw | ConvertFrom-Json
$version=$pins.version
$files=@("$PSScriptRoot\install.py","$PSScriptRoot\pins.json","$setup\fetch.py",
         "$setup\inventory.json","$setup\assets.json","$setup\requirements.lock",
         "$project\worker\reader.py","$project\worker\engine.py","$project\worker\player.py")
$flags=@('/nologo','/optimize+','/platform:x64','/warnaserror+','/r:System.IO.Compression.dll',
         '/r:System.IO.Compression.FileSystem.dll','/r:System.Web.Extensions.dll',
         '/r:System.Drawing.dll','/r:System.Windows.Forms.dll',"/win32manifest:$PSScriptRoot\app.manifest")
foreach ($file in $files) {
    $name=Split-Path -Leaf $file
    if ($pins.engine.$name -and (Get-FileHash -LiteralPath $file).Hash -ne $pins.engine.$name) {
        throw "Review pinned file $name"
    }
    $flags+="/resource:$file,$name"
}
$null=New-Item -ItemType Directory -Path "$project\dist" -Force
$exe="$project\dist\LocalMarkdownReader-Setup-$version.exe"
if ($BundleExtension) {
    if ($Helper) { throw 'Engine helper must not contain a VSIX.' }
    $vsix="$project\dist\local-markdown-reader-$version.vsix"
    $digest=(Get-FileHash -LiteralPath $vsix).Hash
    $entry="$digest  $(Split-Path -Leaf $vsix)"
    if ((Get-Content "$PSScriptRoot\SHA256SUMS") -notcontains $entry -or
        (Get-Content "$vsix.sha256" -Raw).Trim() -ne $entry) { throw 'Review and pin the extension before bundling.' }
    $flags+="/resource:$vsix.sha256,vsix.sha256"
    $flags+="/resource:$vsix,reader.vsix"
} else {
    $exe="$project\dist\LocalMarkdownReader-Engine-$version.exe"
}
if ($Helper) {
    $flags+='/define:HELPER','/target:exe'
    $exe="$project\dist\engine-helper.exe"
    if ($TestBuild) {
        $flags+='/define:TEST'
        $exe="$project\dist\engine-helper-test.exe"
    }
} elseif ($TestBuild) {
    $flags+='/define:TEST','/target:exe'
    $exe="$project\dist\Setup-test.exe"
} else {
    $flags+='/target:winexe'
}
& "$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe" @flags "/out:$exe" "$PSScriptRoot\Setup.cs"
if ($LASTEXITCODE -ne 0) { throw 'Setup compilation failed.' }
$sha=(Get-FileHash -LiteralPath $exe).Hash.ToLowerInvariant()
"$sha  $(Split-Path -Leaf $exe)" | Set-Content -LiteralPath "$exe.sha256" -Encoding ascii
Write-Output $exe
