import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {mkdir,rm,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {generateKeyPair,exportJWK,SignJWT} from 'jose'
import {calculatePKCECodeChallenge} from 'openid-client'
import {accountFor,auth,newSecret,factor} from './ssr/auth.mjs'
import {remarkInclude} from './ssr/mdx-docs.mjs'
import {invertBy,unset} from './dist/small/lodash-object.js'
import {createApp} from './tessurix-server.mjs'

process.env.NODE_ENV='test'
for(const key of ['TESSURIX_ORIGIN','TESSURIX_REDIS_URL','TESSURIX_SSO','TESSURIX_ACCOUNTS','TESSURIX_ACCOUNT']) delete process.env[key]
const checks=[]
function check(value,label){
  assert(value,label)
  checks.push(label)
}
async function listen(server){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return 'http://127.0.0.1:'+server.address().port
}
const random=()=>randomBytes(24).toString('hex')
const password=random(),seed=newSecret()
// Appendix B of RFC 6238, in 6 digits.
const rfc=factor('rfc','GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')
check([[59,'287082'],[1111111109,'081804'],[1111111111,'050471'],[1234567890,'005924'],[2000000000,'279037'],[20000000000,'353130']]
  .every(([time,code])=>rfc.generate({timestamp:time*1000})===code),'Códigos TOTP da RFC 6238')
check([-60,-30,0,30,60].map(d=>rfc.validate({token:'050471',timestamp:(1111111111+d)*1000,window:1})).join()===',1,0,-1,' &&
  ['05047','0504710','abcdef',''].every(token=>rfc.validate({token,timestamp:1111111111000})===null),'Janela e formato do código TOTP')
const alice=await accountFor('alice',password,seed)
const bob=await accountFor('bob',random(),newSecret())
const accounts=[alice,bob]
assert.throws(()=>auth({accounts:[alice,alice]}),/duplicate/)
assert.throws(()=>auth({account:{name:'legacy'}}),/Provision/)
check(!JSON.stringify(accounts).includes(seed),'TOTP não armazenado em claro')
const clientId='tessurix-test',clientSecret=random(),acr='urn:tessurix:fixture:mfa'
const pair=await generateKeyPair('RS256')
const unrelated=await generateKeyPair('RS256')
const jwk={...await exportJWK(pair.publicKey),kid:'local',alg:'RS256',use:'sig'}
const codes=new Map()
let scenario='valid',exchanges=0
const provider=createServer(async(req,res)=>{
  const url=new URL(req.url,issuer)
  function json(obj,status=200){
    res.writeHead(status,{'content-type':'application/json'})
    res.end(JSON.stringify(obj))
  }
  if(url.pathname==='/.well-known/openid-configuration') return json({
    issuer,authorization_endpoint:issuer+'/authorize',token_endpoint:issuer+'/token',
    jwks_uri:issuer+'/keys',response_types_supported:['code'],subject_types_supported:['public'],
    id_token_signing_alg_values_supported:['RS256'],code_challenge_methods_supported:['S256']
  })
  if(url.pathname==='/keys') return json({keys:[jwk]})
  if(url.pathname==='/authorize'){
    const params=Object.fromEntries(url.searchParams)
    if(params.client_id!==clientId||params.redirect_uri!==base+'/auth/callback'||params.acr_values!==acr||
      params.code_challenge_method!=='S256'||!params.nonce) return json({},400)
    const code=random()
    codes.set(code,params)
    const callback=new URL(params.redirect_uri)
    callback.searchParams.set('code',code)
    callback.searchParams.set('state',scenario==='state'?random():params.state)
    return res.writeHead(302,{Location:callback.href}).end()
  }
  if(url.pathname==='/token'){
    let body=''
    for await(const chunk of req) body+=chunk
    const data=new URLSearchParams(body)
    const params=codes.get(data.get('code'))
    codes.delete(data.get('code'))
    const basic=req.headers.authorization??''
    const [id,secret]=Buffer.from(basic.slice(6),'base64').toString().split(':').map(decodeURIComponent)
    if(!params||!basic.startsWith('Basic ')||id!==clientId||secret!==clientSecret||
      data.get('redirect_uri')!==params.redirect_uri ||
      await calculatePKCECodeChallenge(data.get('code_verifier'))!==params.code_challenge)
      return json({error:'invalid_grant'},400)
    exchanges++
    const id_token=await new SignJWT({nonce:scenario==='nonce'?random():params.nonce,
      acr:scenario==='weak'?'single':acr,email:'alice@example.invalid'})
      .setSubject(scenario==='unlinked'?'unlinked':'id-1')
      .setIssuer(scenario==='issuer'?'https://other.invalid':issuer).setAudience(scenario==='audience'?'different':clientId)
      .setIssuedAt().setExpirationTime('2m').setProtectedHeader({alg:'RS256',kid:'local'}).sign(scenario==='signature'?unrelated.privateKey:pair.privateKey)
    return json({token_type:'Bearer',access_token:random(),id_token,expires_in:120})
  }
  return json({},404)
})
const issuer=await listen(provider)
const sso={issuer,clientId,clientSecret,acr,subjects:{'id-1':'alice'}}
const server=createApp({identity:{accounts,sso},protectedPaths:['/painel'],
  api:{'/painel':(_,ctx)=>({name:ctx.user})}})
const base=await listen(server)
let browser
try{
  check((await fetch(base+'/painel')).status===401,'Rota adicional protegida pelo framework')
  const loginPage=await fetch(base+'/login')
  check(loginPage.headers.get('x-frame-options')==='DENY','Header X-Frame-Options DENY')
  check((loginPage.headers.get('permissions-policy')??'').includes('camera=()'),'Header Permissions-Policy restritivo')
  check(loginPage.headers.get('x-content-type-options')==='nosniff','Header X-Content-Type-Options nosniff')
  check(unset(JSON.parse('{"__proto__":{},"a":{}}'),['a','__proto__','toString'])===false && typeof ({}).toString==='function','unset bloqueia __proto__ em passos intermediarios')
  check(Object.getPrototypeOf(invertBy({a:'__proto__'}))===Object.prototype,'invertBy protege prototipo')
  const docsRoot=resolve('.tessurix-mdx-test-tmp')
  await mkdir(resolve(docsRoot,'docs'),{recursive:true})
  await writeFile(resolve(docsRoot,'.env'),'SECRET=1\n')
  try{
    const runInclude=async(target)=>{
      const tree={type:'root',children:[{type:'mdxJsxFlowElement',name:'include',attributes:[],children:[{type:'text',value:target}]}]}
      const plugin=remarkInclude({files:[]},()=>({type:'root',children:[]}),docsRoot)
      await plugin(tree,{path:resolve(docsRoot,'docs/index.mdx'),data:{}})
    }
    await assert.rejects(()=>runInclude('../../package.json'),/não é permitido/)
    await assert.rejects(()=>runInclude('../.env'),/não é permitido/)
    check(true,'remarkInclude bloqueia traversal fora da raiz e .env')
  }finally{await rm(docsRoot,{recursive:true,force:true})}
  const manual={redirect:'manual'}
  for(scenario of ['state','nonce','audience','issuer','signature','weak','unlinked','valid']){
    const start=await fetch(base+'/auth/sso',manual)
    assert.equal(start.status,302)
    const cookie=start.headers.get('set-cookie').split(';')[0]
    const authz=await fetch(start.headers.get('location'),manual)
    assert.equal(authz.status,302)
    const callback=authz.headers.get('location')
    const finish=await fetch(callback,{headers:{cookie}})
    if(scenario!=='valid'){
      check(finish.status===403 && !finish.headers.has('set-cookie'),'SSO recusado · '+scenario)
      continue
    }
    assert.equal(finish.status,200)
    const session=finish.headers.getSetCookie()[0].split(';')[0]
    const me=await fetch(base+'/api/me',{headers:{cookie:session}})
    check((await me.json()).name==='alice','Identidade vinculada por emissor e subject')
    check((await fetch(callback,{headers:{cookie}})).status===403,'Callback de uso único')
  }
  check(exchanges===7,'PKCE validado e state verificado antes da troca')
  const credentials={name:alice.name,password,code:factor(alice.name,seed).generate()}
  const login=()=>fetch(base+'/_actions/login',{method:'POST',
    headers:{origin:base,'content-type':'application/json','x-tessurix-action':'1'},body:JSON.stringify(credentials)})
  const statuses=(await Promise.all([login(),login()])).map(r=>r.status).sort()
  check(statuses.join(',')==='200,401','Segundo fator aceito uma única vez em concorrência')
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
  const page=await browser.newPage()
  page.setDefaultTimeout(8000)
  await page.goto(base+'/login')
  await page.getByRole('link',{name:'Entrar com SSO'}).click()
  await page.waitForURL(base+'/conta')
  check((await (await page.request.get(base+'/api/me')).json()).name==='alice','SSO completo no Edge')
  await page.getByRole('button',{name:'Sair'}).click()
  await page.waitForURL(base+'/login')
  check((await page.request.get(base+'/api/me')).status()===401,'Logout da sessão local após SSO')
  console.log('OK',checks)
  await writeFile('security-results.json',JSON.stringify({provider:'local synthetic OIDC',checks},null,2))
}finally{await browser?.close();server.close();provider.close()}



