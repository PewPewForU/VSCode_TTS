# Windows setup

## First installation

Use [the Windows quick start](../README.md#get-started-on-windows). The installer is a small Windows x64 app for the current user. It downloads about 2.4 GB. Keep at least 12 GB free for staging. It requires a standard local Windows profile, .NET Framework 4.8 and desktop VS Code 1.150 or later. No administrator access or separate Python setup is needed.

This preview has no code-signing certificate. In the folder containing the installer, Windows PowerShell can check its checksum with `Get-FileHash .\LocalMarkdownReader-Setup-0.1.2.exe`. Compare the full SHA-256 with [the published checksums](../setup/windows/SHA256SUMS). A matching hash checks the file against this source revision. It cannot prove publisher identity. If your organization blocks unsigned apps, use its software review process or build from reviewed source. Keep Windows security protections enabled.

Setup downloads [uv 0.13.14](https://github.com/astral-sh/uv/releases/tag/0.13.14) and the [Astral Windows build of Python 3.12.16](https://github.com/astral-sh/python-build-standalone/releases/tag/20261201) directly. The source-only release on python.org does not prevent using this standalone build. Setup checks [pinned hashes](../setup/windows/pins.json) and uses a local archive mirror. It leaves system Python, PATH, Python registration and shared uv installations alone.

The [wheel inventory](../setup/inventory.json), [Python lockfile](../setup/requirements.lock) and [model manifest](../setup/assets.json) define the remaining downloads. Setup verifies completed files and reuses them after interruption. Only docopt 0.6.2 builds from source with a fixed build epoch. It must match the locked wheel hash. Package installation and consistency checks run offline. A silent synthetic CPU test must pass before the new engine becomes active.

The optional extension step checks the bundled VSIX hash and uses the standard desktop VS Code CLI to install that file in your default profile. For portable VS Code or other profiles, uncheck the box. Use **Extensions: Install from VSIX** with the [0.1.2 package](https://github.com/PewPewForU/VSCode_TTS/releases/download/v0.1.2/local-markdown-reader-0.1.2.vsix) in that profile or install version 0.1.2 or later from Marketplace. Keep the engine outside workspaces and synced folders.

## Build from source

With a reviewed checkout, PowerShell 7 and the Windows .NET Framework compiler, run `pwsh -NoProfile -File .\setup\provision.ps1` to build and open the engine-only installer. This does not require an existing VSIX. See [the build guide](BUILD.md) for provisioning Node and building the extension. Use the following tests from the repository root.

## Tests

Run `& $exe -I -B tests\test_setup.py -v` after defining `$exe` below to check the installer offline. Run the worker tests and inspect the package without starting playback.

```powershell
$root = Join-Path $env:LOCALAPPDATA 'LocalMarkdownReader'
$exe = Join-Path $root 'venv\Scripts\python.exe'
& $exe -I -B tests\test_worker.py -v
& $exe -I setup\inspect.py
```

For integration testing, copy only the reviewed test helpers. The muted worker test still requires a functioning default output device. The commands below use the same PowerShell session as above.

```powershell
Copy-Item tests\benchmark.py, tests\playback.py, tests\silent_worker.py, tests\endurance.py -Destination $root
& $exe -I tests\integration.py
Push-Location $root
try {
    & $exe -I -u benchmark.py cpu
    # Optional on a compatible NVIDIA GPU
    # & $exe -I -u benchmark.py cuda --all
    # & $exe -I -u endurance.py
    # Optional audible playback
    # & $exe -I -u playback.py
} finally { Pop-Location }
```

Use fixed synthetic text. The integration harness launches the worker with a restricted environment. Standalone benchmarks inherit the launching shell environment. Keep the muted test helper in place for the [development host test](BUILD.md#development-host-test).

## Install and try the extension

After reviewing the checks, use **Extensions: Install from VSIX** with the file in `dist` or run `code --install-extension .\dist\local-markdown-reader-0.1.2.vsix`. Open [the synthetic fixture](../tests/fixtures/technical.md) in a trusted local window, run **Local Reader: Check Local Engine** and then **Local Reader: Read Document**.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Engine directory already exists | Run **Check Local Engine** first. If it works, skip setup. For a failed older install, close VS Code and move the incomplete `%LOCALAPPDATA%\LocalMarkdownReader` folder to a backup location before retrying. Preserve any developer tools there. |
| Download interrupted | Check connectivity and disk space. Retry to reuse completed files. A partial download restarts from the beginning. |
| Private Python failed verification | Stop and investigate the mismatch. To rebuild from a trusted release, close VS Code and move only the dedicated LocalMarkdownReaderRuntime folder aside. |
| Engine ready, extension missing | Install or update PewPew4U.local-markdown-reader in VS Code. The new runtime requires version 0.1.2 or later. |
| Hash check or signature verification fails | Stop. Check the source revision and the approved artifacts. Do not suppress the check or use a mirror to work around it. |
| Engine missing or changed | Compare the installed worker and environment to the checkout. Rebuild and reinstall the matching VSIX after any intentional change. |
| CUDA unavailable | Use **Local Reader: Select Device** and choose CPU. Restart narration. |
| No sound | Check the default Windows output device and run the optional audible test. |
| No reader controls | Check the file language, Workspace Trust and window type. Commands are available through the command palette. The player appears during reading. |

## Removal

Use **Local Reader: Release Resources**, uninstall through VS Code and close the editor. After setup and workers stop, inspect the following folders under `%LOCALAPPDATA%` before removing them.

- **LocalMarkdownReader.Setup** contains downloads and temporary setup files. Remove this folder after a successful installation to free space.
- **LocalMarkdownReader** contains the engine, packages and models. Developers may also have build tools and test profiles here.
- **LocalMarkdownReaderRuntime** contains the private Python runtime for 0.1.2.

Keep the source checkout and any shared uv installations separate. Remove reader settings in VS Code if desired.
