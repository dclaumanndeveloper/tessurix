import {memo} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
const Row=memo(function Row({row}){
  return <li><b>{row.id}</b><span>{row.name}</span><span>{row.total}</span><span>{row.status}</span></li>
})
function Orders({rows}){
  return <section><h2>Pedidos · {rows.length}</h2><ul>{rows.map(row=><Row key={row.id} row={row}/>)}</ul></section>
}
export function create(host){
  const root=createRoot(host)
  function render(rows){flushSync(()=>root.render(<Orders rows={rows}/>))}
  return {render,edit:render,stop(){root.unmount()}}
}

import {visibleRange} from '../dist/runtime.js'
export function createVirtual(host,options){
  const root=createRoot(host)
  let viewport, data, lastStart, lastEnd
  const ref=node=>{viewport=node}
  function paint(rows,scrolling=false){
    const {start,end,before,after}=visibleRange(rows.length,viewport?.scrollTop??0,options)
    if(scrolling && lastStart===start && lastEnd===end) return
    data=rows
    lastStart=start
    lastEnd=end
    flushSync(()=>root.render(<section><h2>Pedidos · {rows.length}</h2>
      <div ref={ref} style={{height:options.height,overflow:'auto'}}>
        <ul style={{paddingTop:before,paddingBottom:after}}>
          {rows.slice(start,end).map(row=><Row key={row.id} row={row}/>)}
        </ul>
      </div></section>))
  }
  const scroll=()=>paint(data,true)
  function render(rows){
    const first=!viewport
    paint(rows)
    if(first) viewport.addEventListener('scroll',scroll)
  }
  return {render,edit:render,stop(){
    viewport.removeEventListener('scroll',scroll)
    data=null
    root.unmount()
  }}
}
