import {build} from 'esbuild'
import {chromium} from 'playwright'
import {readFile,writeFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {version} from 'react'

const source=await readFile('dist/main.js','utf8')
assert(source.includes('mount(document.body, App);'))
const bundles={}
for(const name of ['Tessurix','React']){
  const input=name==='Tessurix' ? {stdin:{resolveDir:process.cwd()+'/dist',
    contents:source.replace('mount(document.body, App);','export const start = host => mount(host, App);')}}
    : {entryPoints:['react-bench.jsx']}
  const result=await build({...input,bundle:true,minify:true,write:false,jsx:'automatic',tsconfigRaw:{compilerOptions:{jsx:'react-jsx'}},
    format:'iife',globalName:name,define:{'process.env.NODE_ENV':'"production"'}})
  bundles[name]=result.outputFiles[0].text
}
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge'})
try {
  const page=await browser.newPage()
  await page.addStyleTag({path:'dist/style.css'})
  for(const content of Object.values(bundles)) await page.addScriptTag({content})
  const samples=await page.evaluate(async()=>{
    function attach(){
      const host=document.createElement('div')
      document.body.append(host)
      return host
    }
    const trace=[]
    for(const lib of [Tessurix,React]){
      const host=attach(), stop=lib.start(host)
      const [minus,plus]=host.querySelectorAll('button')
      const states=[]
      for(let i=0;i<=20;i++){
        const n=Math.min(i,20-i)
        if(host.querySelector('b').textContent!==String(n).padStart(2,'0') ||
          minus.disabled!==(n===0) || plus.disabled!==(n===10)) throw Error('Invalid state')
        states.push(host.cloneNode(true))
        if(i<20) (i<10?plus:minus).click()
        await Promise.resolve()
      }
      trace.push(states)
      stop()
      host.remove()
    }
    trace[0].forEach((node,i)=>{if(!node.isEqualNode(trace[1][i])) throw Error(node.innerHTML + trace[1][i].innerHTML)})
    const data={Tessurix:[],React:[]}
    for(let round=-5;round<30;round++){
      for(const name of round%2?['React','Tessurix']:['Tessurix','React']){
        const hosts=Array.from({length:100},attach)
        const start=window[name].start
        const t=performance.now()
        const stops=hosts.map(host=>start(host))
        const mountMs=performance.now()-t
        const [minus,plus]=hosts[0].querySelectorAll('button')
        const u=performance.now()
        for(let i=0;i<1000;i++){
          (i%20<10?plus:minus).click()
          await Promise.resolve()
        }
        const clickMs=performance.now()-u
        if(!minus.disabled || hosts[0].querySelector('b').textContent!=='00') throw Error('Wrong count')
        if(round>=0) data[name].push({mountMs,clickMs})
        stops.forEach(stop=>stop())
        hosts.forEach(host=>host.remove())
        await new Promise(requestAnimationFrame)
      }
    }
    return data
  })
  const summary={}
  for(const [name,rows] of Object.entries(samples)){
    const median=k=>{
      const sorted=rows.map(row=>row[k]).sort((a,b)=>a-b)
      return (sorted[14]+sorted[15])/2
    }
    summary[name]={mount100:median('mountMs'),click1000:median('clickMs'),gzipBytes:gzipSync(bundles[name]).length}
  }
  console.table(summary)
  await writeFile('benchmark.json', JSON.stringify({react:version,browser:browser.version(),summary,samples},null,2))
} finally {await browser.close()}


