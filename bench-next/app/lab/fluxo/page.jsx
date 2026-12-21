import {Suspense} from 'react'
export const dynamic='force-dynamic'
async function Data(){
  await new Promise(resolve=>setTimeout(resolve,120))
  return <p>Dados recebidos</p>
}
export default function Page(){
  return <><main><h1>Fluxo</h1></main><Suspense fallback={null}><Data/></Suspense></>
}
