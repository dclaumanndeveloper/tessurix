// Knows when nobody uses the page: the names of the react-idle-timer package.
import { type ComponentType, Component, type Context, createContext, createElement, type ForwardRefExoticComponent, forwardRef, type PropsWithoutRef, type ReactElement, type ReactNode, type RefAttributes, useContext, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { DEFAULT_EVENTS, type IdleOptions, IdleTimer, type IdleTimerApi, type IdleTimers, type Presence } from '../../small/idle-timer.js'

export { createMocks, DEFAULT_EVENTS, workerTimers } from '../../small/idle-timer.js'
export type IIdleTimer = IdleTimerApi
export type ITimers = IdleTimers
export type PresenceType = Presence
export type EventsType = keyof DocumentEventMap | keyof HTMLElementEventMap | (string & Record<never, never>)
export interface IIdleTimerProps extends Partial<{ [K in Exclude<keyof IdleOptions, 'element' | 'events' | 'immediateEvents'>]: IdleOptions[K] | undefined }> {
  element?: Document | HTMLElement | null | undefined
  events?: EventsType[] | undefined
  immediateEvents?: EventsType[] | undefined
}
const base: Omit<IdleOptions, 'element' | 'timers' | `on${string}`> = { timeout: 1200000, promptTimeout: 0, promptBeforeIdle: 0, events: DEFAULT_EVENTS, immediateEvents: [], debounce: 0, throttle: 0, eventsThrottle: 200, startOnMount: true, startManually: false, stopOnIdle: false, crossTab: false, name: 'idle-timer', syncTimers: 0, leaderElection: false, disabled: false }
const useOnce = <T>(make: () => T) => useState(make)[0]

export function useIdleTimer(props: IIdleTimerProps = {}): IIdleTimer {
  // The ones that IdleTimerComponent put.
  const over = useOnce<Partial<IdleOptions>>(() => ({}))
  const options = { ...base, ...Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)), ...over } as IdleOptions
  const timer = useOnce(() => {
    const own = new IdleTimer(options)
    for (const name of ['PresenceChange', 'Prompt', 'Idle', 'Active', 'Action', 'Message'] as const)
      Object.assign(own.api, {
        ['setOn' + name]: (run: never) => {
          over[`on${name}`] = own.options[`on${name}`] = run
        },
      })
    return own
  })
  const { crossTab, name, leaderElection, startManually, startOnMount, disabled, timeout, promptBeforeIdle, promptTimeout, element, events, immediateEvents } = options
  const ready = useRef(false)
  useEffect(() => {
    timer.options = options
  })
  useEffect(() => (crossTab ? timer.connect(name, leaderElection) : undefined), [timer, crossTab, name, leaderElection])
  useEffect(() => {
    timer.check()
    if (!ready.current || startManually || disabled) return
    if (timer.idle) timer.becomeActive()
    timer.start()
  }, [timer, timeout, promptBeforeIdle, promptTimeout])
  useEffect(() => {
    if (ready.current) timer.close()
    if (disabled) timer.hold()
    else if (!startManually) {
      if (startOnMount) timer.start()
      else timer.bind()
    }
  }, [timer, startManually, startOnMount, disabled, element, JSON.stringify([events, immediateEvents])])
  useEffect(() => {
    ready.current = true
    const close = () => timer.close()
    window.addEventListener('beforeunload', close)
    return () => {
      ready.current = false
      window.removeEventListener('beforeunload', close)
      close()
    }
  }, [timer])
  return timer.api
}

export const IdleTimerContext: Context<IIdleTimer | null> = /* @__PURE__ */ createContext<IIdleTimer | null>(null)
export const IdleTimerConsumer = /* @__PURE__ */ (() => IdleTimerContext.Consumer)()
export const IdleTimerProvider = ({ children, ...props }: IIdleTimerProps & { children?: ReactNode }): ReactElement => createElement(IdleTimerContext.Provider, { value: useIdleTimer(props) }, children)
export const useIdleTimerContext = (): IIdleTimer => useContext(IdleTimerContext) as IIdleTimer

export function withIdleTimer<T extends IIdleTimer>(Inner: ComponentType<T>): ForwardRefExoticComponent<PropsWithoutRef<Omit<T, keyof IIdleTimer> & IIdleTimerProps> & RefAttributes<IIdleTimer>> {
  return forwardRef<IIdleTimer, IIdleTimerProps>((props, ref) => {
    const timer = useIdleTimer(props)
    useImperativeHandle(ref, () => timer, [timer])
    return createElement(Inner as ComponentType<object>, { ...props, ...timer })
  }) as never
}
type Setters = { [K in 'PresenceChange' | 'Prompt' | 'Idle' | 'Active' | 'Action' | 'Message' as `setOn${K}`]?: (run: unknown) => void }
/** For a class that has onIdle, onActive and the others as its own methods. */
export class IdleTimerComponent<P = IIdleTimer, S = object> extends Component<P, S> {
  onPresenceChange?(presence: PresenceType): void
  onPrompt?(): void
  onIdle?(): void
  onActive?(event: Event): void
  onAction?(event: Event): void
  // biome-ignore lint/suspicious/noExplicitAny: whatever the other tab sent.
  onMessage?(data: any): void
  constructor(props: P & Setters) {
    super(props)
    for (const name of ['PresenceChange', 'Prompt', 'Idle', 'Active', 'Action', 'Message'] as const) {
      const own = this[`on${name}`] as (() => void) | undefined
      if (own) props[`setOn${name}`]?.(own.bind(this))
    }
  }
}
