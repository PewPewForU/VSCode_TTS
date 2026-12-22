# Compile with Windows .NET Framework. This step does not install or download anything.
[CmdletBinding()]
param([switch]$TestBuild,[switch]$BundleExtension)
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
    $vsix="$project\dist\local-markdown-reader-$version.vsix"
    $digest=(Get-FileHash -LiteralPath $vsix).Hash
    if ($digest -ne $pins.vsix) { throw 'Review and pin the extension before bundling.' }
    $flags+="/resource:$vsix,reader.vsix"
} else {
    $exe="$project\dist\LocalMarkdownReader-Engine-$version.exe"
}
if ($TestBuild) {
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
