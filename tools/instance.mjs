import {fork} from 'node:child_process'
import {once} from 'node:events'
export async function startTessurix(extra={}){
  const child=fork('server.mjs',[],{windowsHide:true,env:{...process.env,PORT:'0',NODE_ENV:'production',...extra}})
  try{
    const [{port}]=await once(child,'message',{signal:AbortSignal.timeout(12000)})
    return {child,url:'http://127.0.0.1:'+port,close:()=>child.kill()}
  }catch(e){child.kill();throw e}
}

