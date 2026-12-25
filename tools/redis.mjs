import {createServer} from 'node:net'
import {resolve} from 'node:path'
import {existsSync} from 'node:fs'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import Redis from 'ioredis'
import {setTimeout as delay} from 'node:timers/promises'

const entry=process.argv[2]
if(!['test-phase5.mjs','server.mjs','bench-next/run.mjs','bench-next/latency.mjs','test-infra.mjs','test-cache.mjs','test-partial.mjs','test-server-api.mjs','bench-next/load.mjs','tools/profile-isr.mjs'].includes(entry)) throw Error('Unknown command')
const password=randomBytes(32).toString('hex')
const docker=(...args)=>execFileSync('docker',args,{windowsHide:true,encoding:'utf8',
  env:{...process.env,TESSURIX_TEMP:password}}).trim()
const local=resolve('.tessurix/redis-port/Redis-8.12.2-Windows-x64-msys2/redis-server.exe')
const binary=process.env.TESSURIX_REDIS_BIN || (process.platform==='win32' && existsSync(local)?local:null)
let native,address
if(binary){
  const probe=createServer()
  await new Promise(done=>probe.listen(0,'127.0.0.1',done))
  const port=probe.address().port
  await new Promise(done=>probe.close(done))
  address='127.0.0.1:'+port
  native=spawn(binary,['-'],{cwd:resolve('.tessurix'),windowsHide:true,stdio:['pipe','ignore','inherit']})
  native.stdin.end(['bind 127.0.0.1','port '+port,'protected-mode yes','save ""','appendonly no','requirepass '+password,''].join('\n'))
}
const id=native?randomBytes(32).toString('hex'):docker('run','-d','--rm','--label','tessurix.ephemeral=true','-p','127.0.0.1::6379',
  '--env','TESSURIX_TEMP','redis:7-alpine','sh','-c',
  'umask 077; echo "requirepass $TESSURIX_TEMP" > /tmp/tessurix.conf; unset TESSURIX_TEMP; exec redis-server /tmp/tessurix.conf --appendonly no --save ""')
if(!/^[0-9a-f]{64}$/.test(id)) throw Error('Container ID unavailable')
let child
const stop=()=>child?.kill()
process.on('SIGINT',stop)
process.on('SIGTERM',stop)
try{
  address??=docker('port',id,'6379/tcp')
  if(!/^127\.0\.0\.1:\d+$/.test(address)) throw Error('Expected loopback')
  const url='redis://:'+password+'@'+address
  const client=new Redis(url,{retryStrategy:()=>100,maxRetriesPerRequest:2,commandTimeout:2000})
  client.on('error',()=>{})
  try{
    for(let i=0;i<30 && client.status!=='ready';i++) await delay(100)
    if(await client.ping()!=='PONG') throw Error('Redis not ready')
  }finally{client.disconnect()}
  child=spawn(process.execPath,[entry,...process.argv.slice(3)],{stdio:'inherit',windowsHide:true,
    env:{...process.env,TESSURIX_REDIS_URL:url,TESSURIX_CACHE_NAMESPACE:'tessurix-demo',TESSURIX_TEST_CONTAINER:id,TESSURIX_REDIS_PID:native?.pid}})
  const [code]=await once(child,'exit')
  process.exitCode=code??1
}finally{
  if(native) native.kill()
  else docker('stop','-t','1',id)
}





