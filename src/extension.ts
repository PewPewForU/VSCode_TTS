import * as v from 'vscode';
import { narrate, Segment } from './markdown';
import { Bridge, Packet } from './bridge';
import { EngineSetup } from './setup';

const ns='localMarkdownReader';
const voices:Record<string,string>={
    af_heart:'Heart · US female', am_michael:'Michael · US male',
    bf_emma:'Emma · British female', bm_george:'George · British male'
};
const errors:Record<string,string>={
    dependencies:'Local engine missing or changed. Run Windows setup or check your existing installation.',
    missingAsset:'A local model or voice is missing. Check the setup manifest.',
    asset:'Local asset verification failed. Restore the approved files.',
    cuda:'CUDA failed. Select CPU in Local Reader: Select Device.',
    audio:'Check your default Windows audio output device and try again.',
    synthesis:'Speech generation failed. Check the engine and try a shorter selection.',
    timeout:'The engine took too long. Release resources and try again.',
    protocol:'Worker protocol mismatch. Check the installed worker version.',
    worker:'The local worker exited. Start reading again.'
};
function settings() {
    const config=v.workspace.getConfiguration(ns);
    function get<T>(key:string,fallback:T) {
        const value=config.inspect<T>(key)?.globalValue;
        return typeof value===typeof fallback ? value as T : fallback;
    }
    function num(key:string,defaultValue:number,min:number,max:number) {
        const n=get(key,defaultValue);
        return Number.isFinite(n) && n>=min && n<=max && (key==='speed'||Number.isInteger(n)) ? n:defaultValue;
    }
    const voice=get<string>('voice','af_heart'), device=get<string>('device','auto');
    return {
        voice:Object.hasOwn(voices,voice)?voice:'af_heart',
        device:['auto','cpu','cuda'].includes(device)?device:'auto',
        speed:num('speed',1,.75,1.75),buffer:num('bufferTargetSeconds',8,1,15),
        idle:num('idleUnloadSeconds',120,0,600),
        readInlineCode:get('readInlineCode',true),skipCodeBlocks:get('skipCodeBlocks',true),
        announceHeadings:get('announceHeadings',false),
        highlight:get('highlightCurrentSentence',true),follow:get('followReading',true)
    };
}
function supported() {
    return process.platform==='win32' && process.arch==='x64' && v.env.uiKind===v.UIKind.Desktop &&
        v.workspace.isTrusted && !v.env.remoteName &&
        (v.workspace.workspaceFolders??[]).every(f=>f.uri.scheme==='file');
}

