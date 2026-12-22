"""Private setup process. All executable inputs come from the verified installer."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import threading

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import fetch

PINS = json.loads((HERE/'pins.json').read_text())
HOME = Path(os.environ['USERPROFILE'])
LOCAL = HOME/'AppData'/'Local'
ROOT = LOCAL/'LocalMarkdownReader'
PYTHON = LOCAL/'LocalMarkdownReaderRuntime'/'cpython-3.12.16-windows-x86_64-none'
CONFIG = f'home = {PYTHON}\ninclude-system-site-packages = false\nversion = 3.12.16\n'
CACHE = HERE.parent/'downloads'
UV = HERE/'uv.exe'


class SetupError(Exception):
    pass


def report(percent, message):
    print(f'{percent}|{message}', flush=True)


def check(path, expected, previous=None):
    if not path.is_file() or path.resolve() != path:
        raise SetupError('Missing or redirected file: '+path.name)
    with path.open('rb') as stream:
        actual = hashlib.file_digest(stream, 'sha256').hexdigest()
    if actual not in (expected,previous):
        raise SetupError('Verification failed for '+path.name+'. No files were replaced.')


def run(args, problem, timeout=600, extra=None, speech_test=False):
    try:
        result = subprocess.run(args, env=os.environ.copy() | (extra or {}), cwd=HERE,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            timeout=timeout, creationflags=subprocess.CREATE_NO_WINDOW)
    except (OSError, subprocess.TimeoutExpired):
        raise SetupError(problem) from None
    if speech_test and (result.returncode & 0xffffffff)==0xc0000005:
        raise SetupError('CPU speech test crashed (Windows access violation 0xC0000005). Verified downloads were kept.')
    if result.returncode:
        raise SetupError(problem+' (exit '+str(result.returncode)+')')


def offline(*args):
    return [UV,*args,'--no-config','--no-index','--offline','--find-links',HERE/'wheels']


def verify_config(root):
    config = root/'venv'/'pyvenv.cfg'
    if config.resolve()!=config or config.stat().st_size > 2048:
        raise SetupError('Unexpected Python configuration.')
    if config.read_text(encoding='utf-8') != CONFIG:
        raise SetupError('This Python environment does not match the Marketplace extension.')


def verify_engine(root):
    for name,digest in PINS['engine'].items():
        previous=PINS['previousEngine'] if root==ROOT and name=='engine.py' else None
        check(root/name,digest,previous)
    verify_config(root)
    for name,asset in json.loads((root/'assets.json').read_text())['assets'].items():
        check(root/'models'/name,asset['sha256'])


def smoke(root):
    # Use the verified current worker even for an older install. Assets come
    # from the interpreter's venv. Hide GPUs in this child only.
    run([root/'venv'/'Scripts'/'python.exe','-I','-B','-c',
         "import sys;sys.path.insert(0,sys.argv[1]);import engine;engine.isolate();"
         "import numpy as np,sounddevice;model=engine.Engine('cpu');model.select('af_heart');"
         "a=next(model.speech('Local voice test.',1.0));"
         "sys.exit(0 if len(a)>0 and np.isfinite(a).all() and abs(a).max()>.01 else 1)",HERE],
        'The silent CPU speech test failed. Verified downloads were kept.',240,
        {'CUDA_VISIBLE_DEVICES':'-1'},speech_test=True)


def install():
    if Path(sys.executable).resolve()!=PYTHON/'python.exe' or sys.version_info[:3]!=(3,12,16):
        raise SetupError('Incorrect Python runtime.')
    for name,digest in PINS['python'].items():
        check(PYTHON/name,digest)
    for name,digest in PINS['engine'].items():
        if '/' not in name:
            check(HERE/name,digest)
    if ROOT.exists():
        report(18,'Checking your existing engine')
        try:
            verify_engine(ROOT)
        except (SetupError,OSError,ValueError):
            raise SetupError('Existing engine is incomplete or different. Close VS Code and move the LocalMarkdownReader folder aside before retrying. Setup did not overwrite it.') from None
        report(91,'Existing engine verified. Testing speech silently')
        smoke(ROOT)
        return
    if ROOT.is_symlink() or ROOT.is_junction():
        raise SetupError('The engine path is redirected.')
    if CACHE.resolve()!=CACHE:
        raise SetupError('The download folder is redirected.')
    CACHE.mkdir(exist_ok=True)
    for name in ['models','models/voices','wheels']:
        if (CACHE/name).resolve()!=CACHE/name:
            raise SetupError('The download folder is redirected.')
    os.environ.update(UV_CACHE_DIR=str(HERE/'cache'),UV_PYTHON_DOWNLOADS='never',
                      SOURCE_DATE_EPOCH='1704067200',UV_NO_CONFIG='1')
    # Keep the working engine invisible until the staged environment passes its checks.
    # Keep native library paths short even when the Windows profile name is long.
    with tempfile.TemporaryDirectory(dir=LOCAL,prefix='LMR-',ignore_cleanup_errors=True) as work:
        stage=Path(work)
        report(13,'Checking compatibility with the Marketplace extension')
        # PEP 405 environment with the unmodified CPython Windows launcher.
        # uv-generated launchers can embed the absolute user profile path.
        exe=stage/'venv'/'Scripts'/'python.exe'
        exe.parent.mkdir(parents=True)
        (stage/'venv'/'Lib'/'site-packages').mkdir(parents=True)
        (stage/'venv'/'pyvenv.cfg').write_text(CONFIG,encoding='utf-8')
        shutil.copyfile(PYTHON/'Lib'/'venv'/'scripts'/'nt'/'python.exe',exe)
        check(exe,PINS['engine']['venv/Scripts/python.exe'])
        verify_config(stage)
        run([exe,'-I','-B','-c','import sys,pathlib as p;sys.exit(0 if '
             'p.Path(sys.prefix)==p.Path(sys.argv[1]) and p.Path(sys.base_prefix)==p.Path(sys.argv[2]) else 1)',
             stage/'venv',PYTHON], 'The isolated Python launcher failed its self-test.')
        for name in PINS['engine']:
            if '/' not in name:
                shutil.copyfile(HERE/name,stage/name)
        report(15,'Downloading and verifying Kokoro, voices and packages')
        lock=threading.Lock()
        amounts={}
        def progress(name,size,done):
            with lock:
                amounts[name]=size
                total=sum(amounts.values())
                report(min(70,15+int(55*total/2432000000)),
                       'Checked or received '+str(total//1048576)+' MiB of about 2320 MiB')
        fetch.ROOT=CACHE
        try:
            verified=fetch.main(progress)
        except (OSError,ValueError) as e:
            if isinstance(e,ValueError):
                raise SetupError('A download failed its integrity check. Retry or contact the maintainer.') from None
            raise SetupError('Download interrupted. Check your connection and disk space, then retry. Verified files will be reused.') from None
        report(71,'Preparing dependencies offline')
        # Never allow unlisted cached packages into the offline build environment.
        wheels=HERE/'wheels'
        wheels.mkdir()
        for path in verified:
            if path.parent==CACHE/'wheels':
                (wheels/path.name).hardlink_to(path)
            elif path.is_relative_to(CACHE/'models'):
                target=stage/path.relative_to(CACHE)
                target.parent.mkdir(parents=True,exist_ok=True)
                shutil.copyfile(path,target)
        run(offline('build','--wheel','--out-dir',wheels,'--python',PYTHON/'python.exe',
                    CACHE/'docopt-0.6.2.tar.gz'),'The offline docopt build failed.')
        report(76,'Installing verified packages. This can take several minutes')
        run(offline('pip','sync','--python',exe,'--require-hashes','--no-build',
                    '--link-mode','copy',HERE/'requirements.lock'),
            'Offline package installation failed. Check disk space and the package versions.',1200)
        run([UV,'pip','check','--offline','--no-config','--python',exe],
            'The package consistency check failed.')
        report(90,'Verifying the installed engine and four voices')
        verify_engine(stage)
        report(94,'Testing speech silently on the CPU')
        smoke(stage)
        # On Windows rename never replaces an existing directory.
        stage.rename(ROOT)


def add_extension():
    package=HERE/'reader.vsix'
    check(package,(HERE/'vsix.sha256').read_text(encoding='ascii').split()[0])
    # Call the same CLI entry point as the official code.cmd, without cmd.exe.
    for app in [LOCAL/'Programs'/'Microsoft VS Code', Path(os.environ['ProgramFiles'])/'Microsoft VS Code']:
        binary=app/'Code.exe'
        wrapper=app/'bin'/'code.cmd'
        if not binary.is_file() or not wrapper.is_file():
            continue
        if binary.resolve()!=binary or wrapper.resolve()!=wrapper:
            continue
        match=re.search(r'(?i)%~dp0\.\.\\(?:([a-f0-9]{10})\\)?resources\\app\\out\\cli\.js',
                        wrapper.read_text(errors='replace'))
        if not match:
            continue
        cli=app/(match[1] or '')/'resources'/'app'/'out'/'cli.js'
        if not cli.is_file() or cli.resolve()!=cli:
            continue
        run([binary,cli,'--install-extension',package],
            'Engine ready. Install Local Markdown Reader for Kokoro from Marketplace.',240,
            {'ELECTRON_RUN_AS_NODE':'1'})
        return
    raise SetupError('Engine ready. Install Local Markdown Reader for Kokoro from Marketplace.')


if __name__=='__main__':
    try:
        try:
            install()
        finally:
            # Only per-run scratch space. Preserve verified inputs for a retry.
            for directory in (HERE/'cache', HERE/'wheels'):
                shutil.rmtree(directory,ignore_errors=True)
        if sys.argv[1:]==['--extension']:
            report(98,'Installing the included VS Code extension')
            add_extension()
        report(100,'Local voice test passed. Open Markdown in VS Code and choose Local Reader: Read Document.')
    except SetupError as e:
        report(-1,str(e))
        sys.exit(1)
    except Exception as e:
        report(-1,'Setup stopped ('+type(e).__name__+'). Check disk space and folder permissions.')
        sys.exit(1)
