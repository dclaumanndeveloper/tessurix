import {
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
import { embed, foreign, isBinding, read, type Binding, type Child, type Embedded, withoutBase } from '../runtime.js'

/** Accepts what the React component accepts. Where it takes a ReactNode, Tessurix elements work too. */
type Accept<T> =
  | T
  | (Extract<T, string | number | boolean> extends never ? never : Binding)
  | (ReactNode extends T ? Child : never)
export type ReactProps<P> = { [K in keyof P]: Accept<P[K]> }

/** Where the region is: [path, search, params]. Kept as text, so equal places are the same value. */
interface Place {
  text(): string
  /** Position of these children in the region, the same on the server and in the browser. */
  index(part: Embedded): number
  /** Address of the browser now. */
  here?(): string
  /** False while the element is not in the page yet. */
  ready?(): boolean
}
export const PlaceContext = createContext<Place | undefined>(undefined)

export interface Engine {
  toHtml(node: ReactNode, prefix: string | undefined): string
  start(el: HTMLElement, node: ReactNode, prefix: string, hydrate: boolean): { render(node: ReactNode): void; unmount(): void }
}
interface Current {
  scope?: string
  text: string
  count: number
  changes?: [string, string][]
}
const current = () => Reflect.get(globalThis, Symbol.for('tessurix.location')) as Current | undefined
const element = Symbol.for('tessurix.element')
type Foreign = { element?: { tree: () => ReactElement; parts: Embedded[] } }
const isElement = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && element in value

/** Children of Tessurix stay in the HTML, and their nodes move with this element. */
function Part({ part }: { part: Embedded }) {
  const place = useContext(PlaceContext)
  const inner = useMemo(() => ({ __html: typeof document === 'undefined' ? part.html() : '' }), [part])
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
  /** Makes a component of React work as a component of Tessurix. */
  function reactComponent<K extends keyof ReactJSX.IntrinsicElements>(
    View: K,
  ): (props: ReactProps<ReactJSX.IntrinsicElements[K]> & { children?: Child | ReactNode }) => HTMLElement
  function reactComponent<P extends object>(
    View: ComponentType<P>,
  ): (props: ReactProps<P> & { children?: Child | ReactNode }) => HTMLElement
  function reactComponent<P extends object>(View: ComponentType<P> | string) {
    return function ReactRegion(props: ReactProps<P> & { children?: Child | ReactNode }): HTMLElement {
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
      const tree = () => (signals.length ? createElement(Live) : build())
      return foreign({
        inner: parts,
        element: { tree, parts },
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
          const html = toHtml(createElement(PlaceContext.Provider, { value: place }, tree()), attrs && prefix)
          if (attrs) {
            attrs['data-foreign'] = prefix
            if (asked) attrs['data-at'] = text
          }
          if (asked && attrs) at?.changes?.push([html, parts.map((part) => part.html()).join('')])
          return html
        },
        attach(el, first) {
          const server = el.dataset.at
          const place: Place = {
            text: () => server ?? here(el),
            here: () => here(el),
            index: (part) => parts.indexOf(part),
            ready: () => el.isConnected,
          }
          const hydrate = first && el.hasChildNodes()
          if (hydrate) {
            // Before React touches the region, so the nodes survive even if React draws it again.
            for (const holder of el.querySelectorAll<HTMLElement>('[data-part]'))
              if (holder.closest('[data-foreign]') === el) parts[Number(holder.dataset.part)]?.adopt(holder)
          }
          const root = start(el, createElement(PlaceContext.Provider, { value: place }, tree()), el.dataset.foreign ?? '', hydrate)
          return () => {
            root.unmount()
            parts.forEach((part) => part.dispose())
          }
        },
      })
    }
  }
  return reactComponent
}

function here(el?: HTMLElement) {
  const { params = '{}', segments = '[]', regions = '{}' } =
    document.querySelector<HTMLElement>('#tessurix [data-page]')?.dataset ?? {}
  // Only a component of a layout has parts of the address below it.
  const layout = el?.closest<HTMLElement>('[data-layout],[data-region],[data-page],dialog')?.dataset.layout
  const folders = layout?.split('/').slice(0, -1)
  const own = Object.entries(JSON.parse(regions) as Record<string, [string, string[]]>).filter(([, [from]]) => from === folders?.join('/'))
  return JSON.stringify([
    withoutBase(location.pathname),
    location.search.slice(1),
    JSON.parse(params),
    folders ? JSON.parse(segments).slice(folders.length) : [],
    Object.fromEntries(own.map(([name, [, parts]]) => [name, parts])),
  ])
}
const moved = (notify: () => void) => {
  document.addEventListener('tessurix:navigated', notify)
  return () => document.removeEventListener('tessurix:navigated', notify)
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
