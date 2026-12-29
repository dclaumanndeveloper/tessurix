// Notices in the way of react-hot-toast: toast.success('Salvo') anywhere, and one <Toaster /> in the layout, or a look of your own with useToaster().
import { type ComponentPropsWithRef, createElement, type CSSProperties, Fragment, type FunctionComponent, memo, type ReactElement, type ReactNode, useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import { hotToastStyle } from './hot-toast-style.js'
import { useSheet } from './sheet.js'

export type ToastType = 'success' | 'error' | 'loading' | 'blank' | 'custom'
export type ToastPosition = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
export type Renderable = ReactElement | string | null
export interface IconTheme {
  primary: string
  secondary: string
}
export type ValueFunction<TValue, TArg> = (arg: TArg) => TValue
export type ValueOrFunction<TValue, TArg> = TValue | ValueFunction<TValue, TArg>
export const resolveValue = <TValue, TArg>(value: ValueOrFunction<TValue, TArg>, arg: TArg): TValue => (typeof value === 'function' ? (value as ValueFunction<TValue, TArg>)(arg) : value)
export interface Toast {
  type: ToastType
  id: string
  toasterId?: string | undefined
  message: ValueOrFunction<Renderable, Toast>
  icon?: Renderable | undefined
  duration?: number | undefined
  pauseDuration: number
  position?: ToastPosition | undefined
  /** Milliseconds between its exit and the end of its element. */
  removeDelay?: number | undefined
  ariaProps: { role: 'status' | 'alert'; 'aria-live': 'assertive' | 'off' | 'polite' }
  style?: CSSProperties | undefined
  className?: string | undefined
  iconTheme?: IconTheme | undefined
  createdAt: number
  visible: boolean
  dismissed: boolean
  height?: number | undefined
}
export type ToastOptions = Partial<Pick<Toast, 'id' | 'icon' | 'duration' | 'ariaProps' | 'className' | 'style' | 'position' | 'iconTheme' | 'toasterId' | 'removeDelay'>>
/** For all of them, and for each type. */
export type DefaultToastOptions = ToastOptions & { [key in ToastType]?: ToastOptions | undefined }
export interface ToasterProps {
  position?: ToastPosition | undefined
  toastOptions?: DefaultToastOptions | undefined
  reverseOrder?: boolean | undefined
  gutter?: number | undefined
  containerStyle?: CSSProperties | undefined
  containerClassName?: string | undefined
  toasterId?: string | undefined
  children?: ((toast: Toast) => ReactElement) | undefined
}

// ---------- the list ----------
interface ToasterState {
  toasts: Toast[]
  settings: { toastLimit: number }
  pausedAt: number | undefined
}
const none: ToasterState = { toasts: [], pausedAt: undefined, settings: { toastLimit: 20 } }
const usual = 'default'
const states = new Map<string, ToasterState>()
const listeners = new Set<() => void>()
function change(toasterId: string, to: (state: ToasterState) => Partial<ToasterState>) {
  // The server has no screen, and its memory is the same for everyone.
  if (typeof document === 'undefined') return
  const state = states.get(toasterId) ?? none
  states.set(toasterId, { ...state, ...to(state) })
  for (const listener of listeners) listener()
}
/** Every toaster, or the one with the name. */
const inEach = (toasterId: string | undefined, to: (toasts: Toast[]) => Toast[]) => {
  for (const id of toasterId ? [toasterId] : states.keys()) change(id, ({ toasts }) => ({ toasts: to(toasts) }))
}

let count = 0
type Message = ValueOrFunction<Renderable, Toast>
type ToastHandler = (message: Message, options?: ToastOptions) => string
const say =
  (type: ToastType): ToastHandler =>
  (message, options) => {
    const id = options?.id || `${++count}`
    const next: Toast = { createdAt: Date.now(), visible: true, dismissed: false, type, ariaProps: { role: 'status', 'aria-live': 'polite' }, message, pauseDuration: 0, ...options, id }
    const place = next.toasterId || [...states].find(([, { toasts }]) => toasts.some((item) => item.id === id))?.[0] || usual
    change(place, ({ toasts, settings }) => ({ toasts: toasts.some((item) => item.id === id) ? toasts.map((item) => (item.id === id ? { ...item, ...next } : item)) : [next, ...toasts].slice(0, settings.toastLimit) }))
    return id
  }
const dismiss = (toastId?: string, toasterId?: string) => inEach(toasterId, (toasts) => toasts.map((item) => (toastId === undefined || item.id === toastId ? { ...item, dismissed: true, visible: false } : item)))
const remove = (toastId?: string, toasterId?: string) => inEach(toasterId, (toasts) => (toastId === undefined ? [] : toasts.filter(({ id }) => id !== toastId)))
interface Texts<T> {
  loading: Renderable
  success?: ValueOrFunction<Renderable, T> | undefined
  // biome-ignore lint/suspicious/noExplicitAny: any value can be thrown
  error?: ValueOrFunction<Renderable, any> | undefined
}
function promise<T>(task: Promise<T> | (() => Promise<T>), texts: Texts<T>, options?: DefaultToastOptions): Promise<T> {
  const id = say('loading')(texts.loading, { ...options, ...options?.loading })
  const answer = typeof task === 'function' ? task() : task
  const end = (type: 'success' | 'error', value: T) => {
    const text = texts[type] && resolveValue(texts[type] as ValueOrFunction<Renderable, T>, value)
    if (text) say(type)(text, { id, ...options, ...options?.[type] })
    else dismiss(id)
  }
  answer.then((value) => end('success', value)).catch((error) => end('error', error))
  return answer
}
/** Opens a notice, and answers with its id. The same id again changes the one that is open. */
export const toast: ToastHandler & {
  error: ToastHandler
  success: ToastHandler
  loading: ToastHandler
  custom: ToastHandler
  /** Takes it out with its animation. Without an id, all of them. */
  dismiss: (toastId?: string, toasterId?: string) => void
  dismissAll: (toasterId?: string) => void
  /** Takes it out at once. */
  remove: (toastId?: string, toasterId?: string) => void
  removeAll: (toasterId?: string) => void
  promise: typeof promise
} = /* @__PURE__ */ Object.assign(/* @__PURE__ */ say('blank'), {
  error: /* @__PURE__ */ say('error'),
  success: /* @__PURE__ */ say('success'),
  loading: /* @__PURE__ */ say('loading'),
  custom: /* @__PURE__ */ say('custom'),
  dismiss,
  dismissAll: (toasterId?: string) => dismiss(undefined, toasterId),
  remove,
  removeAll: (toasterId?: string) => remove(undefined, toasterId),
  promise,
})
export default toast

const watch = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const times: Record<ToastType, number> = { blank: 4000, error: 4000, success: 2000, loading: Number.POSITIVE_INFINITY, custom: 4000 }
/** The notices of a toaster, with the options of all of them. */
export function useToasterStore(options: DefaultToastOptions = {}, toasterId: string = usual): ToasterState {
  const state = useSyncExternalStore(watch, () => states.get(toasterId) ?? none, () => none)
  return {
    ...state,
    toasts: state.toasts.map((item) => {
      const own = options[item.type]
      return {
        ...options,
        ...own,
        ...item,
        removeDelay: item.removeDelay || own?.removeDelay || options.removeDelay,
        duration: item.duration || own?.duration || options.duration || times[item.type],
        style: { ...options.style, ...own?.style, ...item.style },
      }
    }),
  }
}
interface OffsetOptions {
  reverseOrder?: boolean | undefined
  gutter?: number | undefined
  defaultPosition?: ToastPosition | undefined
}
/** The notices, their time and their places, without any look. */
export function useToaster(
  options?: DefaultToastOptions,
  toasterId: string = usual,
): { toasts: Toast[]; handlers: { updateHeight: (toastId: string, height: number) => void; startPause: () => void; endPause: () => void; calculateOffset: (toast: Toast, options?: OffsetOptions) => number } } {
  const { toasts, pausedAt } = useToasterStore(options, toasterId)
  const leaving = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    if (pausedAt) return
    const now = Date.now()
    const timers = toasts.map((item) => {
      const left = (item.duration || 0) + item.pauseDuration - (now - item.createdAt)
      // A timer with more than this ends at once.
      if (!item.visible || left > 2 ** 31 - 1) return undefined
      if (left < 0) return void dismiss(item.id, toasterId)
      return setTimeout(dismiss, left, item.id, toasterId)
    })
    return () => timers.forEach(clearTimeout)
  }, [toasts, pausedAt, toasterId])
  useEffect(() => {
    const { current: all } = leaving
    for (const { id, dismissed, removeDelay = 1000 } of toasts)
      if (!dismissed) {
        // It came back.
        clearTimeout(all.get(id))
        all.delete(id)
      } else if (!all.has(id))
        all.set(
          id,
          setTimeout(() => {
            all.delete(id)
            remove(id, toasterId)
          }, removeDelay),
        )
  }, [toasts, toasterId])

  const updateHeight = useCallback(
    (toastId: string, height: number) => {
      if (states.get(toasterId)?.toasts.some((item) => item.id === toastId && item.height !== height)) change(toasterId, ({ toasts }) => ({ toasts: toasts.map((item) => (item.id === toastId ? { ...item, height } : item)) }))
    },
    [toasterId],
  )
  const startPause = useCallback(() => change(toasterId, () => ({ pausedAt: Date.now() })), [toasterId])
  const endPause = useCallback(() => {
    if (states.get(toasterId)?.pausedAt) change(toasterId, ({ toasts, pausedAt = 0 }) => ({ pausedAt: undefined, toasts: toasts.map((item) => ({ ...item, pauseDuration: item.pauseDuration + Date.now() - pausedAt })) }))
  }, [toasterId])
  const calculateOffset = (item: Toast, { reverseOrder, gutter = 8, defaultPosition }: OffsetOptions = {}) => {
    const place = ({ position }: Toast) => position || defaultPosition
    const near = toasts.filter((other) => place(other) === place(item) && other.height)
    const at = near.findIndex(({ id }) => id === item.id)
    const before = near.filter((other, index) => index < at && other.visible).length
    const open = near.filter(({ visible }) => visible)
    return (reverseOrder ? open.slice(before + 1) : open.slice(0, before)).reduce((all, { height = 0 }) => all + height + gutter, 0)
  }
  return { toasts, handlers: { updateHeight, startPause, endPause, calculateOffset } }
}

