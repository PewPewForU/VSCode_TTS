# Security status

This test build has not passed full release validation. Use only synthetic fixtures for testing.

The trusted base includes Windows, the Python interpreter, the setup tools, the installed native and Python packages, model assets and worker source. The VS Code host and extension are also trusted components. A process with write access to the installation can tamper with it. File hashes do not protect against replacement of both the files and their manifest.

## Checks performed

- Retrieved pinned model metadata and verified the five LFS SHA-256 hashes. Checked the config against the Git blob ID before recording its own SHA-256. The worker verifies the model and selected voice before loading. Torch uses weights-only loading.
- Resolved 97 installed packages and compared each chosen wheel hash with uv's resolution. Queried PyPI release metadata for 96 projects, including the matching base version for PyTorch. No active advisories were returned during the review. The English model came from the spaCy release. This check has limited coverage, particularly for native components and GPU libraries.
- Inspected the Kokoro model and pipeline download paths, Misaki English setup, the phonemizer loader, the docopt build entry point and audio library contents. No comprehensive source or binary audit was performed.
- The installed worker uses local filenames and tensors, requires an installed English model and disables download helpers. A Python audit hook rejects common socket and process creation events. In the synthetic run the guard denied urllib3's IPv6 loopback bind probe during import. No outbound connection was reported by that hook. Native libraries may bypass it.
- Only the protocol is emitted on stdout. Tests exercise malformed messages and cancellation. The integration launcher uses a fixed worker path, isolated Python and an allowlisted environment. The worker itself does not accept executable or model paths over IPC.

- The extension checks desktop, Windows x64, local workspace schemes, trust and execution location. Before launching it verifies hashes of the installed worker scripts, manifest, venv launcher, interpreter executable and Python DLL. It validates the environment configuration against the private profile-relative Python layout or the original pinned uv layout. It uses isolated Python, a restricted environment and a fixed working directory. This does not attest the full interpreter, imported libraries or the local user account.
- The [December Node.js security release](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) prompted a separate portable Node 22.24.0 build environment. The official archive SHA-256 and OpenJS Foundation Authenticode signature were verified. No system Node update was performed.
- npm initially flagged minimatch in VSCE. The final lock overrides it with 11.0.10 for packaging. Before installation, registry signatures and SHA-512 metadata were checked for all 143 entries. Installation used disabled lifecycle scripts. npm verified all 124 installed signatures and nine attestations. The final npm audit reported zero known vulnerabilities. One Secretlint preset is deprecated by the maintainer. VSCE and its transitive tools are excluded from the VSIX.
- The package contains only the manifest, notices, four first-party compiled modules, a hash manifest, and local Lezer parser modules with licenses. Two builds were compared by SHA-256. The final archive was inspected for unexpected files, private paths and common credential markers. These checks cannot guarantee harmless software.

## Open checks

Run an independent disconnected playback test and inspect network activity. Verify the fake text marker stays out of persisted logs and process arguments. Exercise absent devices, abnormal worker exits and CUDA failures. Test trust, remote workspaces and hostile settings in isolation. No OS security policies have been changed.
