const vscode=require('vscode');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
exports.run=async function(){
    const result=path.join(__dirname,'host-result.txt');
    const log=msg=>fs.appendFileSync(result,msg+'\n');
    fs.writeFileSync(result,'Starting\n');
    const cmd=name=>vscode.commands.executeCommand('localMarkdownReader.'+name);
    try {
        const ext=vscode.extensions.getExtension('PewPew4U.local-markdown-reader');
        assert.ok(ext);
        assert.ok(vscode.workspace.isTrusted);
        assert.equal(vscode.env.remoteName,undefined);
        const d=await vscode.workspace.openTextDocument({language:'markdown',content:'# Test\n\nFirst sentence. Second sentence.\n\nLast line.'});
        const editor=await vscode.window.showTextDocument(d);
        await ext.activate();
        assert.ok(ext.isActive);
        assert.ok((await vscode.commands.getCommands()).includes('localMarkdownReader.setup'));
        await cmd('setup');
        log('Existing engine recognized');
        const cp=require('node:child_process');
        const orig=cp.spawn;
        let ready=0, stopped=0, pauses=0,errors=0,complete=0,started=0,finished=0;
        let fullPipeline=false;
        // Keep test narration silent by intercepting enqueues before the pipe.
        const texts=[];
        cp.spawn=function(exe,args,opts){
            if(!exe.endsWith('python.exe') || !args.at(-1).endsWith('reader.py'))return orig.call(this,exe,args,opts);
            const worker=path.join(ext.extensionPath,'out','worker');
            const sameWorker=fs.realpathSync.native(args.at(-1)).toLowerCase()===
                fs.realpathSync.native(path.join(worker,'reader.py')).toLowerCase();
            log('Packaged reader matched: '+sameWorker);
            assert.ok(sameWorker);
            // Test the same source files the production host launches.
            for(const file of ['reader.py','engine.py','player.py'])
                fs.copyFileSync(path.join(worker,file),path.join(__dirname,file));
            fs.copyFileSync(path.join(opts.cwd,'silent_worker.py'),path.join(__dirname,'silent_worker.py'));
            const child=orig.call(this,exe,[...args.slice(0,-1),path.join(__dirname,'silent_worker.py')],opts);
            let buffer='';
            child.stdout.on('data',chunk=>{
                buffer+=chunk;
                while(buffer.includes('\n')) {
                    const p=JSON.parse(buffer.slice(0,buffer.indexOf('\n')));
                    buffer=buffer.slice(buffer.indexOf('\n')+1);
                    log('event '+p.type+(p.code?' '+p.code:''));
                    if(p.type==='ready')ready++;
                    if(p.type==='stopped')stopped++;
                    if(p.type==='paused')pauses++;
                    if(p.type==='error')errors++;
                    if(p.type==='complete')complete++;
                    if(p.type==='segmentStarted')started++;
                    if(p.type==='segmentFinished')finished++;
                }
            });
            const write=child.stdin.write.bind(child.stdin);
            child.stdin.write=function(line,...rest){
                const a=JSON.parse(String(line));
                if(!fullPipeline && a.type==='enqueue'){texts.push(a.text);return true;}
                if(!fullPipeline && a.type==='end')return true;
                return write(line,...rest);
            };
            return child;
        };
        async function until(predicate,deadline=10000) {
            const end=Date.now()+deadline;
            while(!predicate()){
                if(errors||Date.now()>end) throw Error('timeout');
                await wait(50);
            }
        }
        await cmd('check');
        await until(()=>ready===1,90000);
        await until(()=>stopped===1);
        log('check ok');
        editor.selection=new vscode.Selection(2,6,2,14);
        await cmd('selection');
        await until(()=>texts.length>0);
        assert.deepEqual(texts.splice(0),['sentence']);
        await cmd('pause');
        await until(()=>pauses===1);
        await cmd('pause');
        await cmd('stop');
        await until(()=>stopped===2);
        editor.selection=new vscode.Selection(2,20,2,20);
        await cmd('cursor');
        await until(()=>texts.length>0);
        assert.deepEqual(texts.splice(0),['Second sentence.','Last line.']);
        await cmd('previous');
        await until(()=>texts.length>0);
        assert.deepEqual(texts.splice(0),['First sentence.','Second sentence.','Last line.']);
        await cmd('next');
        await until(()=>texts.length>0);
        assert.equal(texts.splice(0)[0],'Second sentence.');
        await cmd('read');
        await until(()=>texts.length>0);
        assert.equal(texts.splice(0)[0],'Test');
        await editor.edit(b=>b.insert(new vscode.Position(0,0),'Edited '));
        await until(()=>stopped>=4);
        fullPipeline=true;
        const position=editor.selection.active;
        await cmd('read');
        await until(()=>complete===1,30000);
        assert.equal(started,4);
        assert.equal(finished,4);
        assert.ok(editor.selection.active.isEqual(position));
        log('Full pipeline passed');
        assert.equal(errors,0);
        await cmd('release');
        cp.spawn=orig;
        log('PASS');
    } catch(e) {
        log('FAIL '+e.message+' '+e.stack);
        throw e;
    } finally {
        await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
    }
};
