// The notices that open over the page: toast('Salvo') anywhere, and one <Toaster /> in the layout.
import {
  createElement, type CSSProperties, type FocusEvent, type FunctionComponent, isValidElement, type MouseEvent, type PointerEvent, type ReactElement, type ReactNode, type Ref, useCallback, useEffect, useLayoutEffect, useRef, useState,
  useSyncExternalStore,
} from 'react'
import { useSheet } from './sheet.js'
import { toasterStyle } from './toaster-style.js'

type ToastTypes = 'normal' | 'action' | 'success' | 'info' | 'warning' | 'error' | 'loading' | 'default'
type Position = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top-center' | 'bottom-center'
type SwipeDirection = 'top' | 'right' | 'bottom' | 'left'
type Id = number | string
type Text = (() => ReactNode) | ReactNode
// biome-ignore lint/suspicious/noExplicitAny: the value of the promise of the page, or its error
type Any = any
type PromiseT<Data = Any> = Promise<Data> | (() => Promise<Data>)
interface PromiseIExtendedResult extends ExternalToast {
  message: ReactNode
}
type PromiseTExtendedResult<Data = Any> = PromiseIExtendedResult | ((data: Data) => PromiseIExtendedResult | Promise<PromiseIExtendedResult>)
type PromiseTResult<Data = Any> = ReactNode | ((data: Data) => ReactNode | Promise<ReactNode>)
type PromiseData<Data = Any> = Omit<ExternalToast, 'description'> & {
  loading?: ReactNode
  /** The text, or a function that receives the value of the promise. */
  success?: PromiseTResult<Data> | PromiseTExtendedResult<Data>
  error?: PromiseTResult | PromiseTExtendedResult
  description?: PromiseTResult | undefined
  finally?: (() => void | Promise<void>) | undefined
}
type Slots = 'toast' | 'title' | 'description' | 'loader' | 'closeButton' | 'cancelButton' | 'actionButton' | 'success' | 'error' | 'info' | 'warning' | 'loading' | 'default' | 'content' | 'icon'
export interface ToastClassnames extends Partial<Record<Slots, string | undefined>> {}
interface ToastIcons extends Partial<Record<'success' | 'info' | 'warning' | 'error' | 'loading' | 'close', ReactNode>> {}
export interface Action {
  label: ReactNode
  /** event.preventDefault() leaves the notice open. */
  onClick: (event: MouseEvent<HTMLButtonElement, globalThis.MouseEvent>) => void
  actionButtonStyle?: CSSProperties | undefined
}
export interface ToastT {
  id: Id
  toasterId?: string | undefined
  title?: Text
  type?: ToastTypes | undefined
  icon?: ReactNode
  jsx?: ReactNode
  richColors?: boolean | undefined
  invert?: boolean | undefined
  closeButton?: boolean | undefined
  dismissible?: boolean | undefined
  description?: Text
  duration?: number | undefined
  delete?: boolean | undefined
  action?: Action | ReactNode
  cancel?: Action | ReactNode
  onDismiss?: ((toast: ToastT) => void) | undefined
  onAutoClose?: ((toast: ToastT) => void) | undefined
  promise?: PromiseT | undefined
  cancelButtonStyle?: CSSProperties | undefined
  actionButtonStyle?: CSSProperties | undefined
  style?: CSSProperties | undefined
  unstyled?: boolean | undefined
  className?: string | undefined
  classNames?: ToastClassnames | undefined
  descriptionClassName?: string | undefined
  position?: Position | undefined
  testId?: string | undefined
}
export interface ToastToDismiss {
  id: Id
  dismiss: boolean
}
export type ExternalToast = Omit<ToastT, 'id' | 'type' | 'title' | 'jsx' | 'delete' | 'promise'> & { id?: Id | undefined; toasterId?: string | undefined }
interface ToastOptions extends Pick<ToastT, 'className' | 'closeButton' | 'descriptionClassName' | 'style' | 'cancelButtonStyle' | 'actionButtonStyle' | 'duration' | 'unstyled' | 'classNames' | 'toasterId'> {
  closeButtonAriaLabel?: string | undefined
}
type Offset = Partial<Record<SwipeDirection, string | number | undefined>> | string | number
export interface ToasterProps {
  /** Shows only the notices with the same toasterId. */
  id?: string | undefined
  invert?: boolean | undefined
  theme?: 'light' | 'dark' | 'system' | undefined
  position?: Position | undefined
  /** Takes the focus to the notices. Alt+T, if none is given. */
  hotkey?: string[] | undefined
  richColors?: boolean | undefined
  /** All of them open, and not one over the other. */
  expand?: boolean | undefined
  duration?: number | undefined
  gap?: number | undefined
  visibleToasts?: number | undefined
  closeButton?: boolean | undefined
  toastOptions?: ToastOptions | undefined
  className?: string | undefined
  style?: CSSProperties | undefined
  offset?: Offset | undefined
  mobileOffset?: Offset | undefined
  dir?: 'rtl' | 'ltr' | 'auto' | undefined
  swipeDirections?: SwipeDirection[] | undefined
  icons?: ToastIcons | undefined
  customAriaLabel?: string | undefined
  containerAriaLabel?: string | undefined
}

