import {build} from 'esbuild'
import {readdir,cp} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'

// A cloud build can run without a preinstalled Rust toolchain.
if(process.env.VERCEL!=='1' && !process.argv.includes('--portable') && spawnSync('cargo',['--version']).status===0){
  const result=spawnSync('cargo',['run','--locked','--manifest-path','compiler/Cargo.toml'],{stdio:'inherit'})
  if(result.status!==0) throw Error('Rust build failed')
}else{
  const files=(await readdir('src',{recursive:true})).filter(f=>/\.(tsx?|css|s[ac]ss|html|mdx?)$/.test(f)&&!f.endsWith('.d.ts'))
  // Neutral: for browsers, esbuild would fix NODE_ENV as development in this step.
  await build({platform:'neutral',entryPoints:files.filter(f=>!/\.module\.css$|\.s[ac]ss$/.test(f)).map(f=>'src/'+f),outdir:'dist',outbase:'src',
    loader:{'.html':'copy','.css':'copy','.mdx':'copy','.md':'copy'},jsxFactory:'h',jsxFragment:'Fragment',format:'esm',target:'es2022',
    ...(process.argv.includes('--project')?{sourcemap:'inline'}:{})})
  // esbuild would rename the classes here. ssr/build.mjs does it once for all pages.
  for(const f of files)if(/\.module\.css$|\.s[ac]ss$/.test(f))await cp('src/'+f,'dist/'+f)
}
// Vercel resizes remote images itself.
if(!process.argv.includes('--project'))process.env.TESSURIX_TARGET='vercel'
await import('../ssr/build.mjs')
if(!process.argv.includes('--project'))await import('./package-vercel.mjs')
// A page may leave a connection open, such as the one of a database.
setTimeout(()=>process.exit(),2000).unref()

