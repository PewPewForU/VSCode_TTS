# Local Markdown Reader for VS Code

Listen to Markdown in a local Windows VS Code window using [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M). Read a whole file, start at the cursor, read the selected text, or explicitly read the clipboard. Follow the spoken sentence in the editor without moving the editing cursor.

**Status — 0.1.1 test build.** CPU and NVIDIA CUDA synthesis and a short playback test passed on Windows x64. The project still needs independent network isolation testing and a continuous 30-minute playback check. Use [the sample document](tests/fixtures/technical.md) before trying sensitive content. See [test results](docs/BENCHMARKS.md) and [security limits](docs/SECURITY.md).

## Get started on Windows

You need Windows x64, desktop VS Code 1.150 or newer, a working audio output, [PowerShell 7](https://github.com/PowerShell/PowerShell/releases), [Git](https://git-scm.com/downloads/win), and [uv](https://docs.astral.sh/uv/getting-started/installation/). The tested setup uses uv 0.13.14 and uv-managed Python 3.12.16. Allow several GB of downloads and disk space. An NVIDIA GPU is optional. The pinned PyTorch wheel supports CPU and CUDA.

For an installed Marketplace extension, follow the [engine-only instructions](MARKETPLACE.md). The steps below cover building from source. **No global Node.js or npm installation is needed.** The build script provisions a separate Node.js and npm toolchain. Playback uses the installed extension and local Python engine.

### 1. Get the source and check your interpreter

```powershell
git clone https://github.com/PewPewForU/VSCode_TTS.git
Set-Location VSCode_TTS
uv python find 3.12.16 --managed-python --offline --no-config
```

If that interpreter is missing, run `uv python install 3.12.16` first. If the engine is already set up, see [rebuilding](docs/BUILD.md) before running any provisioning commands.

### 2. Provision once and build

Review [setup](docs/SETUP_WINDOWS.md), [the model hashes](setup/assets.json), [Python inventory](setup/inventory.json) and [npm lockfile](package-lock.json). The following two commands download dependencies and model files. Run them separately and stop on errors.

```powershell
pwsh -NoProfile -File .\setup\provision.ps1
pwsh -NoProfile -File .\setup\build.ps1 -ProvisionTools
```

The scripts use `%LOCALAPPDATA%\LocalMarkdownReader`. The extension never installs packages or downloads missing voices. A normal rebuild uses `pwsh -NoProfile -File .\setup\build.ps1`.

### 3. Verify and install locally

```powershell
$python = Join-Path $env:LOCALAPPDATA 'LocalMarkdownReader\venv\Scripts\python.exe'
& $python -I -B tests\test_worker.py -v
& $python -I setup\inspect.py
```

After both checks pass, use **Extensions: Install from VSIX** and select `dist\local-markdown-reader-0.1.1.vsix`. Alternatively, run `code --install-extension .\dist\local-markdown-reader-0.1.1.vsix`. If the `code` command is missing, use the VS Code menu.

### 4. Listen

1. Open [technical.md](tests/fixtures/technical.md) in a trusted local VS Code window. Remote windows, browser sessions and untrusted workspaces are unsupported.
2. Run **Local Reader: Check Local Engine** from the command palette. The initial model load can take several seconds.
3. Click the speaker icon or run **Local Reader: Read Document**. Use the status bar to pause, stop, navigate and change voice or speed.

## Reading controls

| Goal | Command or setting |
| --- | --- |
| Start partway through a document | **Read From Cursor** starts at the intersecting sentence. **Read Selection** uses the primary selection. |
| Read copied Markdown | **Read Clipboard** reads once, only when invoked. |
| Change narration | **Select Voice** offers Heart and Michael (US), Emma and George (UK). **Set Reading Speed** supports 0.75× to 1.75×. |
| Choose hardware | **Select Device** offers Auto, CPU and CUDA. Restart reading after a device change. |
| Free memory | **Release Resources** exits the worker. The default idle timeout is 120 seconds. |

Search Settings for `localMarkdownReader` to adjust highlighting, scrolling, heading announcements and inline code. The reader skips tables, frontmatter, code blocks and image descriptions by default. Long sentences may be split. Editing or closing the document stops playback.

## Work on the project

- [Contributor guide](CONTRIBUTING.md) and [agent instructions](AGENTS.md)
- [Windows setup, troubleshooting and removal](docs/SETUP_WINDOWS.md)
- [Build verification and isolated VS Code tests](docs/BUILD.md)
- [Security review](docs/SECURITY.md) and [benchmarks](docs/BENCHMARKS.md)

The repository uses the existing [Apache 2.0 license](LICENSE). Downloaded models and dependencies have their own [third-party notices](THIRD_PARTY_NOTICES.md).
