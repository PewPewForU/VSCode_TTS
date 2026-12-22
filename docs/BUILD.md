# Local Windows build

Use a reviewed checkout and the installed local engine from [Windows setup](SETUP_WINDOWS.md). Run the build in a fresh PowerShell process so temporary environment settings stay local.

```powershell
# Only for a new, approved build environment
pwsh -NoProfile -File .\setup\build.ps1 -ProvisionTools

# Routine local rebuild
pwsh -NoProfile -File .\setup\build.ps1
Get-FileHash .\dist\local-markdown-reader-0.1.1.vsix
```

The dedicated build directory is `%LOCALAPPDATA%\LocalMarkdownReader\build`. It uses the official portable Windows x64 Node 22.24.0 archive and npm 10.9.9. The archive SHA-256 is `4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366`. Provisioning checks the archive, OpenJS Windows signature, registry metadata and lockfile advisories before running npm ci with lifecycle scripts disabled. Check the current security status again before future installations.

TypeScript compiles the four extension modules. The packaging script stages an explicit file list, rewrites the three Lezer CommonJS module references for relative loading and includes their licenses. It pins hashes for the installed worker, asset manifest, launcher, interpreter executable and Python DLL. At runtime the approved uv paths are resolved against the current Windows profile. Avoid line-ending conversion when checking out the repository. Separate builds on the same installation use a fixed SOURCE_DATE_EPOCH for stable archive timestamps.

The build runs the parser tests against staged code and checks the final VSIX file list and checksum. Verify the digest against the original separately retained checksum. A checksum beside an archive cannot protect against replacement of both.

## Development host test

From the repository root, use a new private profile for each test. The muted callback in the reviewed `silent_worker.py` must already have been copied by the [test setup](SETUP_WINDOWS.md). The harness opens and edits an untitled synthetic document inside the test profile. It exercises the host connection, intercepts initial segment submissions and then runs a complete four-segment muted pass.

```powershell
$build = Join-Path $env:LOCALAPPDATA 'LocalMarkdownReader\build'
$stage = Get-Content (Join-Path $build 'stage.txt')
$test = Join-Path $build ('host-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path "$test\data\User" -Force
Copy-Item tests\host.cjs -Destination $test
'{"telemetry.telemetryLevel":"off","update.mode":"none","extensions.autoUpdate":false,"extensions.autoCheckUpdates":false,"workbench.startupEditor":"none","files.hotExit":"off"}' | Set-Content "$test\data\User\settings.json" -Encoding utf8
code --user-data-dir "$test\data" --extensions-dir "$test\extensions" --extensionDevelopmentPath "$stage" --extensionTestsPath "$test\host.cjs" --disable-extensions --skip-welcome --skip-release-notes --wait
Get-Content "$test\host-result.txt"
```

Require the final PASS marker. The CLI exit code alone is insufficient. The harness uses the staged extension in a development host and never installs it in the normal profile.
