import type {PageProps} from '../page.js'
export const identity=true
import {h,signal} from '../runtime.js'
import {action} from '../action.js'
export const title='Conta · Tessurix'
export default function Account({user}:PageProps):HTMLElement{
  const status=signal('')
  async function logout(){
    try{
      await action('logout',{})
      location.replace('/login')
    }catch{status.set('Não foi possível sair.')}
  }
  return <main><section class="card"><h1>Minha conta</h1><p>{user ?? ''}</p>
    <button type="button" onClick={logout}>Sair</button>
    <p role="status">{status.bind(String)}</p>
  </section></main>
}

