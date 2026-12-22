"""Check VSIX allowlist, sizes, integrity and private path exclusions."""
import hashlib, json, pathlib, re, zipfile
project=pathlib.Path(__file__).resolve().parents[1]
pkg=json.loads((project/'package.json').read_text(encoding='utf-8-sig'))
archive=project/'dist'/f"{pkg['name']}-{pkg['version']}.vsix"
allowed={'[Content_Types].xml','extension.vsixmanifest','extension/package.json',
         'extension/readme.md','extension/LICENSE.txt','extension/THIRD_PARTY_NOTICES.md'}
allowed.update('extension/out/'+f for f in ['bridge.js','extension.js','markdown.js','runtime.js','setup.js','engine-helper.exe','trusted.json'])
workers=['engine.py','reader.py','player.py']
allowed.update('extension/out/worker/'+f for f in workers)
allowed.update(f'extension/out/vendor/{m}.{suffix}' for m in ['common','highlight','markdown'] for suffix in ['cjs','LICENSE.txt'])
with zipfile.ZipFile(archive) as z:
    assert len(z.namelist())==len(allowed) and set(z.namelist())==allowed
    assert not z.testzip()
    for name in z.namelist():
        raw=z.read(name)
        if name=='extension/out/engine-helper.exe':
            assert raw.startswith(b'MZ') and len(raw)<512*1024
            assert raw==(project/'dist'/'engine-helper.exe').read_bytes()
            assert b'isolated-test.marker' not in raw.replace(b'\0',b'')
            assert b'--install-engine' in raw.replace(b'\0',b'')
            assert b'PK\x03\x04' not in raw
            for file in ('install.py','pins.json'):
                assert (project/'setup'/'windows'/file).read_bytes() in raw
            s=raw.replace(b'\0',b'').decode('utf8',errors='ignore')
        else:
            s=raw.decode('utf8')
        assert not re.search(r'(?i)[a-z]:[\\/]+users[\\/]|-----BEGIN [A-Z ]*PRIVATE KEY|fake-marker|npm_[a-zA-Z0-9]{30,}',s)
        home = str(pathlib.Path.home()).casefold().replace('\\', '/')
        normalized = s.casefold().replace('\\\\', '/').replace('\\', '/')
        assert home + '/' not in normalized
    manifest=json.loads(z.read('extension/package.json'))
    assert manifest['extensionKind']==['ui'] and not manifest['capabilities']['untrustedWorkspaces']['supported']
    assert manifest['publisher']==pkg['publisher'] and manifest['publisher']!='owner-local'
    assert 'private' not in manifest and manifest['repository']['url'].startswith('https://github.com/')
    trust=json.loads(z.read('extension/out/trusted.json'))
    pins=json.loads((project/'setup'/'windows'/'pins.json').read_text())
    assert trust['previousEngine']==pins['previousEngine']!=trust['engine']['engine.py']
    for name in workers:
        data=z.read('extension/out/worker/'+name)
        assert data==(project/'worker'/name).read_bytes()
        assert hashlib.sha256(data).hexdigest()==trust['engine'][name]
        assert data in z.read('extension/out/engine-helper.exe')
    assert set(trust['engine'])=={'assets.json','engine.py','reader.py','player.py','venv/Scripts/python.exe'}
    assert set(trust['python'])=={'python.exe','python312.dll'}
    assert trust['helperSha256']==hashlib.sha256(z.read('extension/out/engine-helper.exe')).hexdigest()
    assert manifest['activationEvents']==['onStartupFinished']
    commands=manifest['contributes']['commands']
    assert len(commands)==14 and any(c['command']=='localMarkdownReader.setup' for c in commands)
sha=hashlib.sha256(archive.read_bytes()).hexdigest()
assert sha==pathlib.Path(str(archive)+'.sha256').read_text().split()[0]
print(len(allowed),'files checked',archive.stat().st_size,'bytes',sha)
