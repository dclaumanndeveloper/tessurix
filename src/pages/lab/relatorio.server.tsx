import {h} from '../../runtime.js'
import {OrderSummary} from '../../components/summary.server.js'
export const stylesheet=false
export const title='Relatório'
export default async function Report():Promise<HTMLElement>{
  return <main><h1>Relatório</h1>{await OrderSummary()}</main>
}
