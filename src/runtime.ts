export interface Binding {
  subscribe(render: (value: string | boolean) => void): () => void
}
export function signal<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: (): T => value,
    set(next: T): void {
      if (Object.is(next, value)) return
      value = next
      for (const notify of listeners) notify()
    },
    bind(format: (value: T) => string | boolean): Binding {
      return {
        subscribe(render) {
          const notify = () => render(format(value))
          notify()
          listeners.add(notify)
          return () => listeners.delete(notify)
        },
      }
    },
  }
}

export type Child = Node | string | number | Binding | undefined | null | boolean | readonly Child[]
type Text = string | number
type SvgAttribute =
  | 'viewBox' | 'xmlns' | 'fill' | 'stroke' | 'stroke-width' | 'stroke-linecap' | 'stroke-linejoin'
  | 'stroke-dasharray' | 'stroke-dashoffset' | 'stroke-miterlimit' | 'stroke-opacity' | 'fill-rule'
  | 'fill-opacity' | 'clip-rule' | 'clip-path' | 'mask' | 'filter' | 'opacity' | 'd' | 'cx' | 'cy' | 'r'
  | 'rx' | 'ry' | 'x' | 'y' | 'x1' | 'y1' | 'x2' | 'y2' | 'dx' | 'dy' | 'points' | 'transform' | 'rotate'
  | 'offset' | 'stop-color' | 'stop-opacity' | 'gradientUnits' | 'gradientTransform' | 'spreadMethod'
  | 'patternUnits' | 'patternContentUnits' | 'patternTransform' | 'preserveAspectRatio' | 'text-anchor'
  | 'dominant-baseline' | 'font-size' | 'font-family' | 'font-weight' | 'textLength' | 'startOffset'
  | 'marker-start' | 'marker-mid' | 'marker-end' | 'markerWidth' | 'markerHeight' | 'markerUnits' | 'refX'
  | 'refY' | 'orient' | 'pathLength' | 'vector-effect' | 'clipPathUnits' | 'maskUnits' | 'maskContentUnits'
  | 'filterUnits' | 'in' | 'in2' | 'result' | 'stdDeviation' | 'mode' | 'values' | 'operator'
  | 'flood-color' | 'flood-opacity'
type SvgTag =
  | 'svg' | 'g' | 'path' | 'circle' | 'ellipse' | 'line' | 'polyline' | 'polygon' | 'rect' | 'text'
  | 'tspan' | 'textPath' | 'defs' | 'symbol' | 'use' | 'marker' | 'mask' | 'pattern' | 'clipPath'
  | 'linearGradient' | 'radialGradient' | 'stop' | 'filter' | 'feGaussianBlur' | 'feOffset' | 'feBlend'
  | 'feColorMatrix' | 'feMerge' | 'feMergeNode' | 'feFlood' | 'feComposite' | 'feDropShadow' | 'image'
  | 'desc' | 'title'
/** Elements that would bypass the document head, CSP or escaping are rejected by the type checker. */
type UnsupportedTag =
  | 'html' | 'head' | 'body' | 'base' | 'link' | 'meta' | 'script' | 'style' | 'noscript' | 'template'
  | 'slot' | 'object' | 'embed' | 'frame' | 'frameset' | 'param'
