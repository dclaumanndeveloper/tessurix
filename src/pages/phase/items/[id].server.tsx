import { h } from '../../../runtime.js'
export const revalidate = 300
export const tags = ['itens']
export function generateStaticParams() {
  return [{ id: 'um' }, { id: 'dois' }]
}
export default function Item({ params }: { params: { id: string } }) {
  return (
    <main>
      <h1>{params.id}</h1>
      <output>{Date.now()}</output>
    </main>
  )
}
