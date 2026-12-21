import { h, signal } from '../runtime.js'
export const title = 'Pedidos'
export const stylesheet = false
export default function Orders(): HTMLElement {
  const count = signal(0)
  return <main><h1>Pedidos</h1>
    <button type="button" onClick={()=>count.set(count.get()+1)}>Adicionar</button>
    <b>{count.bind(String)}</b>
    <ul>{Array.from({length:1000},(_,i)=><li><strong>{i+1}</strong><span>{' Cliente '+(100000+i)}</span></li>)}</ul>
  </main>
}
