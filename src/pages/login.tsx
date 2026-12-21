import type {PageProps} from '../page.js'
export const identity=true
import {h,signal} from '../runtime.js'
import {action} from '../action.js'
export const title='Acesso · Tessurix'
export default function Login({ssoEnabled}:PageProps):HTMLElement{
  const message=signal('')
  const busy=signal(false)
  async function submit(event:SubmitEvent){
    event.preventDefault()
    if(busy.get() || !(event.currentTarget instanceof HTMLFormElement)) return
    const form=event.currentTarget
    const data=new FormData(form)
    form.reset()
    busy.set(true)
    try{
      await action('login',{name:data.get('name'),password:data.get('password'),code:data.get('code')})
      location.replace('/conta')
    }catch(error){
      const detail=error instanceof Error ? error.message : ''
      message.set(detail.endsWith('429')?'Aguarde um minuto antes de tentar novamente.':
        detail.endsWith('503')?'Acesso indisponível.':'Não foi possível entrar.')
    }finally{busy.set(false)}
  }
  return <main><section class="card"><h1>Entrar</h1>
    <form method="post" onSubmit={submit}>
      <label>Usuário<input type="text" name="name" autocomplete="username"/></label>
      <label>Senha<input type="password" name="password" autocomplete="current-password"/></label>
      <label>Código do autenticador<input type="text" name="code" autocomplete="one-time-code"/></label>
      <button type="submit" disabled={busy.bind(Boolean)}>Entrar</button>
      <p role="status">{message.bind(String)}</p>
    </form>{ssoEnabled?<a href="/auth/sso">Entrar com SSO</a>:null}
  </section></main>
}


