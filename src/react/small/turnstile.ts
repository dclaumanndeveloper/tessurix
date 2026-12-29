// The widget of Cloudflare that tells people from robots: what the @marsidev/react-turnstile package gives.
import { type CSSProperties, createElement, type HTMLAttributes, type ReactElement, type Ref, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { type Any, useBeforePaint, useLast } from './hook-parts.js'

export const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js'
export const CHINA_SCRIPT_URL = 'https://challenges.cloudflare-cn.com/turnstile/v0/api.js'
export const DEFAULT_SCRIPT_ID = 'cf-turnstile-script'
export const DEFAULT_CONTAINER_ID = 'cf-turnstile'
export const DEFAULT_ONLOAD_NAME = 'onloadTurnstileCallback'

export type TurnstileRegion = 'world' | 'china'
export type TurnstileTheme = 'auto' | 'light' | 'dark'
export type WidgetSize = 'normal' | 'compact' | 'flexible' | 'invisible'
interface Api {
  render(box: HTMLElement, options: Record<string, unknown>): string | null | undefined
  execute(box: HTMLElement): void
  reset(id: string): void
  remove(id: string): void
  getResponse(id: string): string | undefined
  isExpired(id: string): boolean
}
type Page = Window & { turnstile?: Api; [name: string]: unknown }
export type FailureRetryMode = 'auto' | 'never'
export type RefreshExpiredMode = 'auto' | 'manual' | 'never'
export type RefreshTimeoutMode = 'auto' | 'manual' | 'never'
export type ExecutionMode = 'render' | 'execute'
export type AppearanceMode = 'always' | 'execute' | 'interaction-only'
export type TurnstileLangCode = string
export interface ScriptOptions {
  nonce?: string | undefined
  defer?: boolean | undefined
  async?: boolean | undefined
  crossOrigin?: string | undefined
  id?: string | undefined
  appendTo?: 'head' | 'body' | undefined
  onLoadCallbackName?: string | undefined
  onError?: (() => void) | undefined
  region?: TurnstileRegion | undefined
}
export interface ComponentRenderOptions {
  action?: string | undefined
  cData?: string | undefined
  theme?: TurnstileTheme | undefined
  language?: string | undefined
  tabIndex?: number | undefined
  responseField?: boolean | undefined
  responseFieldName?: string | undefined
  size?: WidgetSize | undefined
  retry?: FailureRetryMode | undefined
  retryInterval?: number | undefined
  refreshExpired?: RefreshExpiredMode | undefined
  refreshTimeout?: RefreshTimeoutMode | undefined
  execution?: ExecutionMode | undefined
  appearance?: AppearanceMode | undefined
  feedbackEnabled?: boolean | undefined
  offlabelShowPrivacy?: boolean | undefined
  offlabelShowHelp?: boolean | undefined
}
export interface TurnstileCallbacks {
  onSuccess?: ((token: string) => void) | undefined
  onExpire?: ((token: string) => void) | undefined
  onError?: ((code: string) => void) | undefined
  onBeforeInteractive?: (() => void) | undefined
  onAfterInteractive?: (() => void) | undefined
  onUnsupported?: (() => void) | undefined
  onTimeout?: (() => void) | undefined
}
export interface TurnstileInstance {
  getResponse(): string | undefined
  /** Waits for the token: `timeout` 30000 ms, looking again at each `retry` ms. */
  getResponsePromise(timeout?: number, retry?: number): Promise<string>
  reset(): void
  remove(): void
  render(): string | null | undefined
  /** Only with `execution: 'execute'`. */
  execute(): void
  isExpired(): boolean | undefined
}
export interface TurnstileProps extends Omit<HTMLAttributes<HTMLElement>, 'onError'>, TurnstileCallbacks {
  siteKey: string
  options?: ComponentRenderOptions | undefined
  scriptOptions?: ScriptOptions | undefined
  onWidgetLoad?: ((id: string) => void) | undefined
  onLoadScript?: (() => void) | undefined
  as?: string | undefined
  /** `false` when the page puts the script itself. */
  injectScript?: boolean | undefined
  /** Draws the widget again when a function changes. */
  rerenderOnCallbackChange?: boolean | undefined
  ref?: Ref<TurnstileInstance | undefined> | undefined
}

const sizes: Record<WidgetSize, CSSProperties> = {
  normal: { width: 300, height: 65 },
  compact: { width: 150, height: 140 },
  invisible: { width: 0, height: 0, overflow: 'hidden' },
  flexible: { minWidth: 300, width: '100%', height: 65 },
}
const callbacks = { onSuccess: 'callback', onError: 'error-callback', onExpire: 'expired-callback', onBeforeInteractive: 'before-interactive-callback', onAfterInteractive: 'after-interactive-callback', onUnsupported: 'unsupported-callback', onTimeout: 'timeout-callback' } as const
const events = /* @__PURE__ */ Object.keys(callbacks) as (keyof typeof callbacks)[]

const page = () => window as unknown as Page
const hasScript = (id: string) => Boolean(document.getElementById(id) ?? document.querySelector(`script[src^="${SCRIPT_URL}"],script[src^="${CHINA_SCRIPT_URL}"]`))
function putScript(id: string, name: string, { nonce, defer = true, async = true, appendTo, onError, crossOrigin, region }: ScriptOptions): void {
  if (hasScript(id)) return
  const script = Object.assign(document.createElement('script'), { id, defer, async, src: `${region === 'china' ? CHINA_SCRIPT_URL : SCRIPT_URL}?onload=${name}&render=explicit` })
  if (nonce) script.nonce = nonce
  if (crossOrigin) script.crossOrigin = crossOrigin
  page()[name] ??= () => delete page()[name]
  if (onError)
    script.onerror = () => {
      delete page()[name]
      onError()
    }
  ;(appendTo === 'body' ? document.body : document.head).append(script)
}

export function Turnstile({ siteKey, options = {}, scriptOptions, onWidgetLoad, onSuccess, onExpire, onError, onBeforeInteractive, onAfterInteractive, onUnsupported, onTimeout, onLoadScript, id = DEFAULT_CONTAINER_ID, style, as = 'div', injectScript = true, rerenderOnCallbackChange = false, ref, ...rest }: TurnstileProps): ReactElement {
  const { size, execution, appearance } = options
  const shown = useMemo<CSSProperties>(() => (size ? { ...sizes[size], ...(appearance === 'interaction-only' && { height: 'auto' }) } : {}), [size, appearance])
  const first = execution === 'execute' ? sizes.invisible : shown
  const [look, setLook] = useState(first)
  const [ready, setReady] = useState(false)
  const box = useRef<HTMLElement>(null)
  const widget = useRef<string | null | undefined>(undefined)
  const solved = useRef(false)
  const waiting = useRef(new Set<() => void>())
  const calls = { onSuccess, onError, onExpire, onBeforeInteractive, onAfterInteractive, onUnsupported, onTimeout }
  const last = useLast({ calls, onWidgetLoad, onLoadScript, scriptOptions })
  const scriptId = scriptOptions?.id || DEFAULT_SCRIPT_ID

  const { size: _, action, cData, theme = 'auto', language = 'auto', tabIndex, responseField, responseFieldName, retry = 'auto', retryInterval = 8000, refreshExpired = 'auto', refreshTimeout = 'auto', feedbackEnabled = true, offlabelShowPrivacy = true, offlabelShowHelp = true } = options
  const config = {
    sitekey: siteKey,
    action,
    cData,
    theme,
    language,
    tabindex: tabIndex,
    'response-field': responseField,
    'response-field-name': responseFieldName,
    size: size === 'invisible' ? undefined : size,
    retry,
    'retry-interval': retryInterval,
    'refresh-expired': refreshExpired,
    'refresh-timeout': refreshTimeout,
    execution: execution ?? 'render',
    appearance: appearance ?? 'always',
    'feedback-enabled': feedbackEnabled,
    'offlabel-show-privacy': offlabelShowPrivacy,
    'offlabel-show-help': offlabelShowHelp,
  }
  const params = useLast(config)

  /** Draws the widget; the functions of the page are always the ones of the last drawing. */
  const draw = () => {
    if (!box.current) return undefined
    const tell = Object.fromEntries(
      // With rerenderOnCallbackChange, only the ones of the page: some of them change what Cloudflare does.
      events.filter((name) => !rerenderOnCallbackChange || name === 'onSuccess' || calls[name]).map((name) => [
        callbacks[name],
        (...args: Any[]) => {
          if (name === 'onSuccess') solved.current = true
          return (last.current.calls[name] as ((...args: Any[]) => unknown) | undefined)?.(...args)
        },
      ]),
    )
    try {
      widget.current = page().turnstile?.render(box.current, { ...params.current, ...tell })
    } catch (error) {
      if (last.current.calls.onError) last.current.calls.onError(error instanceof Error ? error.message : String(error))
      else console.error(error)
    }
    if (widget.current) last.current.onWidgetLoad?.(widget.current)
    return widget.current
  }

  useEffect(() => {
    if (injectScript) putScript(scriptId, last.current.scriptOptions?.onLoadCallbackName || DEFAULT_ONLOAD_NAME, last.current.scriptOptions ?? {})
    let told = false
    const look = () => {
      if (!told && hasScript(scriptId)) {
        told = true
        last.current.onLoadScript?.()
      }
      if (!page().turnstile) return
      clearInterval(timer)
      setReady(true)
    }
    const timer = setInterval(look, 50)
    look()
    return () => clearInterval(timer)
  }, [injectScript, scriptId, last])
  useEffect(() => setLook(first), [first])

  // The widget is drawn again when an option changes, and not when only the object is another.
  const functions = rerenderOnCallbackChange ? events.map((name) => calls[name]) : events
  useEffect(() => {
    if (!ready) return
    draw()
    return () => {
      if (widget.current) page().turnstile?.remove(widget.current)
      widget.current = undefined
      solved.current = false
    }
  }, [ready, id, JSON.stringify(config), ...functions])
  useBeforePaint(() => {
    const all = waiting.current
    return () => {
      for (const stop of all) stop()
    }
  }, [])

  const use = <T>(run: (api: Api, id: string) => T): T | undefined => {
    const api = page().turnstile
    if (api && widget.current) return run(api, widget.current)
    console.warn('Turnstile has not been loaded')
    return undefined
  }
  useImperativeHandle(ref, () => ({
    getResponse: () => use((api, own) => api.getResponse(own)),
    getResponsePromise: (timeout = 30_000, retry = 100) =>
      new Promise((resolve, reject) => {
        const end = (text?: string) => {
          clearInterval(again)
          clearTimeout(limit)
          waiting.current.delete(gone)
          if (text) reject(new Error(text))
        }
        const gone = () => end('Turnstile component unmounted')
        const look = () => {
          if (!solved.current || !widget.current) return
          try {
            const token = page().turnstile?.getResponse(widget.current)
            end(token ? undefined : 'No response received')
            if (token) resolve(token)
          } catch (error) {
            console.warn('Failed to get response', error)
            end('Failed to get response')
          }
        }
        const again = setInterval(look, retry)
        const limit = setTimeout(() => end('Timeout'), timeout)
        waiting.current.add(gone)
        look()
      }),
    reset: () => {
      use((api, own) => {
        setLook(first)
        solved.current = false
        try {
          api.reset(own)
        } catch (error) {
          console.warn(`Failed to reset Turnstile widget ${own}`, error)
        }
      })
    },
    remove: () => {
      use((api, own) => {
        setLook(sizes.invisible)
        solved.current = false
        api.remove(own)
        widget.current = undefined
      })
    },
    render: () => {
      if (!page().turnstile || !box.current || widget.current) {
        console.warn('Turnstile has not been loaded or container not found')
        return undefined
      }
      setLook(first)
      return draw()
    },
    execute: () => {
      if (execution !== 'execute') {
        console.warn('Execution mode is not set to "execute"')
        return
      }
      use((api) => {
        if (box.current) api.execute(box.current)
        setLook(shown)
      })
    },
    isExpired: () => use((api, own) => api.isExpired(own)) ?? false,
  }))
  return createElement(as, { ...rest, ref: box, id, style: { ...look, ...style } })
}
