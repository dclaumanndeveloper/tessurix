import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {basename} from 'node:path'
import {names,optional} from './publish-alpha.mjs'
import {version} from '../ssr/operations.mjs'
const json=async path=>JSON.parse(await readFile(path,'utf8'))
const root=await json('package.json')
const packs=await json('.tessurix/packs.json')
assert(root.private)
assert.equal(root.version,version)
assert.match(version,/^\d+\.\d+\.\d+-alpha\.\d+$/)
assert.deepEqual(new Set(Object.keys(packs)),new Set(names))
const stage=process.argv.includes('--stage')
if(stage)await mkdir('.tessurix/npm',{recursive:true})
const report=[]
for(const name of names){
 const path=packs[name]
 const tar=(...args)=>execFileSync('tar',args,{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024})
 const files=tar('-tf',path).trim().split(/\r?\n/)
 const get=file=>tar('-xOf',path,'package/'+file)
 const pkg=JSON.parse(get('package.json'))
 assert.equal(pkg.name,name)
 assert.equal(pkg.version,version)
 // The drawings of the icons and the bundled Inter font have their own licenses.
 const expectedLicense=name==='@tessurix/icons'?'Apache-2.0 AND ISC AND MIT':name==='@tessurix/server'?'Apache-2.0 AND OFL-1.1':'Apache-2.0'
 assert.equal(pkg.license,expectedLicense)
 if(name==='@tessurix/server')assert.match(get('ssr/inter-LICENSE.txt'),/SIL OPEN FONT LICENSE/i)
 if(name==='@tessurix/icons')assert.match(get('LICENSE-lucide.txt'),/ISC License[\s\S]*Cole Bemis/)
 if(name==='@tessurix/icons')for(const set of ['radix','heroicons','tabler','phosphor'])assert.match(get(`LICENSE-${set}.txt`),/MIT License/)
 assert.equal(pkg.author,'Diego Ramos Claumann')
 assert.equal(pkg.repository.url,'git+https://github.com/dclaumanndeveloper/tessurix.git')
 assert.equal(pkg.publishConfig.access,'public')
 assert.equal(pkg.publishConfig.tag,'alpha')
 assert(!pkg.private)
 for(const f of ['LICENSE','NOTICE','README.md'])assert(files.includes('package/'+f),f)
 assert.match(get('NOTICE'),/Diego Ramos Claumann/)
 assert.match(get('LICENSE'),/END OF TERMS AND CONDITIONS/)
 for(const file of files){
 assert(file.startsWith('package/')&&!/(^|\/)(?:\.env[^/]*|\.npmrc|\.git|node_modules|\.tessurix|\.vercel|\.{2})(\/|$)|\.(?:log|zip|pem|key|exe|tgz)$/i.test(file),file)
 }
 for(const bin of Object.values(pkg.bin??{}))assert(get(bin).startsWith('#!/usr/bin/env node'))
 for(const field of Object.values(pkg.exports??{}))for(const entry of typeof field==='string'?[field]:Object.values(field)){
 // './dayjs/plugin/*' is for every file of a folder.
 const [start,end]=('package/'+entry.replace(/^\.\//,'')).split('*')
 assert(files.some(f=>end===undefined?f===start:f.startsWith(start)&&f.endsWith(end)&&f.length>start.length+end.length),entry)
 }
 if(name==='create-tessurix'){
 const template=JSON.parse(get('template/app.json'))
 assert(template.private)
 for(const dep of names.slice(0,-1).filter(n=>!optional.includes(n)))assert.equal(template.dependencies[dep],version)
 assert.equal(template.scripts['build:vercel'],'tessurix build --vercel')
 assert(files.includes('package/template/vercel.json'))
 }
 const bytes=await readFile(path)
 if(stage)await writeFile('.tessurix/npm/'+basename(path),bytes)
 report.push({name,version,filename:basename(path),files:files.length,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')})
}
const manifest=JSON.stringify({version,at:new Date(),packages:report},null,2)+'\n'
await writeFile('alpha-packages.json',manifest)
if(stage)await writeFile('.tessurix/npm/alpha-packages.json',manifest)
console.table(report.map(({name,version,bytes,files})=>({name,version,bytes,files})))
console.log('OK local package contents · no registry publication')
