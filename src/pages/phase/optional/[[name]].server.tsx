import { h } from '../../../runtime.js'
export default function Optional({ params }: { params: { name?: string } }) {
  return (
    <main>
      {params.name ?? 'visitante'}
      <a href="/phase/details">Detalhes</a>
    </main>
  )
}