// ---------- the list ----------
interface Item {
  key: number
  toast: ToastT
  /** It is on its way out, and the same id now makes another one. */
  leaving?: boolean
}
const empty: Item[] = []
/** The ones on the screen, from the newest. */
let shown = empty
/** All of them, from the oldest. */
let history: ToastT[] = []
const dismissed = new Set<Id>()
const listeners = new Set<() => void>()
let last = 0
let keys = 0
let told = true
function show(items: Item[]) {
  shown = items
  if (!told) return
  told = false
  // A notice may come from the render of another component, which cannot change this one.
  queueMicrotask(() => {
    told = true
    for (const listener of listeners) listener()
  })
}
const watch = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const useItems = () => useSyncExternalStore(watch, () => shown, () => empty)
const active = () => history.filter(({ id }) => !dismissed.has(id))

// toast.promise() answers with an object that has the id inside.
const plain = (id: Any): Id => id?.valueOf()
const idOf = (id: Any): Id => {
  const value = plain(id)
  return typeof value === 'number' || value ? value : ++last
}
type Data = ExternalToast & Pick<ToastT, 'type' | 'jsx' | 'promise'>
function create(title: Text, data: Data): Id {
  const id = idOf(data.id)
  // The server has no screen, and its memory is the same for everyone.
  if (typeof document === 'undefined') return id
  const next = { ...data, id, title, dismissible: data.dismissible ?? true }
  const again = dismissed.delete(id)
  const old = shown.find((item) => item.toast.id === id && !item.leaving)
  if (again || !history.some((item) => item.id === id)) history = [...history.filter((item) => item.id !== id), next]
  else history = history.map((item) => (item.id === id ? { ...item, ...next } : item))
  let extra = history.length - 100
  if (extra > 0) history = history.filter((item) => !(extra > 0 && dismissed.delete(item.id) && extra--))
  show(old ? shown.map((item) => (item === old ? { ...item, toast: { ...item.toast, delete: false, ...next } } : item)) : [{ key: ++keys, toast: next }, ...shown])
  return id
}
function dismiss(id?: Id): Id {
  const one = plain(id)
  const all = one === undefined || one === null
  for (const item of all ? active() : [{ id: one }]) dismissed.add(item.id)
  const out = ({ toast }: Item) => all || toast.id === one
  // With no Toaster on the page, nobody waits for the animation.
  show(listeners.size ? shown.map((item) => (out(item) && !item.leaving ? { ...item, toast: { ...item.toast, delete: true } } : item)) : shown.filter((item) => !out(item)))
  return id as Id
}
const leave = ({ key, toast }: Item) => {
  dismissed.add(toast.id)
  show(shown.map((item) => (item.key === key ? { ...item, leaving: true } : item)))
}

