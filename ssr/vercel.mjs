import {createApplication} from '../application.mjs'
import {keepAlive} from './alive.mjs'
// The contract of waitUntil in @vercel/functions, which would bring more than 20 packages.
const waitUntil=promise=>globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.waitUntil?.(promise)

const env=process.env
const origin=env.TESSURIX_ORIGIN || (env.VERCEL_URL && 'https://'+env.VERCEL_URL)
if(!origin || new URL(origin).origin!==origin || !origin.startsWith('https://')){
  throw Error('Configure TESSURIX_ORIGIN with an HTTPS origin')
}
if((env.TESSURIX_ACCOUNTS || env.TESSURIX_ACCOUNT || env.TESSURIX_SSO) && !env.TESSURIX_REDIS_URL){
  throw Error('Tessurix authentication on Vercel requires shared Redis')
}
keepAlive()
const app=await createApplication({origin,waitUntil})
export default app.listeners('request')[0]

