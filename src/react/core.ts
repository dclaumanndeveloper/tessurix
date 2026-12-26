import React, {
  createContext,
  createElement,
  useCallback,
  use,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type AllHTMLAttributes,
  type ComponentType,
  type Context,
  type ElementType,
  type JSX as ReactJSX,
  type ReactElement,
  type ReactNode,
} from 'react'
import { embed, foreign, here, isBinding, lifeNow, read, type Binding, type Child, type Embedded } from '../runtime.js'

declare module 'react' {
  interface StyleHTMLAttributes<T> {
    /** CSS of this component. The build puts it in the style sheet. */
    jsx?: boolean | undefined
    global?: boolean | undefined
  }
}

interface Around {
  children?: Child | ReactNode
  /** With another key, the component starts again when the page brings new data. */
  key?: string | number
}
/** Where an action of the component has a ReactNode, one of the server has elements of Tessurix. */
type Known<T> = ReactNode extends T
  ? // biome-ignore lint/suspicious/noExplicitAny: it goes in the answer and comes back in the arguments
    any
  : T extends Whole
    ? T
    : T extends object
      ? { [K in keyof T]: Known<T[K]> }
      : T
type Whole = ((...args: never[]) => unknown) | Date | RegExp | URL | Blob | FormData | ArrayBuffer | ArrayBufferView | ReadonlyMap<unknown, unknown> | ReadonlySet<unknown> | PromiseLike<unknown>
/** Accepts what the React component accepts. Where it takes a ReactNode, Tessurix elements work too. */
type Accept<T> =
  | T
  | (Extract<T, string | number | boolean> extends never ? never : Binding)
  | (ReactNode extends T ? Child : never)
  | (T extends (...args: infer A) => Promise<infer R> ? (...args: { [K in keyof A]: Known<A[K]> }) => Promise<Known<R>> : never)
export type ReactProps<P> = { [K in keyof P]: Accept<P[K]> }

/** A component with another call for component="h1", such as the ones of MUI. The attributes of that element come along. */
type Tagged<V, P> = V extends { (props: infer Other): unknown; (props: infer _): unknown }
  ? 'component' extends keyof Other
    ? { component?: ElementType } & ReactProps<Omit<AllHTMLAttributes<HTMLElement>, keyof P | 'component'>>
    : unknown
  : unknown

/** Where the region is: [path, search, params]. Kept as text, so equal places are the same value. */
interface Place {
  text(): string
  /** Position of these children in the region, the same on the server and in the browser. */
  index(part: Embedded): number | undefined
  /** Address of the browser now. */
  here?(): string
  /** Changes each time the page opens, and stays the same in the history. */
  visit?(): string
  /** False while the element is not in the page yet. */
  ready?(): boolean
  /** On the server: what is being drawn. React may draw some components later. */
  drawing?: { at: Current; context: Values | undefined; wait: Current['wait'] } | undefined
}
// Older versions of React 19 do not have it.
const Activity = Reflect.get(React, 'Activity') as typeof React.Activity | undefined
/** Set by the browser code of the development server. */
const strict = () => !!Reflect.get(globalThis, Symbol.for('tessurix.strict'))
/** Pages that leave keep their state. Set by the server with cacheComponents. */
const keeping = () => !!Reflect.get(globalThis, Symbol.for('tessurix.activity'))
/** The contexts that the project and its packages created. The build fills it, in the copy of React that they use. */
type Registry = Set<Context<unknown>> & { plain?: typeof createContext }
const registry = Reflect.get(createContext, Symbol.for('tessurix.contexts')) as Registry | undefined
export const PlaceContext = (registry?.plain ?? createContext)<Place | undefined>(undefined)

/**
 * A component of React inside the children of another one has its own root, so it needs the contexts of the one around it.
 * The server gives them while it draws the children. The browser keeps them in a room for each place with children.
 */
