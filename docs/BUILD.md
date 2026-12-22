# Local Windows build

Use a reviewed checkout and the installed local engine from [Windows setup](SETUP_WINDOWS.md). Run the build in a fresh PowerShell process so temporary environment settings stay local.

```powershell
# Only for a new, approved build environment
pwsh -NoProfile -File .\setup\build.ps1 -ProvisionTools

# Routine local rebuild
pwsh -NoProfile -File .\setup\build.ps1
Get-FileHash .\dist\local-markdown-reader-0.1.4.vsix
```

The dedicated build directory is `%LOCALAPPDATA%\LocalMarkdownReader\build`. It uses the official portable Windows x64 Node 22.24.0 archive and npm 10.9.9. The archive SHA-256 is `4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366`. Provisioning checks the archive, OpenJS Windows signature, registry metadata and lockfile advisories before running npm ci with lifecycle scripts disabled. Check the current security status again before future installations.

TypeScript compiles the five extension modules. The Windows .NET Framework compiler builds the engine-only console helper from the same source as the standalone installer. The VSIX embeds its SHA-256 alongside the worker pins. The packaging script stages an explicit file list, rewrites the three Lezer CommonJS module references for relative loading and includes their licenses. It checks the installed engine against reviewed hashes from [pins.json](../setup/windows/pins.json). The private and legacy layouts each require a specific launcher hash. An installation never supplies new trust values to the build. Avoid line-ending conversion when checking out the repository. The fixed SOURCE_DATE_EPOCH stabilizes ZIP timestamps. The Windows compiler may produce different executable timestamps and digests on a new build.

Run the CPU regression with the installed venv in a fresh process. It hides CUDA, exercises explicit CPU and automatic fallback on all four voices, and fails if Transformers tries the native stream query. This simulates unavailable CUDA and does not replace hardware testing.

```powershell
& "$env:LOCALAPPDATA\LocalMarkdownReader\venv\Scripts\python.exe" -I -B tests\cpu_smoke.py
```

The build runs parser, runtime and onboarding tests against staged code and checks the final VSIX file list and checksum. Verify the digest against the original separately retained checksum. A checksum beside an archive cannot protect against replacement of both.

## Windows installer

Run `pwsh -NoProfile -File setup\windows\build.ps1` to compile the engine-only Windows app in `dist`. To build the release installer after inspecting the VSIX, record its reviewed checksum line from the VSIX sidecar in `setup/windows/SHA256SUMS` and run the same command with `-BundleExtension`. Only the listed setup scripts, manifests, lockfile, worker and optional verified VSIX are embedded. After packaging, add the standalone installer checksum to that file. Published checksums refer to the exact release artifacts.

For an approved isolated test, use `-TestBuild` and pass a new disposable profile folder containing an empty `isolated-test.marker` file to `dist\Setup-test.exe`. This runs the same setup logic without the window or the optional VSIX installation. To avoid re-downloading models and packages, copy previously verified wheels, models and the docopt source under `AppData\Local\LocalMarkdownReader.Setup\downloads` in that profile. Setup verifies these inputs again. Expect a successful silent test on first run and a successful existing-engine check on the second. Never distribute the test executable.

For the Marketplace path, compile `setup\windows\build.ps1 -Helper -TestBuild` and pass `--install-engine` followed by the marked profile folder to `dist\engine-helper-test.exe`. Expect increasing numeric progress ending in 100 and exit code 0. A second run returns 5 to preserve the existing engine. The production helper rejects profile arguments. Never ship a test helper. Run `tests/setup.cjs` through the normal build to check consent, retryable errors, workspace overlap, invalid progress and post-install verification without network access.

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
