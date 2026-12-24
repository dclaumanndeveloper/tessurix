import { navigate, withBase } from '../runtime.js'

// biome-ignore lint/suspicious/noExplicitAny: accepts any function of the server
type Run = (...args: any[]) => unknown
export type RemoteAction<F extends Run> = (...args: Parameters<F>) => Promise<Awaited<ReturnType<F>>>

/**
 * Calls a function of the server from a component. url is a handler made with actionHandler().
 * Arguments are JSON or FormData, the same as in the forms of React.
 */
export function serverAction<F extends Run>(url: string, name: string): RemoteAction<F> {
  return async (...args) => {
    const body = new FormData()
    const plain = args.map((arg: unknown, i) => {
      if (!(arg instanceof FormData)) return { value: arg }
      for (const [key, value] of arg) body.append(i + '.' + key, value)
      return { form: true }
    })
    body.append('call', JSON.stringify({ name, args: plain }))
    const response = await fetch(withBase(url), { method: 'POST', body, headers: { 'X-Tessurix-Action': '1' }, redirect: 'error' })
    if (!response.ok) throw Error('A ação ' + name + ' falhou: ' + response.status)
    const result = (await response.json()) as { redirect?: string; refresh?: boolean; value?: Awaited<ReturnType<F>> }
    if (result.redirect !== undefined || result.refresh) {
      const arrived = new Promise((done) => document.addEventListener('tessurix:navigated', done, { once: true }))
      navigate(result.redirect)
      await arrived
      // useActionState passes the previous state before the form. Without an answer, the state stays.
      if (result.value === undefined && args.length > 1) return args.at(-2)
    }
    return result.value as Awaited<ReturnType<F>>
  }
}