// ---------- the look ----------
const still = () => typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
interface Theme {
  primary?: string | undefined
  secondary?: string | undefined
}
type IconProps = Omit<ComponentPropsWithRef<'div'>, keyof Theme> & Theme
const icon =
  (name: string): FunctionComponent<IconProps> =>
  ({ primary, secondary, className, style, ...props }) => {
    useSheet('tessurix-hot-toast', hotToastStyle)
    return createElement('div', { ...props, className: `tx-hot-${name}${className ? ' ' + className : ''}`, style: { ...(primary && { '--a': primary }), ...(secondary && { '--b': secondary }), ...style } })
  }
export const CheckmarkIcon: FunctionComponent<IconProps> = /* @__PURE__ */ icon('check')
export const ErrorIcon: FunctionComponent<IconProps> = /* @__PURE__ */ icon('cross')
export const LoaderIcon: FunctionComponent<IconProps> = /* @__PURE__ */ icon('load')
export const ToastIcon: FunctionComponent<{ toast: Toast }> = ({ toast: { icon: own, type, iconTheme } }) => {
  if (typeof own === 'string') return createElement('div', { className: 'tx-hot-own' }, own)
  if (own !== undefined) return own
  if (type === 'blank') return null
  return createElement('div', { className: 'tx-hot-icon' }, createElement(LoaderIcon, { ...iconTheme }), type !== 'loading' && createElement('div', null, createElement(type === 'error' ? ErrorIcon : CheckmarkIcon, { ...iconTheme })))
}

