import { h, signal } from '../../runtime.js'
import type { PageProps } from '../../page.js'
export const title = 'Detalhes do pedido · Tessurix'
export function exists({params}: PageProps): boolean {
  return params.id === '1' || params.id === '2'
}
export default function Details({params}: PageProps): HTMLElement {
  const paid = signal(params.id === '1')
  return <main><h1>Pedido #{params.id ?? ''}</h1>
    <p>{paid.bind(value=>value?'Pago':'Aberto')}</p>
    <button type="button" onClick={()=>paid.set(!paid.get())}>Alternar status</button>
  </main>
}

