import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises'
import {dirname,join} from 'node:path'
const text=path=>readFile(path,'utf8')
const manifest=JSON.parse(await text('package.json'))
for(const next of [false,true]){
  const name=next?'next-isr-lab':'tessurix-isr-lab'
  const root=join('.tessurix','previews',name)
  await mkdir(root,{recursive:true})
  const put=async(path,data)=>{
    const file=join(root,path)
    await mkdir(dirname(file),{recursive:true})
    await writeFile(file,data)
  }
  const files=['pnpm-workspace.yaml','pnpm-lock.yaml',...(next?
    ['ssr/auth.mjs','ssr/store.mjs','ssr/oidc.mjs','bench-next/next.config.mjs']:
    ['tsconfig.json','application.mjs','tessurix-server.mjs','actions.server.mjs','vercel.json','tools/build-vercel.mjs','tools/package-vercel.mjs'])]
  for(const dir of next?['bench-next/app']:['ssr','src']){
    for(const entry of await readdir(dir,{recursive:true,withFileTypes:true})){
      if(entry.isFile() && /\.(tsx?|jsx?|mjs|css|html)$/.test(entry.name)) files.push(join(entry.parentPath,entry.name).replaceAll('\\','/'))
    }
  }
  for(const file of files){
    const body=await text(file)
    await put(file.replace(/^bench-next\//,''),file==='bench-next/app/api/me/route.js'?body.replaceAll('../../../../ssr/','../../../ssr/'):body)
  }
  const scripts=next?{build:'next build --webpack',start:'next start'}:{check:'tsc --noEmit','build:vercel':'pnpm run check && node tools/build-vercel.mjs --portable'}
  await put('package.json',JSON.stringify({...manifest,name,scripts},null,2))
  if(next) await put('vercel.json',JSON.stringify({framework:'nextjs',buildCommand:'pnpm run build',installCommand:'pnpm install --frozen-lockfile'}))
  console.log(root,files.length)
}
