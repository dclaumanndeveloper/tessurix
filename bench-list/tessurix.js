import {h,mount,signal,keyedList} from '../dist/runtime.js'

export function create(host, options) {
  let list
  const count=signal(0)
  const dispose=mount(host,()=>{
    const ul=h('ul',null)
    const viewport=options ? h('div',null,ul) : null
    list=keyedList(ul,row=>row.id,(row,bind)=>
      h('li',null,h('b',null,row.id),h('span',null,bind(r=>r.name)),
        h('span',null,bind(r=>r.total)),h('span',null,bind(r=>r.status))),
      options && {...options,viewport})
    return h('section',null,h('h2',null,'Pedidos · ',count.bind(String)),viewport??ul)
  })
  function render(rows){
    list.set(rows)
    count.set(rows.length)
  }
  return {render,edit:render,stop:dispose}
}
