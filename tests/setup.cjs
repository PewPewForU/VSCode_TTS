const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {PassThrough}=require('node:stream');
const path=require('node:path');
const Module=require('node:module');
const cp=require('node:child_process');
const stage=path.resolve(process.argv[2]);
const entry=path.join(stage,'out/setup.js');
const runtime=require(path.join(stage,'out/runtime.js'));
const hash=require(path.join(stage,'out/trusted.json'));
const helper=path.join(stage,'out/engine-helper.exe');
const install='Install Everything';

// Mock the host only inside this test process. No installations or real network.
function fixture(t) {
    const state=new Map(),calls=[],prompts=[],errors=[],updates=[],choices=[];
    const flags={supported:true,missing:true,progress:'2\r\n15\r\n100\r\n',code:0,verified:true};
    const window={
        showInformationMessage:async(message,...actions)=>{
            prompts.push({message,actions});
            return choices.shift();
        },
        showErrorMessage:async message=>{errors.push(message);},
        setStatusBarMessage:()=>{},
        withProgress:async(options,action)=>action({report:p=>updates.push(p)})
    };
    const fake={window,workspace:{workspaceFolders:[]},ProgressLocation:{Notification:15}};
    const load=Module._load;
    Module._load=function(id,...rest){return id==='vscode'?fake:load.call(this,id,...rest);};
    delete require.cache[entry];
    let EngineSetup;
    try { ({EngineSetup}=require(entry)); } finally { Module._load=load; }
    const setup=new EngineSetup({globalState:{get:k=>state.get(k),update:async(k,v)=>state.set(k,v)}},()=>flags.supported);
    setup.missing=()=>flags.missing;
    t.mock.method(runtime,'trustedEngine',()=>{ if(!flags.verified) throw Error('integrity'); });
    t.mock.method(cp,'spawn',(exe,args,opts)=>{
        calls.push({exe,args,opts});
        const child=new EventEmitter();
        child.stdout=new PassThrough();
        setImmediate(()=>{
            child.stdout.write(flags.progress.slice(0,1));
            child.stdout.end(flags.progress.slice(1));
            child.emit('close',flags.code);
        });
        return child;
    });
    return {setup,flags,choices,prompts,errors,calls,updates,fake};
}

test('no setup on unsupported windows or existing engines',async t=>{
    const f=fixture(t);
    f.flags.supported=false;
    await f.setup.offer(true);
    f.flags.supported=true;
    f.flags.missing=false;
    await f.setup.offer(true);
    assert.equal(f.prompts.length,0);
    await f.setup.offer();
    assert.match(f.prompts[0].message,/already installed/);
    f.flags.verified=false;
    await f.setup.offer();
    assert.equal(f.errors.length,1);
    assert.equal(f.calls.length,0);
});
test('Later suppresses startup reminders, manual command still requires consent',async t=>{
    const f=fixture(t);
    f.choices.push('Later',undefined);
    await f.setup.offer(true);
    await f.setup.offer(true);
    assert.equal(f.prompts.length,1);
    assert.deepEqual(f.prompts[0].actions,[install,'Later']);
    assert.match(f.prompts[0].message,/2\.4 GB/);
    await f.setup.offer();
    assert.equal(f.prompts.length,2);
    assert.equal(f.calls.length,0);
});
test('only one verified helper with fixed arguments, restricted environment and numeric progress',async t=>{
    const f=fixture(t);
    f.choices.push(install,install);
    await Promise.all([f.setup.offer(true),f.setup.offer()]);
    assert.equal(f.calls.length,1);
    const {exe,args,opts}=f.calls[0];
    assert.equal(exe,helper);
    assert.deepEqual(args,['--install-engine']);
    assert.equal(opts.shell,false);
    assert.equal(opts.cwd,path.dirname(helper));
    assert.ok(!('NODE_OPTIONS' in opts.env) && !('PYTHONPATH' in opts.env));
    assert.equal(f.updates.reduce((sum,p)=>sum+p.increment,0),100);
    assert.match(f.prompts.at(-1).message,/ready/);
    assert.equal(f.errors.length,0);
});
test('invalid helper digest and workspace overlap prevent execution',async t=>{
    const f=fixture(t);
    f.choices.push(install,install);
    f.fake.workspace.workspaceFolders=[{uri:{fsPath:stage}}];
    await f.setup.offer();
    f.fake.workspace.workspaceFolders=[];
    const original=hash.helperSha256;
    try {
        hash.helperSha256='0'.repeat(64);
        await f.setup.offer();
    } finally { hash.helperSha256=original; }
    assert.equal(f.calls.length,0);
    assert.equal(f.errors.length,2);
});
test('closing the host or losing trust during approval prevents setup',async t=>{
    const f=fixture(t);
    f.choices.push(install,install);
    let pending=f.setup.offer();
    f.flags.supported=false;
    await pending;
    f.flags.supported=true;
    pending=f.setup.offer();
    f.setup.dispose();
    await pending;
    assert.equal(f.calls.length,0);
});
test('malformed progress, failure, premature exit and failed postcheck never announce success',async t=>{
    const f=fixture(t);
    for(const [progress,code,verified] of [['bad text\n100\n',0,true],['8\n',6,true],['94\n',0,true],['100\n',0,false],['94\n',12,true]]) {
        Object.assign(f.flags,{progress,code,verified});
        f.choices.push(install);
        await f.setup.offer();
    }
    assert.equal(f.errors.length,5);
    assert.match(f.errors[1],/interrupted/);
    assert.match(f.errors[4],/0xC0000005/);
    assert.ok(!JSON.stringify([f.errors,f.prompts,f.updates]).match(/bad text|is ready/));
});
