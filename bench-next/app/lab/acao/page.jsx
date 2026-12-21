'use client'
import {useState} from 'react'
import {favorite} from './action'
export default function Page(){
  const [message,setMessage]=useState('Escolha o pedido 1 como favorito.')
  const [busy,setBusy]=useState(false)
  async function toggle(){
    setBusy(true)
    try{ setMessage(await favorite({id:1})===1?'Favorito salvo':'Favorito removido') }
    finally{setBusy(false)}
  }
  return <main><h1>Favoritos</h1><button type="button" disabled={busy} onClick={toggle}>Alternar favorito</button><p role="status">{message}</p></main>
}
