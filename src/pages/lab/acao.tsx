import {h,signal} from '../../runtime.js'
import {action} from '../../action.js'
export const title='Favoritos'
export const stylesheet=false
export default function Favorite():HTMLElement{
  const message=signal('Escolha o pedido 1 como favorito.')
  const busy=signal(false)
  async function toggle(){
    if(busy.get()) return
    busy.set(true)
    try{
      const id=await action('favorite',{id:1})
      message.set(id===1?'Favorito salvo':'Favorito removido')
    }catch{message.set('Não foi possível salvar.')}
    finally{busy.set(false)}
  }
  return <main><h1>Favoritos</h1><button type="button" disabled={busy.bind(Boolean)} onClick={toggle}>Alternar favorito</button><p role="status">{message.bind(String)}</p></main>
}
