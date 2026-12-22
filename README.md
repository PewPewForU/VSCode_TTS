# Local Markdown Reader for VS Code

Listen to Markdown in a local Windows VS Code window using [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M). Read a whole file, start at the cursor, read the selected text, or explicitly read the clipboard. Follow the spoken sentence in the editor without moving the editing cursor.

**Windows x64 preview 0.1.5** includes setup inside VS Code. Use [the sample document](tests/fixtures/technical.md) before trying sensitive content. See [test results](docs/BENCHMARKS.md) and [security limits](docs/SECURITY.md).

Click the **speaker** at the top right to read the document. Playback controls appear in the **status bar** at the bottom left. Click **Pause** to take a break, then **Play** to resume.

![VS Code showing the Read Document speaker and the status bar controls from left to right: device, previous sentence, pause or resume, next sentence, stop, voice and speed.](docs/images/reader-controls.jpg)

## Get started on Windows

1. Install [Local Markdown Reader for Kokoro](https://marketplace.visualstudio.com/items?itemName=PewPew4U.local-markdown-reader) in desktop VS Code 1.150 or newer. Use a trusted, local window.
2. Click **Install Everything** when prompted. If you chose **Later** or missed the notification, press **Ctrl+Shift+P** and choose **Local Reader: Set Up Local Engine**.
3. Wait for the silent speech test to pass. Open Markdown and click the speaker icon.

Allow about **2.4 GB of downloads** and **12 GB free during setup**. The setup helper downloads a private Python runtime, uv, Kokoro, four voices and the speech libraries. No separate installer, npm, PowerShell 7 or administrator access is required. A GPU is optional. Playback runs offline. Existing working engines can stay in place.

Prefer a standalone installer? The [GitHub release](https://github.com/PewPewForU/VSCode_TTS/releases/tag/v0.1.5) also provides an unsigned Windows setup app and the VSIX. Check the [SHA-256 values](setup/windows/SHA256SUMS) before opening them. See [Windows setup](docs/SETUP_WINDOWS.md) for troubleshooting and removal.

**If setup stopped at the silent CPU test in 0.1.3**, update the extension, reload VS Code and run **Local Reader: Set Up Local Engine** again. Keep your previous downloads and private runtime. On PCs without NVIDIA CUDA, Auto uses the CPU.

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
