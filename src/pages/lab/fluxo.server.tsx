import {h} from '../../runtime.js'
export const title='Fluxo'
export const stylesheet=false
export default async function* Stream(){
  yield <main><h1>Fluxo</h1></main>
  await new Promise(resolve=>setTimeout(resolve,120))
  yield <p>Dados recebidos</p>
}
export const stream=true
