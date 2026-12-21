import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
export const dynamic='force-dynamic'
async function OrderSummary(){
  const entries=(await readFile(resolve(process.cwd(),'orders.txt'),'utf8')).trim().split(/\r?\n/)
  return <p>{entries.length} pedidos no relatório</p>
}
export default function Page(){
  return <main><h1>Relatório</h1><OrderSummary/></main>
}

