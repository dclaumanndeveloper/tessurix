import {auth} from '../../../../ssr/auth.mjs'
import {connectStore} from '../../../../ssr/store.mjs'
export const dynamic='force-dynamic'
let session
export async function GET(request){
  if(!process.env.TESSURIX_BENCH_ACCOUNTS || !process.env.TESSURIX_TEST_CONTAINER) return new Response(null,{status:404})
  if(!session){
    const redis=connectStore(process.env.TESSURIX_REDIS_URL)
    await new Promise((resolve,reject)=>{redis.once('ready',resolve);redis.once('error',reject)})
    session=auth({accounts:JSON.parse(process.env.TESSURIX_BENCH_ACCOUNTS),
    redis,sso:null})
  }
  const name=await session.identify({headers:{cookie:request.headers.get('cookie')??''}})
  return Response.json({name},{status:name?200:401,headers:{'Cache-Control':'no-store'}})
}

