import React, {
  createContext,
  createElement,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ComponentType,
  type JSX as ReactJSX,
  type ReactElement,
  type ReactNode,
} from 'react'
import { embed, foreign, here, isBinding, lifeNow, read, type Binding, type Child, type Embedded } from '../runtime.js'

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

/** Where the region is: [path, search, params]. Kept as text, so equal places are the same value. */
interface Place {
  text(): string
  /** Position of these children in the region, the same on the server and in the browser. */
  index(part: Embedded): number
  /** Address of the browser now. */
  here?(): string
  /** Changes each time the page opens, and stays the same in the history. */
  visit?(): string
  /** False while the element is not in the page yet. */
  ready?(): boolean
}
// Older versions of React 19 do not have it.
const Activity = Reflect.get(React, 'Activity') as typeof React.Activity | undefined
/** Set by the browser code of the development server. */
const strict = () => !!Reflect.get(globalThis, Symbol.for('tessurix.strict'))
/** Pages that leave keep their state. Set by the server with cacheComponents. */
const keeping = () => !!Reflect.get(globalThis, Symbol.for('tessurix.activity'))
export const PlaceContext = createContext<Place | undefined>(undefined)

export interface Engine {
  toHtml(node: ReactNode, prefix: string | undefined): string
  start(el: HTMLElement, node: ReactNode, prefix: string, hydrate: boolean): { render(node: ReactNode, later?: boolean): void; unmount(): void }
}
interface Current {
  scope?: string
  text: string
  count: number
  changes?: [string, string][]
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

/** Children of Tessurix stay in the HTML, and their nodes move with this element. */
function Part({ part }: { part: Embedded }) {
  const place = useContext(PlaceContext)
  const inner = useMemo(() => {
    let html: string | undefined
    return {
      // On the server React reads it after this component, because another component of React inside has its own hooks.
      get __html() {
        return (html ??= typeof document === 'undefined' ? part.html() : '')
      },
    }
  }, [part])
  const ref = useCallback((el: HTMLElement | null) => (el ? part.attach(el) : undefined), [part])
  return createElement('span', {
    ref,
    className: 'contents',
    'data-part': place?.index(part),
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

export function bridge({ toHtml, start }: Engine) {
  // How callServer() shows in React what an action drew.
  if (typeof document !== 'undefined') Reflect.set(globalThis, Symbol.for('tessurix.react'), createElement)
  /** Makes a component of React work as a component of Tessurix. */
  function reactComponent<K extends keyof ReactJSX.IntrinsicElements>(
    View: K,
  ): (props: ReactProps<ReactJSX.IntrinsicElements[K]> & Around) => HTMLElement
  function reactComponent<P extends object>(
    View: ComponentType<P>,
  ): (props: ReactProps<P> & Around) => HTMLElement
  function reactComponent<P extends object>(View: ComponentType<P> | string) {
    return function ReactRegion(props: ReactProps<P> & Around): HTMLElement {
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
            index: (part) => parts.indexOf(part),
            text() {
              asked = true
              return text
            },
          }
          // The scope and the order identify the region, so the same page has the same HTML.
          const prefix = at?.scope ? 'tx' + at.scope + '-' + at.count++ : 'tx' + Math.random().toString(36).slice(2, 10)
          const html = toHtml(createElement(PlaceContext.Provider, { value: place }, attrs && Activity && keeping() ? createElement(Activity, { mode: 'visible', children: tree() }) : tree()), attrs && prefix)
          if (attrs) {
            attrs['data-foreign'] = prefix
            if (asked) attrs['data-at'] = text
          }
          if (asked && attrs) at?.changes?.push([html, parts.map((part) => part.html()).join('')])
          return html
        },
        attach(el, first) {
          let server = el.dataset.at
          let shown = own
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
          const mark = el.firstChild
          const inside = Activity && life && (!hydrate || (mark?.nodeType === 8 && (mark as Comment).data === '&')) ? Activity : undefined
          let node = tree()
          let mode: 'visible' | 'hidden' = 'visible'
          const draw = () => {
            const view = createElement(PlaceContext.Provider, { value: place }, inside ? createElement(inside, { mode, children: node }) : node)
            return strict() ? createElement(React.StrictMode, null, view) : view
          }
          const root = start(el, draw(), el.dataset.foreign ?? '', hydrate)
          const change = (next: typeof mode) => {
            mode = next
            root.render(draw())
          }
          const leave = inside && life?.add({ hide: () => change('hidden'), show: () => change('visible') })
          own.update = (next, from, late) => {
            const old = shown
            // Until it enters the page, the address is the one of its HTML.
            server = from.dataset.at ?? server
            adopt(from, next.parts)
            shown = next
            node = next.tree()
            // The children are nodes of the page, which cannot wait.
            root.render(draw(), late && !old.parts.length && !next.parts.length)
            old.parts.forEach((part) => part.dispose())
          }
          return () => {
            leave?.()
            root.unmount()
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
