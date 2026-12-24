import {fixtures,sustained} from './sustained.mjs'
import {suite} from './suite.mjs'
import {spawn} from 'node:child_process'
import {createRequire} from 'node:module'
import {createServer} from 'node:net'
import {writeFile} from 'node:fs/promises'
import {cpus} from 'node:os'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {startTessurix} from '../tools/instance.mjs'
import {load} from './load.mjs'

const require=createRequire(import.meta.url)
const distributed=Boolean(process.env.TESSURIX_TEST_CONTAINER && process.env.TESSURIX_REDIS_URL)
const users=distributed?await fixtures():[]
const synthetic=JSON.stringify(users.map(u=>u.account))
const cli=require.resolve('next/dist/bin/next')
function next(...args){
  const env={...process.env}
  delete env.TESSURIX_REDIS_URL
  delete env.TESSURIX_ACCOUNT
  delete env.TESSURIX_ACCOUNTS
  delete env.TESSURIX_SSO
  if(distributed && args[0]==='start'){
    env.TESSURIX_BENCH_ACCOUNTS=synthetic
    env.TESSURIX_REDIS_URL=process.env.TESSURIX_REDIS_URL
  }
  return spawn(process.execPath,[cli,...args],{windowsHide:true,stdio:'inherit',
    env:{...env,NEXT_TELEMETRY_DISABLED:'1',NODE_ENV:'production'}})
}
if(!process.argv.includes('--skip-build')){
  const build=next('build','bench-next','--webpack')
  assert.equal(await new Promise(resolve=>build.on('exit',resolve)),0)
}
async function listen(s){
  await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve))
  return s.address().port
}
const probe=createServer()
const port=await listen(probe)
await new Promise(resolve=>probe.close(resolve))
if(process.argv.includes('--solo')){
  assert(distributed)
  const {solo}=await import('./solo.mjs')
  await solo({users,synthetic,port,next})
}else{
const server=await startTessurix({TESSURIX_ACCOUNTS:synthetic,TESSURIX_SSO:'',TESSURIX_ORIGIN:''})
const urls={Tessurix:server.url+'/benchmark',Next:'http://127.0.0.1:'+port+'/'}
const child=next('start','bench-next','-H','127.0.0.1','-p',String(port))
let browser
const samples=[]
try{
  for(let i=0;i<100;i++){
    if(child.exitCode!==null) throw Error('Next exited')
    if(await fetch(urls.Next).then(r=>r.ok,()=>false)) break
    await new Promise(resolve=>setTimeout(resolve,100))
  }
  if(process.argv.includes('--hour') || process.argv.includes('--smoke')){
    assert(distributed)
    const {compareHour}=await import('./hour.mjs')
    await compareHour({...urls,users},process.argv.includes('--smoke'))
  }else await browserLab()
}finally{
  child.kill()
  server.close()
  await browser?.close()
}

async function browserLab(){
  const steady=distributed?await sustained(urls,users):[]
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
  const fullstack=await suite(browser,urls)
  const ssr=await browser.newPage({javaScriptEnabled:false})
  const snapshots=[]
  for(const url of Object.values(urls)){
    assert.equal((await ssr.goto(url)).status(),200)
    assert.equal(await ssr.locator('li').count(),1000)
    snapshots.push(await ssr.locator('main').textContent())
  }
  assert.equal(...snapshots)
  await ssr.close()
  for(let round=-2;round<12;round++){
    for(const name of round%2?['Next','Tessurix']:['Tessurix','Next']){
      const page=await browser.newPage({viewport:{width:1280,height:800}})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(m.type()==='error') errors.push(m.text())})
      await page.addInitScript(()=>{
        new PerformanceObserver((_list,observer)=>{
          if(!performance.getEntriesByName('ready').length || !performance.getEntriesByName('first-contentful-paint').length)return
          observer.disconnect()
          const counter=document.querySelector('b')
          new MutationObserver((_,watch)=>{
            if(counter.textContent==='1'){
              performance.mark('confirmed')
              watch.disconnect()
            }
          }).observe(counter,{subtree:true,childList:true,characterData:true})
          performance.mark('clickStart')
          document.querySelector('button').click()
        }).observe({entryTypes:['mark','paint']})
      })
      await page.goto(urls[name])
      await page.waitForFunction(()=>performance.getEntriesByName('confirmed').length &&
        performance.getEntriesByName('first-contentful-paint').length,null,{timeout:8000})
      const result=await page.evaluate(()=>{
        const nav=performance.getEntriesByType('navigation')[0]
        const scripts=performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.endsWith('.js'))
        const time=name=>performance.getEntriesByName(name)[0].startTime
        return {ttfb:nav.responseStart,fcp:time('first-contentful-paint'),ready:time('ready'),
          confirmed:time('confirmed'),clickMs:time('confirmed')-time('clickStart'),htmlBytes:nav.decodedBodySize,
          jsBytes:scripts.reduce((n,r)=>n+r.decodedBodySize,0),scripts:scripts.length}
      })
      assert.deepEqual(errors,[])
      assert(result.jsBytes>0)
      if(round>=0) samples.push({name,round,...result})
      await page.close()
    }
  }
  const summary=[]
  for(const name of Object.keys(urls)){
    const row={name}
    for(const key of ['ttfb','fcp','ready','confirmed','clickMs','htmlBytes','jsBytes','scripts']){
      const values=samples.filter(s=>s.name===name).map(s=>s[key]).sort((a,b)=>a-b)
      row[key]=+((values[5]+values[6])/2).toFixed(2)
    }
    summary.push(row)
  }
  console.table(summary)
  const edge=browser.version()
  await browser.close()
  browser=null
  const concurrency=await load(urls)
  await writeFile('benchmark-next.json',JSON.stringify({next:require('next/package.json').version,
    node:process.version,cpu:cpus()[0].model,edge,summary,samples,fullstack,concurrency,steady,store:process.env.TESSURIX_REDIS_URL?'redis':'memory'},null,2))
}

}
