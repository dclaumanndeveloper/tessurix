import { h, signal } from '../runtime.js'
import { Button, Card, Badge } from '../ui.js'

export const title = 'Tessurix · Contador'
export default function App(): HTMLElement {
  const count = signal(0)
  return <main>
    <header><strong>✳ Tessurix</strong><Badge>v0.1</Badge></header>
    <Card>
      <small>01 / EXEMPLOS</small>
      <h1>Contador</h1>
      <p>Experimente os controles para contar até dez.</p>
      <div class="meter" role="status">
        <b>{count.bind(n => String(n).padStart(2, '0'))}</b>
        <span>{count.bind(n => '▰'.repeat(n) + '▱'.repeat(10 - n))}</span>
      </div>
      <footer>
        <Button variant="outline" disabled={count.bind(n => n === 0)} onClick={() => count.set(count.get()-1)}>Diminuir</Button>
        <Button disabled={count.bind(n => n === 10)} onClick={() => count.set(count.get()+1)}>Aumentar</Button>
      </footer>
    </Card>
  </main>
}



