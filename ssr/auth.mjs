import {randomBytes,createHash,timingSafeEqual,scrypt,createCipheriv,createDecipheriv} from 'node:crypto'
import {promisify} from 'node:util'
import {readFileSync,readdirSync} from 'node:fs'
import {newSecret,totp} from './totp.mjs'
import {oidcMiddleware} from './oidc.mjs'
import {canonicalPath} from './patterns.mjs'

const derive=promisify(scrypt)
const options={N:32768,r:8,p:3,maxmem:64*1024*1024}
const digest=value=>createHash('sha256').update(value).digest('hex')
const validName=name=>typeof name==='string' && /^[\w.-]{1,64}$/.test(name)
export {newSecret}
export const factor=(_name,secret)=>totp(secret)
export async function accountFor(name,password,secret){
  if(!validName(name)||password.length<14||password.length>256||!secret) throw Error('Invalid account')
  const salt=randomBytes(16).toString('hex')
  const keys=await derive(password,salt,96,options)
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',keys.subarray(64),iv)
  cipher.setAAD(Buffer.from(name))
  const encrypted=Buffer.concat([iv,cipher.update(secret,'utf8'),cipher.final(),cipher.getAuthTag()])
  return {name,salt,hash:keys.subarray(0,64).toString('hex'),factor:encrypted.toString('base64')}
}
function openFactor(account,keys){
  const bytes=Buffer.from(account.factor,'base64')
  const cipher=createDecipheriv('aes-256-gcm',keys.subarray(64),bytes.subarray(0,12))
  cipher.setAAD(Buffer.from(account.name))
  cipher.setAuthTag(bytes.subarray(-16))
  return factor(account.name,Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString())
}
export function readAccounts(){
  const config=process.env.TESSURIX_ACCOUNTS||process.env.TESSURIX_ACCOUNT
  if(config) return [JSON.parse(config)].flat()
  const read=file=>JSON.parse(readFileSync(file,'utf8'))
  const folder=process.env.TESSURIX_USERS_DIR||'.tessurix/users'
  try{return readdirSync(folder).filter(f=>f.endsWith('.json')).map(f=>read(folder+'/'+f))}
  catch(error){if(error.code!=='ENOENT') throw error;return []}
}
export function auth({redis,account,accounts=account?[account]:readAccounts(),origin,idle=1800,lifetime=28800,
  now=Date.now,sso=process.env.TESSURIX_SSO?JSON.parse(process.env.TESSURIX_SSO):null,protectedPaths=[],builtIn=true,plain=path=>path}={}){
  const users=new Map()
  for(const user of accounts){
    if(!validName(user.name)||users.has(user.name)||!user.factor||!/^[a-f0-9]{128}$/.test(user.hash))
      throw Error('Invalid or duplicate account. Provision MFA with pnpm auth:init')
    users.set(user.name,user)
  }
  const secure=origin?.startsWith('https:')
  if(origin && !secure && !['localhost','127.0.0.1'].includes(new URL(origin).hostname)) throw Error('HTTPS required')
  const cookie=secure?'__Host-tessurix':'tessurixSession'
  const prefix='tessurix:auth:'+digest(JSON.stringify([process.env.TESSURIX_CACHE_NAMESPACE??'local',sso?.issuer,sso?.clientId]))+':'
  const local=new Map()
  function get(key){
    const entry=local.get(key)
    if(entry && entry.until>now()) return entry.value
    local.delete(key)
  }
  function put(key,value,ttl){
    if(local.size>=4096){
      for(const k of local.keys()) get(k)
      if(local.size>=4096 && !local.has(key)) throw Error('Storage limit')
    }
    local.set(key,{value,until:now()+ttl*1000})
  }
  const once={
    async save(id,value,ttl){
      const k=prefix+'one:'+digest(id)
      if(redis) return await redis.set(k,value,'EX',ttl,'NX')==='OK'
      if(get(k)!==undefined) return false
      put(k,value,ttl)
      return true
    },
    async take(id){
      const k=prefix+'one:'+digest(id)
      if(redis) return redis.getdel(k)
      const value=get(k)
      local.delete(k)
      return value
    }
  }
  function keyFor(req){
    const value=req.headers.cookie?.split(/;\s*/).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)
    return value && /^[a-f0-9]{64}$/.test(value)?prefix+'session:'+digest(value):null
  }
  function issue(res,value,age){
    res.appendHeader('Set-Cookie',cookie+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':''))
  }
  async function revoke(req){
    const key=keyFor(req)
    if(key) redis?await redis.del(key):local.delete(key)
  }
  function version(name){
    const user=users.get(name)
    return user?digest(JSON.stringify([name,user.hash,user.factor,sso?.acr,sso?.subjects])):null
  }
  async function establish(req,res,name){
    if(!users.has(name)) throw Error('Unmapped account')
    await revoke(req)
    const token=randomBytes(32).toString('hex')
    const key=prefix+'session:'+digest(token)
    const value=JSON.stringify({name,expires:now()+lifetime*1000,version:version(name)})
    if(redis) await redis.set(key,value,'EX',idle)
    else put(key,value,idle)
    issue(res,token,lifetime)
  }
  async function identify(req){
    const key=keyFor(req)
    if(!key) return null
    const value=redis?await redis.getex(key,'EX',idle):get(key)
    if(!value) return null
    const record=JSON.parse(value)
    if(!users.has(record.name)||record.version!==version(record.name)||!(record.expires>now())){
      await revoke(req)
      return null
    }
    if(!redis) put(key,value,idle)
    return record.name
  }
  async function permit(req,name){
    const key=prefix+'attempts:'+digest(JSON.stringify([req.socket.remoteAddress,name]))
    if(redis){
      const n=await redis.eval("local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",1,key)
      return n<=5
    }
    const count=get(key)??0
    if(count>=5) return false
    if(count===0) put(key,1,60)
    else local.get(key).value++
    return true
  }
  const actions={
    login:{
      authorize:()=>true,
      validate:x=>validName(x?.name) && typeof x.password==='string' && x.password.length<=256 &&
        (x.code===undefined||typeof x.code==='string' && x.code.length<=12),
      async run(input,req,res){
        const deny=status=>{res.statusCode=status;return {ok:false}}
        if(!users.size) return deny(503)
        const user=users.get(input.name)
        if(!await permit(req,user?.name??null)) return deny(429)
        const keys=await derive(input.password,user?.salt??'0'.repeat(32),96,options)
        if(!timingSafeEqual(keys.subarray(0,64),Buffer.from(user?.hash??'0'.repeat(128),'hex')) ||
          !user || !/^\d{6}$/.test(input.code??'')) return deny(401)
        const timestamp=now()
        const delta=openFactor(user,keys).validate({token:input.code,timestamp,window:1})
        if(delta===null) return deny(401)
        const step=Math.floor(timestamp/30000)+delta
        if(!await once.save('otp:'+user.name+':'+step,'used',120)) return deny(401)
        await establish(req,res,user.name)
        return {ok:true}
      }
    },
    logout:{
      authorize:()=>true,validate:()=>true,
      async run(_,req,res){
        await revoke(req)
        issue(res,'',0)
        return {ok:true}
      }
    }
  }
  const oidc=oidcMiddleware({sso,origin,once,establish,users})
  // accounts = false: these addresses belong to the project.
  if(!builtIn && (protectedPaths.length||sso)) throw Error('protectedPaths and TESSURIX_SSO need the accounts of the framework: remove accounts = false')
  const protectedRoutes=[...(builtIn?['/conta','/api/me']:[]),...protectedPaths]
  // plain(path): without the language of i18n.
  const isProtected=path=>[path,plain(path)].some(own=>protectedRoutes.some(p=>own===p||own.startsWith(p+'/')))
  async function guard(ctx,next){
    if(sso && ctx.path.startsWith('/auth/')) return oidc(ctx)
    // /%61dmin and /admin are the same page for a catch-all route.
    const path=canonicalPath(ctx.path)
    if(isProtected(path)){
      try{ctx.user=await identify(ctx.req)}
      catch{return ctx.send('text/plain','Sessão indisponível',503)}
      if(!ctx.user) return ctx.send('text/plain','Login necessário',401)
    }
    return next()
  }
  return {actions:builtIn?actions:{},guard,identify,isProtected,ssoEnabled:Boolean(sso)}
}