export interface ToastBarProps {
  toast: Toast
  position?: ToastPosition | undefined
  style?: CSSProperties | undefined
  /** Another order, or something more: a button to close it, for example. */
  children?: ((parts: { icon: Renderable; message: Renderable }) => Renderable) | undefined
}
export const ToastBar: FunctionComponent<ToastBarProps> = /* @__PURE__ */ memo(({ toast: item, position, style, children }: ToastBarProps) => {
  useSheet('tessurix-hot-toast', hotToastStyle)
  const { visible, height, className } = item
  const side = (item.position || position || 'top').startsWith('top') ? '' : '-'
  const name = still() ? (visible ? 'show' : 'hide') : (visible ? 'in' : 'out') + side
  const parts = { icon: createElement(ToastIcon, { toast: item }), message: createElement('div', { className: 'tx-hot-text', ...item.ariaProps }, resolveValue(item.message, item)) }
  return createElement(
    'div',
    {
      className: `tx-hot-bar${className ? ' ' + className : ''}`,
      style: { ...(height ? { animation: `tx-hot-${name} ${visible ? '.35s cubic-bezier(.21,1.02,.73,1)' : '.4s cubic-bezier(.06,.71,.55,1)'} forwards` } : { opacity: 0 }), ...style, ...item.style },
    },
    children ? children(parts) : createElement(Fragment, null, parts.icon, parts.message),
  )
})

