import {fork,spawn} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {createInterface} from 'node:readline'
import {writeFileSync,appendFileSync,readFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {cpus} from 'node:os'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {startTessurix} from '../tools/instance.mjs'
import {sessions} from './sustained.mjs'

export async function solo({users,synthetic,port,next}){
  const name=process.argv[process.argv.indexOf('--solo')+1]
  const seconds=process.argv.includes('--smoke')?75:3600
  assert(['Tessurix','Next'].includes(name) && Number(process.env.TESSURIX_REDIS_PID)>0)
  const prefix='benchmark-solo-'+name+(seconds===75?'-smoke':'')
  const trace=resolve(prefix+'-trace.jsonl')
  const log=prefix+'.jsonl'
  writeFileSync(trace,'')
  writeFileSync(log,'')
  const env={TESSURIX_ACCOUNTS:synthetic,TESSURIX_SSO:'',TESSURIX_ORIGIN:''}
  const instrument={ISR_TRACE:trace,NODE_OPTIONS:'--import='+new URL('./trace.mjs',import.meta.url).href}
  const tessurix=await startTessurix({...env,...(name==='Tessurix'?instrument:{})})
  let server=tessurix.child,worker,sampler
  try{
    const tokens=await sessions(tessurix.url,users)
    let url=tessurix.url+'/benchmark'
    if(name==='Next'){
      const stopped=once(server,'exit')
      tessurix.close()
      await stopped
      Object.assign(process.env,instrument)
      server=next('start','bench-next','-H','127.0.0.1','-p',String(port))
      delete process.env.NODE_OPTIONS
      url='http://127.0.0.1:'+port+'/'
      for(let i=0;i<150;i++){
        assert.equal(server.exitCode,null)
        if(await fetch(url).then(r=>r.ok,()=>false)) break
        await sleep(100)
      }
    }
    const samples=[],windows=[]
    sampler=spawn('pwsh',['-NoProfile','-File','bench-next/sample.ps1',String(server.pid),process.env.TESSURIX_REDIS_PID],{windowsHide:true,stdio:['ignore','pipe','inherit']})
    const lines=createInterface({input:sampler.stdout})
    lines.on('line',line=>{
      const [at,cpu,rss,redisCpu,redisRss]=line.split(' ').map(Number)
      samples.push({at,cpu,rss,redisCpu,redisRss})
    })
    await once(lines,'line',{signal:AbortSignal.timeout(15000)})
    assert(samples[0].rss>0 && samples[0].redisRss>0)
    worker=fork(new URL('./hour-client.mjs',import.meta.url),[],{windowsHide:true})
    const result=await new Promise((resolve,reject)=>{
      worker.on('error',reject)
      worker.on('exit',code=>reject(Error('Generator exit '+code)))
      worker.on('message',({type,data})=>{
        if(type==='ready'){
          const startAt=Date.now()+1000
          console.log(name,new Date(startAt).toISOString(),seconds)
          worker.send({startAt})
          return
        }
        appendFileSync(log,JSON.stringify({type,data,sample:samples.at(-1)})+'\n')
        if(type==='window'){
          windows.push(data)
          console.log(name,data.minute,data.rps,data.byRoute.ISR.p95,samples.length)
        }else if(type==='result') resolve(data)
      })
      worker.send({name,url,tokens,seconds})
    })
    await sleep(1200)
    const events=readFileSync(trace,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
    const measured=events.filter(x=>x.at-x.ms>=Date.parse(result.started) && x.at<=Date.parse(result.finished))
    const info={seconds,cpu:cpus()[0].model,logical:cpus().length,node:process.version,next:createRequire(import.meta.url)('next/package.json').version,
      result,windows,samples,measured}
    writeFileSync(prefix+'.json',JSON.stringify(info))
    console.log(name,result.count,result.errorCount,result.revisions,measured.length,events.slice(-1))
    assert(result.completed && result.issued===result.count+result.errorCount)
    assert(windows.length===Math.ceil(seconds/60) && samples.length>seconds*.9)
    assert(measured.length>=Math.max(1,Math.floor(seconds/60)-1) && measured.every(e=>e.ok && e.pid===server.pid))
  }finally{
    worker?.kill()
    sampler?.kill()
    server.kill()
  }
}