export type Attrs = Partial<Record<SvgAttribute, Text>> & {
  style?: string
  lang?: string
  target?: string
  rel?: string
  download?: string
  hreflang?: string
  referrerpolicy?: string
  colspan?: number
  rowspan?: number
  span?: number
  headers?: string
  abbr?: string
  datetime?: string
  cite?: string
  start?: number
  reversed?: boolean
  width?: Text
  height?: Text
  sizes?: string
  srcset?: string
  media?: string
  loading?: string
  decoding?: string
  fetchpriority?: string
  poster?: string
  preload?: string
  crossorigin?: string
  loop?: boolean
  muted?: boolean
  autoplay?: boolean
  playsinline?: boolean
  kind?: string
  srclang?: string
  default?: boolean
  usemap?: string
  shape?: string
  coords?: string
  allow?: string
  allowfullscreen?: boolean
  sandbox?: string
  form?: string
  formaction?: string
  formmethod?: string
  formnovalidate?: boolean
  novalidate?: boolean
  enctype?: string
  list?: string
  size?: Text
  cols?: number
  wrap?: string
  minlength?: number
  low?: number
  high?: number
  optimum?: number
  spellcheck?: boolean
  translate?: 'yes' | 'no'
  draggable?: boolean
  contenteditable?: boolean | string
  autocapitalize?: string
  enterkeyhint?: string
  autofocus?: boolean
  inert?: boolean
  accesskey?: string
  popovertargetaction?: string
  itemprop?: string
  itemscope?: boolean
  itemtype?: string
  itemid?: string
  id?: string
  title?: string
  for?: string
  dir?: 'rtl' | 'ltr' | 'auto'
  label?: string
  placeholder?: string
  tabindex?: number
  min?: number | string
  max?: number | string
  step?: number
  value?: string | number
  maxlength?: number
  accept?: string
  inputmode?: string
  pattern?: string
  rows?: number
  scope?: string
  popover?: 'auto' | 'manual'
  popovertarget?: string
  open?: boolean
  hidden?: boolean
  selected?: boolean
  checked?: boolean
  required?: boolean
  readonly?: boolean
  multiple?: boolean
  [key: `aria-${string}`]: string | number | boolean
  [key: `data-${string}`]: string | number | boolean
  ref?: (el: HTMLElement) => void | (() => void)
  onInput?: (event: Event) => void
  onChange?: (event: Event) => void
  onKeyDown?: (event: KeyboardEvent) => void
  onFocus?: (event: FocusEvent) => void
  onBlur?: (event: FocusEvent) => void
  onClose?: (event: Event) => void
  onContextMenu?: (event: MouseEvent) => void
  onPointerDown?: (event: PointerEvent) => void
  onPointerEnter?: (event: PointerEvent) => void
  onPointerLeave?: (event: PointerEvent) => void
  action?: string
  src?: string
  alt?: string
  controls?: boolean
  href?: string
  class?: string
  children?: Child
  role?: string
  type?: string
  name?: string
  method?: 'get' | 'post' | 'dialog'
  autocomplete?: string
  onSubmit?: (event: SubmitEvent) => void
  disabled?: Binding | boolean
  onClick?: (event: MouseEvent) => void
}
declare global {
  namespace JSX {
    type Element = HTMLElement
    interface ElementChildrenAttribute {
      children: unknown
    }
    type IntrinsicElements = Record<
      Exclude<keyof HTMLElementTagNameMap, UnsupportedTag> | SvgTag,
      { [K in keyof Attrs]: Attrs[K] | undefined }
    >
  }
}

let scope: Set<() => void> | undefined

const mounts = new WeakMap<Element, () => void>()

export function mount(root: Element, view: () => Node): () => void {
  const previous = scope
  const cleanups = new Set<() => void>()
  scope = cleanups
  const dispose = () => {
    for (const remove of cleanups) remove()
    cleanups.clear()
  }
  try {
    const node = view()
    root.replaceChildren(node)
    mounts.get(root)?.()
    const unmount = () => {
      if (mounts.get(root) !== unmount) return
      mounts.delete(root)
      dispose()
      if (node.parentNode === root) root.removeChild(node)
    }
    mounts.set(root, unmount)
    return unmount
  } catch (error) {
    dispose()
    throw error
  } finally {
    scope = previous
  }
}

function observe(binding: Binding, render: Parameters<Binding['subscribe']>[0]): void {
  if (!scope) throw new Error('Use mount para criar uma interface reativa')
  scope.add(binding.subscribe(render))
}

function append(parent: HTMLElement, child: Child): void {
  if (child == null || typeof child === 'boolean') return
  if (child instanceof Node) parent.append(child)
  else if (typeof child !== 'object') parent.append(String(child))
  else if ('subscribe' in child) {
    const text = document.createTextNode('')
    observe(child, (value) => {
      text.data = String(value)
    })
    parent.append(text)
  } else for (const item of child) append(parent, item)
}