type Values = Map<Context<unknown>, unknown> & {
  /** What useServerInsertedHTML() received in the components around. */
  inserted?: Inserted[][]
}
/** sent: the HTML that the page already has. */
export interface Inserted {
  callback: () => ReactNode
  sent: Set<string>
}
/** What useServerInsertedHTML() calls, and the libraries that read it from the context. */
export type Insert = ((callback: () => ReactNode) => void) & {
  list?: Inserted[]
  /** What Head received. */
  heads?: ReactNode[]
}
export const ServerInsertedHTMLContext = (registry?.plain ?? createContext)<Insert | null>(null)
const contextsHere = (): Values => new Map([...(registry ?? [])].map((context) => [context, use(context)]))
const provide = (values: Values, list: Iterable<Context<unknown>>, view: ReactNode) =>
  [...list].reduceRight<ReactNode>((inside, context) => createElement(context.Provider, { value: values.get(context) }, inside), view)
class Room {
  values: Values | undefined
  /** What the server also had. */
  first: Values | undefined
  listeners = new Set<() => void>()
  set(values: Values) {
    const old = this.values
    this.first ??= values
    if (old?.size === values.size && [...values].every(([context, value]) => Object.is(old.get(context), value))) return
    this.values = values
    for (const notify of this.listeners) notify()
  }
  listen = (notify: () => void) => {
    this.listeners.add(notify)
    return () => this.listeners.delete(notify)
  }
}
/** By the element that has the children, which moves with them. */
const rooms = new WeakMap<Element, Room>()
function Outside({ room, children }: { room: Room; children?: ReactNode }) {
  const values = useSyncExternalStore(room.listen, () => room.values as Values, () => (room.first ?? room.values) as Values)
  // Another list would start the component again.
  const [list] = useState(() => [...values.keys()])
  return provide(values, list, children)
}

export interface Engine {
  /** view: the component, when the page can wait for what it asks for while it is drawn. */
  toHtml(node: ReactNode, prefix: string | undefined, inserted: Inserted[][], view: object | undefined): string | Promise<string>
  start(el: HTMLElement, node: ReactNode, prefix: string, hydrate: boolean): { render(node: ReactNode, later?: boolean): void; unmount(): void }
}
interface Current {
  scope?: string
  text: string
  count: number
  changes?: [string, string][]
  /** Of the component of React around what is being drawn. */
  context?: Values | undefined
  /** Gives a mark that the page changes for the HTML when it arrives. */
  wait?: ((job: Promise<string>) => string) | undefined
}
const current = () => Reflect.get(globalThis, Symbol.for('tessurix.location')) as Current | undefined
const element = Symbol.for('tessurix.element')
interface Drawn {
  tree: () => ReactElement
  parts: Embedded[]
  /** The same component with other props. el: its HTML, which has the new children. */
  /** late: it has promises, and what is on the screen stays until they arrive. */
  update?: (next: Drawn, el: HTMLElement, late?: boolean) => void
}
type Foreign = { element?: Drawn }
const isElement = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && element in value

function inside(values: Values, { drawing }: Place, draw: () => string) {
  if (!drawing) return draw()
  const slot = Symbol.for('tessurix.location')
  const { at, context, wait } = drawing
  const outer = current()
  const before = { context: at.context, wait: at.wait }
  Object.assign(at, { context: values.size ? values : context, wait })
  Reflect.set(globalThis, slot, at)
  try {
    return draw()
  } finally {
    Object.assign(at, before)
    Reflect.set(globalThis, slot, outer)
  }
}
export interface ComponentOptions {
  /** 'list': the component receives each child of the page apart, for Children.map(), Children.count() and children.map(). */
  children?: 'list'
}
/** Children of Tessurix stay in the HTML, and their nodes move with this element. */
function Part({ part }: { part: Embedded }) {
  const place = useContext(PlaceContext)
  const index = place?.index(part)
  const values = contextsHere()
  const inserted = useContext(ServerInsertedHTMLContext)?.list
  if (inserted) values.inserted = [...(place?.drawing?.context?.inserted ?? []), inserted]
  const [room] = useState(() => new Room())
  useLayoutEffect(() => {
    room.set(values)
    enterAll()
  })
  const inner = useMemo(() => {
    let html: string | undefined
    return {
      // On the server React reads it after this component, because another component of React inside has its own hooks.
      get __html() {
        return (html ??= typeof document !== 'undefined' ? '' : index === undefined || !place ? part.html(values) : inside(values, place, () => part.html(values)))
      },
    }
    // The server draws it once, with the values of that moment.
  }, [part])
  const ref = useCallback(
    (el: HTMLElement | null) => {
      if (!el) return
      const release = part.attach(el)
      const holder = el.firstElementChild
      if (holder) rooms.set(holder, room)
      // The server drew these children with the values that this component has now.
      room.first = undefined
      return release
    },
    [part, room],
  )
  return createElement('span', {
    ref,
    className: 'contents',
    'data-part': index,
    suppressHydrationWarning: true,
    dangerouslySetInnerHTML: inner,
  })
}

