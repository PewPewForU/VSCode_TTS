const crypto = require('node:crypto')
const items=Object.entries(require('./package-lock.json').packages).filter(([name])=>name)
async function verify(){
 const keys=(await (await fetch('https://registry.npmjs.org/-/npm/v1/keys')).json()).keys
 const bad=[]
 for(let i=0;i<items.length;i+=8){
 await Promise.all(items.slice(i,i+8).map(async ([k,v])=>{
 const name=k.split('node_modules/').pop()
 if(!v.resolved.startsWith('https://registry.npmjs.org/')||!v.integrity.startsWith('sha512-')) throw Error(name)
 const data=await (await fetch('https://registry.npmjs.org/'+name+'/'+v.version)).json()
 if (data.dist.tarball!==v.resolved || data.dist.integrity!==v.integrity || !data.dist.signatures?.some(sig=>{
 const key=keys.find(k=>k.keyid===sig.keyid)
 if(!key)return false
 return crypto.verify('sha256', Buffer.from(name+'@'+v.version+':'+v.integrity),{key: Buffer.from(key.key,'base64'),format:'der',type:'spki'},Buffer.from(sig.sig,'base64'))
 })) bad.push(name)
 }))
 }
 console.log('registry entries checked',items.length,'failed',bad)
 if(bad.length) process.exitCode=1
}
verify()
