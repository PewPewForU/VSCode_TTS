"""Explicit setup only. Never imported by the reader."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib, json, os, urllib.request, time

BASE = Path(__file__).resolve().parent
ROOT = Path(os.environ['LOCALAPPDATA']) / 'LocalMarkdownReader'
TORCH = 'torch-2.14.1+cu130-cp312-cp312-win_amd64.whl'
SPACY = 'en_core_web_sm-3.8.0-py3-none-any.whl'

def fetch(url, target, digest, progress=None):
    if not digest or len(digest) != 64 or not url.startswith('https://'):
        raise ValueError(target.name)
    target.parent.mkdir(exist_ok=True, parents=True)
    def matches(path):
        with path.open('rb') as stream:
            return hashlib.file_digest(stream, 'sha256').hexdigest() == digest
    if target.is_symlink() or target.resolve() != target:
        raise ValueError('Unexpected destination')
    if target.is_file() and matches(target):
        if progress:
            progress(target.name, target.stat().st_size, True)
        return
    tmp = target.with_suffix(target.suffix + '.part')
    for attempt in range(3):
        try:
            if tmp.is_symlink() or tmp.resolve() != tmp:
                raise ValueError('Unexpected temporary path')
            with urllib.request.urlopen(url, timeout=120) as src, tmp.open('wb') as out:
                if not src.url.startswith('https://'):
                    raise ValueError('insecure redirect')
                while block := src.read(1024 * 1024):
                    out.write(block)
                    if progress and out.tell() % (16 * 1024 * 1024) == 0:
                        progress(target.name, out.tell(), False)
            break
        except OSError:
            if attempt == 2:
                raise
            time.sleep(3)
    if not matches(tmp):
        raise ValueError('Digest mismatch for ' + target.name)
    tmp.replace(target)
    if progress:
        progress(target.name, target.stat().st_size, True)
    else:
        print('Verified', target.name, flush=True)

def main(progress=None):
    data = json.loads((BASE / 'assets.json').read_text())
    url = f"https://huggingface.co/{data['repository']}/resolve/{data['revision']}/"
    jobs = [(url + name, ROOT / 'models' / name, spec['sha256']) for name, spec in data['assets'].items()]
    jobs.extend([
        ('https://download-r2.pytorch.org/whl/cu130/' + TORCH.replace('+','%2B'), ROOT/'wheels'/TORCH, '0a09031e93632d14ef49553acd6211ece3ae9cdc0969a369b8c24e3cc4d15be9'),
        ('https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/' + SPACY, ROOT/'wheels'/SPACY, '1932429db727d4bff3deed6b34cfc05df17794f4a52eeb26cf8928f7c1a0fb85')
    ])
    for wheel in json.loads((BASE / 'inventory.json').read_text()):
        if wheel['url']:
            if not wheel['url'].startswith('https://files.pythonhosted.org/'):
                raise ValueError('Unexpected wheel source')
            jobs.append((wheel['url'], ROOT / 'wheels' / wheel['filename'], wheel['sha256']))
    jobs.append(('https://files.pythonhosted.org/packages/a2/55/8f8cab2afd404cf578136ef2cc5dfb50baa1761b68c9da1fb1e4eed343c9/docopt-0.6.2.tar.gz', ROOT/'docopt-0.6.2.tar.gz', '49b3a825280bd66b3aa83585ef59c4a8c82f2c8a522dbe754a8bc8d08c85c491'))
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda args: fetch(*args, progress), reversed(jobs)))
    return [target for _,target,_ in jobs]

if __name__ == '__main__':
    main()
