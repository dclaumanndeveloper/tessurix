import {actions} from './actions.server.mjs'
import {createApp} from './tessurix-server.mjs'
import {loadRoutes} from './ssr/routes.mjs'
import {connectStore} from './ssr/store.mjs'

export async function createApplication({origin,waitUntil}={}){
  const redis=connectStore(process.env.TESSURIX_REDIS_URL)
  return createApp({
    demoAssets:true,actions,origin,redis,router:await loadRoutes(redis,waitUntil),
    api:{'/api/pedidos':()=>[{id:1,status:'Pago'},{id:2,status:'Aberto'}]}
  })
}
