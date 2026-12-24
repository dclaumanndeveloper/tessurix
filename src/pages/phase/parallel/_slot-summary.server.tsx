import { h } from '../../../runtime.js'
import Counter from '../counter.client.js'
export default async function Summary() {
  await new Promise((r) => setTimeout(r, 10))
  return (
    <aside>
      Resumo disponível
      <Counter label="Resumo" initial={0} />
    </aside>
  )
}
