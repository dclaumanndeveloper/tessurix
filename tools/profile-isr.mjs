import {connectStore,sharedPage} from '../ssr/store.mjs'
import {once} from 'node:events'
import {writeFile,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
assert(process.env.TESSURIX_TEST_CONTAINER)
const redis=connectStore(process.env.TESSURIX_REDIS_URL)
await once(redis,'ready')
const manifest=JSON.parse(await readFile('.tessurix/routes.json','utf8'))
const {id}=manifest.find(r=>r.segments.join('/')==='lab/catalogo')
const html=await readFile('.tessurix/'+id+'.html','utf8')
const measure=async()=>{
  const page=sharedPage(redis,'profile',html,Date.now(),60,async()=>html)
  await page()
  const t=performance.now(),times=[]
  let calls=0
  const original=redis.sendCommand
  redis.sendCommand=function(...args){calls++;return original.apply(this,args)}
  for(let i=0;i<3000;i++){
    const start=performance.now()
    const result=await page()
    times.push((performance.now()-start)*1000)
    assert.equal(result.body,html)
    assert.equal(result.cache,'HIT')
  }
  redis.sendCommand=original
  const ms=performance.now()-t
  times.sort((a,b)=>a-b)
  return {calls,ms,p50us:times[1499],p95us:times[2849],p99us:times[2969]}
}
try{
  const runs=[]
  for(let i=0;i<3;i++) runs.push(await measure())
  console.table(runs)
  const label=process.env.TESSURIX_PROFILE==='before'?'before':'after'
  await writeFile('isr-profile-'+label+'.json',JSON.stringify({requestsPerRun:3000,runs},null,2))
}finally{redis.disconnect()}
