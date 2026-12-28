import {build} from 'esbuild'
import {readFile,readdir,cp,mkdir,writeFile} from 'node:fs/promises'
import {join,relative,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'

// A cloud build can run without a preinstalled Rust toolchain.
if(process.env.VERCEL!=='1' && !process.argv.includes('--portable') && spawnSync('cargo',['--version']).status===0){
  const result=spawnSync('cargo',['run','--locked','--manifest-path','compiler/Cargo.toml'],{stdio:'inherit'})
  if(result.status!==0) throw Error('Rust build failed')
}else{
  const files=(await readdir('src',{recursive:true,withFileTypes:true})).flatMap(i=>i.isDirectory()?[]:relative('src',join(i.parentPath,i.name))).filter(f=>/\.(tsx?|css|s[ac]ss|html|mdx?)$/.test(f)&&!f.endsWith('.d.ts'))
  // Only a project changes: the files here are its copy for this build.
  if(process.argv.includes('--project')){
    const {default:ts}=await import('../ssr/build-typescript.mjs')
    const {tessurix={}}=JSON.parse(await readFile('package.json','utf8'))
    const {options}=ts.parseJsonConfigFileContent(ts.readConfigFile(tessurix.typescript?.tsconfigPath??'tsconfig.json',ts.sys.readFile).config??{},{...ts.sys,readDirectory:()=>[]},process.cwd())
    const {compileSources}=await import('../ssr/build-compiler.mjs')
    const {loader}=await import('../ssr/build-scoped.mjs')
    const {css,early}=await compileSources(tessurix.compiler,'src',{load:loader(options,resolve('src'),ts.sys.readFile),dev:!!process.env.TESSURIX_DEV_ID,metadata:!!options.emitDecoratorMetadata&&!!options.experimentalDecorators})
    if(css||early){
      await mkdir('.tessurix',{recursive:true})
      await writeFile('.tessurix/scoped.json',JSON.stringify({early,css}))
    }
  }
  // Neutral: for browsers, esbuild would fix NODE_ENV as development in this step.
  await build({platform:'neutral',entryPoints:files.filter(f=>!/\.module\.css$|\.s[ac]ss$/.test(f)).map(f=>'src/'+f),outdir:'dist',outbase:'src',
    // The next step keeps require() of a package, and the file has it.
    logOverride:{'unsupported-require-call':'silent'},
    loader:{'.html':'copy','.css':'copy','.mdx':'copy','.md':'copy'},jsxFactory:'h',jsxFragment:'Fragment',format:'esm',target:'es2022',
    ...(process.argv.includes('--project')?{sourcemap:'inline'}:{})})
  // esbuild would rename the classes here. ssr/build.mjs does it once for all pages.
  for(const f of files)if(/\.module\.css$|\.s[ac]ss$/.test(f))await cp('src/'+f,'dist/'+f)
}
// Vercel resizes remote images itself.
if(!process.argv.includes('--project'))process.env.TESSURIX_TARGET='vercel'
// The build already loads the pages, so the first start of the server finds them compiled.
if(process.argv.includes('--project')&&!process.env.TESSURIX_DEV_ID&&process.env.TESSURIX_TARGET!=='vercel'){
  const {keepCompiled}=await import('../ssr/compiled.mjs')
  keepCompiled(resolve('.tessurix/compiled'))
}
const {openPages}=await import('../ssr/build.mjs')
if(!process.argv.includes('--project'))await import('./package-vercel.mjs')
// A page may leave a connection open, such as the one of a database. All the work of the build is done here.
const {finished,keepAlive}=await import('../ssr/alive.mjs')
// `tessurix dev` keeps this process, which builds the other pages when somebody opens them.
if(process.env.TESSURIX_OPEN&&process.connected){
  const {formatMessages}=await import('esbuild')
  keepAlive()
  let last=Promise.resolve()
  process.on('disconnect',()=>process.exit())
  process.on('message',({open})=>{
    const build=async(open)=>{
      try{
        process.send({opened:open,...await openPages(open)})
      }catch(error){
        // Only the page with the error shows it.
        if(open.length>1){
          for(const id of open)await build([id])
          return
        }
        // The messages of esbuild are already in the terminal.
        if(!error.errors)console.error(error)
        process.send({opened:open,error:error.errors?(await formatMessages(error.errors,{kind:'error'})).join('\n'):error.stack??String(error)})
      }
    }
    last=last.then(()=>build(open))
  })
  process.send({built:true})
}else await finished()

