import {Agent,get} from 'node:http'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {accountFor,factor,newSecret} from '../ssr/auth.mjs'
import {monitorEventLoopDelay} from 'node:perf_hooks'
import {writeFile} from 'node:fs/promises'

export async function fixtures(){
  const users=[]
  for(let i=0;i<4;i++){
    const name='bench'+i,secret=newSecret(),password=randomBytes(24).toString('hex')
    users.push({name,secret,password,account:await accountFor(name,password,secret)})
  }
  return users
}

export async function sessions(base,users){
  const tokens=[]
  for(const {name,password,secret} of users){
    const r=await fetch(base+'/_actions/login',{method:'POST',
      headers:{'content-type':'application/json',origin:base,'x-tessurix-action':'1'},
      body:JSON.stringify({name,password,code:factor(name,secret).generate()})})
    assert.equal(r.status,200)
    tokens.push({name,cookie:r.headers.get('set-cookie').split(';')[0]})
  }
  return tokens
}
const round=n=>+n.toFixed(2)
function metrics(values){
  const sorted=values.slice().sort((a,b)=>a-b)
  const p=q=>round(sorted[Math.ceil(q*sorted.length)-1])
  return {count:values.length,p50:p(.5),p95:p(.95),p99:p(.99)}
}
async function run(url,tokens,name){
  const clients=16,ms=90000,base=new URL(url).origin
  assert.equal(new URL(url).hostname,'127.0.0.1')
  const agent=new Agent({keepAlive:true,maxSockets:clients})
  const lag=monitorEventLoopDelay({resolution:10})
  const requests={SSR:[],ISR:[],session:[]}
  const windows=Array.from({length:9},()=>[])
  const cache={}
  let issued=0,errors=0
  function request(kind,user){
    const target=kind==='SSR'?url:base+(kind==='ISR'?'/lab/catalogo':'/api/me')
    return new Promise((resolve,reject)=>{
      const headers={'accept-encoding':'identity'}
      if(kind==='session') headers.cookie=user.cookie
      const req=get(target,{agent,headers,signal:AbortSignal.timeout(10000)},res=>{
        let body=''
        res.setEncoding('utf8')
        res.on('data',s=>{body+=s})
        res.on('error',reject)
        res.on('end',()=>{
          const expected=kind==='SSR'?'Cliente 100999':kind==='ISR'?'<h1>Catálogo</h1>':JSON.stringify({name:user.name})
          if(res.statusCode!==200 || (kind==='session'?body!==expected:!body.includes(expected)))
            return reject(Error(kind+' response mismatch '+res.statusCode))
          resolve(res.headers['x-tessurix-cache']??res.headers['x-nextjs-cache'])
        })
      })
      req.on('error',reject)
    })
  }
  try{
    for(let i=0;i<16;i++) await request(['SSR','ISR','session'][i%3],tokens[i%4])
    lag.enable()
    const start=performance.now()
    async function worker(){
      while(errors===0){
        const t=performance.now()
        if(t-start>=ms) break
        const index=issued++
        const kind=['SSR','session','SSR','ISR'][index%4]
        try{
          const state=await request(kind,tokens[Math.floor(index/4)%tokens.length])
          const elapsed=performance.now()-t
          requests[kind].push(elapsed)
          windows[Math.floor((t-start)/10000)].push(elapsed)
          if(kind==='ISR') cache[state]=(cache[state]??0)+1
        }catch(e){errors++;throw e}
      }
    }
    await Promise.all(Array.from({length:clients},worker))
    const elapsed=performance.now()-start
    const all=Object.values(requests).flat()
    const result={name,clients,elapsedMs:round(elapsed),errors,...metrics(all),rps:round(all.length*1000/elapsed),
      byRoute:Object.fromEntries(Object.entries(requests).map(([k,v])=>[k,metrics(v)])),
      cache,windows:windows.map(metrics),generatorP95ms:round(lag.percentile(95)/1e6)}
    console.log(name,result.count,result.rps,result.p95,errors)
    return result
  }finally{agent.destroy();lag.disable()}
}

export async function sustained(urls,users){
  const tokens=await sessions(new URL(urls.Tessurix).origin,users)
  for(const entry of Object.values(urls)){
    const check=await fetch(new URL('/api/me',entry),{headers:{cookie:tokens[0].cookie}})
    assert.equal(check.status,200)
    assert.equal((await check.json()).name,tokens[0].name)
  }
  const results=[]
  for(const name of ['Tessurix','Next']){
    console.log('Carga contínua · 90 s · '+name)
    results.push(await run(urls[name],tokens,name))
    await writeFile('benchmark-sustained.json',JSON.stringify(results,null,2))
  }
  return results
}


