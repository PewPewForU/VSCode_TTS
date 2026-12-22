# Local Reader dependency notices

The repository contains manifests and source authored for this project. Model weights, voice tensors and runtime wheels live separately. Preserve upstream notices with the installed components. Review redistribution requirements separately before sharing any package.

| Component | Upstream terms and source |
| --- | --- |
| Lezer Markdown 1.8.3, common 1.5.7, highlight 1.2.5 | MIT. Each runtime module has its own license in out/vendor. CommonJS imports have been adjusted for local paths. |
| Build tools | TypeScript 5.9.3 Apache-2.0, VSCE 4.1.1 and DefinitelyTyped Node and VS Code types MIT. Build tooling stays outside the VSIX. |
| Kokoro and Misaki | [Kokoro](https://github.com/hexgrad/kokoro) and [Misaki](https://github.com/hexgrad/misaki), Apache-2.0 |
| Kokoro-82M and four voice files | [Model repository](https://huggingface.co/hexgrad/Kokoro-82M), Apache-2.0 as listed for the snapshot |
| PyTorch | [Project license](https://github.com/pytorch/pytorch/blob/v2.14.1/LICENSE) and the bundled library terms, including NVIDIA components |
| Transformers and Hugging Face Hub | Apache-2.0 |
| spaCy and en_core_web_sm | [English pipeline release](https://github.com/explosion/spacy-models/releases/tag/en_core_web_sm-3.8.0), MIT |
| eSpeak NG and phonemizer-fork | [eSpeak NG](https://github.com/espeak-ng/espeak-ng) GPLv3 and [phonemizer-fork](https://pypi.org/project/phonemizer-fork/) GPLv3+ |
| espeakng-loader 0.2.4 | [Wrapper source](https://github.com/thewh1teagle/espeakng-loader/blob/main/LICENSE) MIT, copyright 2025 thewh1teagle. Its bundled eSpeak NG library has separate terms. The [Windows wheel](https://pypi.org/project/espeakng-loader/0.2.4/) lacks a PyPI provenance attestation. |
| num2words and docopt | LGPL and MIT respectively |
| sounddevice and PortAudio | [sounddevice](https://python-sounddevice.readthedocs.io/) MIT, [PortAudio](https://www.portaudio.com/license.html) permissive license. The Windows wheel includes other binaries. The prototype uses the default output path only. |

See [the Windows wheel inventory](setup/inventory.json) for the exact filenames, hashes and summary license metadata. Entries with a null URL are resolved by the explicit [provisioning code](setup/fetch.py) or built from its pinned source. The installed distributions contain additional license texts.