export function activate(context:v.ExtensionContext) {
    const {window:w,workspace:ws}=v;
    const setup=new EngineSetup(context,supported);
    context.subscriptions.push(setup);
    const highlight=w.createTextEditorDecorationType({
        backgroundColor:new v.ThemeColor('editor.findMatchHighlightBackground'),
        border:'1px solid',borderColor:new v.ThemeColor('editor.findMatchHighlightBorder')
    });
    const buttons=['previous','pause','next','stop','voice','speed'].map((cmd,i)=>{
        const b=w.createStatusBarItem(v.StatusBarAlignment.Left,95-i);
        b.command=ns+'.'+cmd;
        b.tooltip=['Previous sentence','Pause / Resume','Next sentence','Stop','Select voice','Set reading speed'][i];
        b.text=['$(chevron-left)','$(debug-pause)','$(chevron-right)','$(debug-stop)','$(person)',''][i];
        return b;
    });
    const status=w.createStatusBarItem(v.StatusBarAlignment.Left,96);
    status.command=ns+'.device';
    status.tooltip='Local Reader · Select device';
    let doc:v.TextDocument|undefined;
    let parts:Segment[]=[];
    let id=0,base=0,current=0,sent=0,finished=0;
    let active=false,paused=false,ready=false,ended=false,checking=false,started=false;
    let actual='',fallbackShown=false,autoRetry=false;
    let cfg=settings();
    const bridge=new Bridge(receive,fail);
    function show(label:string) {
        status.text='$(unmute) '+label+(actual?' · '+actual.toUpperCase():'')+
            (parts.length?' · '+(current+1)+'/'+parts.length:'');
        status.show();
        buttons[1].text=paused?'$(play)':'$(debug-pause)';
        buttons[4].text='$(person) '+voices[cfg.voice].split(' ')[0];
        buttons[5].text=cfg.speed+'×';
        for(const b of buttons) if(!checking) b.show();
    }
    function decorate(clear=false) {
        if(!doc) return;
        const part=parts[current];
        for(const editor of w.visibleTextEditors) {
            if(editor.document!==doc) continue;
            const range=part && new v.Range(doc.positionAt(part.from),doc.positionAt(part.to));
            editor.setDecorations(highlight, !clear && cfg.highlight && range?[range]:[]);
            if(!clear && cfg.follow && range && !editor.visibleRanges.some(r=>r.contains(range)))
                editor.revealRange(range,v.TextEditorRevealType.InCenterIfOutsideViewport);
        }
    }
    function reset() {
        bridge.timeout(0);
        decorate(true);
        active=ready=paused=checking=started=false;
        parts=[];doc=undefined;
        status.hide();
        buttons.forEach(b=>b.hide());
    }
    function stop(release=false) {
        const shouldStop=active;
        reset();
        if(release || cfg.idle===0) bridge.dispose();
        else if(shouldStop) {
            try {bridge.send(id,'stop');bridge.timeout(1500);} catch {bridge.dispose();}
        }
    }
    function fail(code:string) {
        if(!active) return;
        bridge.dispose();
        if(code==='cuda' && cfg.device==='auto' && !autoRetry) {
            autoRetry=true;
            void w.showWarningMessage('Local Reader is retrying this sentence on CPU.');
            launch(current);
            return;
        }
        reset();
        w.setStatusBarMessage('$(error) Local Reader failed',3500);
        const message='Local Reader · '+(errors[code]??errors.worker);
        if(code==='dependencies') {
            void w.showErrorMessage(message,'Open setup guide').then(choice=>{
                if(choice) void v.env.openExternal(v.Uri.parse('https://github.com/PewPewForU/VSCode_TTS#get-started-on-windows'));
            });
        } else void w.showErrorMessage(message);
    }
    function launch(index:number) {
        if(!supported()) { stop(true); return; }
        decorate(true);
        current=base=index;
        sent=finished=0;
        id++;
        active=true;
        ready=ended=paused=started=false;
        actual='';
        show('Loading');
        const {voice,device,speed,buffer,idle}=cfg;
        try {
            bridge.open();
            bridge.send(id,'initialize',{voice,device:autoRetry?'cpu':device,speed,buffer,idle});
            bridge.timeout(120000);
        } catch {fail('dependencies');}
    }
    function fill() {
        if(!ready || paused || ended) return;
        while(sent-finished<3 && base+sent<parts.length) {
            bridge.send(id,'enqueue',{id:sent,text:parts[base+sent].text});
            sent++;
        }
        if(base+sent===parts.length) {bridge.send(id,'end');ended=true;}
    }
    function receive(p:Packet) {
        if(p.session!==id) return;
        if(!active) { if(p.type==='stopped') bridge.timeout(0); return; }
        if(p.type==='error') return fail(p.code!);
        if(p.type==='ready') {
            ready=true;
            bridge.timeout(0);
            actual=p.device!;
            if(checking) {
                void w.showInformationMessage('Local Reader · '+actual.toUpperCase()+' · 24 kHz · '+voices[cfg.voice]+' loaded.');
                stop();
                return;
            }
            if(actual==='cpu' && cfg.device==='auto' && !autoRetry && !fallbackShown) {
                fallbackShown=true;
                void w.showInformationMessage('Local Reader is using CPU because CUDA is unavailable.');
            }
            show(paused?'Paused':'Buffering');
            fill();
        } else if(p.type==='segmentStarted' || p.type==='segmentFinished') {
            if(p.id!==finished || p.id>=sent) return fail('protocol');
            if(p.type==='segmentStarted') {
                current=base+p.id;
                started=true;
                decorate();
            } else {
                if(!started) return fail('protocol');
                finished++; started=false;
                decorate(true);fill();
            }
            show(paused?'Paused':started?'Playing':'Buffering');
        } else if(p.type==='complete') {
            if(!ended || finished!==sent) return fail('protocol');
            reset();
            if(cfg.idle===0) bridge.dispose();
            w.setStatusBarMessage('$(check) Reading complete',2500);
        }
        if(ready && !paused && active) bridge.timeout(90000);
    }
    let request=0;
    async function read(kind:string) {
        const token=++request;
        stop();
        if(setup.missing()) return setup.offer();
        cfg=settings(); autoRetry=false;
        if(kind==='check') {checking=true;launch(0);return;}
        let raw='',start=0,end:number|undefined,cursor=0;
        let source:v.TextDocument|undefined;
        if(kind==='clipboard') {
            raw=await v.env.clipboard.readText();
            if(token!==request) return;
        } else {
            const e=w.activeTextEditor;
            if(!e || e.document.languageId!=='markdown' || !['file','untitled'].includes(e.document.uri.scheme)) {
                void w.showInformationMessage('Open a local Markdown document to read.');
                return;
            }
            source=e.document;
            raw=source.getText();
            if(kind==='selection') {
                if(e.selection.isEmpty) {void w.showInformationMessage('Select Markdown text first.');return;}
                start=source.offsetAt(e.selection.start);
                end=source.offsetAt(e.selection.end);
            }
            if(kind==='cursor') cursor=source.offsetAt(e.selection.active);
        }
        const items=narrate(raw,cfg,start,end);
        const index=items.findIndex(item=>item.to>cursor);
        if(index<0) {void w.showInformationMessage('No readable text in this range.');return;}
        doc=source;parts=items;launch(index);
    }
    async function pick(key:string) {
        const options=key==='voice'?Object.entries(voices):key==='device'?
            [['auto','Auto'],['cpu','CPU'],['cuda','CUDA']]:
            Array.from({length:21},(_,i)=>[(.75+i*.05).toFixed(2),(.75+i*.05).toFixed(2)+'×']);
        const chosen=await w.showQuickPick(options.map(([value,label])=>({label,value})),{title:'Local Reader · '+key});
        if(!chosen) return;
        await ws.getConfiguration(ns).update(key,key==='speed'?Number(chosen.value):chosen.value,v.ConfigurationTarget.Global);
    }
    const actions:Record<string,()=>unknown>={
        setup:()=>setup.offer(),
        pause:()=>{
            if(!active || checking) return;
            paused=!paused;
            bridge.send(id,paused?'pause':'resume');
            bridge.timeout(paused?0:120000);
            show(paused?'Paused':started?'Playing':'Buffering');
            fill();
        },
        stop:()=>{request++;stop();},release:()=>{request++;stop(true);},
        previous:()=>{if(active && !checking) launch(Math.max(0,current-1));},
        next:()=>{if(active && !checking) {if(current+1<parts.length) launch(current+1);else stop();}}
    };
    for(const name of ['read','cursor','selection','clipboard','check']) actions[name]=()=>read(name);
    for(const key of ['voice','speed','device']) actions[key]=()=>pick(key);
    for(const [name,action] of Object.entries(actions)) {
        context.subscriptions.push(v.commands.registerCommand(ns+'.'+name,async()=>{
            if(!supported()) {void w.showWarningMessage('Local Reader needs a trusted, local Windows window.');return;}
            try {await action();} catch {stop(true);void w.showErrorMessage('Local Reader could not complete that command. Check the input and local setup.');}
        }));
    }
    void setup.offer(true).catch(()=>w.setStatusBarMessage('Local Reader · Run Set Up Local Engine to get started.',5000));
    context.subscriptions.push(...buttons,status,highlight,{dispose:()=>{request++;bridge.dispose();}},
        ws.onDidChangeTextDocument(e=>{
            if(doc===e.document && e.contentChanges.length) {
                stop();void w.showInformationMessage('Reading stopped because the document changed. Restart to continue.');
            }
        }),
        ws.onDidCloseTextDocument(d=>{if(doc===d) stop();}),
        w.onDidChangeVisibleTextEditors(()=>{if(active && started) decorate();}),
        ws.onDidChangeWorkspaceFolders(()=>stop(true)),
        ws.onDidChangeConfiguration(e=>{
            if(!e.affectsConfiguration(ns) || !active) return;
            const next=settings();
            if(cfg.device!==next.device) {
                stop(true);void w.showInformationMessage('Device changed. Start reading again to load the engine.');return;
            }
            const restart=cfg.voice!==next.voice || cfg.speed!==next.speed;
            cfg=next;
            if(restart) launch(current);
            else if(started) decorate();
        }));
}
