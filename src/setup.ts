import * as v from 'vscode';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { homedir } from 'node:os';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { trustedEngine } from './runtime';

const local=path.join(homedir(),'AppData','Local');
const engine=path.join(local,'LocalMarkdownReader');
const install='Install Everything';
const later='Later';
const guide='Open setup guide';
const offered='engineSetupOffered';
const prompt='Set up Local Markdown Reader? Download Python, Kokoro, four English voices and dependencies (about 2.4 GB). Allow 12 GB free during setup.';
const problems:Record<number,string>={
    1:'Setup stopped. Check folder permissions, disk space and your network connection.',
    3:'Setup needs a standard Windows profile with local AppData.',
    4:'Setup is running in another window. Wait for it to finish.',
    5:'Existing engine preserved. Check the setup guide before retrying.',
    6:'Download interrupted. Check your connection and retry to reuse verified files.',
    7:'Free at least 12 GB on your Windows profile drive and try again.',
    8:'A file failed verification. Check the setup guide before retrying.',
    9:'The silent CPU speech test failed. Verified downloads were kept. Retry setup or open the setup guide.',
    12:'The CPU speech test crashed (Windows access violation 0xC0000005). Verified downloads were kept. Report this code and your extension version.',
    10:'Open a trusted local window outside the installation folders to run setup.',
    11:'Could not verify or start the bundled setup helper. Check the extension installation and Windows application policy.'
};

function stage(n:number) {
    if(n<6) return 'Verifying uv';
    if(n<13) return 'Preparing private Python 3.12.16';
    if(n<15) return 'Checking the Python launcher';
    if(n<=70) return 'Downloading and verifying packages, Kokoro and voices';
    if(n<76) return 'Preparing dependencies offline';
    if(n<90) return 'Installing packages offline. This can take several minutes';
    if(n<94) return 'Verifying the engine and voices';
    if(n<100) return 'Testing speech silently on the CPU';
    return 'Finalizing setup';
}

function folders() {
    return (v.workspace.workspaceFolders??[]).map(f=>f.uri.fsPath);
}

function inside(base:string,file:string) {
    const rel=path.relative(base,file);
    return !path.isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+path.sep);
}

function safeLocation(helper:string) {
    const dirs=[engine,engine+'.Setup',engine+'Runtime',path.dirname(helper)];
    return folders().every(folder=>{
        const real=fs.realpathSync.native(folder);
        return !inside(real,local) && dirs.every(d=>!inside(real,d) && !inside(d,real));
    });
}

// Only the explicit consent button may reach this function. No shell, CLI arguments
// from commands, workspace paths, document data or inherited tool configuration.
function runHelper(progress:v.Progress<{increment:number,message:string}>):Promise<number> {
    const helper=path.join(__dirname,'engine-helper.exe');
    if(!safeLocation(helper)) return Promise.resolve(10);
    const {helperSha256}=require('./trusted.json');
    if(fs.realpathSync.native(helper).toLowerCase()!==helper.toLowerCase() ||
       fs.statSync(helper).size>512*1024 ||
       createHash('sha256').update(fs.readFileSync(helper)).digest('hex')!==helperSha256)
        return Promise.resolve(11);
    const env:NodeJS.ProcessEnv={};
    for(const k of ['SystemRoot','WINDIR','SystemDrive','ProgramFiles','USERPROFILE','LOCALAPPDATA',
        'APPDATA','TEMP','TMP','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE']) env[k]=process.env[k];
    env.PATH=path.join(process.env.SystemRoot!,'System32');
    return new Promise(resolve=>{
        const child=spawn(helper,['--install-engine'],{env,cwd:path.dirname(helper),windowsHide:true,
            shell:false,stdio:['ignore','pipe','ignore']});
        let previous=0, pending='', invalid=false;
        child.stdout.setEncoding('utf8');
        child.stdout.on('data',(chunk:string)=>{
            if(invalid) return;
            const lines=(pending+chunk).split('\n');
            pending=lines.pop()!;
            if(pending.length>4) {invalid=true;return;}
            for(const line of lines) {
                const n=Number(line);
                if(!/^\d{1,3}\r?$/.test(line) || n<=previous || n>100) {invalid=true;return;}
                progress.report({increment:n-previous,message:stage(n)+' ('+n+'%)'});
                previous=n;
            }
        });
        child.stdout.on('error',()=>{invalid=true;});
        child.on('error',()=>resolve(11));
        child.on('close',code=>resolve(code===0 ? (!invalid && !pending && previous===100?0:1) : (code??1)));
    });
}

export class EngineSetup {
    private installing=false;
    private disposed=false;
    constructor(private context:v.ExtensionContext,private supported:()=>boolean) {}
    dispose() { this.disposed=true; }
    missing() { return !fs.existsSync(engine); }

    private async error(code:number) {
        const choice=await v.window.showErrorMessage('Local Reader · '+(problems[code]??problems[1]),
            ...([1,6,7,9].includes(code)?['Retry']:[]),guide);
        if(choice===guide) await v.env.openExternal(v.Uri.parse('https://github.com/PewPewForU/VSCode_TTS/blob/main/docs/SETUP_WINDOWS.md'));
        if(choice==='Retry') await this.offer();
    }
    async offer(automatic=false):Promise<void> {
        if(this.disposed || !this.supported()) return;
        if(this.installing) {
            if(!automatic) v.window.setStatusBarMessage('$(sync~spin) Local Reader setup is in progress',4000);
            return;
        }
        if(!this.missing()) {
            if(automatic) return;
            try { trustedEngine(folders()); } catch { return this.error(5); }
            void v.window.showInformationMessage('Local Reader is already installed. Use Local Reader: Check Local Engine to test a voice.');
            return;
        }
        if(automatic && this.context.globalState.get<boolean>(offered)) return;
        // A palette command can be invoked programmatically. Always ask the user.
        const choice=await v.window.showInformationMessage(prompt,install,later);
        if(!this.disposed) await this.context.globalState.update(offered,true);
        if(choice!==install || this.disposed || this.installing || !this.supported() || !this.missing()) return;

        this.installing=true;
        let result=11;
        try {
            result=await v.window.withProgress({title:'Local Reader setup',location:v.ProgressLocation.Notification,
                cancellable:false},async progress=>{
                    if(this.disposed || !this.supported()) return 10;
                    return runHelper(progress);
                });
            if(result===0) {
                try { trustedEngine(folders()); } catch { result=8; }
            }
        } catch { result=11; }
        finally { this.installing=false; }
        if(this.disposed) return;
        if(result!==0) return this.error(result);
        void v.window.showInformationMessage('Local Reader is ready. Open Markdown and click the speaker to start reading.');
    }
}