interface PlaceProps {
  item: Toast
  style: CSSProperties
  measure: (id: string, height: number) => void
  children?: ReactNode
}
function Place({ item: { id, visible }, style, measure, children }: PlaceProps) {
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el) return
      const look = () => measure(id, el.getBoundingClientRect().height)
      look()
      const watcher = new MutationObserver(look)
      watcher.observe(el, { subtree: true, childList: true, characterData: true })
      return () => watcher.disconnect()
    },
    [id, measure],
  )
  return createElement('div', { ref, className: visible ? 'tx-hot-open' : '', style }, children)
}

/** Where the notices show. One in the layout is enough. */
export const Toaster: FunctionComponent<ToasterProps> = ({ reverseOrder, position = 'top-center', toastOptions, gutter, children, toasterId, containerStyle, containerClassName }) => {
  useSheet('tessurix-hot-toast', hotToastStyle)
  const { toasts, handlers } = useToaster(toastOptions, toasterId)
  return createElement(
    'div',
    {
      'data-rht-toaster': toasterId || '',
      className: containerClassName,
      style: { position: 'fixed', zIndex: 9999, inset: 16, pointerEvents: 'none', ...containerStyle },
      onMouseEnter: handlers.startPause,
      onMouseLeave: handlers.endPause,
    },
    toasts.map((item) => {
      const place = item.position || position
      const [y = 'top', x] = place.split('-')
      const offset = handlers.calculateOffset(item, { reverseOrder, gutter, defaultPosition: position })
      const style: CSSProperties = {
        left: 0,
        right: 0,
        display: 'flex',
        position: 'absolute',
        transition: still() ? undefined : 'all 230ms cubic-bezier(.21,1.02,.73,1)',
        transform: `translateY(${offset * (y === 'top' ? 1 : -1)}px)`,
        [y]: 0,
        ...(x !== 'left' && { justifyContent: x === 'center' ? 'center' : 'flex-end' }),
      }
      return createElement(Place, { key: item.id, item, style, measure: handlers.updateHeight }, item.type === 'custom' ? resolveValue(item.message, item) : children ? children(item) : createElement(ToastBar, { toast: item, position: place }))
    }),
  )
}
