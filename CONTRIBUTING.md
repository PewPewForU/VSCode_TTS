# Contributing

Use the [Windows quick start](README.md#get-started-on-windows) to create a local environment. Routine builds use the existing toolchain and need no global npm packages. Check for an existing installation before provisioning.

## Where to make a change

| Area | Source and tests |
| --- | --- |
| Commands, settings, status bar and highlighting | [Manifest](package.json), [extension](src/extension.ts), [host test](tests/host.cjs) |
| Markdown cleaning and source ranges | [Parser](src/markdown.ts), [parser tests](tests/markdown.cjs) |
| Trusted process launch and message validation | [Bridge](src/bridge.ts), [worker](worker/reader.py), [integration](tests/integration.py) |
| Local models, voices and playback | [Engine](worker/engine.py), [player](worker/player.py), [unit tests](tests/test_worker.py) |
| Setup notification, progress and consent | [Setup](src/setup.ts), [onboarding tests](tests/setup.cjs), [Windows helper](setup/windows/Setup.cs) |
| Downloads, hashes and packaging | [Setup scripts](setup/), [build guide](docs/BUILD.md) |

## Protocol

The extension sends bounded UTF-8 JSON lines over standard input. The worker writes only protocol events to standard output. Each message has `v: 1` and a positive integer session ID. Each initialization uses a new ID and the device, voice, speed, buffer size and idle timeout.

Wait for `ready` before sending up to three sequential segments starting at ID zero. Each `segmentFinished` returns a credit. Send `end` after the last segment. Use playback boundaries for highlighting. Cancellation invalidates pending work. Validate both directions and test stale messages whenever you change the protocol.

## Update a development environment

The extension ships its worker in the VSIX and uses the installed venv and assets. For a worker update, review the diff and update the affected hashes in `setup/windows/pins.json`. The installer and extension package must contain identical current worker files. Preserve historical pins explicitly for supported local installations and never accept an older worker as the executable copy in the VSIX. Run the build, [CPU regression and development host tests](docs/BUILD.md). Working installations do not need manual worker replacement.

For dependency or asset changes, review and update the lockfiles and hashes, then use a fresh environment. Do not overwrite the existing manifest to bypass a failed verification.

## Before a pull request

1. Run the relevant [worker tests](docs/SETUP_WINDOWS.md#tests) and [build tests](docs/BUILD.md). Use an isolated VS Code profile for UI tests.
2. Add small synthetic regression cases. Include test commands and results in the change description. Describe any untested hardware or privacy checks.
3. Review `git diff --cached --check` and `git diff --cached`. Exclude personal documents, absolute paths, logs, audio, signing material and generated binaries. Share only redacted error categories and synthetic reproduction steps.