const isResponse = (value: Any): value is Response => typeof value?.ok === 'boolean' && typeof value.status === 'number'
type Unwrap<T> = { unwrap: () => Promise<T> }
function promise<T>(task: PromiseT<T>, data?: PromiseData<T>): (string & Unwrap<T>) | (number & Unwrap<T>) | Unwrap<T> {
  if (!data) return undefined as Any
  const { loading, success, error, description, finally: end, ...rest } = data
  let id = loading === undefined ? undefined : create(loading, { ...rest, promise: task, type: 'loading', description: typeof description === 'function' ? undefined : description })
  const answer = Promise.resolve(typeof task === 'function' ? task() : task)
  const settle = async (type: 'success' | 'error', text: Any, value: Any) => {
    const said = typeof text === 'function' ? await text(value) : text
    const more = typeof description === 'function' ? await (description as (value: Any) => ReactNode)(value) : description
    const { message, ...others } = typeof said === 'object' && !isValidElement(said) ? (said ?? {}) : { message: said }
    create(message, { id, type, description: more, ...others } as Data)
    id = undefined
  }
  const done = answer
    .then(async (value) => {
      if (isValidElement(value)) {
        create(value, { id, type: 'default' })
        id = undefined
      } else if (isResponse(value) && !value.ok) await settle('error', error, `HTTP error! status: ${value.status}`)
      else if (value instanceof Error) await settle('error', error, value)
      else if (success !== undefined) await settle('success', success, value)
    })
    .catch((reason) => (error === undefined ? undefined : settle('error', error, reason)))
    .finally(() => {
      if (id !== undefined) dismiss(id)
      return end?.()
    })
  // Who does not ask for the value does not have to handle the error.
  done.catch(() => {})
  const unwrap = () => done.then(() => answer)
  return (id === undefined ? { unwrap } : Object.assign(Object(id), { unwrap })) as Any
}

type Say = (message: Text, data?: ExternalToast) => Id
const say =
  (type?: ToastTypes): Say =>
  (message, data) =>
    create(message, { ...data, type })
/** Opens a notice, and answers with its id. The same id again changes the one that is open. */
export const toast: Say & Record<'success' | 'info' | 'warning' | 'error' | 'message' | 'loading', Say> & {
  custom: (jsx: (id: Id) => ReactElement, data?: ExternalToast) => Id
  promise: typeof promise
  dismiss: (id?: Id) => Id
  getHistory: () => (ToastT | ToastToDismiss)[]
  getToasts: () => (ToastT | ToastToDismiss)[]
} = /* @__PURE__ */ Object.assign(/* @__PURE__ */ say(), {
  success: /* @__PURE__ */ say('success'),
  info: /* @__PURE__ */ say('info'),
  warning: /* @__PURE__ */ say('warning'),
  error: /* @__PURE__ */ say('error'),
  message: /* @__PURE__ */ say(),
  loading: /* @__PURE__ */ say('loading'),
  custom(jsx: (id: Id) => ReactElement, data?: ExternalToast) {
    const id = idOf(data?.id)
    return create(undefined, { ...data, jsx: jsx(id), id, type: undefined })
  },
  promise,
  dismiss,
  getHistory: () => history,
  getToasts: active,
})
/** The notices that are open, from the newest. */
export function useSonner(): { toasts: ToastT[] } {
  return { toasts: useItems().flatMap((item) => (item.leaving || item.toast.delete ? [] : [item.toast])) }
}

// ---------- one notice ----------
const cn = (...classes: unknown[]) => classes.filter(Boolean).join(' ')
const svg = (size: number, box: number, props: object, ...children: ReactNode[]) => createElement('svg', { xmlns: 'http://www.w3.org/2000/svg', width: size, height: size, viewBox: `0 0 ${box} ${box}`, 'aria-hidden': true, ...props }, ...children)
const paths: Record<string, [box: number, path: string]> = {
  success: [20, 'M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z'],
  warning: [24, 'M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z'],
  info: [20, 'M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z'],
  error: [20, 'M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z'],
}
const drawing = (type: string | undefined) => {
  const [box, path] = paths[type ?? ''] ?? []
  return box ? svg(20, box, { fill: 'currentColor' }, createElement('path', { d: path, fillRule: 'evenodd', clipRule: 'evenodd' })) : null
}
const cross = () => svg(12, 24, { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }, createElement('path', { d: 'M18 6L6 18M6 6l12 12' }))
const wheel = (className: string, visible: boolean) =>
  createElement('div', { className: cn('sonner-loading-wrapper', className), 'data-visible': visible }, createElement('div', { className: 'sonner-spinner' }, ...Array.from({ length: 12 }, (_, i) => createElement('div', { className: 'sonner-loading-bar', style: { '--i': i } as CSSProperties }))))