/** Turns each prop into a function, because a signal may change its value later. */
function convert(value: unknown, parts: Embedded[], signals: Binding[]): () => unknown {
  if (isBinding(value)) {
    signals.push(value)
    return () => read(value)
  }
  if (isElement(value)) {
    // Components of React inside others share the same tree, so their contexts work.
    const own = (value as Foreign).element
    if (own) {
      parts.push(...own.parts)
      return own.tree
    }
    const part = embed(value)
    parts.push(part)
    return () => createElement(Part, { part })
  }
  if (Array.isArray(value) && value.some((item) => isBinding(item) || isElement(item) || Array.isArray(item))) {
    const items = value.map((item) => convert(item, parts, signals))
    return () => items.map((item) => item())
  }
  return () => value
}

const entering = new Map<HTMLElement, (room: Room) => void>()
let watching: MutationObserver | undefined
/** Starts the components whose place in the page has the contexts already. */
function enterAll() {
  for (const [el, open] of [...entering]) {
    const holder = el.isConnected && el.parentElement?.closest('[data-part]')?.firstElementChild
    const room = holder ? rooms.get(holder) : undefined
    if (!room?.values) continue
    entering.delete(el)
    open(room)
  }
  if (entering.size) return
  watching?.disconnect()
  watching = undefined
}
/**
 * Starts after the component around it. The HTML of a navigation enters the page later, inside a layout that may already be there.
 * A click that comes before waits too.
 */
function enter(el: HTMLElement, open: (room: Room) => void) {
  const clicks: MouseEvent[] = []
  const hold = (event: MouseEvent) => {
    if ((event.target as Element).closest('a[href]')) return
    event.preventDefault()
    event.stopImmediatePropagation()
    clicks.push(event)
  }
  el.addEventListener('click', hold, true)
  entering.set(el, (room) => {
    el.removeEventListener('click', hold, true)
    open(room)
    for (const event of clicks)
      if (event.target instanceof Element && event.target.isConnected) {
        // React only hears a change in a field that it already took over, and it takes over the place of an event like this one.
        event.target.dispatchEvent(new Event('compositionend'))
        event.target.dispatchEvent(new MouseEvent('click', event))
      }
  })
  enterAll()
  if (!entering.size || watching) return
  watching = new MutationObserver(enterAll)
  watching.observe(document, { childList: true, subtree: true })
}

