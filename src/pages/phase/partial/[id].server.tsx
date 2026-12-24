import { h, type ServerProps } from '../../../runtime.js'
import Counter from '../counter.client.js'

export const title = 'Preferências do painel'

export function staticShell() {
  return (
    <header>
      <h1>{title}</h1>
      <Counter label="Cliques" initial={0} />
    </header>
  )
}

export default function Preferences({ params, cookies }: ServerProps<{ id: string }>) {
  return (
    <main>
      <h2>Painel {params.id}</h2>
      <output>{cookies.get('phaseColor') ?? 'sem preferência'}</output>
      <a href="/phase">Voltar</a>
    </main>
  )
}
