import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,cpSync,mkdtempSync,mkdirSync,existsSync,readdirSync,rmSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
const bin=resolve('compiler/target/release')
const ext=process.platform==='win32'?'.exe':''
const baseline=existsSync(join(bin,'baseline'+ext))
mkdirSync('.tessurix',{recursive:true})
const dir=mkdtempSync(resolve('.tessurix/compiler-bench-'))
const run=(mode)=>{
  const exe=join(bin,mode==='before'&&baseline?'baseline'+ext:'compiler'+ext)
  const t=performance.now()
  const output=execFileSync(exe,mode==='before'&&!baseline?['--full']:[],{cwd:dir,encoding:'utf8'})
  const wall=performance.now()-t
  const [,value,unit]=output.match(/([\d.]+)(ns|µs|ms|s)/)
  return {wall,ms:Number(value)*({ns:1e-6,'µs':0.001,ms:1,s:1000})[unit],reused:Number(output.match(/reused (\d+)/)?.[1]??0)}
}
const samples=[]
try{
  cpSync('src',join(dir,'src'),{recursive:true})
  run('before')
  const snapshot=()=>readdirSync(join(dir,'dist'),{recursive:true,withFileTypes:true})
    .filter(f=>f.isFile()).map(f=>readFileSync(join(f.parentPath,f.name),'utf8'))
  const original=snapshot()
  run('after')
  assert.deepEqual(snapshot(),original)
  const warm=run('after')
  assert.equal(warm.reused,original.length)
  writeFileSync(join(dir,'dist/runtime.js'),'invalid')
  assert.equal(run('after').reused,original.length-1)
  assert.deepEqual(snapshot(),original)
  const file=join(dir,'src/pages/index.tsx')
  const source=readFileSync(file,'utf8')
  for(let i=0;i<15;i++){
    samples.push({mode:'after',...run('after')})
    writeFileSync(file,source.replace('Contador','Contador '+i))
    for(const mode of baseline && i%2?['before','changed']:['changed','before']){
      const result=run(mode==='before'?'before':'after')
      if(mode==='changed' && baseline) assert.equal(result.reused,original.length-1)
      samples.push({mode,...result})
    }
  }
  const summary=['before','after','changed'].map(mode=>{
    const median=k=>+samples.filter(s=>s.mode===mode).map(s=>s[k]).sort((a,b)=>a-b)[7].toFixed(3)
    return {mode,internalMs:median('ms'),wallMs:median('wall'),reused:median('reused')}
  })
  console.table(summary)
  writeFileSync('benchmark-compiler.json',JSON.stringify({baseline,files:original.length,summary,samples},null,2))
}finally{
  if(dir.startsWith(resolve('.tessurix/compiler-bench-'))) rmSync(dir,{recursive:true,force:true})
}

