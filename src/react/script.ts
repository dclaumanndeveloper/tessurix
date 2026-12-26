import { createElement, useEffect, useRef, useSyncExternalStore, type ReactElement, type ScriptHTMLAttributes } from 'react'
import { withBase } from '../runtime.js'

export interface ScriptProps extends Omit<ScriptHTMLAttributes<HTMLScriptElement>, 'onLoad' | 'onError'> {
  /** lazyOnload waits for the page and for a free moment. The others start with the component. */
  strategy?: 'beforeInteractive' | 'afterInteractive' | 'lazyOnload' | 'worker' | undefined
  onLoad?: ((event: Event) => void) | undefined
  /** After the load, and again each time that the component enters a page. */
  onReady?: (() => void) | undefined
  onError?: ((event: unknown) => void) | undefined
}
/** The scripts of the document, which run once: id or address -> when it is ready. */
const loaded = new Map<string, Promise<Event | undefined>>()
const names: Record<string, string> = { crossOrigin: 'crossorigin', noModule: 'nomodule', referrerPolicy: 'referrerpolicy', fetchPriority: 'fetchpriority', className: 'class' }

const codeOf = ({ children, dangerouslySetInnerHTML }: ScriptProps) => (dangerouslySetInnerHTML?.__html ?? (Array.isArray(children) ? children.join('') : children) ?? '') as string
const never = () => () => {}

function load({ src, id, children, dangerouslySetInnerHTML, strategy, nonce, onLoad, onReady, onError, ...rest }: ScriptProps): Promise<Event | undefined> {
  const code = codeOf({ children, dangerouslySetInnerHTML })
  const key = id ?? src ?? code
  const found = loaded.get(key)
  if (found) return found
  const el = document.createElement('script')
  for (const [name, value] of Object.entries({ id, ...rest })) if (value != null && value !== false) el.setAttribute(names[name] ?? name, value === true ? '' : String(value))
  // The policy of the page accepts the code of who has its nonce.
  const pass = nonce ?? document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce
  if (pass) el.nonce = pass
  const ready = new Promise<Event | undefined>((done, fail) => {
    if (src) {
      el.addEventListener('load', done)
      el.addEventListener('error', (event) => {
        loaded.delete(key)
        fail(event)
      })
      el.src = withBase(src)
    } else {
      el.textContent = code
      done(undefined)
    }
  })
  loaded.set(key, ready)
  document.body.append(el)
  return ready
}
/** Script inside a component of React. Each address, or id, runs once, also when the page changes. csp needs its origin. */
export function Script(props: ScriptProps): ReactElement | null {
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })
  const { id, src, strategy } = props
  useEffect(() => {
    let active = true
    const start = () => {
      if (!active) return
      const fresh = !loaded.has(latest.current.id ?? latest.current.src ?? '')
      load(latest.current).then(
        (event) => {
          if (!active) return
          if (fresh && event) latest.current.onLoad?.(event)
          latest.current.onReady?.()
        },
        (error: unknown) => active && latest.current.onError?.(error),
      )
    }
    const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(start) : setTimeout(start, 1))
    if (strategy !== 'lazyOnload') start()
    else if (document.readyState === 'complete') idle()
    else addEventListener('load', idle, { once: true })
    return () => {
      active = false
      removeEventListener('load', idle)
    }
  }, [id, src, strategy])
  // The page brings the code too, without running it, so its policy has the hash. It leaves after the hydration.
  const first = useSyncExternalStore(never, () => false, () => true)
  const code = src || !first ? '' : codeOf(props)
  if (!code || props.nonce || /<\/script|<!--/i.test(code)) return null
  return createElement('script', { type: 'tessurix/code', 'data-tx-script': '', suppressHydrationWarning: true, dangerouslySetInnerHTML: { __html: code } })
}
export default Script
