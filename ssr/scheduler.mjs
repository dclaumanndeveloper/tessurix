// Admit one dynamic render per event-loop turn. Waiting for a slot yields to
// sockets, while async page loaders remain free to run concurrently.
export function renderScheduler(schedule=setImmediate){
  let head,tail
  function advance(){
    const item=head
    head=item.next
    if(head) schedule(advance)
    else tail=undefined
    item.resolve()
  }
  return ()=>new Promise(resolve=>{
    const item={resolve,next:undefined}
    if(tail) tail.next=item
    else{
      head=item
      schedule(advance)
    }
    tail=item
  })
}
