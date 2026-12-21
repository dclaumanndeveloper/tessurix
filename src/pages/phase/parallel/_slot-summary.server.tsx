import { h } from '../../../runtime.js'
export default async function Summary() {
  await new Promise((r) => setTimeout(r, 10))
  return <aside>Resumo disponível</aside>
}
