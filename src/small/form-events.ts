/** What TanStack Form tells its panel (`@tanstack/react-form-devtools`) in development. In production nothing is sent. */
import type { AnyFormApi, AnyFormOptions, AnyFormState } from './form-types.js'

// biome-ignore lint/suspicious/noExplicitAny: what an event carries is of any type
type Any = any
declare const process: { env: { NODE_ENV?: string } }
declare global {
  var __TANSTACK_EVENT_TARGET__: EventTarget | null
}

export type BroadcastFormState = { id: string; state: AnyFormState }
export type BroadcastFormApi = { id: string; state: AnyFormState; options: AnyFormOptions }
export type BroadcastFormSubmissionState =
  | { id: string; submissionAttempt: number; successful: false; stage: 'validateAllFields' | 'validate'; errors: Any[] }
  | { id: string; submissionAttempt: number; successful: false; stage: 'inflight'; onError: unknown }
  | { id: string; submissionAttempt: number; successful: true }
export type BroadcastFormId = { id: string }
type EventMap = {
  'form-state': BroadcastFormState
  'form-api': BroadcastFormApi
  'form-submission': BroadcastFormSubmissionState
  'request-form-state': BroadcastFormId
  'request-form-reset': BroadcastFormId
  'request-form-force-submit': BroadcastFormId
  'form-unmounted': BroadcastFormId
}
type Name = keyof EventMap
type EventOf<K extends string, V> = { type: K; payload: V; pluginId?: string }
type ExtractEventNames<T> = T extends `${string}:${infer EventName}` ? EventName : never
export type EventClientEventMap = keyof EventMap
export type EventClientEventNames = ExtractEventNames<EventClientEventMap>

export interface FormEventClient {
  getPluginId(): string
  createEventPayload<K extends Name>(eventSuffix: K, payload: EventMap[K]): { type: string; payload: EventMap[K]; pluginId: string }
  emit<K extends Name>(eventSuffix: K, payload: EventMap[K]): void
  on<K extends Name>(eventSuffix: K, cb: (event: EventOf<K, EventMap[K]>) => void, options?: { withEventTarget?: boolean }): () => void
  onAll(cb: (event: EventOf<string, Any>) => void): () => void
  onAllPluginEvents(cb: (event: { [K in Name]: EventOf<K, EventMap[K]> }[Name]) => void): () => void
}

const plugin = 'form-devtools'
const RETRIES = 5

const quiet = (): FormEventClient => ({
  getPluginId: () => plugin,
  createEventPayload: (name, payload) => ({ type: `${plugin}:${name}`, payload, pluginId: plugin }),
  emit() {},
  on: () => () => {},
  onAll: () => () => {},
  onAllPluginEvents: () => () => {},
})
function live(): FormEventClient {
  const target = (): EventTarget | undefined => globalThis.__TANSTACK_EVENT_TARGET__ || (typeof window === 'undefined' ? undefined : window)
  const send = (name: string, detail: unknown) => target()?.dispatchEvent(new CustomEvent(name, { detail }))
  const toBus = (event: unknown) => send('tanstack-dispatch-event', event)
  let own: EventTarget | undefined
  let state: 'new' | 'asking' | 'connected' | 'alone' = 'new'
  let waiting: unknown[] = []
  let timer: ReturnType<typeof setInterval> | undefined
  let asked = 0
  const stop = () => {
    clearInterval(timer)
    waiting = []
  }
  const connected = () => {
    state = 'connected'
    waiting.forEach(toBus)
    stop()
    target()?.removeEventListener('tanstack-connect-success', connected)
  }
  // The panel may be mounted after the first events: they wait for it for some seconds.
  const ask = () => {
    if (asked++ < RETRIES) return void send('tanstack-connect', {})
    state = 'alone'
    stop()
  }
  const listen = (on: EventTarget | undefined, name: string, cb: (event: Any) => void) => {
    const handler = (event: Event) => cb((event as CustomEvent).detail)
    on?.addEventListener(name, handler)
    return () => on?.removeEventListener(name, handler)
  }
  const client: FormEventClient = {
    ...quiet(),
    emit(name, payload) {
      const event = client.createEventPayload(name, payload)
      own?.dispatchEvent(new CustomEvent(event.type, { detail: event }))
      if (state === 'connected') return void toBus(event)
      if (state === 'alone' || !target()) return
      waiting.push(event)
      if (state !== 'new') return
      state = 'asking'
      target()?.addEventListener('tanstack-connect-success', connected)
      ask()
      if ((state as string) === 'asking') timer = setInterval(ask, 1000)
    },
    on(name, cb, options) {
      if (options?.withEventTarget) own ??= new EventTarget()
      const type = `${plugin}:${name}`
      const offs = [options?.withEventTarget ? listen(own, type, cb) : undefined, listen(target(), type, cb)]
      return () => {
        for (const off of offs) off?.()
      }
    },
    onAll: (cb) => listen(target(), 'tanstack-devtools-global', cb),
    onAllPluginEvents: (cb) => client.onAll((event) => event.pluginId === plugin && cb(event as Any)),
  }
  return client
}

export const formEventClient: FormEventClient = /* @__PURE__ */ (process.env.NODE_ENV === 'development' ? live : quiet)()

let last = 0
let later: ReturnType<typeof setTimeout> | undefined
let latest: AnyFormApi
const tell = () => {
  last = Date.now()
  later = undefined
  formEventClient.emit('form-state', { id: latest.formId, state: latest.store.state })
}
/** The state of the form, at most every 300 ms. */
export function throttleFormState(form: AnyFormApi): void {
  if (process.env.NODE_ENV !== 'development') return
  latest = form
  const left = last + 300 - Date.now()
  if (left > 0) later ??= setTimeout(tell, left)
  else {
    clearTimeout(later)
    tell()
  }
}
