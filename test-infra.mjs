import {loadRoutes} from './ssr/routes.mjs'
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {randomBytes} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import Redis from 'ioredis'
import {startTessurix} from './tools/instance.mjs'
import {accountFor,auth,newSecret,factor} from './ssr/auth.mjs'
import {pipeline} from './ssr/middleware.mjs'
import {sharedPage} from './ssr/store.mjs'

assert(/^[0-9a-f]{64}$/.test(process.env.TESSURIX_TEST_CONTAINER) && new URL(process.env.TESSURIX_REDIS_URL).hostname==='127.0.0.1')
const username='fixture',password=randomBytes(24).toString('hex')
const secrets=[newSecret(),newSecret(),newSecret()]
const users=await Promise.all([username,'second','browser'].map((name,i)=>accountFor(name,password,secrets[i])))
const account=users[0]
const input=i=>({name:users[i].name,password,code:factor(users[i].name,secrets[i]).generate()})
const env={TESSURIX_ACCOUNTS:JSON.stringify(users),TESSURIX_ORIGIN:'',TESSURIX_SSO:''}
const client=new Redis(process.env.TESSURIX_REDIS_URL)
const apps=[]
let browser
try{
  for(let i=0;i<2;i++) apps.push(await startTessurix(env))
  const [a,b]=apps.map(x=>x.url)
  const catalog=async url=>{
    const r=await fetch(url+'/lab/catalogo')
    return {cache:r.headers.get('x-tessurix-cache'),html:await r.text()}
  }
  for(const url of [a,b]){
    for(let i=0;i<20 && (await catalog(url)).cache!=='HIT';i++) await delay(100)
  }
  const old=await catalog(a)
  assert.equal(old.cache,'HIT')
  const keys=await client.keys('tessurix:page:*')
  const key=keys.find(k=>!k.endsWith(':lock'))
  assert(key)
  await client.hset(key,'created',0)
  // The artificial expiry modifies Redis outside the normal regeneration path.
  await delay(1050)
  const batch=await Promise.all(Array.from({length:16},(_,i)=>catalog(i%2?a:b)))
  assert(batch.some(r=>r.cache==='STALE'))
  for(let i=0;i<30 && (await catalog(a)).cache!=='HIT';i++) await delay(50)
  const next=await catalog(a)
  assert.equal(next.cache,'HIT')
  assert.notEqual(next.html,old.html)
  assert.deepEqual(await catalog(b),next)
  let count=0
  const render=async()=>{count++;await delay(20);return 'regenerated'}
  const shared=sharedPage(client,'isolated-'+password,'original',0,60,render)
  await Promise.all(Array.from({length:32},shared))
  await delay(80)
  assert.equal((await shared()).body,'regenerated')
  assert.equal(count,1)
  console.log('OK · 2 processos, 16 leituras ISR e uma regeneração para 32 leituras concorrentes')

  const router=await loadRoutes(client)
  const item=async host=>(await fetch(host+'/phase/items/um')).text()
  const firstItem=await item(a)
  assert.equal(await item(b),firstItem)
  await router.revalidateTag('itens')
  const changed=await item(b)
  assert.notEqual(changed,firstItem)
  assert.equal(await item(a),changed)
  await delay(5)
  await router.revalidatePath('/phase/items/um')
  const newer=await item(a)
  assert.notEqual(newer,changed)
  assert.equal(await item(b),newer)
  // Nobody declared the tag in the page: the process that rendered it tells the others.
  const stock=async(host,loja)=>(await fetch(host+'/phase/estoque/'+loja)).text()
  const [centro,norte]=[await stock(a,'centro'),await stock(a,'norte')]
  assert.equal(await stock(b,'centro'),centro)
  await router.revalidateTag('estoque:centro')
  const fresh=await stock(b,'centro')
  assert.notEqual(fresh,centro)
  assert.equal(await stock(a,'centro'),fresh)
  assert.equal(await stock(b,'centro'),fresh)
  assert.equal(await stock(b,'norte'),norte)
  // With a profile, both processes still send the old page while the new one is made.
  await router.revalidateTag('estoque:centro','max')
  assert.deepEqual([await stock(a,'centro'),await stock(b,'centro')],[fresh,fresh])
  let late=fresh
  for(let i=0;i<40&&(late=await stock(a,'centro'))===fresh;i++) await delay(50)
  assert.notEqual(late,fresh)
  for(let i=0;i<40&&(await stock(b,'centro'))!==late;i++) await delay(50)
  assert.equal(await stock(b,'centro'),late)
  assert.equal(await stock(b,'norte'),norte)
  console.log('OK · invalidação distribuída por caminho e tag')
  const post=(base,action,input,cookie='')=>fetch(base+'/_actions/'+action,{method:'POST',
    headers:{origin:base,'x-tessurix-action':'1','content-type':'application/json',cookie},body:JSON.stringify(input)})
  const me=(base,cookie)=>fetch(base+'/api/me',{headers:{cookie}})
  assert.equal((await me(a,'')).status,401)
  assert.equal((await fetch(a+'/conta')).status,401)
  assert.equal((await post(a,'login',{name:username,password:'wrong'})).status,401)
  assert.equal((await post(a,'login',{name:username,password})).status,401)
  const first=input(0)
  const login=await post(a,'login',first)
  assert.equal((await post(b,'login',first)).status,401)
  assert.equal(login.status,200)
  const raw=login.headers.get('set-cookie')
  assert.match(raw,/HttpOnly; SameSite=Strict/)
  const cookie=raw.split(';')[0]
  const result=await me(b,cookie)
  assert.equal(result.headers.get('cache-control'),'no-store')
  assert.equal((await result.json()).name,username)
  const rotate=await post(b,'login',input(1),cookie)
  const renewed=rotate.headers.get('set-cookie').split(';')[0]
  assert.notEqual(renewed,cookie)
  assert.equal((await (await me(a,renewed)).json()).name,'second')
  assert.equal((await me(a,cookie)).status,401)
  assert.equal((await post(a,'logout',{},renewed)).status,200)
  assert.equal((await me(b,renewed)).status,401)
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
  const page=await browser.newPage()
  page.setDefaultTimeout(6000)
  await page.goto(a+'/login')
  await page.waitForFunction(()=>performance.getEntriesByName('tessurix:boot').length)
  await page.getByLabel('Usuário').fill('browser')
  await page.getByLabel('Senha').fill(password)
  await page.getByLabel('Código do autenticador').fill(input(2).code)
  await page.getByRole('button',{name:'Entrar'}).click()
  await page.waitForURL(a+'/conta')
  await page.getByRole('button',{name:'Sair'}).click()
  await page.waitForURL(a+'/login')
  assert.equal((await page.request.get(b+'/api/me')).status(),401)
  const limited=await post(a,'login',{name:username,password:'wrong'})
  assert.equal(limited.status,401)
  assert.equal((await post(b,'login',{name:username,password})).status,429)

  let now=90000
  const session=auth({account,idle:2,lifetime:3,now:()=>now})
  const req={headers:{},socket:{remoteAddress:'local'}}
  const res={appendHeader:(_,value)=>req.headers.cookie=value.split(';')[0]}
  const localLogin=()=>session.actions.login.run({name:username,password,code:factor(username,secrets[0]).generate({timestamp:now})},req,res)
  await localLogin()
  now+=1500
  assert.equal(await session.identify(req),username)
  now+=1600
  assert.equal(await session.identify(req),null)
  now+=30000
  await localLogin()
  now+=2100
  assert.equal(await session.identify(req),null)
  const ctx={res:{writableEnded:true}}
  await assert.rejects(pipeline([async(_,next)=>{await next();await next()}],ctx,()=>{}),/twice/)
  client.disconnect()
  const outage=auth({account,redis:client})
  const status=await outage.guard({path:'/api/me',req,send:(_,__,code)=>code},()=>200)
  assert.equal(status,503)
  assert.equal((await shared()).cache,'BYPASS')
  console.log('OK · login no Edge, renovação, logout cruzado, limite, expiração, middleware e indisponibilidade')
}finally{
  client.disconnect()
  for(const app of apps) app.close()
  await browser?.close()
}



