# Local Markdown Reader for Kokoro

Read a Markdown document, start at the cursor, or listen to a selection while VS Code highlights the spoken sentence. Choose from four US and British English voices. Adjust the reading speed from 0.75× to 1.75×.

Click the **speaker** at the top right to read the document. Playback controls appear in the **status bar** at the bottom left. Click **Pause** to take a break, then **Play** to resume.

![VS Code showing the Read Document speaker and the status bar controls from left to right: device, previous sentence, pause or resume, next sentence, stop, voice and speed.](https://raw.githubusercontent.com/PewPewForU/VSCode_TTS/v0.1.5/docs/images/reader-controls.jpg)

## Get started on Windows x64

1. Install this extension in **desktop VS Code 1.150 or later**. Use a trusted, local window.
2. Choose **Install Everything** in the Local Markdown Reader notification. If you missed it or chose **Later**, press **Ctrl+Shift+P** and run **Local Reader: Set Up Local Engine**.
3. Wait for the progress bar and silent voice test to finish. Open a Markdown file and click the speaker icon or run **Local Reader: Read Document**. Select text and right-click **Local Reader: Read Selection** to hear just that fragment.

**One-time download of about 2.4 GB. Allow 12 GB free during setup.** The extension includes a small Windows setup helper. It downloads a private Python runtime, uv, Kokoro, four voices and the required libraries only after you approve. No separate installer, terminal, npm, administrator access or GPU is required.

Existing compatible engines are kept. You can run **Local Reader: Check Local Engine** to test a voice. If a download is interrupted, rerun setup to reuse verified files. For blocked downloads, partial installations or removal, see the [Windows guide](https://github.com/PewPewForU/VSCode_TTS/blob/main/docs/SETUP_WINDOWS.md).

**Upgrading after a failed CPU speech test?** Update to 0.1.4 or later, reload VS Code, then run **Local Reader: Set Up Local Engine** and click **Install Everything** again. Keep the verified downloads. Auto uses CPU on Radeon and other systems without compatible NVIDIA CUDA.

## Controls and privacy

- **Read From Cursor** starts at the intersecting sentence. **Read Selection** uses the primary selection. Very long sentences may be split.
- **Read Clipboard** reads once, only on request. No clipboard watcher is installed.
- **Select Voice** offers Heart, Michael, Emma and George. **Select Device** switches between automatic selection, CPU and CUDA. **Release Resources** unloads the worker.
- **Settings** under `localMarkdownReader` control scrolling, highlighting, heading announcements and inline code. Tables, images and fenced code are skipped by default.

Markdown processing, synthesis and playback run on your computer. The extension has no telemetry or online speech fallback. Audio stays in memory. Setup requires network access. The local Python runtime and native packages are trusted components. Independent network isolation testing and extended audible playback checks remain outstanding. Remote workspaces and browser sessions are unsupported.

[Source](https://github.com/PewPewForU/VSCode_TTS) · [Security notes](https://github.com/PewPewForU/VSCode_TTS/blob/main/docs/SECURITY.md) · [Report a problem using synthetic text](https://github.com/PewPewForU/VSCode_TTS/issues)

An independent extension using [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M).
