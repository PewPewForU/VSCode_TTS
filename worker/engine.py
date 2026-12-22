"""Local, English-only Kokoro adapter. Models live beside the verified venv."""
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import sys

# The extension ships the worker so fixes also reach older installations. The
# private interpreter (including the one staged by setup) determines the assets.
ROOT = Path(sys.prefix).resolve().parent
RATE = 24000
VOICES = ('af_heart', 'am_michael', 'bf_emma', 'bm_george')
blocked = []

def isolate():
    os.environ.update(HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1',
                      HF_HUB_DISABLE_TELEMETRY='1', DO_NOT_TRACK='1',
                      HF_HUB_DISABLE_IMPLICIT_TOKEN='1', HF_HOME=str(ROOT / 'offline'),
                      TORCH_FORCE_WEIGHTS_ONLY_LOAD='1', TOKENIZERS_PARALLELISM='false')
    def prevent(event, args):
        if event in ('socket.connect', 'socket.bind', 'socket.getaddrinfo',
                     'socket.sendto', 'socket.gethostbyname', 'socket.gethostbyaddr',
                     'subprocess.Popen', 'os.system', 'os.startfile', 'os.spawn'):
            if event not in blocked:
                blocked.append(event)
            raise PermissionError('Operation disabled during playback')
    sys.addaudithook(prevent)

def verified(name):
    meta = json.loads((ROOT / 'assets.json').read_text())['assets'][name]
    path = ROOT / 'models' / name
    if path.resolve() != path or path.stat().st_size != meta['bytes']:
        raise ValueError('asset')
    with path.open('rb') as source:
        if hashlib.file_digest(source, 'sha256').hexdigest() != meta['sha256']:
            raise ValueError('asset')
    return str(path)

@contextmanager
def inference_device(device):
    # Transformers 5.27.1 checks CUDA graph capture in ALBERT's is_tracing()
    # even on CPU. On Windows with no usable CUDA device that native call can
    # crash the process before Python can catch it. Only one thread in this
    # worker runs inference. Keep all other tracing checks and the GPU path.
    if device != 'cpu':
        yield
        return
    from transformers.utils import import_utils
    probe = import_utils.is_cuda_stream_capturing
    import_utils.is_cuda_stream_capturing = lambda: False
    try:
        yield
    finally:
        import_utils.is_cuda_stream_capturing = probe


class Engine:
    def __init__(self, device):
        config, weights = verified('config.json'), verified('kokoro-v1_0.pth')
        import torch
        torch.set_num_threads(4)
        import spacy
        if not spacy.util.is_package('en_core_web_sm'):
            raise FileNotFoundError('English pipeline')
        def denied(*args, **kwargs):
            raise FileNotFoundError('Missing local asset')
        spacy.cli.download = denied
        from kokoro import KModel, KPipeline, model, pipeline
        model.hf_hub_download = pipeline.hf_hub_download = denied
        self.torch = torch
        self.pipeline = KPipeline
        self.device = 'cpu'
        if device != 'cpu':
            if torch.cuda.is_available() and 'sm_%d%d' % torch.cuda.get_device_capability() in torch.cuda.get_arch_list():
                self.device = 'cuda'
            elif device == 'cuda':
                raise RuntimeError('cuda')
        self.repo = 'hexgrad/Kokoro-82M'
        self.model = KModel(repo_id=self.repo, config=config, model=weights).eval().to(self.device)
        self.pipe = self.voice = None

    def select(self, voice):
        if voice not in VOICES:
            raise ValueError('voice')
        if self.voice == voice:
            return
        filename = verified('voices/' + voice + '.pt')
        if not self.pipe or self.voice[0] != voice[0]:
            pipe = self.pipeline(voice[0], repo_id=self.repo, model=self.model)
            if pipe.g2p.fallback is None:
                raise RuntimeError('phonemizer')
            self.pipe = pipe
        self.pack = self.torch.load(filename, map_location='cpu', weights_only=True)
        self.voice = voice

    def speech(self, text, speed):
        # Direct phoneme inference avoids the upstream pipeline's truncation path.
        ps, _ = self.pipe.g2p(text, preprocess=False)
        if len(ps) > min(300, self.model.context_length - 2, len(self.pack)):
            middle = len(text) // 2
            if not middle:
                raise ValueError('phonemes')
            cut = text.rfind(' ', middle // 2, middle + 1)
            cut = cut if cut > 0 else middle
            for part in (text[:cut], text[cut:]):
                if part.strip():
                    yield from self.speech(part.strip(), speed)
            return
        if not any(c in self.model.vocab for c in ps):
            raise ValueError('unpronounceable')
        with inference_device(self.device), self.torch.inference_mode():
            audio = self.model(ps, self.pack[len(ps)-1], speed).numpy()
        yield audio
