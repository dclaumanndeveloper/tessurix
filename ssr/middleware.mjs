export async function pipeline(stack,ctx,endpoint){
  let last=-1
  async function run(index){
    if(index<=last) throw Error('next() called twice')
    last=index
    if(index===stack.length) return endpoint()
    return stack[index](ctx,()=>run(index+1))
  }
  await run(0)
  if(!ctx.res.writableEnded && !ctx.res.destroyed) throw Error('Middleware returned without a response')
}
