import assert from 'node:assert/strict'
import {cachedPage} from './ssr/routes.mjs'
import {setImmediate as tick} from 'node:timers/promises'

export async function testFullStack(page,base){
  let time=0,calls=0
  const cache=cachedPage('old',0,1,async()=>{calls++; return 'new'},()=>time)
  assert.equal(cache().cache,'HIT')
  time=1100
  for(let i=0;i<8;i++) assert.deepEqual(cache(),{body:'old',cache:'STALE'})
  await tick()
  assert.equal(calls,1)
  assert.deepEqual(cache(),{body:'new',cache:'HIT'})
  let attempts=0
  const retry=cachedPage('fallback',0,1,async()=>{
    if(++attempts===1) throw Error('simulated failure')
    return 'recovered'
  },()=>time)
  const log=console.error
  const warnings=[]
  try{
    console.error=(...args)=>warnings.push(args)
    assert.equal(retry().body,'fallback')
    await tick()
  }finally{console.error=log}
  assert.equal(warnings.length,1)
  assert.equal(retry().body,'fallback')
  await tick()
  assert.equal(attempts,1)
  time+=1001
  assert.equal(retry().cache,'STALE')
  await tick()
  assert.equal(retry().body,'recovered')
  const lab=await fetch(base+'/lab?private=secret')
  assert.equal(lab.headers.get('x-tessurix-cache'),'SSG')
  assert(!(await lab.text()).includes('secret'))
  assert.match((await fetch(base+'/lab/catalogo')).headers.get('x-tessurix-cache'),/HIT|STALE/)
  assert.match(await (await fetch(base+'/lab/relatorio')).text(),/2<!--sep--> pedidos/)
  for(const path of ['/pages/lab/relatorio.server.js','/components/summary.server.js','/orders.txt']){
    assert.equal((await fetch(base+path)).status,404)
  }
  const stream=await fetch(base+'/lab/fluxo')
  let data='',early=false
  for await(const chunk of stream.body){
    data+=Buffer.from(chunk).toString()
    if(data.includes('<h1>Fluxo') && !data.includes('Dados recebidos')) early=true
  }
  assert(early && data.includes('Dados recebidos'))
  const endpoint=base+'/_actions/favorite'
  const post=(origin,body)=>fetch(endpoint,{method:'POST',headers:{origin,'x-tessurix-action':'1','content-type':'application/json'},body})
  assert.equal((await fetch(endpoint)).status,405)
  assert.equal((await post('https://invalid.example','{"id":1}')).status,403)
  assert.equal((await post(base,'{"id":3}')).status,400)
  assert.equal((await post(base,'x'.repeat(17000))).status,413)
  await page.goto(base+'/lab')
  await page.waitForFunction(()=>performance.getEntriesByName('tessurix:boot').length)
  await page.evaluate(()=>{window.navNode=document.querySelector('nav')})
  await page.getByText('Abrir catálogo').click()
  await page.locator('header').waitFor()
  assert(await page.evaluate(()=>window.navNode===document.querySelector('nav') && document.activeElement.localName==='h1'))
  await page.goBack()
  await page.getByText('Abrir catálogo').waitFor()
  await page.getByText('Favoritos',{exact:true}).click()
  await page.locator('button').click()
  await page.getByText('Favorito salvo').waitFor()
  await page.locator('button').click()
  await page.getByText('Favorito removido').waitFor()
  assert(await page.evaluate(()=>window.navNode===document.querySelector('nav')))
  console.log('OK · SSG, ISR, streaming, isolamento, ações, layouts e SPA')
}

