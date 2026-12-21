import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'

function Badge({children}) {return <span className="badge">{children}</span>}
function Card({children}) {return <section className="card">{children}</section>}
function Button({variant='primary',children,disabled,onClick}) {
  return <button type="button" className={variant} disabled={disabled} onClick={onClick}>{children}</button>
}
function App() {
  const [n,set] = useState(0)
  return <main>
    <header><strong>✳ Tessurix</strong><Badge>v0.1</Badge></header>
    <Card>
      <small>01 / EXEMPLOS</small>
      <h1>Contador</h1>
      <p>Experimente os controles para contar até dez.</p>
      <div className="meter" role="status">
        <b>{String(n).padStart(2,'0')}</b>
        <span>{'▰'.repeat(n) + '▱'.repeat(10-n)}</span>
      </div>
      <footer>
        <Button variant="outline" disabled={n===0} onClick={()=>set(n-1)}>Diminuir</Button>
        <Button disabled={n===10} onClick={()=>set(n+1)}>Aumentar</Button>
      </footer>
    </Card>
  </main>
}
export function start(host) {
  const root=createRoot(host)
  flushSync(()=>root.render(<App/>))
  return ()=>root.unmount()
}
