import {absent,missing} from './optional.mjs'
import {withBase} from './base.mjs'
const oidc=await import('openid-client').catch(absent)

export function oidcMiddleware({sso,origin,once,establish,users}){
  if(!sso) return ({send})=>send('text/plain','SSO não configurado',404)
  if(!oidc) throw missing('openid-client','TESSURIX_SSO')
  const {issuer,clientId,clientSecret,acr,subjects}=sso
  const localTest=process.env.NODE_ENV==='test' && /^http:\/\/127\.0\.0\.1:\d+$/.test(issuer)
  if(!localTest && (!issuer?.startsWith('https://')||!origin?.startsWith('https://'))) throw Error('SSO requires HTTPS')
  if(!clientId||!clientSecret||!acr||!subjects||!Object.keys(subjects).length||
    Object.values(subjects).some(name=>!users.has(name))) throw Error('Invalid SSO configuration')
  let config
  async function discover(){
    const execute=localTest?[oidc.allowInsecureRequests]:[]
    const client=await oidc.discovery(new URL(issuer),clientId,{client_secret:clientSecret},
      oidc.ClientSecretBasic(clientSecret),{execute,timeout:5})
    oidc.enableNonRepudiationChecks(client)
    return client
  }
  return async({req,res,path,send})=>{
    if(req.method!=='GET') return send('text/plain','Método inválido',405)
    if(!['/auth/sso','/auth/callback'].includes(path)) return send('text/plain','Página não encontrada',404)
    const base=origin??'http://127.0.0.1:'+req.socket.localPort
    if(req.headers.host!==new URL(base).host) return send('text/plain','Origem inválida',403)
    const redirect_uri=base+withBase('/auth/callback')
    const cookie=localTest?'tessurixOidc':'__Host-tessurixOidc'
    const flags='; Path=/; HttpOnly; SameSite=Lax'+(localTest?'':'; Secure')
    try{
      config??=await discover()
      if(path==='/auth/sso'){
        const verifier=oidc.randomPKCECodeVerifier()
        const state=oidc.randomState(),nonce=oidc.randomNonce(),handle=oidc.randomState()
        const url=oidc.buildAuthorizationUrl(config,{redirect_uri,scope:'openid',response_type:'code',
          code_challenge_method:'S256',code_challenge:await oidc.calculatePKCECodeChallenge(verifier),
          state,nonce,acr_values:acr})
        if(!await once.save('sso:'+handle,JSON.stringify({verifier,state,nonce}),300)) throw Error()
        res.setHeader('Set-Cookie',cookie+'='+handle+flags+'; Max-Age=300')
        return res.writeHead(302,{Location:url.href}).end()
      }
      const handle=req.headers.cookie?.split(/;\s*/).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)
      const saved=handle && await once.take('sso:'+handle)
      if(!saved) throw Error()
      const {verifier,state,nonce}=JSON.parse(saved)
      const tokens=await oidc.authorizationCodeGrant(config,new URL(withBase(req.url),base),
        {expectedState:state,expectedNonce:nonce,pkceCodeVerifier:verifier,idTokenExpected:true})
      const claims=tokens.claims()
      if(claims?.iss!==issuer||claims.acr!==acr||!Object.hasOwn(subjects,claims.sub)) throw Error()
      await establish(req,res,subjects[claims.sub])
      res.appendHeader('Set-Cookie',cookie+'='+flags+'; Max-Age=0')
      const next=withBase('/conta')
      return send('text/html','<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url='+next+'"><a href="'+next+'">Continuar</a>')
    }catch{return send('text/plain','SSO indisponível ou identidade não autorizada',403)}
  }
}


