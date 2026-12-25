// Pages used until the project has its own. Plain HTML, which works without JavaScript.
import { basePath } from '../runtime.js'
import type { Provider } from './providers.js'

const signs: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const escape = (text: unknown): string => String(text).replace(/[&<>"']/g, (sign) => signs[sign]!)
export const messages: Record<string, string> = {
  PasskeyError: 'Não foi possível usar a passkey. Tente de novo.',
  CredentialsSignin: 'Os dados não conferem.',
  TooManyAttempts: 'Muitas tentativas. Aguarde alguns minutos.',
  AccountNotLinked: 'Este e-mail já tem uma conta. Entre da mesma forma que usou antes.',
  AccessDenied: 'Você não tem permissão para entrar.',
  Verification: 'O link já foi usado ou venceu. Peça outro.',
  EmailSignin: 'Não foi possível enviar o e-mail.',
  OAuthCallbackError: 'O provedor não concluiu o login. Tente de novo.',
  Configuration: 'O login está indisponível. Tente mais tarde.',
}
const box = 'box-sizing:border-box;width:100%;padding:.7rem;border:1px solid #8888;border-radius:.5rem;font:inherit;'
export function page(title: string, body: string, head = ''): Response {
  return new Response(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><meta name="color-scheme" content="light dark">${head}<title>${escape(title)}</title></head><body style="font-family:system-ui,sans-serif;margin:0"><main style="max-width:22rem;margin:12vh auto 0;padding:1rem"><h1 style="font-size:1.4rem">${escape(title)}</h1>${body}</main></body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  )
}
const hidden = (values: Record<string, string>) => Object.entries(values).map(([name, value]) => `<input type="hidden" name="${escape(name)}" value="${escape(value)}">`).join('')
export const form = (action: string, values: Record<string, string>, label: string, fields = ''): string =>
  `<form method="post" action="${escape(action)}" style="margin:0 0 1rem">${hidden(values)}${fields}<button style="${box}cursor:pointer">${escape(label)}</button></form>`
const field = (name: string, label: string, type: string, extra = '') =>
  `<label style="display:block;margin:0 0 .8rem">${escape(label)}<input name="${escape(name)}" type="${escape(type)}"${extra} required style="${box}margin-top:.3rem"></label>`
export function signInPage(providers: readonly Provider[], path: string, callback: string, error: string | null): Response {
  const parts = providers.map((provider) => {
    const target = path + '/signin/' + provider.id
    if (provider.type === 'credentials')
      return form(
        target,
        { callbackUrl: callback },
        'Entrar',
        Object.entries(provider.fields)
          .map(([name, { label, type = 'text', placeholder }]) =>
            field(name, label ?? name, type, (placeholder ? ` placeholder="${escape(placeholder)}"` : '') + (type === 'password' ? ' autocomplete="current-password"' : '')),
          )
          .join(''),
      )
    if (provider.type === 'passkey')
      return `<p style="margin:0 0 1rem"><button type="button" data-passkey="${escape(path)}" data-next="${escape(callback)}" data-base="${escape(basePath)}" hidden style="${box}cursor:pointer">Entrar com ${escape(provider.name)}</button><span role="status"></span></p><script type="module" src="${escape(path)}/passkey.js"></script>`
    if (provider.type === 'email') return form(target, { callbackUrl: callback }, 'Receber link por e-mail', field('email', 'E-mail', 'email', ' autocomplete="email"'))
    return form(target, { callbackUrl: callback }, 'Entrar com ' + provider.name)
  })
  return page('Entrar', (error ? `<p role="alert">${escape(messages[error] ?? 'Não foi possível entrar.')}</p>` : '') + parts.join(''))
}
/** Leaves for the provider. A redirect after a form would need form-action in the CSP. */
export const leaving = (url: string): Response =>
  page('Abrindo o provedor', `<p><a href="${escape(url)}">Continuar</a></p>`, `<meta http-equiv="refresh" content="0;url=${escape(url)}">`)
/** Only for the page above. The pages of the project use signInWithPasskey() of @tessurix/runtime/session. */
export const passkeyScript = `const button = document.querySelector('[data-passkey]')
const { passkey: path, next, base } = button.dataset
button.hidden = !window.PublicKeyCredential?.parseRequestOptionsFromJSON
const send = async (action, values) => (await fetch(path + '/' + action + '/passkey', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tessurix-Auth': '1' }, body: JSON.stringify(values) })).json()
button.onclick = async () => {
  const status = button.nextElementSibling
  status.textContent = ''
  try {
    const { options } = await send('passkey', { action: 'use' })
    const answer = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) })
    const result = await send('signin', { answer: JSON.stringify(answer), callbackUrl: next })
    if (!result.ok) throw Error(result.error)
    location.assign(base + result.url)
  } catch {
    status.textContent = 'Não foi possível entrar com a passkey.'
  }
}
`
