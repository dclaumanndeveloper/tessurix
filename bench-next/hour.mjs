import {fork} from 'node:child_process'
import {appendFileSync,writeFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {sessions} from './sustained.mjs'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'

export async function compareHour(urls,smoke=false){
  const seconds=smoke?15:3600
  const prefix=smoke?'benchmark-isr-smoke':'benchmark-isr-hour'
  const workers=[]
  const windows={Tessurix:[],Next:[]}
  const info={seconds,clientsPerServer:16,mix:{SSR:0.5,ISR:0.25,session:0.25},cpu:cpus()[0].model,
    node:process.version,next:createRequire(import.meta.url)('next/package.json').version}
  try{
    const tokens=await sessions(new URL(urls.Tessurix).origin,urls.users)
    const ready=[]
    const file=prefix+'.jsonl'
    writeFileSync(file,JSON.stringify(info)+'\n')
    const results=['Tessurix','Next'].map(name=>{
      const worker=fork(new URL('./hour-client.mjs',import.meta.url),[],{windowsHide:true})
      workers.push(worker)
      let go
      ready.push(new Promise(resolve=>{go=resolve}))
      return new Promise((resolve,reject)=>{
        worker.on('error',reject)
        worker.on('exit',code=>reject(Error(name+' generator stopped '+code)))
        worker.on('message',({type,data})=>{
          if(type==='ready') return go()
          appendFileSync(file,JSON.stringify({name,type,data})+'\n')
          if(type==='window'){
            windows[name].push(data)
            console.log(name,data.minute,data.count,data.rps,data.byRoute.ISR.p95,data.errors)
          }else if(type==='result'){
            if(!data.completed) return reject(Error('Interrupted: '+name))
            resolve(data)
          }
        })
        worker.send({name,url:urls[name],tokens,seconds})
      })
    })
    const all=Promise.all(results)
    await Promise.race([Promise.all(ready),all])
    const startAt=Date.now()+1000
    for(const worker of workers) worker.send({startAt})
    console.log('Janela UTC',new Date(startAt).toISOString(),new Date(startAt+seconds*1000).toISOString())
    const summary=await all
    writeFileSync(prefix+'.json',JSON.stringify({...info,summary,windows},null,2))
    for(const result of summary){
      assert.equal(windows[result.name].length,smoke?1:60)
      assert.equal(result.issued,result.count+result.errorCount)
      assert.equal(windows[result.name].reduce((sum,w)=>sum+w.count,0),result.count)
      assert(result.revisions>=(smoke?1:59))
    }
    console.table(summary.map(r=>({name:r.name,count:r.count,rps:r.rps,p95:r.p95,
      isrP95:r.byRoute.ISR.p95,versions:r.revisions,errors:r.errorCount})))
  }finally{for(const worker of workers) worker.kill()}
}
