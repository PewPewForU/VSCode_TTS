// Run inside the reviewed build directory after compilation.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(process.env.LOCALAPPDATA,'LocalMarkdownReader');
const build=path.join(root,'build');
if(process.cwd().toLowerCase()!==build.toLowerCase()) throw Error('Unexpected directory');
const project=path.resolve(__dirname,'..');
const pkg=require(path.join(project,'package.json'));
const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const stage=fs.mkdtempSync(path.join(build,'stage-'));
const copy=(from,to)=>{
    const target=path.join(stage,to);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(from,target);
};
const write=(to,value)=>fs.writeFileSync(path.join(stage,to),JSON.stringify(value,null,2)+'\n');
for(const file of ['extension.js','bridge.js','markdown.js']) copy('out/'+file,'out/'+file);
const trusted={};
for(const file of ['engine.py','player.py','reader.py','assets.json','venv/Scripts/python.exe','venv/pyvenv.cfg']){
    const sha=digest(path.join(root,file));
    if(!file.startsWith('venv/') && digest(path.join(project,file.endsWith('.py')?'worker':'setup',file))!==sha)
        throw Error('Installed worker differs from reviewed source');
    trusted[file]=sha;
}
write('out/trusted.json',trusted);
for(const file of ['LICENSE','THIRD_PARTY_NOTICES.md']) copy(path.join(project,file),file);
fs.writeFileSync(path.join(stage,'README.md'),'# Local Markdown Reader\n\nWindows x64 test build. Requires the separately provisioned local engine. Open a trusted local Markdown file and use Local Reader: Read Document. Select Stop or Release Resources to end playback. See the accompanying project documentation for setup and limitations.\n');
fs.mkdirSync(path.join(stage,'out/vendor'));
function localImports(code,prefix){
    return code.replace(/require\(['"]@lezer\/(markdown|common|highlight)['"]\)/g,(_,name)=>"require('"+prefix+name+".cjs')");
}
fs.writeFileSync(path.join(stage,'out/markdown.js'),localImports(fs.readFileSync('out/markdown.js','utf8'),'./vendor/'));
for(const name of Object.keys(pkg.dependencies)){
    const dir='node_modules/'+name;
    const stem='out/vendor/'+name.split('/')[1];
    copy(dir+'/LICENSE',stem+'.LICENSE.txt');
    fs.writeFileSync(path.join(stage,stem+'.cjs'),localImports(fs.readFileSync(dir+'/dist/index.cjs','utf8'),'./'));
}
delete pkg.dependencies;
delete pkg.devDependencies;
delete pkg.overrides;
write('package.json',pkg);
fs.writeFileSync(path.join(stage,'.vscodeignore'),'# Build directory contains only allowlisted files\n');
const artifact=path.join(project,'dist',pkg.name+'-'+pkg.version+'.vsix');
fs.mkdirSync(path.dirname(artifact),{recursive:true});
execFileSync(process.execPath,[path.resolve('node_modules/@vscode/vsce/vsce'),'package',
    '--no-dependencies','--no-rewrite-relative-links','--allow-missing-repository',
    '--target','win32-x64','--out',artifact],{
    cwd:stage,stdio:'inherit',env:{...process.env,SOURCE_DATE_EPOCH:'1704067200',VSCE_DISABLE_KEYTAR:'1'}
});
fs.writeFileSync(artifact+'.sha256',digest(artifact)+'  '+path.basename(artifact)+'\n');
fs.writeFileSync('stage.txt',stage);
