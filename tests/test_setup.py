"""Offline checks for the installer. No software or model downloads."""
import hashlib
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

project=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(project/'setup'),str(project/'setup'/'windows')]
import fetch
import install


class SetupTests(unittest.TestCase):
    def test_cache_and_rejection(self):
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'asset'
            path.write_bytes(b'approved')
            sha=hashlib.sha256(b'approved').hexdigest()
            with patch('urllib.request.urlopen') as request:
                fetch.fetch('https://example.invalid/file',path,sha)
                request.assert_not_called()
                path.write_bytes(b'damaged')
                response=request.return_value.__enter__.return_value
                response.url='https://example.invalid/file'
                response.read.side_effect=[b'wrong',b'']
                with self.assertRaises(ValueError):
                    fetch.fetch('https://example.invalid/file',path,sha)
                self.assertEqual(path.read_bytes(),b'damaged')

    def test_config(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            (root/'venv').mkdir()
            cfg=root/'venv'/'pyvenv.cfg'
            cfg.write_text(install.CONFIG,encoding='utf-8')
            install.verify_config(root)
            cfg.write_text(install.CONFIG.replace('false','true'),encoding='utf-8')
            with self.assertRaises(install.SetupError):
                install.verify_config(root)

    def test_optional_extension(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(install,'LOCAL',Path(folder)), patch.object(install,'run') as run:
            app=Path(folder)/'Programs'/'Microsoft VS Code'
            (app/'bin').mkdir(parents=True)
            (app/'Code.exe').touch()
            cli=app/'1234567890'/'resources'/'app'/'out'/'cli.js'
            cli.parent.mkdir(parents=True)
            cli.touch()
            (app/'bin'/'code.cmd').write_text(r'"%~dp0..\Code.exe" "%~dp0..\1234567890\resources\app\out\cli.js" %*')
            (Path(folder)/'vsix.sha256').write_text('a'*64+'  reader.vsix\n')
            with patch.object(install,'HERE',Path(folder)), patch.object(install,'check') as check:
                install.add_extension()
                check.assert_called_once_with(install.HERE/'reader.vsix','a'*64)
                self.assertEqual(run.call_args.args[0],[app/'Code.exe',cli,'--install-extension',install.HERE/'reader.vsix'])

    def test_cpu_smoke_isolated_and_native_failure_reported(self):
        for status in (3221225477,-1073741819):
            with self.subTest(status=status), patch('subprocess.run') as run:
                run.return_value.returncode=status
                with self.assertRaisesRegex(install.SetupError,'0xC0000005'):
                    install.smoke(Path('stage'))
                self.assertEqual(run.call_args.kwargs['env']['CUDA_VISIBLE_DEVICES'],'-1')
                self.assertEqual(run.call_args.args[0][-1],install.HERE)
                self.assertIn("model.speech(",run.call_args.args[0][-2])

    def test_cpu_smoke_still_fails_on_ordinary_error(self):
        with patch('subprocess.run') as run:
            run.return_value.returncode=1
            with self.assertRaisesRegex(install.SetupError,'CPU speech test failed'):
                install.smoke(Path('stage'))


if __name__=='__main__':
    unittest.main()
