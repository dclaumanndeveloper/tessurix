import { h, signal } from '../../runtime.js'
export const title = 'Orçamento de pedidos'
export const metadata = { robots: 'noindex' }
export default function Workspace() {
  const label = signal('')
  const update = (text: string) => label.set(text)
  async function submit(event: SubmitEvent) {
    event.preventDefault()
    const qty = Number(new FormData(event.currentTarget as HTMLFormElement).get('qty'))
    try {
      const res = await fetch('/api/workspace', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ qty }),
      })
      if (!res.ok) {
        update(res.status === 401 ? 'Login necessário' : 'Confira os dados')
        return
      }
      const data = await res.json()
      update(data.account + ' · R$ ' + data.total)
    } catch {
      update('Serviço indisponível')
    }
  }
  return (
    <main>
      <h1>Orçamento de pedidos</h1>
      <form onSubmit={submit}>
        <label>
          Quantidade
          <input name="qty" type="number" min="1" max="100" required />
        </label>
        <button type="submit">Calcular</button>
      </form>
      {/* biome-ignore lint/a11y/noRedundantRoles: the navigation finds the message of the form by its role */}
      <output role="status">{label.bind(String)}</output>
    </main>
  )
}
