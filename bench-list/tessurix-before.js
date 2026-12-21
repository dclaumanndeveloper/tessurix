import {h,mount,signal} from '../dist/runtime.js'

export function create(host) {
  let dispose, cells
  function render(rows) {
    cells=new Map()
    dispose=mount(host,()=>h('section',null,
      h('h2',null,'Pedidos · ',rows.length),
      h('ul',null,rows.map(row=>{
        const status=signal(row.status)
        cells.set(row.id,status)
        return h('li',null,h('b',null,row.id),h('span',null,row.name),
          h('span',null,row.total),h('span',null,status.bind(String)))
      }))))
  }
  return {render,edit(rows,changed){
    for(const row of changed) cells.get(row.id).set(row.status)
  },stop(){dispose();cells.clear()}}
}
