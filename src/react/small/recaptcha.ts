// The "I'm not a robot" of Google: what the react-google-recaptcha package gives.
import { type ComponentProps, createElement, type HTMLAttributes, type ReactElement, type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useLast } from './hook-parts.js'

interface Api {
  render(box: HTMLElement, options: Record<string, unknown>): number
  getResponse(id?: number): string
  execute(id?: number): void
  reset(id?: number): void
}
export type Grecaptcha = Api & { enterprise?: Api }
type Page = Window & { grecaptcha?: Grecaptcha; recaptchaOptions?: { useRecaptchaNet?: boolean; enterprise?: boolean; nonce?: string }; onloadcallback?: (() => void) | undefined }
export interface ReCAPTCHAInstance {
  getValue(): string | null
  getWidgetId(): number | null
  execute(): void
  executeAsync(): Promise<string | null>
  reset(): void
  /** Resets the first widget of the page, also without an id. */
  forceReset(): void
}
export interface BaseReCAPTCHAProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  sitekey: string
  onChange?: ((token: string | null) => void) | undefined
  onExpired?: (() => void) | undefined
  onErrored?: (() => void) | undefined
  theme?: 'light' | 'dark' | undefined
  type?: 'image' | 'audio' | undefined
  tabindex?: number | undefined
  size?: 'compact' | 'normal' | 'invisible' | undefined
  stoken?: string | undefined
  hl?: string | undefined
  badge?: 'bottomright' | 'bottomleft' | 'inline' | undefined
  isolated?: boolean | undefined
  /** The object of the script of Google. */
  grecaptcha?: Grecaptcha | undefined
  ref?: Ref<ReCAPTCHAInstance> | undefined
}
export interface ReCAPTCHAProps extends BaseReCAPTCHAProps {
  asyncScriptOnLoad?: ((state: { loaded?: boolean; errored?: boolean }) => void) | undefined
}

/** The widget, for who loads the script of Google in another way. */
export function ReCAPTCHA({ sitekey, onChange, onExpired, onErrored, theme = 'light', type = 'image', tabindex = 0, size = 'normal', stoken, hl, badge = 'bottomright', isolated, grecaptcha, ref, ...rest }: BaseReCAPTCHAProps): ReactElement {
  const box = useRef<HTMLDivElement>(null)
  const last = useLast({ onChange, onExpired, onErrored, api: grecaptcha?.enterprise ?? grecaptcha })
  const own = useRef<{ id?: number; asked?: boolean; promise?: { resolve: (token: string | null) => void; reject: () => void } | undefined }>({})
  const answer = (token: string | null) => {
    last.current.onChange?.(token)
    own.current.promise?.resolve(token)
    own.current.promise = undefined
  }
  const execute = () => {
    const { api } = last.current
    if (api && own.current.id !== undefined) api.execute(own.current.id)
    else own.current.asked = true
  }
  // `render` comes a little after the object of Google, so this looks at each drawing.
  useEffect(() => {
    const { api } = last.current
    if (typeof api?.render === 'function' && own.current.id === undefined && box.current) {
      const inside = document.createElement('div')
      own.current.id = api.render(inside, {
        sitekey,
        callback: answer,
        theme,
        type,
        tabindex,
        'expired-callback': () => (last.current.onExpired ? last.current.onExpired() : answer(null)),
        'error-callback': () => {
          last.current.onErrored?.()
          own.current.promise?.reject()
          own.current.promise = undefined
        },
        size,
        stoken,
        hl,
        badge,
        isolated,
      })
      box.current.append(inside)
    }
    if (own.current.asked && own.current.id !== undefined) {
      own.current.asked = false
      execute()
    }
  })
  useImperativeHandle(ref, () => ({
    getValue: () => (last.current.api && own.current.id !== undefined ? last.current.api.getResponse(own.current.id) : null),
    getWidgetId: () => own.current.id ?? null,
    execute,
    executeAsync: () =>
      new Promise((resolve, reject) => {
        own.current.promise = { resolve, reject }
        execute()
      }),
    reset: () => {
      if (own.current.id !== undefined) last.current.api?.reset(own.current.id)
    },
    forceReset: () => last.current.api?.reset(),
  }))
  return createElement('div', { ...rest, ref: box })
}

type State = { loaded?: boolean; errored?: boolean }
let state: State | undefined
const tellers = /* @__PURE__ */ new Set<(state: State) => void>()
/** Loads the script of Google once in each page. */
function load(tell: (state: State) => void): () => void {
  const page = window as unknown as Page
  if (page.grecaptcha && !state) state = { loaded: true }
  if (state?.loaded || state?.errored) {
    tell(state)
    return () => undefined
  }
  tellers.add(tell)
  if (!state) {
    state = {}
    const { useRecaptchaNet, enterprise, nonce } = page.recaptchaOptions ?? {}
    const end = (next: State) => {
      state = next
      page.onloadcallback = undefined
      for (const run of tellers) run(next)
      tellers.clear()
    }
    page.onloadcallback = () => end({ loaded: true })
    const script = Object.assign(document.createElement('script'), { async: true, src: `https://${useRecaptchaNet ? 'recaptcha.net' : 'www.google.com'}/recaptcha/${enterprise ? 'enterprise' : 'api'}.js?onload=onloadcallback&render=explicit`, onerror: () => end({ errored: true }) })
    if (nonce) script.nonce = nonce
    document.body.append(script)
  }
  return () => void tellers.delete(tell)
}
/** The widget with the script of Google. */
function ReCaptcha({ asyncScriptOnLoad, ...props }: ReCAPTCHAProps): ReactElement {
  const [api, setApi] = useState<Grecaptcha>()
  const last = useLast(asyncScriptOnLoad)
  useEffect(
    () =>
      load((next) => {
        setApi((window as unknown as Page).grecaptcha)
        last.current?.(next)
      }),
    [last],
  )
  return createElement(ReCAPTCHA, { ...props, grecaptcha: api } as ComponentProps<typeof ReCAPTCHA>)
}
/** For useRef<ReCAPTCHA>(null), as with the package. */
type ReCaptcha = ReCAPTCHAInstance
export default ReCaptcha
