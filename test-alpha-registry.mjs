import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFile,writeFile,mkdtemp,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {optional} from './tools/publish-alpha.mjs'
const run=promisify(execFile)
const json=async path=>JSON.parse(await readFile(path,'utf8'))
const packs=await json('.tessurix/packs.json')
const {packageManager}=await json('package.json')
const root=await mkdtemp(join(tmpdir(),'tessurix-registry-'))
const name='create-tessurix'
const file=packs[name]
const {stdout}=await run('tar',['-xOf',file,'package/package.json'],{windowsHide:true})
const pkg=JSON.parse(stdout)
const data=await readFile(file)
const integrity='sha512-'+createHash('sha512').update(data).digest('base64')
const rc=join(root,'npmrc')
let hits=0
const server=createServer((req,res)=>{
 const path=req.url.split('?')[0]
 if(req.method!=='GET')return res.writeHead(405).end()
 if(path==='/'+name){
 const manifest={...pkg,dist:{tarball:registry+name+'/-/'+name+'.tgz',integrity}}
 return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({name,'dist-tags':{alpha:pkg.version},versions:{[pkg.version]:manifest},time:{[pkg.version]:new Date().toISOString()}}))
 }
 if(path==='/'+name+'/-/'+name+'.tgz'){
 hits++
 return res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':data.length}).end(data)
 }
 res.writeHead(404).end()
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const registry='http://127.0.0.1:'+server.address().port+'/'
try{
 await writeFile(rc,'registry='+registry+'\naudit=false\nfund=false\n')
 for(const client of ['npm','pnpm']){
 const cwd=join(root,client)
 await mkdir(cwd)
 const env={...process.env}
 for(const key of Object.keys(env))if(/^(npm_|pnpm_|node_auth_token|corepack_|tessurix_)/i.test(key))delete env[key]
 Object.assign(env,{npm_config_userconfig:rc,npm_config_registry:registry,npm_config_cache:join(cwd,'cache'),pnpm_config_registry:registry,pnpm_config_cache_dir:join(cwd,'cache'),pnpm_config_store_dir:join(cwd,'store'),npm_config_yes:'true',NO_PROXY:'127.0.0.1'})
 // Use the same pnpm already installed by CI, even outside the checkout.
 if(client==='pnpm')await writeFile(join(cwd,'package.json'),JSON.stringify({private:true,packageManager}))
 await writeFile(join(cwd,'.npmrc'),'registry='+registry+'\n')
 await writeFile(join(cwd,'pnpm-workspace.yaml'),'registry: '+registry+'\n')
 const before=hits
 const args=['create','tessurix@alpha','meu-app']
 const windows=process.platform==='win32'
 const executable=windows?'cmd.exe':client
 try{
 await run(executable,windows?['/d','/c',client+'.cmd',...args]:args,{cwd,env,windowsHide:true,timeout:60000})
 }catch(e){console.error(e.stderr?.slice(-500),e.stdout?.slice(-500));throw Error(client+' create failed')}
 assert(hits>before,'Expected local registry download')
 const app=await json(join(cwd,'meu-app/package.json'))
 assert.equal(app.packageManager,packageManager)
 for(const dependency of Object.keys(packs).filter(n=>n.startsWith('@')&&!optional.includes(n)))assert.equal(app.dependencies[dependency],pkg.version)
 assert.equal((await json(join(cwd,'meu-app/vercel.json'))).buildCommand,'pnpm run build:vercel')
 console.log('OK',client,'create tessurix@alpha meu-app',pkg.version,'loopback')
 }
}finally{server.closeAllConnections();server.close()}
