import { h } from '../../../runtime.js'
import Counter from '../counter.client.js'
export default async function Dashboard() {
  await new Promise((r) => setTimeout(r, 120))
  return (
    <main>
      <h1>Visão geral</h1>
      <Counter label="Itens" initial={1} />
    </main>
  )
}
