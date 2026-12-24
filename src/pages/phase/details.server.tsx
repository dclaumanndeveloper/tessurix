import { h } from '../../runtime.js'
export const interceptFrom = ['/phase', '/phase/parallel', '/phase/optional/[[name]]']
export const title = 'Detalhes do projeto'
export default function Details() {
  return (
    <main>
      <h1>{title}</h1>
      <a href="/phase">Voltar</a>
    </main>
  )
}