export function bridge({ toHtml, start }: Engine) {
  // How callServer() shows in React what an action drew.
  if (typeof document !== 'undefined') Reflect.set(globalThis, Symbol.for('tessurix.react'), createElement)
  /** Makes a component of React work as a component of Tessurix. */
  function reactComponent<K extends keyof ReactJSX.IntrinsicElements>(
    View: K,
    options?: ComponentOptions,
  ): (props: ReactProps<ReactJSX.IntrinsicElements[K]> & Around) => HTMLElement
  function reactComponent<P extends object, V>(
    View: ComponentType<P> & V,
    options?: ComponentOptions,
  ): (props: ReactProps<P> & Around & Tagged<V, P>) => HTMLElement
  function reactComponent<P extends object>(View: ComponentType<P> | string, { children }: ComponentOptions = {}) {
    return Object.assign(ReactRegion, children === 'list' && { eachChild: true })
    function ReactRegion(props: ReactProps<P> & Around): HTMLElement {
      const parts: Embedded[] = []
      const signals: Binding[] = []
      const { children, ...rest } = props as Record<string, unknown>
      const fields = Object.entries(rest).map(([name, value]) => [name, convert(value, parts, signals)] as const)
      const items = (Array.isArray(children) ? children : children === undefined ? [] : [children]).map((item) =>
        convert(item, parts, signals),
      )
      const build = (): ReactElement =>
        createElement(
          View as ComponentType<Record<string, unknown>>,
          Object.fromEntries(fields.map(([name, get]) => [name, get()])),
          ...items.map((get) => get() as ReactNode),
        )
      const Live = () => {
        // Signals passed as props draw the component again.
        useSyncExternalStore(listen, version, version)
        return build()
      }
      let changes = 0
      const version = () => changes
      const listen = (notify: () => void) => {
        const stops = signals.map((signal) => {
          let first = true
          return signal.subscribe(() => {
            if (first) first = false
            else {
              changes++
              notify()
            }
          })
        })
        return () => stops.forEach((stop) => stop())
      }
      const life = lifeNow()
      const tree = () => (signals.length ? createElement(Live) : build())
      const own: Drawn = { tree, parts }
      return foreign({
        inner: parts,
        element: own,
        html(attrs) {
          const at = current()
          const text = at?.text ?? '["/","",{},[],{}]'
          let asked = false
          const place: Place = {
            drawing: at && { at, context: at.context, wait: at.wait },
            // Without attributes the component never runs in the browser, so its children belong to what is around it.
            index: (part) => (attrs ? parts.indexOf(part) : undefined),
            text() {
              asked = true
              return text
            },
          }
          // The scope and the order identify the region, so the same page has the same HTML.
          const prefix = at?.scope ? 'tx' + at.scope + '-' + at.count++ : 'tx' + Math.random().toString(36).slice(2, 10)
          const around = at?.context
          const view = createElement(PlaceContext.Provider, { value: place }, attrs && Activity && keeping() ? createElement(Activity, { mode: 'visible', children: tree() }) : tree())
          const drawn = toHtml(around ? provide(around, around.keys(), view) : view, attrs && prefix, around?.inserted ?? [], at?.wait && (View as object))
          const html = typeof drawn === 'string' ? drawn : at!.wait!(drawn)
          // While it waits, nobody knows what it will ask for.
          if (typeof drawn !== 'string') asked = true
          if (attrs) {
            if (around) attrs['data-around'] = ''
            attrs['data-foreign'] = prefix
            if (asked) attrs['data-at'] = text
            if (typeof drawn !== 'string') attrs['data-waited'] = ''
          }
          if (asked && attrs) at?.changes?.push([html, typeof drawn === 'string' ? parts.map((part) => part.html()).join('') : ''])
          return html
        },
        attach(el, first) {
          let server = el.dataset.at
          let shown = own
          // It came in a navigation. The data may be newer here, and so may the context, such as a language that the visitor chose.
          if (('waited' in el.dataset || 'around' in el.dataset) && (!el.isConnected || el.closest('[data-tx-page][data-visit]'))) el.dataset.waited = 'again'
          const place: Place = {
            text: () => server ?? here(el),
            here: () => here(el),
            visit: () => el.closest<HTMLElement>('[data-tx-page]')?.dataset.visit ?? '0',
            index: (part) => shown.parts.indexOf(part),
            ready: () => el.isConnected,
          }
          const hydrate = first && el.hasChildNodes()
          // Before React touches the region, so the nodes survive even if React draws it again.
          const adopt = (root: HTMLElement, list: Embedded[]) => {
            for (const holder of root.querySelectorAll<HTMLElement>('[data-part]'))
              if (holder.closest('[data-foreign]') === root) list[Number(holder.dataset.part)]?.adopt(holder)
          }
          if (hydrate) adopt(el, parts)
          // The same tree as the server, whose HTML starts with the mark of <Activity>.
          // Scripts, sheets and preloads that a component asks for come before it.
          let mark = el.firstChild
          while (mark && /^(SCRIPT|LINK|STYLE|META|TITLE)$/.test(mark.nodeName)) mark = mark.nextSibling
          const activity = Activity && life && (!hydrate || (mark?.nodeType === 8 && (mark as Comment).data === '&')) ? Activity : undefined
          let node = tree()
          let mode: 'visible' | 'hidden' = 'visible'
          const draw = () => {
            const own = createElement(PlaceContext.Provider, { value: place }, activity ? createElement(activity, { mode, children: node }) : node)
            const view = room ? createElement(Outside, { room }, own) : own
            return strict() ? createElement(React.StrictMode, null, view) : view
          }
          let room: Room | undefined
          let root: ReturnType<Engine['start']> | undefined
          let closed = false
          const open = (found?: Room) => {
            if (closed) return
            room = found
            root = start(el, draw(), el.dataset.foreign ?? '', hydrate)
          }
          const change = (next: typeof mode) => {
            mode = next
            root?.render(draw())
          }
          if ('around' in el.dataset) enter(el, open)
          else open()
          const leave = activity && life?.add({ hide: () => change('hidden'), show: () => change('visible') })
          own.update = (next, from, late) => {
            const old = shown
            // Until it enters the page, the address is the one of its HTML.
            server = from.dataset.at ?? server
            adopt(from, next.parts)
            shown = next
            node = next.tree()
            // The children are nodes of the page, which cannot wait.
            root?.render(draw(), late && !old.parts.length && !next.parts.length)
            old.parts.forEach((part) => part.dispose())
          }
          return () => {
            leave?.()
            closed = true
            entering.delete(el)
            root?.unmount()
            shown.parts.forEach((part) => part.dispose())
          }
        },
      })
    }
  }
  return reactComponent
}

