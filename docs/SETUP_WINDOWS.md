# Windows setup

Start with the [quick start](../README.md#get-started-on-windows). Run the commands below from the repository root in PowerShell 7. The engine directory is `%LOCALAPPDATA%\LocalMarkdownReader`. Keep it outside workspaces and synced folders.

## First installation

1. Use desktop VS Code 1.150 or later on Windows x64. Check that `uv python find 3.12.16 --managed-python --offline --no-config` finds CPython 3.12.16. A system Python on PATH alone does not satisfy this check. Use `uv python install 3.12.16` if needed.
2. Review [the wheel inventory](../setup/inventory.json), [Python lockfile](../setup/requirements.lock) and [model manifest](../setup/assets.json). Allow several GB of free space. For the engine run `pwsh -NoProfile -File .\setup\provision.ps1`. It refuses to replace an existing directory.
3. Run `pwsh -NoProfile -File .\setup\build.ps1 -ProvisionTools` once to download and verify the portable build tools, compile and package the extension. See [build and verification](BUILD.md). Subsequent local builds omit `-ProvisionTools`.
4. Run the checks below and inspect the VSIX. Install only the artifact you built for this environment.

The explicit engine setup downloads pinned packages and model files over HTTPS. The only Python source build is docopt 0.6.2 from a pinned archive, using local setuptools with a fixed build epoch. The wheel must match its lockfile digest. Package installation and dependency verification run offline. The initial test machine was provisioned in stages. A second clean installation using the combined scripts remains to be tested.

## Tests

Run the unit tests and inspect the package without starting playback.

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

After reviewing the checks, use **Extensions: Install from VSIX** with the file in `dist` or run `code --install-extension .\dist\local-markdown-reader-0.1.0.vsix`. Open [the synthetic fixture](../tests/fixtures/technical.md) in a trusted local window, run **Local Reader: Check Local Engine** and then **Local Reader: Read Document**.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Engine directory already exists | Check for a working installation before doing anything else. For an interrupted setup, review and move the partial folder aside before retrying. |
| Hash check or signature verification fails | Stop. Check the source revision and the approved artifacts. Do not suppress the check or use a mirror to work around it. |
| Engine missing or changed | Compare the installed worker and environment to the checkout. Rebuild and reinstall the matching VSIX after any intentional change. |
| CUDA unavailable | Use **Local Reader: Select Device** and choose CPU. Restart narration. |
| No sound | Check the default Windows output device and run the optional audible test. |
| No reader controls | Check the file language, Workspace Trust and window type. Commands are available through the command palette. The player appears during reading. |

## Removal

Use **Local Reader: Release Resources**. Uninstall through VS Code or run `code --uninstall-extension owner-local.local-markdown-reader`. Remove user settings under `localMarkdownReader` if desired. After all tests and workers have stopped, verify the contents of `%LOCALAPPDATA%\LocalMarkdownReader` and delete only that dedicated folder. This removes the venv, wheels, models, worker, portable tools and test profiles. The shared uv-managed interpreter and source checkout are separate.
