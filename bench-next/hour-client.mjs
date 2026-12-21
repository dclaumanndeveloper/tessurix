import {Agent,get} from 'node:http'
import {createHistogram,monitorEventLoopDelay} from 'node:perf_hooks'
import {setTimeout as wait} from 'node:timers/promises'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const clients=16
const mix=['SSR','session','SSR','ISR']
const round=n=>+n.toFixed(3)
const stats=h=>h.count?{count:h.count,p50:round(h.percentile(50)/1000),
  p95:round(h.percentile(95)/1000),p99:round(h.percentile(99)/1000),max:round(h.max/1000)}:{count:0}
const group=()=>({
  all:createHistogram(),SSR:createHistogram(),session:createHistogram(),ISR:createHistogram(),
  cache:{},errors:{},versions:new Set()
})
function record(bucket,route,us,result,problem){
  if(problem){
    bucket.errors[problem]=(bucket.errors[problem]??0)+1
    return
  }
  bucket.all.record(us)
  bucket[route].record(us)
  if(route==='ISR'){
    bucket.cache[result.state]=(bucket.cache[result.state]??0)+1
    bucket.versions.add(result.revision)
  }
}
function summary(bucket,ms){
  return {elapsedMs:round(ms),...stats(bucket.all),rps:round(1000*bucket.all.count/ms),
    errors:bucket.errors,cache:bucket.cache,revisions:bucket.versions.size,
    byRoute:{SSR:stats(bucket.SSR),ISR:stats(bucket.ISR),session:stats(bucket.session)}}
}

const [{url,tokens,seconds,name}]=await once(process,'message')
assert(['Tessurix','Next'].includes(name) && [15,75,3600].includes(seconds))
const origin=new URL(url).origin
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/)
const agent=new Agent({keepAlive:true,maxSockets:clients})
const lag=monitorEventLoopDelay({resolution:10})
function request(route,user){
  const target=route==='SSR'?url:origin+(route==='ISR'?'/lab/catalogo':'/api/me')
  const headers={'accept-encoding':'identity'}
  if(route==='session') headers.cookie=user.cookie
  return new Promise((resolve,reject)=>{
    const req=get(target,{agent,headers},res=>{
      let body=''
      res.setEncoding('utf8')
      res.on('data',chunk=>{body+=chunk})
      res.on('error',reject)
      res.on('end',()=>{
        if(res.statusCode!==200) return reject(Error('HTTP_'+res.statusCode))
        if(route==='SSR' && !body.includes('Cliente 100999')) return reject(Error('SSR_CONTENT'))
        if(route==='session' && body!==JSON.stringify({name:user.name})) return reject(Error('SESSION_CONTENT'))
        if(route!=='ISR') return resolve()
        const revision=body.match(/<p>(\d{4}-\d\d-\d\dT[\d:.]+Z)<\/p>/)?.[1]
        const state=res.headers['x-tessurix-cache']??res.headers['x-nextjs-cache']
        if(!body.includes('<h1>Catálogo</h1>') || !revision || !state) return reject(Error('ISR_CONTENT'))
        resolve({state,revision})
      })
    })
    req.setTimeout(10000,()=>req.destroy(Error('TIMEOUT')))
    req.on('error',reject)
  })
}

try{
  for(const user of tokens) for(const route of ['session','ISR','SSR']) await request(route,user)
  await Promise.all(Array.from({length:clients},(_,i)=>request(mix[i%4],tokens[i%4])))
  const gate=once(process,'message')
  process.send({type:'ready'})
  const [{startAt}]=await gate
  await wait(Math.max(0,startAt-Date.now()))
  const started=new Date().toISOString()
  const start=performance.now()
  const total=group(),duration=seconds*1000
  let current=group(),last=0,minute=0,issued=0,errors=0,abort=false
  lag.enable()
  function checkpoint(t){
    const data={minute:++minute,at:new Date().toISOString(),generatorLagP95:round(lag.percentile(95)/1e6),
      ...summary(current,t-last)}
    process.send({type:'window',data})
    current=group()
    last=t
    lag.reset()
  }
  async function worker(){
    while(!abort){
      const t=performance.now()
      if(t-start>=duration) break
      const i=issued++
      const kind=mix[i%4]
      let result,problem
      try{result=await request(kind,tokens[Math.floor(i/4)%tokens.length])}
      catch(error){
        errors++
        problem=error.code??error.message
        if(problem.endsWith('_CONTENT') || errors>=20) abort=true
      }
      const done=performance.now()
      const us=Math.max(1,Math.round((done-t)*1000))
      if(done-start>=(minute+1)*60000 && (minute+1)*60000<duration) checkpoint(done-start)
      record(current,kind,us,result,problem)
      record(total,kind,us,result,problem)
    }
  }
  await Promise.all(Array.from({length:clients},worker))
  const elapsed=performance.now()-start
  checkpoint(elapsed)
  const data={name,clients,started,finished:new Date().toISOString(),issued,errorCount:errors,
    completed:!abort && elapsed>=duration,...summary(total,elapsed)}
  process.send({type:'result',data})
}finally{lag.disable();agent.destroy();process.disconnect()}

