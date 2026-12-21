export async function action(name: string, input: unknown): Promise<unknown> {
  if(!/^[a-z][a-z0-9-]*$/.test(name)) throw Error('Invalid action name')
  const response = await fetch('/_actions/'+name,{
    method:'POST',mode:'same-origin',redirect:'error',
    headers:{'Content-Type':'application/json','X-Tessurix-Action':'1'},
    body:JSON.stringify(input)
  })
  if(!response.ok) throw Error('Action failed: '+response.status)
  return response.json()
}
