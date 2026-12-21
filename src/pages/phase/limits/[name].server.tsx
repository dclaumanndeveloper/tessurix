import { h, type ServerProps } from '../../../runtime.js'
export default function Limits({ params, notFound, redirect }: ServerProps) {
  if (params.name === 'missing') notFound()
  if (params.name === 'go') redirect('/phase')
  if (params.name === 'error') throw Error('internal-only')
  return <main>Disponível</main>
}
