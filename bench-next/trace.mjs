import {registerHooks} from 'node:module'
import {appendFileSync} from 'node:fs'

// Benchmark only. Instrument production modules in memory, never edit dependencies.
globalThis.__isrTime=(start,key,ok)=>{
  const ms=performance.now()-start
  appendFileSync(process.env.ISR_TRACE,JSON.stringify({at:Date.now(),ms,key,ok,pid:process.pid})+'\n')
}
registerHooks({load(url,context,next){
  const result=next(url,context)
  if(!result.source) return result
  if(url.endsWith('/ssr/store.mjs')){
    const source=String(result.source).replace('const refresh=Promise.resolve().then(produce)', 'const t0=performance.now();const refresh=Promise.resolve().then(produce)')
      .replace(').catch(()=>console.error(\'ISR refresh',").then(ok=>globalThis.__isrTime(t0,'/lab/catalogo',ok===1)).catch(()=>console.error('ISR refresh")
    return {...result,source}
  }
  if(/\/next\/dist\/(server\/response-cache\/index|compiled\/next-server\/app-page[^/]*\.runtime\.prod)\.js$/.test(url)){
    const source=String(result.source).replace(/async handleRevalidate\(([^)]*)\)\s*\{/g,
      'async handleRevalidate(...args){const start=performance.now();const result=await this.__originalRevalidate(...args);if(args[0]?.includes("catalogo")) globalThis.__isrTime(start,args[0],!!result?.cacheControl);return result} async __originalRevalidate($1){')
    return {...result,source}
  }
  return result
}})

