# Local Markdown Reader for VS Code

Listen to Markdown in a local Windows VS Code window using [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M). Read a whole file, start at the cursor, read the selected text, or explicitly read the clipboard. Follow the spoken sentence in the editor without moving the editing cursor.

**Status â€” 0.1.2 preview.** CPU and NVIDIA CUDA synthesis and a short playback test passed on Windows x64. The project still needs independent network isolation testing and a continuous 30-minute playback check. Use [the sample document](tests/fixtures/technical.md) before trying sensitive content. See [test results](docs/BENCHMARKS.md) and [security limits](docs/SECURITY.md).

## Get started on Windows

1. Install [desktop VS Code 1.150 or newer](https://code.visualstudio.com/) on Windows x64. Allow 12 GB of free space during setup and about 2.4 GB of downloads. You need an audio output. A GPU is optional.
2. Get **[LocalMarkdownReader-Setup-0.1.2.exe](https://github.com/PewPewForU/VSCode_TTS/releases/download/v0.1.2/LocalMarkdownReader-Setup-0.1.2.exe)** from [the GitHub release](https://github.com/PewPewForU/VSCode_TTS/releases/tag/v0.1.2). This preview is unsigned. Check its [SHA-256](setup/windows/SHA256SUMS) before opening it. Follow [the setup guide](docs/SETUP_WINDOWS.md) if your device blocks unsigned apps.
3. Open the installer and click **Install**. Leave the extension option checked to install the included 0.1.2 VSIX for [Local Markdown Reader](https://marketplace.visualstudio.com/items?itemName=PewPew4U.local-markdown-reader) along with the engine. If you already have 0.1.2 or later, uncheck it. Wait for the silent speech test to pass, then restart VS Code.

Setup prepares a private copy of Python, Kokoro and four voices. No separate installation of Python, uv, PowerShell 7, Git, Node.js or npm is needed. Reading runs offline. If you already have a working 0.1.1 engine, update the extension and skip the installer.

### First listen

1. Open [technical.md](tests/fixtures/technical.md) in a trusted local VS Code window. Remote windows, browser sessions and untrusted workspaces are unsupported.
2. Run **Local Reader: Check Local Engine** from the command palette. The initial model load can take several seconds.
3. Click the speaker icon or run **Local Reader: Read Document**. Use the status bar to pause, stop, navigate and change voice or speed.

## Reading controls

| Goal | Command or setting |
| --- | --- |
| Start partway through a document | **Read From Cursor** starts at the intersecting sentence. **Read Selection** uses the primary selection. |
| Read copied Markdown | **Read Clipboard** reads once, only when invoked. |
| Change narration | **Select Voice** offers Heart and Michael (US), Emma and George (UK). **Set Reading Speed** supports 0.75Ã— to 1.75Ã—. |
| Choose hardware | **Select Device** offers Auto, CPU and CUDA. Restart reading after a device change. |
| Free memory | **Release Resources** exits the worker. The default idle timeout is 120 seconds. |

Search Settings for `localMarkdownReader` to adjust highlighting, scrolling, heading announcements and inline code. The reader skips tables, frontmatter, code blocks and image descriptions by default. Long sentences may be split. Editing or closing the document stops playback.

## Work on the project

- [Contributor guide](CONTRIBUTING.md) and [agent instructions](AGENTS.md)
- [Windows setup, troubleshooting and removal](docs/SETUP_WINDOWS.md)
- [Build verification and isolated VS Code tests](docs/BUILD.md)
- [Security review](docs/SECURITY.md) and [benchmarks](docs/BENCHMARKS.md)

The repository uses the existing [Apache 2.0 license](LICENSE). Downloaded models and dependencies have their own [third-party notices](THIRD_PARTY_NOTICES.md).
