import {build} from 'esbuild'
import {readdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'

// A cloud build can run without a preinstalled Rust toolchain.
if(process.env.VERCEL!=='1' && !process.argv.includes('--portable') && spawnSync('cargo',['--version']).status===0){
  const result=spawnSync('cargo',['run','--locked','--manifest-path','compiler/Cargo.toml'],{stdio:'inherit'})
  if(result.status!==0) throw Error('Rust build failed')
}else{
  const files=(await readdir('src',{recursive:true})).filter(f=>/\.(tsx?|css|html)$/.test(f)&&!f.endsWith('.d.ts'))
  await build({entryPoints:files.map(f=>'src/'+f),outdir:'dist',outbase:'src',
    loader:{'.html':'copy','.css':'copy'},jsxFactory:'h',format:'esm',target:'es2022',
    ...(process.argv.includes('--project')?{sourcemap:'inline'}:{})})
}
await import('../ssr/build.mjs')
if(!process.argv.includes('--project'))await import('./package-vercel.mjs')

