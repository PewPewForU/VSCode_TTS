# Working on Local Markdown Reader

Read [README.md](README.md), [CONTRIBUTING.md](CONTRIBUTING.md) and [the security notes](docs/SECURITY.md) first. Work from the repository root. All instructions needed for the public source are in this checkout.

## Scope and privacy

- Use the synthetic fixture in `tests/fixtures/technical.md`. Treat documents, workspace settings and IPC as untrusted data. Never read real clipboard contents to test the command.
- Keep narration local and user initiated. Retain the desktop, Windows x64, local file and Workspace Trust gates. Do not add remote synthesis, telemetry, shell execution or runtime downloads.
- Preserve the fixed engine location, file verification, isolated Python process, allowlisted environment and bounded queues. Never log text, tokens, phonemes, PCM, full paths or exception payloads at runtime.
- Ask for authorization before downloading third-party software or models, installing a VSIX, changing a user's profile, or publishing. When setup already exists, use the local rebuild. Do not disable security controls.
- Never commit local specs, private reports, audio, credentials, user profiles, model files, environments, generated VSIX archives or test logs. Review the staged diff and new filenames before committing.

## Edit and test

- Start with `git status --short`. Preserve unrelated changes. Modify source in `src/`, `worker/` or `setup/`. Build output and installed copies are generated.
- If the runtime is present, run `& "$env:LOCALAPPDATA\LocalMarkdownReader\venv\Scripts\python.exe" -I -B tests\test_worker.py -v` from PowerShell.
- If the toolchain is present, run `pwsh -NoProfile -File .\setup\build.ps1`. This compiles the extension, runs parser tests and inspects the VSIX. The staging directory is outside the checkout.
- After worker changes, compare installed copies with the source. Follow [the update steps](CONTRIBUTING.md) for a reviewed development environment. Never weaken the hash check to make a build pass.
- For changes to the protocol or controls, run the muted integration and isolated host tests in [Windows setup](docs/SETUP_WINDOWS.md) and [the build guide](docs/BUILD.md).
- Report which tests ran, skipped checks and any limitations. Distinguish accelerated synthesis from real-time playback.