const words = (text: string) => new Set(text.split(' '))
const flags = /* @__PURE__ */ words(
  'controls open hidden selected checked required readonly multiple disabled reversed loop muted autoplay playsinline default allowfullscreen formnovalidate novalidate autofocus inert itemscope',
)
const urls = /* @__PURE__ */ words('href src poster cite action formaction xlink:href')
const media = /* @__PURE__ */ words('img image source video audio track')
// Case matters here: the HTML parser restores the same names inside <svg>.
export const svgTags = /* @__PURE__ */ words(
  'svg g path circle ellipse line polyline polygon rect text tspan textPath defs symbol use marker mask pattern clipPath linearGradient radialGradient stop filter feGaussianBlur feOffset feBlend feColorMatrix feMerge feMergeNode feFlood feComposite feDropShadow image desc title',
)
const events = /* @__PURE__ */ words(
  'onPointerDown onClick onSubmit onInput onChange onKeyDown onFocus onBlur onClose onContextMenu onPointerEnter onPointerLeave',
)
/**
 * The type checker owns the list of attribute names. At run time only the unsafe ones are refused:
 * inline handlers and srcdoc, plus the props used by the framework.
 */
export function attributeKind(key: string) {
  if (flags.has(key)) return 'flag'
  if (urls.has(key)) return 'url'
  if (/^[a-z][\w:-]*$/i.test(key) && !/^(on.*|srcdoc|children|ref|responsiveSet)$/i.test(key)) return 'text'
}
/** Browsers ignore control characters and spaces before a scheme, so the check does too. */
function safeUrl(tag: string, value: unknown) {
  const url = String(value)
  const compact = url.replace(/[\0- ]+/g, '')
  if (!/^(javascript|vbscript|data):/i.test(compact)) return url
  if (media.has(tag) && /^data:(image|audio|video)\//i.test(compact)) return url
  console.warn('Tessurix: endereço bloqueado em <' + tag + '>. Use http, https ou um caminho local.')
}
/** One set of rules for HTML and DOM output, so SSR and later client renders agree. */
export function eachAttribute(
  tag: string,
  attrs: Record<string, unknown>,
  emit: (name: string, value: unknown, kind: 'text' | 'flag') => void,
) {
  if (tag === 'form' && attrs.action != null) {
    const action = String(attrs.action)
    if (/^([a-z][a-z\d+.-]*:|[\\/]{2})/i.test(action.replace(/[\0- ]+/g, '')))
      throw Error('Form action must be a local path')
    if (action.startsWith('/_actions/') && (attrs.method !== 'post' || !/^\/_actions\/[\w-]+$/.test(action)))
      throw Error('Expected POST action')
  }
  if (tag === 'img') {
    if (attrs.alt == null) emit('alt', '', 'text')
    const set = attrs.responsiveSet
    if (
      typeof set === 'string' &&
      /^\/_tessurix\/img\/[\w./ -]+(?:, \/_tessurix\/img\/[\w./ -]+)*$/.test(set)
    )
      emit('srcset', set, 'text')
  }
  for (const name of Object.keys(attrs)) {
    const value = attrs[name]
    if (value == null) continue
    const kind = attributeKind(name)
    if (kind === 'url') {
      const url = safeUrl(tag, value)
      if (url !== undefined) emit(name, url, 'text')
    } else if (kind === 'flag' || (kind && typeof value !== 'object' && typeof value !== 'function'))
      emit(name, value, kind)
  }
}
export function activateAttributes(el: HTMLElement, attrs: Attrs, own: (dispose: () => void) => void) {
  for (const [name, value] of Object.entries(attrs)) {
    if (events.has(name) && typeof value === 'function') {
      const event = name.slice(2).toLowerCase()
      const listener = value as EventListener
      el.addEventListener(event, listener)
      own(() => el.removeEventListener(event, listener))
    }
  }
  if (typeof attrs.disabled === 'object' && attrs.disabled)
    own(attrs.disabled.subscribe((v) => el.toggleAttribute('disabled', Boolean(v))))
  const dispose = attrs.ref?.(el)
  if (typeof dispose === 'function') own(dispose)
}
export function h<P extends object>(
  tag: string | ((props: P & { children?: Child }) => HTMLElement),
  props: P | null,
  ...children: Child[]
): HTMLElement {
  const attrs = Object.assign({}, props, children.length ? { children } : {})
  if (typeof tag === 'function') return tag(attrs)
  const el = svgTags.has(tag)
    ? (document.createElementNS('http://www.w3.org/2000/svg', tag) as Element as HTMLElement)
    : document.createElement(tag)
  const native: Attrs = attrs
  eachAttribute(tag, attrs as Record<string, unknown>, (name, value, kind) => {
    if (kind === 'text') el.setAttribute(name, String(value))
    // Reactive flags are applied by activateAttributes.
    else if (typeof value !== 'object') el.toggleAttribute(name, Boolean(value))
  })
  append(el, native.children ?? null)
  activateAttributes(el, native, (dispose) => scope?.add(dispose))
  return el
}

export interface ListWindow {
  viewport: HTMLElement
  rowHeight: number
  height: number
  overscan?: number
}

export function visibleRange(count: number, top: number, options: Omit<ListWindow, 'viewport'>) {
  const { height, rowHeight, overscan = 4 } = options
  if (
    ![height, rowHeight].every((n) => Number.isFinite(n) && n > 0) ||
    !Number.isSafeInteger(overscan) ||
    overscan < 0
  )
    throw new RangeError('Invalid list dimensions')
  const offset = Math.max(0, Math.min(top, count * rowHeight - height))
  const start = Math.max(0, Math.floor(offset / rowHeight) - overscan)
  const end = Math.min(count, Math.ceil((offset + height) / rowHeight) + overscan)
  return { start, end, before: start * rowHeight, after: (count - end) * rowHeight }
}

type BindRow<T> = (format: (row: T) => string | boolean) => Binding

/** Owns the children of an empty container. Use immutable rows and stable, unique keys. */
export function keyedList<T, K>(
  host: HTMLElement,
  key: (row: T) => K,
  view: (initial: T, bind: BindRow<T>) => HTMLElement,
  windowing?: ListWindow,
) {
  if (host.childNodes.length) throw new Error('List host must be empty')
  return keyedRows(host, key, view, windowing)
}
export interface ListEntry<T> {
  node: HTMLElement
  update: (row: T) => void
  dispose: () => void
}
/** Shared by keyedList and by List, which adopts rows already rendered on the server. */
export function keyedRows<T, K>(
  host: HTMLElement,
  key: (row: T) => K,
  view: (initial: T, bind: BindRow<T>) => HTMLElement,
  windowing?: ListWindow,
  adopted: readonly (readonly [K, ListEntry<T>])[] = [],
) {
  function create(item: T) {
    const previous = scope
    const cleanups = new Set<() => void>()
    const dispose = () => {
      for (const fn of cleanups) fn()
    }
    scope = cleanups
    try {
      const state = signal(item)
      const node = view(item, state.bind)
      return { node, update: state.set, dispose }
    } catch (error) {
      dispose()
      throw error
    } finally {
      scope = previous
    }
  }

  type Entry = ListEntry<T>
  let current = new Map<K, Entry>(adopted)
  let data: readonly T[] = []
  let stopped = false
  let first = -1,
    last = -1
  function reconcile(rows: readonly T[], scrolling = false) {
    if (stopped) throw new Error('Disposed list')
    const range = windowing && visibleRange(rows.length, windowing.viewport.scrollTop, windowing)
    const start = range?.start ?? 0,
      end = range?.end ?? rows.length
    if (scrolling && first === start && last === end) return
    const next = new Map<K, Entry>()
    const added: Entry[] = []
    try {
      for (let i = start; i < end; i++) {
        const item = rows[i]!
        const id = key(item)
        if (next.has(id)) throw new Error('Duplicate list key')
        let entry = current.get(id)
        if (!entry) {
          entry = create(item)
          added.push(entry)
        }
        next.set(id, entry)
      }
    } catch (error) {
      for (const entry of added) entry.dispose()
      throw error
    }
    for (const [id, entry] of current) {
      if (!next.has(id)) {
        entry.dispose()
        entry.node.remove()
      }
    }
    let cursor = host.firstChild
    let index = start
    for (const entry of next.values()) {
      entry.update(rows[index++]!)
      if (entry.node === cursor) cursor = cursor.nextSibling
      else host.insertBefore(entry.node, cursor)
    }
    if (range) {
      host.style.paddingTop = range.before + 'px'
      host.style.paddingBottom = range.after + 'px'
    }
    first = start
    last = end
    current = next
    data = rows
  }
  const scroll = () => reconcile(data, true)
  const viewport = windowing?.viewport
  const saved = [
    host.style.paddingTop,
    host.style.paddingBottom,
    viewport?.style.height,
    viewport?.style.overflow,
  ] as const
  if (windowing && viewport) {
    visibleRange(0, 0, windowing)
    viewport.style.height = windowing.height + 'px'
    viewport.style.overflow = 'auto'
    viewport.addEventListener('scroll', scroll)
  }
  function dispose() {
    if (stopped) return
    stopped = true
    if (viewport) {
      viewport.removeEventListener('scroll', scroll)
      host.style.paddingTop = saved[0]
      host.style.paddingBottom = saved[1]
      viewport.style.height = saved[2] ?? ''
      viewport.style.overflow = saved[3] ?? ''
    }
    for (const entry of current.values()) entry.dispose()
    current.clear()
    host.replaceChildren()
    data = []
  }
  scope?.add(dispose)
  return { set: (rows: readonly T[]) => reconcile(rows), dispose }
}

export interface ListProps<T, K> extends Omit<Attrs, 'ref' | 'children'> {
  /** A signal with immutable rows. */
  each: { get: () => readonly T[]; bind: (f: (rows: readonly T[]) => string) => Binding }
  /** Stable and unique key. Rows with the same key keep their DOM nodes. */
  by: (row: T) => K
  as?: 'ul' | 'ol' | 'div' | 'section' | 'tbody' | 'dl' | 'nav' | 'g'
  children: (row: T, bind: BindRow<T>) => HTMLElement
}
/** Keyed list rendered on the server and updated row by row in the browser. */
export function List<T, K>({ each, by, as = 'ul', children, ...attrs }: ListProps<T, K>): HTMLElement {
  const view = listView(children)
  return h(as, {
    ...attrs,
    ref: (el: HTMLElement) => {
      const list = keyedList(el, by, view)
      const stop = each.bind(() => '').subscribe(() => list.set(each.get()))
      return () => {
        stop()
        list.dispose()
      }
    },
  })
}
/** The classic TSX factory passes children as an array. */
export function listView<F extends (...args: never[]) => unknown>(children: F | readonly F[]): F {
  const view = typeof children === 'function' ? children : children[0]
  if (typeof view !== 'function') throw Error('List expects one function as children')
  return view
}

// A consistent root for CSS variants and integration with accessibility tools.
export function uiComponent<P extends object>(slot: string, render: (props: P) => HTMLElement) {
  return (props: P & { className?: string; rootId?: string }) => {
    const { className, rootId, ...rest } = props
    const node = render(rest as P)
    node.setAttribute('data-slot', slot)
    if (className) node.className = (node.className + ' ' + className).trim()
    if (rootId && !node.id) node.id = rootId
    return node
  }
}

/** A state-driven subtree. The factory must build fresh nodes on each update. */
export function controlled<T>(
  state: { get: () => T; bind: (f: (value: T) => string) => Binding },
  view: (value: T) => HTMLElement,
) {
  return h('div', {
    class: 'contents',
    ref: (el: HTMLElement) => {
      let release: () => void = () => {}
      const unsubscribe = state
        .bind(() => '')
        .subscribe(() => {
          const focus = focusSnapshot(el)
          release = mount(el, () => view(state.get()))
          focus()
        })
      return () => {
        unsubscribe()
        release()
      }
    },
  })
}
export function focusSnapshot(root: HTMLElement) {
  const selector = 'button,input,textarea,select,a,[tabindex]'
  const active = document.activeElement
  const index = Array.from(root.querySelectorAll(selector)).indexOf(active!)
  return () => {
    if (index >= 0) root.querySelectorAll<HTMLElement>(selector)[index]?.focus({ preventScroll: true })
  }
}
export type RouteParams = Record<string, string | string[] | undefined>
export interface ServerCookies {
  get(name: string): string | undefined
  set(
    name: string,
    value: string,
    options?: {
      path?: string
      maxAge?: number
      httpOnly?: boolean
      sameSite?: 'Strict' | 'Lax' | 'None'
    },
  ): void
  delete(name: string, options?: { path?: string }): void
}
export interface RouteContext<P = RouteParams> {
  params: P
  user: string | null
  cookies: ServerCookies
  redirect(path: string, status?: 301 | 302 | 303 | 307 | 308): Response
  revalidatePath(path: string): Promise<void>
  revalidateTag(tag: string): Promise<void>
}
export interface ServerProps<P = RouteParams> {
  locale?: string
  params: P
  user?: string | null
  query: URLSearchParams
  cookies: ServerCookies
  notFound(): never
  /** Local path, or an absolute URL whose origin is in redirectOrigins (_routes.server.ts). */
  redirect(path: string): never
}
/** Props of _layout.server.tsx. Request data is absent when the page is static. */
export interface LayoutProps<P = RouteParams>
  extends Pick<ServerProps<P>, 'params' | 'query' | 'locale' | 'user'>,
    Partial<Pick<ServerProps<P>, 'cookies' | 'notFound' | 'redirect'>> {
  children: HTMLElement
}

declare const __TX_IMAGES__: string
let imageWidths: Record<string, number[]> | undefined
export function createTranslator<K extends string>(
  messages: Record<string, Record<K, string>>,
  fallback: string,
) {
  if (!Object.hasOwn(messages, fallback)) throw Error('Missing fallback locale')
  return (locale: string, key: K, values: Record<string, number | string> = {}) => {
    const dict = Object.hasOwn(messages, locale) ? messages[locale] : undefined
    const value = dict?.[key] ?? messages[fallback]![key]
    if (typeof value !== 'string') throw Error('Unknown translation')
    return value.replace(/\{(\w+)\}/g, (token, name: string) =>
      Object.hasOwn(values, name) ? String(values[name]) : token,
    )
  }
}
export function imageSet(src: string) {
  if (typeof __TX_IMAGES__ === 'undefined' || !/^\/[\w./-]+$/.test(src)) return ''
  const widths = (imageWidths ??= JSON.parse(__TX_IMAGES__) as Record<string, number[]>)
  return widths[src]?.map((w) => '/_tessurix/img/' + w + src + '.webp ' + w + 'w').join(', ') ?? ''
}
export function makeImage(create: typeof h) {
  return function Image({
    src,
    alt,
    width,
    height,
    priority = false,
    sizes = '100vw',
    class: cls,
  }: {
    src: string
    alt: string
    width: number
    height: number
    priority?: boolean
    sizes?: string
    class?: string
  }) {
    if (typeof alt !== 'string' || ![width, height].every((n) => Number.isSafeInteger(n) && n > 0))
      throw Error('Image requires alt and dimensions')
    return create('img', {
      src,
      alt,
      width,
      height,
      sizes,
      class: cls,
      responsiveSet: imageSet(src),
      loading: priority ? 'eager' : 'lazy',
      decoding: 'async',
      fetchpriority: priority ? 'high' : 'auto',
    })
  }
}
export function makeLink(create: typeof h) {
  return function Link({
    href,
    prefetch = 'intent',
    children,
    ...rest
  }: Attrs & { href: string; prefetch?: 'intent' | 'visible' | 'none'; children?: Child }) {
    return create('a', { ...rest, href, 'data-prefetch': prefetch }, children)
  }
}
export const Image = /* @__PURE__ */ makeImage(h)
export const Link = /* @__PURE__ */ makeLink(h)
export function localFont(options: {
  family: string
  src: string
  weight?: number
  style?: 'normal' | 'italic'
  preload?: boolean
}) {
  return { ...options, preload: options.preload ?? true }
}
