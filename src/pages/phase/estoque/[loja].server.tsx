import { h, cache } from '../../../runtime.js'
// The page has no tags of its own. It follows the data that it reads.
const saldo = cache(async (loja: string) => ({ loja, lido: performance.timeOrigin + performance.now() }), {
  key: 'phase-estoque',
  revalidate: 600,
  tags: (loja) => ['estoque:' + loja],
})
export const revalidate = 600
export const title = 'Estoque'
export default async function Estoque({ params }: { params: { loja: string } }) {
  const { loja, lido } = await saldo(params.loja)
  return (
    <main>
      <h1>Estoque {loja}</h1>
      <p>{lido}</p>
    </main>
  )
}
