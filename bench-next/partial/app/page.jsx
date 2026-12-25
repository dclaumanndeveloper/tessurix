import { cookies } from 'next/headers'
import { Suspense } from 'react'

async function Produtos() {
  'use cache'
  return (
    <ul>
      {Array.from({ length: 200 }, (_, i) => (
        <li key={i}>
          <b>Produto {i}</b> <span>{i * 7} reais</span>
        </li>
      ))}
    </ul>
  )
}
async function Conta() {
  const nome = (await cookies()).get('nome')?.value ?? 'visitante'
  // The time of a query in a database.
  await new Promise((done) => setTimeout(done, 20))
  return <p id="conta">{nome}</p>
}
export default function Page() {
  return (
    <main>
      <h1>Loja</h1>
      <Produtos />
      <Suspense fallback={<p>...</p>}>
        <Conta />
      </Suspense>
    </main>
  )
}
