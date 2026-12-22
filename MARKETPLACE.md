# Local Markdown Reader for Kokoro

Read a Markdown document, start at the cursor, or listen to a selection while VS Code highlights the spoken sentence. Choose from four US and British English voices. Use the status bar to pause, resume, move between sentences, or adjust the reading speed from 0.75× to 1.75×.

**Preview for Windows x64. A separate local Kokoro engine is required.** If you already have the compatible engine, run **Local Reader: Check Local Engine** and skip setup when the voice loads. The extension does not install dependencies or download voices.

## First listen

1. In desktop VS Code 1.150 or newer, open a Markdown file in a trusted local window.
2. Press **Ctrl+Shift+P** and run **Local Reader: Check Local Engine**. The first load can take several seconds.
3. Use the speaker icon or **Local Reader: Read Document**. To hear just a fragment, select text and right-click **Local Reader: Read Selection**.
4. Use the player at the bottom of the window to pause or resume. Editing or closing the document stops narration.

## One-time setup for new users

1. Get **[LocalMarkdownReader-Setup-0.1.2.exe from GitHub Releases](https://github.com/PewPewForU/VSCode_TTS/releases/tag/v0.1.2)**. The Windows x64 installer is unsigned. Verify its [SHA-256](https://github.com/PewPewForU/VSCode_TTS/blob/v0.1.2/setup/windows/SHA256SUMS) before opening it. Allow about 2.4 GB of downloads and 12 GB of free space during installation.
2. Open the installer and click **Install**. If you already installed this version from Marketplace, you can uncheck the extension option. Wait for the silent speech test to pass.
3. Restart VS Code, open Markdown and run **Local Reader: Check Local Engine**.

The installer handles Python, uv, Kokoro, four voices and the speech libraries. You don't need PowerShell 7, Git, Node.js or npm. A GPU is optional. A working 0.1.1 engine can stay in place. For blocked downloads, partial installations or removal, see the [Windows guide](https://github.com/PewPewForU/VSCode_TTS/blob/main/docs/SETUP_WINDOWS.md).

## Controls and privacy

- **Read From Cursor** starts at the intersecting sentence. **Read Selection** uses the primary selection. Very long sentences may be split.
- **Read Clipboard** reads once, only on request. No clipboard watcher is installed.
- **Select Voice** offers Heart, Michael, Emma and George. **Select Device** switches between automatic selection, CPU and CUDA. **Release Resources** unloads the worker.
- **Settings** under `localMarkdownReader` control scrolling, highlighting, heading announcements and inline code. Tables, images and fenced code are skipped by default.

Markdown processing, synthesis and playback run on your computer. The extension has no telemetry or online speech fallback. Audio stays in memory. Setup requires network access. The local Python runtime and native packages are trusted components. Independent network isolation testing and extended audible playback checks remain outstanding. Remote workspaces and browser sessions are unsupported.

[Source](https://github.com/PewPewForU/VSCode_TTS) · [Security notes](https://github.com/PewPewForU/VSCode_TTS/blob/main/docs/SECURITY.md) · [Report a problem using synthetic text](https://github.com/PewPewForU/VSCode_TTS/issues)

An independent extension using [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M).
