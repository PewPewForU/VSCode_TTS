import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';

type Digests = Record<string,string>;
const pythonVersion='3.12.16';
export const workerDirectory=path.join(__dirname,'worker');
const privateHome=(profile:string)=>path.win32.join(profile,'AppData','Local','LocalMarkdownReaderRuntime',
    'cpython-'+pythonVersion+'-windows-x86_64-none');

export function interpreterHome(profile:string, config:string) {
    // uv can use either the pinned installation or its minor-version junction.
    // Never use an arbitrary "home" value from a writable config as a path.
    const uv=path.win32.join(profile,'AppData','Roaming','uv','python');
    const pinned=path.win32.join(uv,'cpython-'+pythonVersion+'-windows-x86_64-none');
    const minor=path.win32.join(uv,'cpython-3.12-windows-x86_64-none');
    const lines=config.replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');
    const current=privateHome(profile);
    if(lines.length===3 && lines[0].toLowerCase()===('home = '+current).toLowerCase() &&
        lines[1]==='include-system-site-packages = false' && lines[2]==='version = '+pythonVersion)
        return {home:current,pinned:current};
    const home=[pinned,minor].find(p=>lines[0].toLowerCase()===('home = '+p).toLowerCase());
    if(!home || lines.length!==5 || lines[1]!=='implementation = CPython' ||
        !/^uv = \d+\.\d+\.\d+$/.test(lines[2]) || lines[3]!=='version_info = 3.12' ||
        lines[4]!=='include-system-site-packages = false') throw Error('configuration');
    return {home,pinned};
}

export function trustedEngine(workspaces:string[]) {
    const profile=homedir();
    const root=path.join(profile,'AppData','Local','LocalMarkdownReader');
    const hashes:{engine:Digests,python:Digests,legacyLauncher:string,previousEngine:string}=require('./trusted.json');
    const folders=workspaces.map(p=>fs.realpathSync.native(p).toLowerCase());
    function check(file:string) {
        const real=fs.realpathSync.native(file).toLowerCase();
        if(real!==file.toLowerCase() || folders.some(f=>{
            const relative=path.relative(f,real);
            return !path.isAbsolute(relative) && relative!=='..' && !relative.startsWith('..'+path.sep);
        })) throw Error('location');
        return file;
    }
    function verify(base:string, manifest:Digests, previousEngine?:string) {
        for(const [name,sha] of Object.entries(manifest)) {
            const file=check(path.join(base,name));
            const actual=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
            if(actual!==sha && !(name==='engine.py' && actual===previousEngine))
                throw Error('integrity');
        }
    }
    const config=check(path.join(root,'venv','pyvenv.cfg'));
    if(fs.statSync(config).size>2048) throw Error('configuration');
    const {home,pinned}=interpreterHome(profile,fs.readFileSync(config,'utf8'));
    if(fs.realpathSync.native(home).toLowerCase()!==pinned.toLowerCase()) throw Error('interpreter');
    verify(pinned,hashes.python);
    // A previous engine file is accepted only as installed data. Always
    // execute the current, independently verified worker shipped in the VSIX.
    verify(root,pinned===privateHome(profile) ? hashes.engine :
        {...hashes.engine,'venv/Scripts/python.exe':hashes.legacyLauncher},hashes.previousEngine);
    verify(workerDirectory,Object.fromEntries(['engine.py','reader.py','player.py'].map(name=>[name,hashes.engine[name]])));
    return root;
}
