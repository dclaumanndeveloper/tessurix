'use client'
import { useLayoutEffect, useState } from 'react'
export default function Orders(){
  const [count,setCount]=useState(0)
  useLayoutEffect(()=>{performance.mark('ready')},[])
  return <main><h1>Pedidos</h1>
    <button type="button" onClick={()=>setCount(n=>n+1)}>Adicionar</button>
    <b>{count}</b>
    <ul>{Array.from({length:1000},(_,i)=><li key={i}><strong>{i+1}</strong><span>{' Cliente '+(100000+i)}</span></li>)}</ul>
  </main>
}