const isAction = (action: unknown): action is Action => (action as Action | null | undefined)?.label !== undefined

interface NoticeProps {
  item: Item
  index: number
  /** How many are in the same corner. */
  count: number
  offset: number
  position: Position
  paused: boolean
  expanded: boolean
  toaster: ToasterProps
  measure: (key: number, height?: number) => void
}
function Notice({ item, index, count, offset, position, paused, expanded, toaster, measure }: NoticeProps) {
  const { toast } = item
  const { toastOptions = {}, icons = {}, expand = false } = toaster
  const { type, jsx, title, description, action, cancel } = toast
  const [y, x] = position.split('-') as [SwipeDirection, string]
  const node = useRef<HTMLLIElement>(null)
  const [mounted, setMounted] = useState(false)
  const [height, setHeight] = useState(0)
  const [swiping, setSwiping] = useState(false)
  const [swiped, setSwiped] = useState(false)
  const [out, setOut] = useState<string | null>(null)
  // Where it was when it began to leave, since the others move at once.
  const [left, setLeft] = useState<number>()
  const swipe = useRef<{ x: number; y: number; at: number; axis?: 'x' | 'y' | undefined }>(undefined)
  const removed = left !== undefined
  const loading = type === 'loading'
  const dismissible = toast.dismissible !== false
  const duration = toast.duration || toastOptions.duration || toaster.duration || 4000
  const classes = (slot: Slots) => cn(toastOptions.classNames?.[slot], toast.classNames?.[slot])
  const directions = toaster.swipeDirections ?? [y, x as SwipeDirection]

  const going = useRef(false)
  const close = (told?: ((toast: ToastT) => void) | undefined) => {
    if (going.current) return
    going.current = true
    setLeft(offset)
    leave(item)
    measure(item.key)
    told?.(toast)
    setTimeout(() => {
      const list = document.activeElement?.matches(':focus-visible') && node.current?.contains(document.activeElement) && node.current.parentElement
      show(shown.filter(({ key }) => key !== item.key))
      // The keyboard goes on from the notices that are left.
      if (list) setTimeout(() => list.isConnected && list.focus({ preventScroll: true }))
    }, 200)
  }
  const latest = useRef(close)
  latest.current = close

  useEffect(() => setMounted(true), [])
  useLayoutEffect(() => {
    const el = node.current
    if (!el || going.current) return
    const { height: old } = el.style
    el.style.height = 'auto'
    // The size on the screen of the ones behind is smaller.
    const size = Number.parseFloat(getComputedStyle(el).height) || 0
    el.style.height = old
    setHeight(size)
    measure(item.key, size)
  }, [mounted, title, description, jsx, action, cancel, item.key, measure])
  useEffect(() => () => measure(item.key), [item.key, measure])

  const time = useRef(duration)
  // A change in the notice gives it all of its time again.
  useEffect(() => {
    time.current = duration
  }, [duration, toast])
  useEffect(() => {
    // A timer with more than this ends at once.
    if (loading || paused || time.current > 2 ** 31 - 1) return
    const start = Date.now()
    const timer = setTimeout(() => latest.current(toast.onAutoClose), time.current)
    return () => {
      clearTimeout(timer)
      time.current -= Date.now() - start
    }
  }, [loading, paused, duration, toast])
  useEffect(() => {
    if (toast.delete) latest.current(toast.onDismiss)
  }, [toast])

  const stop = () => {
    swipe.current = undefined
    for (const axis of 'xy') node.current?.style.setProperty('--swipe-amount-' + axis, '0px')
    setSwiped(false)
    setSwiping(false)
  }
  /** How far it goes. To a side where it does not leave, it holds. */
  const moved = (event: PointerEvent) => {
    const { current: from } = swipe
    if (!from) return
    const by = { x: event.clientX - from.x, y: event.clientY - from.y }
    if (!from.axis && Math.max(Math.abs(by.x), Math.abs(by.y)) > 1) from.axis = Math.abs(by.x) > Math.abs(by.y) ? 'x' : 'y'
    const { axis } = from
    if (!axis) return
    const amount = by[axis]
    const to = (axis === 'x' ? ['left', 'right'] : ['top', 'bottom']) as SwipeDirection[]
    if (!to.some((side) => directions.includes(side))) return { axis, amount: 0, free: false }
    const free = directions.includes(to[amount > 0 ? 1 : 0] as SwipeDirection)
    return { axis, amount: free ? amount : amount / (1.5 + Math.abs(amount) / 20), free }
  }

  const kind = icons[type as 'success']
  const button = (slot: 'cancel' | 'action', value: Action | ReactNode) =>
    isValidElement(value)
      ? value
      : isAction(value)
        ? createElement(
            'button',
            {
              type: 'button',
              'data-button': true,
              [`data-${slot}`]: true,
              className: classes(`${slot}Button`),
              style: toast[`${slot}ButtonStyle`] || toastOptions[`${slot}ButtonStyle`],
              onClick: (event: MouseEvent<HTMLButtonElement, globalThis.MouseEvent>) => {
                if (slot === 'cancel' && !dismissible) return
                value.onClick?.(event)
                if (slot === 'cancel' || !event.defaultPrevented) close()
              },
            },
            value.label,
          )
        : null

  return createElement(
    'li',
    {
      ref: node,
      tabIndex: 0,
      className: cn(toastOptions.className, toast.className, classes('toast'), classes((type ?? 'default') as Slots)),
      'data-sonner-toast': '',
      'data-rich-colors': toast.richColors ?? toaster.richColors,
      'data-styled': !(jsx || toast.unstyled || toastOptions.unstyled),
      'data-mounted': mounted,
      'data-promise': !!toast.promise,
      'data-swiped': swiped,
      'data-removed': removed,
      'data-visible': index < (toaster.visibleToasts ?? 3),
      'data-y-position': y,
      'data-x-position': x,
      'data-index': index,
      'data-front': index === 0,
      'data-swiping': swiping,
      'data-dismissible': dismissible,
      'data-type': type,
      'data-invert': toast.invert || toaster.invert,
      'data-swipe-out': !!out,
      'data-swipe-direction': out,
      'data-expanded': !!(expanded || (expand && mounted)),
      'data-testid': toast.testId,
      style: {
        '--index': index,
        '--toasts-before': index,
        '--z-index': count - index,
        '--offset': `${left ?? offset}px`,
        '--initial-height': expand ? 'auto' : `${height}px`,
        ...toastOptions.style,
        ...toast.style,
      } as CSSProperties,
      onDragEnd: stop,
      onPointerCancel: stop,
      onPointerDown: (event: PointerEvent) => {
        const target = event.target as Element
        if (event.button === 2 || loading || !dismissible || removed) return
        // The pointer may go outside of the notice.
        target.setPointerCapture(event.pointerId)
        if (target.tagName === 'BUTTON') return
        setSwiping(true)
        swipe.current = { x: event.clientX, y: event.clientY, at: Date.now() }
      },
      onPointerMove: (event: PointerEvent) => {
        const text = getSelection()
        const mouse = event.pointerType === 'mouse'
        // With a finger, a long press chooses the text.
        if (!swipe.current || (!mouse && text?.toString())) return
        const move = moved(event)
        // The browser would drag the chosen text in the place of the notice.
        if (mouse && move) text?.removeAllRanges()
        if (!move) return
        if (move.amount) setSwiped(true)
        node.current?.style.setProperty('--swipe-amount-' + move.axis, `${move.amount}px`)
      },
      onPointerUp: () => {
        const { current: from } = swipe
        if (!from || removed) return
        const { axis } = from
        const amount = Number.parseFloat(node.current?.style.getPropertyValue('--swipe-amount-' + axis) ?? '') || 0
        const [side, name] = axis === 'x' ? (amount > 0 ? ['right', 'right'] : ['left', 'left']) : amount > 0 ? ['bottom', 'down'] : ['top', 'up']
        const far = Math.abs(amount)
        if (!axis || !directions.includes(side as SwipeDirection) || (far < 45 && far / (Date.now() - from.at) <= 0.11)) return stop()
        swipe.current = undefined
        setOut(name as string)
        close(toast.onDismiss)
      },
    },
    (toast.closeButton ?? toastOptions.closeButton ?? toaster.closeButton) && !jsx && !loading
      ? createElement('button', { type: 'button', 'aria-label': toastOptions.closeButtonAriaLabel ?? 'Close toast', 'data-close-button': true, 'data-disabled': false, className: classes('closeButton'), onClick: () => dismissible && close(toast.onDismiss) }, icons.close ?? cross())
      : null,
    (type || toast.icon || toast.promise) && toast.icon !== null && (kind !== null || toast.icon)
      ? createElement(
          'div',
          { 'data-icon': '', className: classes('icon') },
          loading && toast.icon ? toast.icon : loading || toast.promise ? (icons.loading ? createElement('div', { className: cn(classes('loader'), 'sonner-loader'), 'data-visible': loading }, icons.loading) : wheel(classes('loader'), loading)) : null,
          loading ? null : toast.icon || kind || drawing(type),
        )
      : null,
    createElement(
      'div',
      { 'data-content': '', className: classes('content') },
      createElement('div', { 'data-title': '', className: classes('title') }, jsx || (typeof title === 'function' ? title() : title)),
      description ? createElement('div', { 'data-description': '', className: cn(toastOptions.descriptionClassName, toast.descriptionClassName, classes('description')) }, typeof description === 'function' ? description() : description) : null,
    ),
    button('cancel', cancel),
    button('action', action),
  )
}