const moved = (notify: () => void) => {
  document.addEventListener('tessurix:navigated', notify)
  return () => document.removeEventListener('tessurix:navigated', notify)
}
/** The visit to the page around the component. */
export function useVisit(): string {
  const place = useContext(PlaceContext)
  const now = () => place?.visit?.() ?? '0'
  return useSyncExternalStore(moved, now, now)
}
/** Path, query and params of the page, the same on the server and in the first render.
 * Then the parts of the address below the layout, and the ones of its regions. */
export function usePlace(): [
  path: string,
  search: string,
  params: Record<string, string | string[] | undefined>,
  segments: string[],
  regions: Record<string, string[]>,
] {
  const place = useContext(PlaceContext)
  const now = () => place?.here?.() ?? here()
  const server = () => place?.text() ?? here()
  const text = useSyncExternalStore(moved, () => (place?.ready?.() === false ? server() : now()), server)
  return useMemo(() => JSON.parse(text), [text])
}

/** A promise that use() reads at once. Its values are also in it, for code that does not wait. */
function ready<T extends object>(value: T) {
  const promise = Promise.resolve(value)
  const own = Object.entries(value).filter(([name]) => !(name in promise) && !/^(status|value|reason)$/.test(name))
  return Object.assign(promise, Object.fromEntries(own), { status: 'fulfilled', value })
}
/** For a page of Next.js with "use client": it receives params and searchParams as promises. */
export function pageView<P extends object>(View: ComponentType<P>) {
  return function PageView({ params, query, ...rest }: { params?: object; query?: object; children?: ReactNode }) {
    // The values of the address, and not the objects.
    const values = useMemo(() => ({ ...(params && { params: ready(params) }), ...(query && { searchParams: ready(query) }) }), [JSON.stringify([params, query])])
    return createElement(View, { ...rest, ...values } as unknown as P)
  }
}
