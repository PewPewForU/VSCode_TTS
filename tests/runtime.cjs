const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {interpreterHome,trustedEngine,workerDirectory}=require(path.resolve(process.argv[2],'out/runtime.js'));
const config=(p)=>'home = '+p+'\r\nimplementation = CPython\r\nuv = 0.13.14\r\nversion_info = 3.12\r\ninclude-system-site-packages = false\r\n';
test('portable config accepts two user profiles and only the two uv locations',()=>{
  for(const profile of ['C:\\Users\\Test User','D:\\Profiles\\Test-é']){
    const parent=profile+'\\AppData\\Roaming\\uv\\python\\';
    const exact=parent+'cpython-3.12.16-windows-x86_64-none';
    for(const name of [exact,parent+'cpython-3.12-windows-x86_64-none'])
      assert.deepEqual(interpreterHome(profile,config(name)),{home:name,pinned:exact});
    for(const s of [config('D:\\Repos\\bin'),config(exact)+'home = C:\\Other\n',config(exact).replace('false','true'),config(exact+'\\..\\other'),config(exact).replace('3.12.16','3.12.17')])
      assert.throws(()=>interpreterHome(profile,s));
  }
});
test('private runtime requires the pinned version and isolated configuration',()=>{
  for(const profile of ['C:\\Users\\Test User','D:\\Profiles\\Test-é']){
    const home=profile+'\\AppData\\Local\\LocalMarkdownReaderRuntime\\cpython-3.12.16-windows-x86_64-none';
    const cfg='home = '+home+'\r\ninclude-system-site-packages = false\r\nversion = 3.12.16\r\n';
    assert.deepEqual(interpreterHome(profile,cfg),{home,pinned:home});
    for(const bad of [config(home),cfg.replace('false','true'),cfg.replaceAll('3.12.16','3.12.15'),
      cfg+'home = C:\\Other\n',cfg.replace('LocalMarkdownReaderRuntime','other')])
      assert.throws(()=>interpreterHome(profile,bad));
  }
});
test('installed launcher and worker match, workspace overlap is rejected',()=>{
  const root=trustedEngine([]);
  assert.throws(()=>trustedEngine([root]));
  assert.throws(()=>trustedEngine([path.dirname(root)]));
  assert.throws(()=>trustedEngine([workerDirectory]));
});
test('only the current engine can run from the VSIX, even on a legacy installation',t=>{
  const fs=require('node:fs');
  const original=fs.readFileSync;
  const pinned=require(path.resolve(process.argv[2],'out/trusted.json'));
  const active=path.join(workerDirectory,'engine.py');
  const hash=require('node:crypto').createHash('sha256').update(original(active)).digest('hex');
  assert.equal(hash,pinned.engine['engine.py']);
  assert.notEqual(hash,pinned.previousEngine);
  t.mock.method(fs,'readFileSync',(file,...args)=>file===active?Buffer.from('changed'):original(file,...args));
  assert.throws(()=>trustedEngine([]),/integrity/);
});
