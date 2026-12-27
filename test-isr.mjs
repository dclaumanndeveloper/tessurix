import assert from 'node:assert/strict'
import {sharedPage} from './ssr/store.mjs'
import {h,render,signal} from './ssr/renderer.mjs'

// Keep hydration boundaries and escaping intact on both renderer paths.
assert.equal(render(h('div',null,'a',0,'',h('span',null,'<b>&'))),
  '<div>a<!--sep-->0<!--sep--><!--empty--><span>&lt;b&gt;&amp;</span></div>')
assert.equal(render(h('button',{class:'a"b',disabled:signal(true),children:[null,[false,'x',undefined,2]]})),
  '<button class="a&quot;b" disabled>x<!--sep-->2</button>')
assert.equal(render(h('a',{href:'mailto:a@b.co'},'link')),'<a href="mailto:a@b.co">link</a>')
{
  // The browser ignores control characters inside a scheme. The renderer must not be fooled by them.
  const warn=console.warn
  console.warn=()=>{}
  for(const href of ['javascript:alert(1)',' JaVaScRiPt:alert(1)','java\nscript:alert(1)','\u0001javascript:alert(1)','vbscript:x','data:text/html,x'])
    assert.equal(render(h('a',{href},'x')),'<a>x</a>')
  assert.equal(render(h('iframe',{src:'data:text/html,x'})),'<iframe></iframe>')
  assert.equal(render(h('img',{src:'data:image/svg+xml,x'})),'<img alt="" src="data:image/svg+xml,x">')
  console.warn=warn
}
for(const tag of ['script','style','object','embed','base','template'])
  assert.throws(()=>h(tag,null),/Unsupported SSR element/)
// Every public runtime function must also exist in the module that replaces it during the build.
{
  const [runtime,renderer]=await Promise.all([import('./dist/runtime.js'),import('./ssr/renderer.mjs')])
  const internal=['attributeKind','activateAttributes','eachAttribute','fieldValue','hasInside','keyedRows','listView','makeImage','makeLink','svgTags',
    'keepContext','lifeNow','living','makeForm','makeGoogleMaps','makeYouTube','googleTag','read','isBinding','remoteSet','superviseView','withGuard']
  assert.deepEqual(Object.keys(runtime).filter(k=>!(k in renderer)&&!internal.includes(k)),[])
}
let now=0,calls=0
const replies=[['a','HIT',0,80],['a','STALE',0],['b','HIT',0,60000],['c','HIT',0,60000]]
const client={status:'ready',async eval(){
  calls++
  await Promise.resolve()
  return replies.shift()
}}
const get=sharedPage(client,'fixture','build',0,60,async()=>'',{clock:()=>now})
const batch=await Promise.all(Array.from({length:32},get))
assert(batch.every(v=>v.body==='a'))
assert.equal(calls,1)
now=79
assert.equal((await get()).body,'a')
assert.equal(calls,1)
now=80
assert.equal((await get()).cache,'STALE')
assert.equal((await get()).body,'b')
now=1079
assert.equal((await get()).body,'b')
assert.equal(calls,3)
now=1080
assert.equal((await get()).body,'c')
client.status='end'
assert.deepEqual(await get(),{cache:'BYPASS',body:'c'})
assert.equal(calls,4)
console.log('OK · ISR local, 32 leituras, prazo residual, STALE, limite e falha do Redis')

const {renderScheduler}=await import('./ssr/scheduler.mjs')
const turns=[],order=[]
const admit=renderScheduler(fn=>turns.push(fn))
const queued=[1,2,3].map(i=>admit().then(()=>order.push(i)))
for(let n=1;n<=3;n++){
  assert.equal(turns.length,1)
  turns.shift()()
  await Promise.resolve()
  assert.equal(order.length,n)
}
await Promise.all(queued)
assert.deepEqual(order,[1,2,3])
assert.equal(turns.length,0)
const resumed=admit()
turns.shift()()
await resumed
console.log('OK · SSR em ordem, uma admissão por ciclo e retomada após fila vazia')
