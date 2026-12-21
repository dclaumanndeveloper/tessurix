'use client'
import { useState } from 'react'
export default function Workspace() {
  const [label, update] = useState('')
  async function submit(event) {
    event.preventDefault()
    const qty = Number(new FormData(event.currentTarget).get('qty'))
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
      <output role="status">{label}</output>
    </main>
  )
}
