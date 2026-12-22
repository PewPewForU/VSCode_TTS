import { spawn, ChildProcessWithoutNullStreams } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { workspace } from 'vscode';

export type Packet = {type:string;session:number;device?:string;id?:number;code?:string};
const forms:Record<string,string> = {
    ready:'capacity device rate',segmentStarted:'id',segmentFinished:'id',
    complete:'',paused:'',resumed:'',stopped:'',error:'code'
};
function packet(line:string):Packet {
    const d=JSON.parse(line);
    if(!d || d.v!==1 || !Number.isSafeInteger(d.session) || d.session<1 || typeof d.type!=='string' ||
        !Object.hasOwn(forms,d.type)) throw Error();
    const fields=Object.keys(d).filter(k=>!['v','session','type'].includes(k)).sort().join(' ');
    if(fields!==forms[d.type]) throw Error();
    if(d.type==='ready' && (!['cpu','cuda'].includes(d.device)||d.capacity!==3||d.rate!==24000)) throw Error();
    if(fields==='id' && (!Number.isSafeInteger(d.id)||d.id<0)) throw Error();
    if(d.type==='error' && !['protocol','missingAsset','asset','audio','cuda','dependencies','synthesis'].includes(d.code)) throw Error();
    return d;
}

function trustedEngine() {
    const root=path.join(homedir(),'AppData','Local','LocalMarkdownReader');
    const absolute=(name:string)=>path.join(root,name);
    const hashes:Record<string,string>=require('./trusted.json');
    const folder=workspace.workspaceFolders ?? [];
    for(const [name,sha] of Object.entries(hashes)) {
        const file=absolute(name);
        if(fs.realpathSync.native(file).toLowerCase()!==file.toLowerCase() ||
            folder.some(f=>(file+'\\').toLowerCase().startsWith((path.resolve(f.uri.fsPath)+'\\').toLowerCase())) ||
            createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==sha) throw Error();
    }
    return root;
}

export class Bridge {
    private child?:ChildProcessWithoutNullStreams;
    private timer?:NodeJS.Timeout;
    constructor(private receive:(message:Packet)=>void,private lost:(code:string)=>void){}
    open() {
        if(this.child) return;
        const root=trustedEngine();
        const env:NodeJS.ProcessEnv={};
        for(const k of ['SystemRoot','WINDIR','LOCALAPPDATA','USERPROFILE','TEMP','TMP','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE'])
            env[k]=process.env[k];
        env.PATH=path.join(process.env.SystemRoot!, 'System32');
        const child=this.child=spawn(path.join(root,'venv','Scripts','python.exe'),
            ['-I','-B','-u','-X','utf8',path.join(root,'reader.py')],
            {cwd:root,env,shell:false,windowsHide:true});
        let rest='';
        const failed=(code:string)=>{
            if(child!==this.child) return;
            this.dispose();
            this.lost(code);
        };
        child.stderr.resume();
        child.on('error',()=>failed('dependencies'));
        child.stdin.on('error',()=>failed('worker'));
        child.on('close',()=>failed('worker'));
        child.stdout.setEncoding('utf8');
        child.stdout.on('data',(chunk:string)=>{
            if(child!==this.child) return;
            rest+=chunk;
            let nl:number;
            while((nl=rest.indexOf('\n'))>=0 && child===this.child) {
                if(nl>1024) return failed('protocol');
                const line=rest.slice(0,nl);
                rest=rest.slice(nl+1);
                try { this.receive(packet(line)); } catch { return failed('protocol'); }
            }
            if(rest.length>1024) failed('protocol');
        });
    }
    send(session:number,type:string,args:object={}) {
        const line=JSON.stringify({v:1,type,session,...args})+'\n';
        if(!this.child || Buffer.byteLength(line)>4096 || this.child.stdin.writableLength>32768)
            throw Error();
        this.child.stdin.write(line);
    }
    timeout(ms:number) {
        clearTimeout(this.timer);
        if(ms) this.timer=setTimeout(()=>{this.dispose();this.lost('timeout');},ms);
    }
    dispose() {
        this.timeout(0);
        const child=this.child;
        this.child=undefined;
        if(!child) return;
        child.stdin.end('{"v":1,"session":1,"type":"shutdown"}\n');
        const killer=setTimeout(()=>child.kill(),1500);
        child.once('close',()=>clearTimeout(killer));
    }
}