// ---------- the place ----------
function documentDirection() {
  const dir = document.documentElement.getAttribute('dir')
  return !dir || dir === 'auto' ? getComputedStyle(document.documentElement).direction : dir
}
const offsets = (prefix: string, offset: Offset | undefined, rest: string) =>
  Object.fromEntries(
    ['top', 'right', 'bottom', 'left'].map((side) => {
      const value = (typeof offset === 'object' ? offset[side as SwipeDirection] : offset) ?? rest
      return [`${prefix}-${side}`, typeof value === 'number' ? `${value}px` : value]
    }),
  )
const darkQuery = '(prefers-color-scheme: dark)'
const media = (change: () => void) => {
  const query = matchMedia(darkQuery)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}
const useMedia = (watched: boolean) => useSyncExternalStore(watched ? media : still, () => watched && matchMedia(darkQuery).matches, () => false)
const still = () => () => {}
const hidden = (change: () => void) => {
  document.addEventListener('visibilitychange', change)
  return () => document.removeEventListener('visibilitychange', change)
}
const altT = ['altKey', 'KeyT']
const fixed = (target: EventTarget) => (target as HTMLElement).dataset?.dismissible === 'false'

/** Where the notices show. One in the layout is enough. */
export const Toaster: FunctionComponent<ToasterProps & { ref?: Ref<HTMLElement> | undefined }> = ({ ref, ...toaster }) => {
  const { id, position: usual = 'bottom-right', hotkey = altT, theme = 'light', dir, gap = 14, containerAriaLabel = 'Notifications' } = toaster
  useSheet('tessurix-toaster', toasterStyle)
  const system = useMedia(theme === 'system')
  const away = useSyncExternalStore(hidden, () => document.hidden, () => false)
  const items = useItems().filter(({ toast }) => (id ? toast.toasterId === id : !toast.toasterId))
  const [heights, setHeights] = useState<Record<number, number>>({})
  const [expanded, setExpanded] = useState(false)
  const [interacting, setInteracting] = useState(false)
  const [keyboard, setKeyboard] = useState(false)
  const region = useRef<HTMLElement | null>(null)
  /** Who had the focus before the notices. */
  const before = useRef<HTMLElement | null>(null)
  const measure = useCallback((key: number, height?: number) => {
    setHeights((all) => {
      if (all[key] === height) return all
      const { [key]: _, ...others } = all
      return height === undefined ? others : { ...others, [key]: height }
    })
  }, [])
  const back = () => {
    before.current?.focus({ preventScroll: true })
    before.current = null
  }

  useEffect(() => {
    if (items.length <= 1) setExpanded(false)
    if (!items.length) {
      setInteracting(false)
      setKeyboard(false)
      back()
    }
  }, [items.length])
  const pressing = hotkey.join('+')
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const list = region.current?.querySelector('ol')
      const pressed = !!pressing && pressing.split('+').every((key) => (event as Any)[key] || event.code === key)
      if (pressed && list) {
        setExpanded(true)
        list.focus()
      }
      if (event.code === 'Escape' && region.current?.contains(document.activeElement)) setExpanded(false)
    }
    document.addEventListener('keydown', press)
    return () => document.removeEventListener('keydown', press)
  }, [pressing])
  useEffect(() => back, [])

  const place = ({ toast }: Item) => toast.position ?? usual
  return createElement(
    'section',
    {
      ref: (node: HTMLElement | null) => {
        region.current = node
        if (typeof ref === 'function') return ref(node)
        if (ref) ref.current = node
      },
      'aria-label': toaster.customAriaLabel ?? `${containerAriaLabel} ${pressing.replace(/Key|Digit/g, '')}`,
      tabIndex: -1,
      'aria-live': 'polite',
      'aria-relevant': 'additions text',
      'aria-atomic': 'false',
      suppressHydrationWarning: true,
      'data-react-aria-top-layer': true,
    },
    [...new Set([usual, ...items.map(place)])].map((position) => {
      const here = items.filter((item) => place(item) === position)
      if (!here.length) return null
      const [y, x] = position.split('-')
      const front = here.find((item) => !item.leaving)
      let offset = 0
      return createElement(
        'ol',
        {
          key: position,
          dir: !dir || dir === 'auto' ? documentDirection() : dir,
          tabIndex: -1,
          className: toaster.className,
          'data-sonner-toaster': true,
          'data-sonner-theme': theme === 'system' ? (system ? 'dark' : 'light') : theme,
          'data-y-position': y,
          'data-x-position': x,
          style: { '--front-toast-height': `${(front && heights[front.key]) ?? 0}px`, '--width': '356px', '--gap': `${gap}px`, ...toaster.style, ...offsets('--offset', toaster.offset, '24px'), ...offsets('--mobile-offset', toaster.mobileOffset, '16px') } as CSSProperties,
          onFocus: (event: FocusEvent<HTMLElement>) => {
            // Who arrives with Tab has all the time to read.
            setKeyboard(event.target.matches(':focus-visible'))
            if (!fixed(event.target) && !event.currentTarget.contains(event.relatedTarget)) before.current ??= event.relatedTarget as HTMLElement | null
          },
          onBlur: (event: FocusEvent<HTMLElement>) => {
            // The browser itself lost the focus, or it is still in here.
            if ([event.relatedTarget, document.activeElement].some((el) => event.currentTarget.contains(el))) return
            // A press on another field leaves the focus there.
            if (event.relatedTarget && !keyboard) before.current = null
            setKeyboard(false)
            back()
          },
          onMouseEnter: () => setExpanded(true),
          onMouseMove: () => setExpanded(true),
          onMouseLeave: () => !interacting && setExpanded(false),
          onDragEnd: () => setExpanded(false),
          onPointerDown: (event: PointerEvent) => !fixed(event.target) && setInteracting(true),
          onPointerUp: () => setInteracting(false),
          onPointerCancel: () => setInteracting(false),
        },
        here.map((item, index) => {
          const at = offset
          if (!item.leaving) offset += (heights[item.key] ?? 0) + gap
          return createElement(Notice, { key: item.key, item, index, count: here.length, offset: at, position, paused: expanded || interacting || keyboard || away, expanded, toaster, measure })
        }),
      )
    }),
  )
}
