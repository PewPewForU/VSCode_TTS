# Local Markdown Reader for Kokoro

Read a Markdown document, start at the cursor, or listen to a selection while VS Code highlights the spoken sentence. Choose from four US and British English voices. Use the status bar to pause, resume, move between sentences, or adjust the reading speed from 0.75× to 1.75×.

**Preview for Windows x64. A separate local Kokoro engine is required.** If you already have the compatible engine, run **Local Reader: Check Local Engine** and skip setup when the voice loads. The extension does not install dependencies or download voices.

## First listen

1. In desktop VS Code 1.150 or newer, open a Markdown file in a trusted local window.
2. Press **Ctrl+Shift+P** and run **Local Reader: Check Local Engine**. The first load can take several seconds.
3. Use the speaker icon or **Local Reader: Read Document**. To hear just a fragment, select text and right-click **Local Reader: Read Selection**.
4. Use the player at the bottom of the window to pause or resume. Editing or closing the document stops narration.

## One-time setup for new users

You need [uv](https://docs.astral.sh/uv/getting-started/installation/), [PowerShell 7](https://github.com/PowerShell/PowerShell/releases), a working audio output and several GB of downloads and disk space. Use the default Windows profile and uv installation locations. GPU acceleration is optional. You can select CPU in the command palette.

Download the [pinned engine source](https://github.com/PewPewForU/VSCode_TTS/archive/349edf2e8e0e8a3acdf0cce7aa2aa0f4f5f671ceb2b1096df441a3ca0efcf0c9.zip), extract it, and review [the provisioning script](https://github.com/PewPewForU/VSCode_TTS/blob/349edf2e8e0e8a3acdf0cce7aa2aa0f4f5f671ceb2b1096df441a3ca0efcf0c9/setup/provision.ps1) and package manifests. In PowerShell, from the extracted folder containing `setup`, run each command separately and stop on any error.

```powershell
uv python install 3.12.16
pwsh -NoProfile -File .\setup\provision.ps1
```

The script verifies the pinned downloads and prepares the runtime in `%LOCALAPPDATA%\LocalMarkdownReader`. This Marketplace build already includes the extension code. Skip the repository's developer build and VSIX install steps. No Node.js or npm installation is required for playback.

## Controls and privacy

- **Read From Cursor** starts at the intersecting sentence. **Read Selection** uses the primary selection. Very long sentences may be split.
- **Read Clipboard** reads once, only on request. No clipboard watcher is installed.
- **Select Voice** offers Heart, Michael, Emma and George. **Select Device** switches between automatic selection, CPU and CUDA. **Release Resources** unloads the worker.
- **Settings** under `localMarkdownReader` control scrolling, highlighting, heading announcements and inline code. Tables, images and fenced code are skipped by default.

Markdown processing, synthesis and playback run on your computer. The extension has no telemetry or online speech fallback. Audio stays in memory. Setup requires network access. The local Python runtime and native packages are trusted components. Independent network isolation testing and extended audible playback checks remain outstanding. Remote workspaces and browser sessions are unsupported.

[Source](https://github.com/PewPewForU/VSCode_TTS) · [Security notes](https://github.com/PewPewForU/VSCode_TTS/blob/main/docs/SECURITY.md) · [Report a problem using synthetic text](https://github.com/PewPewForU/VSCode_TTS/issues)

An independent extension using [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M).
