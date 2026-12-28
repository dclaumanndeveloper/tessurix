import {testFullStack} from './test-fullstack.mjs'
import {server} from './server.mjs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'msedge'})
try {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  const page = await browser.newPage({viewport:{width:320,height:680}})
  page.setDefaultTimeout(12000)
  const errors=[]; page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:'+server.address().port)
  const [minus,plus] = await page.getByRole('button').all()
  assert(await minus.isDisabled())
  await page.keyboard.press('Tab')
  assert(await plus.evaluate(el=>el===document.activeElement))
  const original = await page.locator('b').elementHandle()
  for(let i=1;i<=10;i++){
    await page.keyboard.press('Enter')
    assert.equal(await original.textContent(), String(i).padStart(2,'0'))
  }
  assert(await plus.isDisabled())
  await minus.click()
  assert.equal(await original.textContent(),'09')
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  assert.equal(await page.evaluate(async()=>{
    const {h,signal,mount}=await import('/runtime.js')
    const s=signal(1)
    const root=document.createElement('div')
    const stop=mount(root,()=>h('div',null,s.bind(String)))
    const node=root.firstChild
    stop()
    s.set(2)
    return node.textContent
  }), '1')
  console.log('OK · teclado, limites, DOM, temas, largura e desmontagem')
  await page.evaluate(async()=>{
    const {h,keyedList,signal}=await import('/runtime.js')
    const viewport=document.createElement('div')
    const host=document.createElement('div')
    viewport.append(host)
    document.body.append(viewport)
    const check=(ok,label)=>{if(!ok) throw Error(label)}
    const external=signal('!')
    const list=keyedList(host,r=>r.id,(_row,bind)=>h('div',null,bind(r=>r.text),external.bind(String)))
    const a={id:1,text:'A'}, b={id:2,text:'B'}
    list.set([a,b])
    const [one,two]=host.children
    list.set([b,{...a,text:'C'}])
    check(host.firstChild===two && host.lastChild===one && one.textContent==='C!','Identity')
    let failed=false
    try{list.set([a,a])}catch{failed=true}
    check(failed && host.textContent==='B!C!','Duplicate')
    list.set([a])
    external.set('?')
    check(two.textContent==='B!' && one.textContent==='A?','Cleanup')
    // Only the rows out of order move, so the others keep what the browser knows about them.
    const many=Array.from({length:1000},(_,i)=>({id:i,text:'n'+i}))
    list.set(many)
    document.body.append(host)
    const insert=host.insertBefore
    let moves=0
    host.insertBefore=(...args)=>{moves++;return insert.apply(host,args)}
    const order=(rows,label,most)=>{
      const before=new Map([...host.children].map(el=>[parseInt(el.textContent.slice(1),10),el]))
      moves=0
      list.set(rows)
      check(host.children.length===rows.length && rows.every((row,i)=>host.children[i].textContent===row.text+'?' && (!before.has(row.id) || before.get(row.id)===host.children[i])),label)
      check(most===undefined || moves===most,label+': '+moves+' moves')
    }
    const swapped=many.slice();[swapped[1],swapped[998]]=[swapped[998],swapped[1]]
    host.children[500].tabIndex=0
    host.children[500].focus()
    order(swapped,'Swap',2)
    check(document.activeElement===host.children[500],'Focus of a row that did not move')
    order(many,'Swap back',2)
    order([...many.slice(1),many[0]],'First to the end',1)
    order(many,'Last to the start',1)
    order(many.toReversed(),'Reverse',999)
    order(many,'Reverse back',999)
    order([...many.slice(0,400),{id:2000,text:'n2000'},...many.slice(401)],'Replace',1)
    order(many.slice(300,700),'Remove both ends',1)
    let seed=7
    const random=n=>(seed=seed*16807%2147483647)%n
    for(let round=0;round<60;round++) order(many.map(row=>[random(9999),row]).sort((x,y)=>x[0]-y[0]).slice(0,random(60)).map(x=>x[1]),'Random '+round)
    viewport.append(host)
    delete host.insertBefore
    list.dispose()
    const rows=Array.from({length:1000},(_,i)=>i)
    const virtual=keyedList(host,i=>i,i=>{
      const el=h('div',null,i)
      el.style.height='20px'
      return el
    },{viewport,height:100,rowHeight:20,overscan:2})
    virtual.set(rows)
    check(host.children.length===7 && viewport.scrollHeight===20000,'Top')
    const scrolled=new Promise(resolve=>viewport.addEventListener('scroll',resolve,{once:true}))
    viewport.scrollTop=20000
    await scrolled
    check(host.lastChild.textContent==='999' && host.children.length===7,'Bottom')
    virtual.set(rows.slice(0,3))
    check(host.textContent==='012' && viewport.scrollTop===0,'Shrink')
    virtual.set([])
    check(!host.childElementCount,'Empty')
    virtual.dispose()
    viewport.dispatchEvent(new Event('scroll'))
    check(!host.childElementCount && !viewport.style.height,'Dispose')
    viewport.remove()
  })
  console.log('OK · reconciliação, descarte e rolagem virtual')
  const base='http://127.0.0.1:'+server.address().port
  const payload='<b>Exemplo & teste</b>'
  const response=await page.goto(base+'/pedidos?titulo='+encodeURIComponent(payload))
  assert.equal(await page.locator('h1').textContent(),payload)
  assert.equal(await page.locator('h1 b').count(),0)
  assert.match(response.headers()['content-security-policy'],/frame-ancestors 'none'/)
  assert.equal(response.headers()['x-content-type-options'],'nosniff')
  const api=await fetch(base+'/api/pedidos')
  assert.equal((await api.json()).length,await page.locator('li').count())
  assert.equal((await fetch(base+'/api/pedidos',{method:'POST'})).status,405)
  assert.equal((await fetch(base+'/package.json')).status,404)
  console.log('OK · página, escape de HTML, API, métodos e cabeçalhos')
  const ssr=await browser.newPage({javaScriptEnabled:false})
  assert.equal((await ssr.goto(base+'/')).status(),200)
  assert.equal(await ssr.locator('b').textContent(),'00')
  await ssr.goto(base+'/pedidos/2')
  assert.equal(await ssr.locator('p').textContent(),'Aberto')
  await ssr.close()
  await page.addInitScript(()=>{
    new MutationObserver((_,observer)=>{
      const button=document.querySelector('button')
      if(button){window.originalButton=button;observer.disconnect()}
    }).observe(document,{subtree:true,childList:true})
  })
  await page.goto(base+'/pedidos/2')
  assert(await page.evaluate(()=>window.originalButton===document.querySelector('button')))
  await page.locator('button').click()
  assert.equal(await page.locator('p').textContent(),'Pago')
  await page.reload()
  assert.equal(await page.locator('p').textContent(),'Aberto')
  await page.goto(base+'/pedidos/1')
  await page.goBack()
  assert.equal(await page.locator('h1').textContent(),'Pedido #2')
  assert.equal(await page.title(),'Detalhes do pedido · Tessurix')
  for(const path of ['/unknown','/pedidos/404','/pedidos/%2f','/pedidos/%xx','/_tessurix/0.mjs'])
    assert.equal((await fetch(base+path)).status,404)
  console.log('OK · SSR sem JS, identidade do botão, hidratação, histórico e 404')
  await testFullStack(page,base)
  assert.deepEqual(errors,[])
} finally {server.close(); await browser.close()}




