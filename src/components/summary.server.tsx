import {readFile} from 'node:fs/promises'
import {h} from '../runtime.js'
export async function OrderSummary():Promise<HTMLElement>{
  const entries=(await readFile('orders.txt','utf8')).trim().split(/\r?\n/)
  return <p>{entries.length} pedidos no relatório</p>
}
