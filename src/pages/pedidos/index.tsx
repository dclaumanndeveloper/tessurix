import { h } from '../../runtime.js'
import type { PageProps } from '../../page.js'
export const title = 'Pedidos · Tessurix'
export default function Orders({query}: PageProps): HTMLElement {
  const orders = [{id:1,status:'Pago'},{id:2,status:'Aberto'}]
  return <main><h1>{query.get('titulo') ?? 'Pedidos'}</h1>
    <ul>{orders.map(order=><li>#{order.id} · {order.status}</li>)}</ul>
  </main>
}

