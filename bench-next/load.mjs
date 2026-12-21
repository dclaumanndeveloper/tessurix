import {monitorEventLoopDelay} from 'node:perf_hooks'
import {Agent,get} from 'node:http'
import assert from 'node:assert/strict'

function request(url,agent,expected){
  return new Promise((resolve,reject)=>{
    const req=get(url,{agent,headers:{'accept-encoding':'identity'},signal:AbortSignal.timeout(10000)},res=>{
      let body=''
      res.setEncoding('utf8')
      res.on('data',chunk=>{body+=chunk})
      res.on('error',reject)
      res.on('end',()=>{
        if(res.statusCode!==200 || !body.includes(expected)) reject(Error('Incorrect response: '+res.statusCode))
        else resolve(res.headers['x-tessurix-cache']??res.headers['x-nextjs-cache']??'dynamic')
      })
    })
    req.on('error',reject)
  })
}
const rounded=n=>+n.toFixed(2)
const quantile=(sorted,q)=>rounded(sorted[Math.ceil(sorted.length*q)-1])
async function trial(url,expected,clients,count){
  const agent=new Agent({keepAlive:true,maxSockets:clients})
  const lag=monitorEventLoopDelay({resolution:10})
  const times=[],cache={},errors=[]
  try{
    await Promise.all(Array.from({length:clients},()=>request(url,agent,expected)))
    lag.enable()
    let issued=0
    const start=performance.now()
    async function worker(){
      while(issued<count && errors.length<3){
        issued++
        const t=performance.now()
        try{
          const state=await request(url,agent,expected)
          times.push(performance.now()-t)
          cache[state]=(cache[state]??0)+1
        }catch(e){errors.push(e.code??e.message)}
      }
    }
    await Promise.all(Array.from({length:clients},worker))
    const elapsed=performance.now()-start
    if(errors.length) throw Error(JSON.stringify({errors,issued}))
    times.sort((a,b)=>a-b)
    return {count:times.length,errors:errors.length,cache,rps:rounded(1000*count/elapsed),
      p50:quantile(times,.5),p95:quantile(times,.95),p99:quantile(times,.99),
      elapsed:rounded(elapsed),generatorLagP95:rounded(lag.percentile(95)/1e6)}
  }finally{lag.disable();agent.destroy()}
}

export async function load(urls){
  const samples=[],summary=[]
  for(const url of Object.values(urls)) assert.equal(new URL(url).hostname,'127.0.0.1')
  for(const kind of ['SSR','ISR']){
    for(const clients of [1,8,32]){
      for(let round=0;round<3;round++){
        for(const name of (round+clients)%2?['Tessurix','Next']:['Next','Tessurix']){
          const url=kind==='SSR'?urls[name]:new URL('/lab/catalogo',urls[name]).href
          const expected=kind==='SSR'?'Cliente 100999':'<h1>Catálogo</h1>'
          const row=await trial(url,expected,clients,128)
          samples.push({kind,clients,name,round,...row})
        }
      }
      for(const name of ['Tessurix','Next']){
        const rows=samples.filter(r=>r.name===name&&r.kind===kind&&r.clients===clients)
        const median=k=>rows.map(r=>r[k]).sort((a,b)=>a-b)[1]
        summary.push({kind,clients,name,rps:median('rps'),p95:median('p95'),p99:median('p99'),
          requests:rows.reduce((n,r)=>n+r.count,0),errors:rows.reduce((n,r)=>n+r.errors,0)})
      }
    }
  }
  console.table(summary)
  return {summary,samples}
}
