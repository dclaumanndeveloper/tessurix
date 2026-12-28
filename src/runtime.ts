export type Primitive = string | number | boolean | null | undefined
export interface Binding {
  subscribe: (render: (value: Primitive) => void) => () => void
}
type Job = () => void
interface Source<T = unknown> {
  get(): T
  /** Calls stale when the value may have changed. The reader compares the values itself. */
  watch(stale: Job): Job
}
export interface Readable<T> {
  get: () => T
  bind: (format: (value: T) => Primitive) => Binding
  subscribe: (render: (value: T) => void) => () => void
}
export interface Signal<T> extends Readable<T> {
  set: (next: T) => void
}

let tracker: Map<Source, unknown> | undefined
let guard: ((error: unknown) => void) | undefined
let depth = 0
const queue = new Set<Job>()

function track<T>(deps: typeof tracker, run: () => T): T {
  const previous = tracker
  tracker = deps
  try {
    return run()
  } finally {
    tracker = previous
  }
}
/** Read signals without making the current computed or effect depend on them. */
export function untrack<T>(run: () => T): T {
  return track(undefined, run)
}
/** Errors thrown now, or later by effects and bindings created now, go to the handler. */
export function withGuard<T>(handler: typeof guard, run: () => T): T {
  const previous = guard
  guard = handler
  try {
    return run()
  } finally {
    guard = previous
  }
}
function guarded(handler: typeof guard, run: Job) {
  try {
    withGuard(handler, () => untrack(run))
  } catch (error) {
    if (!handler) throw error
    handler(error)
  }
}
function flush() {
  if (depth) return
  depth++
  const errors: unknown[] = []
  let left = 100_000
  try {
    for (const job of queue) {
      queue.delete(job)
      if (!left--) {
        queue.clear()
        throw Error('Atualização em ciclo: um efeito altera o sinal que ele mesmo lê')
      }
      try {
        job()
      } catch (error) {
        errors.push(error)
      }
    }
  } finally {
    depth--
  }
  if (errors.length) throw errors[0]
}
/** Group several changes into one update of the page. */
export function batch<T>(run: () => T): T {
  depth++
  try {
    return run()
  } finally {
    depth--
    flush()
  }
}
function unchanged(deps: Map<Source, unknown>) {
  try {
    for (const [source, value] of deps) if (!Object.is(source.get(), value)) return false
    return true
  } catch {
    return false
  }
}
function readable<T>(source: Source<T>): Readable<T> {
  const subscribe = (render: (value: T) => void) => {
    const handler = guard
    const run = () =>
      guarded(handler, () => {
        const next = source.get()
        if (Object.is(next, last)) return
        last = next
        render(next)
      })
    const stop = source.watch(() => queue.add(run))
    const release = () => {
      stop()
      queue.delete(run)
    }
    let last: T
    try {
      untrack(() => render((last = source.get())))
    } catch (error) {
      release()
      throw error
    }
    return release
  }
  return {
    get: source.get,
    subscribe,
    bind: (format) => ({ subscribe: (render) => subscribe((value) => render(format(value))) }),
  }
}
export function signal<T>(initial: T): Signal<T> {
  let value = initial
  const watchers = new Set<Job>()
  const source = {
    get(): T {
      tracker?.set(source, value)
      return value
    },
    watch(stale: Job) {
      watchers.add(stale)
      return () => void watchers.delete(stale)
    },
  }
  return {
    ...readable<T>(source),
    set(next: T): void {
      if (Object.is(next, value)) return
      value = next
      for (const stale of watchers) stale()
      flush()
    },
  }
}
/** A read-only value derived from the signals read inside the function. */
export function computed<T>(compute: () => T): Readable<T> {
  const watchers = new Set<Job>()
  let deps = new Map<Source, unknown>()
  const links: Links = new Map()
  let fresh = false
  let result: () => T
  const stale = () => {
    if (!fresh) return
    fresh = false
    for (const notify of [...watchers]) notify()
  }
  function read(): T {
    if (fresh) return result()
    if (!deps.size || !untrack(() => unchanged(deps))) {
      const next = new Map<Source, unknown>()
      try {
        const value = track(next, compute)
        result = () => value
      } catch (error) {
        result = () => {
          throw error
        }
      }
      deps = next
    }
    if (watchers.size) relink(links, deps, stale)
    // Without readers nothing reports a change, so the next read compares the sources.
    fresh = watchers.size > 0
    return result()
  }
  const source = {
    get(): T {
      const value = read()
      tracker?.set(source, value)
      return value
    },
    watch(notify: Job) {
      watchers.add(notify)
      if (watchers.size === 1)
        try {
          read()
        } catch {
          // The reader gets the same error from get().
        }
      return () => {
        watchers.delete(notify)
        if (watchers.size) return
        relink(links, new Map(), stale)
        fresh = false
      }
    },
  }
  return readable<T>(source)
}
type Links = Map<Source, Job>
// Sources read again keep their link, so a shared computed is not torn down and built again.
function relink(links: Links, next: Map<Source, unknown>, stale: Job) {
  for (const source of next.keys()) if (!links.has(source)) links.set(source, source.watch(stale))
  for (const [source, stop] of links)
    if (!next.has(source)) {
      links.delete(source)
      stop()
    }
}
/**
 * Runs in the browser after the component enters the page, and again when a signal it read changes.
 * The returned function runs before each new execution and when the component leaves.
 */
export function effect(run: () => void | (() => void)): () => void {
  const handler = guard
  let deps: Map<Source, unknown> | undefined
  const links: Links = new Map()
  let clean: void | Job
  let stopped = false
  let hidden = false
  const release = () => {
    const last = clean
    clean = undefined
    last?.()
  }
  const start = () => {
    guarded(handler, () => {
      if (stopped || hidden || (deps && unchanged(deps))) return
      release()
      const next = new Map<Source, unknown>()
      try {
        clean = track(next, run)
      } finally {
        if (stopped || hidden) release()
        else {
          relink(links, next, stale)
          deps = next
          // The effect itself may have changed what it read.
          if (!unchanged(next)) stale()
        }
      }
    })
    flush()
  }
  const stale = () => void queue.add(start)
  const quiet = () => {
    queue.delete(start)
    relink(links, new Map(), stale)
    release()
  }
  // A page that leaves with its state: the effect is cleaned up, and runs again when the page returns.
  const leave = life.use()?.add({
    hide() {
      hidden = true
      quiet()
      deps = undefined
    },
    show() {
      hidden = false
      start()
    },
  })
  const stop = () => {
    if (stopped) return
    stopped = true
    leave?.()
    quiet()
  }
  if (scope) {
    scope.cleanups.add(stop)
    scope.ready.push(start)
  } else start()
  return stop
}

let context: ReadonlyMap<object, unknown> | undefined
function within<T>(values: typeof context, run: () => T): T {
  const previous = context
  context = values
  try {
    return run()
  } finally {
    context = previous
  }
}
/** A value available to the components created inside provide(), without passing props. */
export function createContext<T>(fallback: T) {
  const id = {}
  return {
    use: (): T => (context?.has(id) ? (context.get(id) as T) : fallback),
    provide: <R>(value: T, view: () => R): R => within(new Map(context).set(id, value), view),
  }
}
interface Activity {
  hide(): void
  show(): void
}
/** What a part of the page does while it is out of the document, with its state. */
interface Life extends Activity {
  add(part: Activity): () => void
}
const life = createContext<Life | undefined>(undefined)
/** The life of the part of the page that is being built. */
export const lifeNow = (): Life | undefined => life.use()
/** Runs with a life of its own. */
export function living<T>(run: (own: Life) => T): T {
  const parts = new Set<Activity>()
  let away = false
  const change = (name: keyof Activity) => {
    if (away === (name === 'hide')) return
    away = !away
    for (const part of [...parts]) part[name]()
  }
  const own: Life = {
    add(part) {
      parts.add(part)
      return () => void parts.delete(part)
    },
    hide: () => change('hide'),
    show: () => change('show'),
  }
  return life.provide(own, () => run(own))
}
/** Views created later, such as list rows, still see the context of the place that declared them. */
export function keepContext<A extends unknown[], R>(view: (...args: A) => R): (...args: A) => R {
  const values = context
  return values ? (...args) => within(values, () => view(...args)) : view
}

export type Child = Node | string | number | Binding | undefined | null | boolean | readonly Child[]
type Text = string | number
type EventHandler<E = Event> = (event: E) => void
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
  | 'flood-color' | 'flood-opacity' | 'attributeName' | 'dur' | 'begin' | 'end' | 'from' | 'to'
  | 'keyTimes' | 'keySplines' | 'keyPoints' | 'calcMode' | 'repeatCount' | 'repeatDur' | 'additive' | 'accumulate'
  | 'baseFrequency' | 'numOctaves' | 'seed' | 'stitchTiles' | 'scale' | 'xChannelSelector' | 'yChannelSelector'
  | 'radius' | 'tableValues' | 'slope' | 'intercept' | 'amplitude' | 'exponent' | 'surfaceScale'
  | 'diffuseConstant' | 'specularConstant' | 'specularExponent' | 'azimuth' | 'elevation' | 'pointsAtX'
  | 'pointsAtY' | 'pointsAtZ' | 'limitingConeAngle' | 'order' | 'kernelMatrix' | 'divisor' | 'bias'
  | 'targetX' | 'targetY' | 'edgeMode' | 'preserveAlpha' | 'lighting-color'
type SvgTag =
  | 'svg' | 'g' | 'path' | 'circle' | 'ellipse' | 'line' | 'polyline' | 'polygon' | 'rect' | 'text'
  | 'tspan' | 'textPath' | 'defs' | 'symbol' | 'use' | 'marker' | 'mask' | 'pattern' | 'clipPath'
  | 'linearGradient' | 'radialGradient' | 'stop' | 'filter' | 'feGaussianBlur' | 'feOffset' | 'feBlend'
  | 'feColorMatrix' | 'feMerge' | 'feMergeNode' | 'feFlood' | 'feComposite' | 'feDropShadow' | 'image'
  | 'desc' | 'title' | 'animate' | 'animateMotion' | 'animateTransform' | 'mpath' | 'set'
  | 'feComponentTransfer' | 'feConvolveMatrix' | 'feDiffuseLighting' | 'feDisplacementMap' | 'feDistantLight'
  | 'feFuncA' | 'feFuncB' | 'feFuncG' | 'feFuncR' | 'feMorphology' | 'fePointLight' | 'feSpecularLighting'
  | 'feSpotLight' | 'feTile' | 'feTurbulence'
type Css = (text: TemplateStringsArray, ...values: (string | number)[]) => string
function onlyBuilt(): never {
  throw Error('css`` only works in files that the build of Tessurix compiles')
}
/**
 * CSS for <style jsx>{css`p { color: red }`}</style>, in a constant or in another file. The build takes it out of the code.
 * css.resolve`` gives a class for elements of another component.
 */
export const css: Css & { global: Css; resolve: (text: TemplateStringsArray, ...values: (string | number)[]) => { className: string; styles: null } } =
  /* @__PURE__ */ Object.assign(() => onlyBuilt(), { global: () => onlyBuilt(), resolve: () => onlyBuilt() })
/** Elements that would bypass the document head, CSP or escaping are rejected by the type checker. */
type UnsupportedTag =
  | 'html' | 'head' | 'body' | 'base' | 'link' | 'meta' | 'script' | 'style' | 'noscript' | 'template'
  | 'slot' | 'object' | 'embed' | 'frame' | 'frameset' | 'param'
/** CSS with the names of JavaScript: { fontSize: 20, '--cor': 'red' }. A number is in pixels, except in properties without a unit. */
export type CSSProperties = { readonly [name: string]: string | number | boolean | null | undefined }
/** CSS as text or as an object. */
export type Style = string | CSSProperties
/** The same list as React, with the names of CSS. */
const unitless = /^(-\w+-)?(animation-iteration-count|aspect-ratio|border-image-(outset|slice|width)|box-(flex|flex-group|ordinal-group)|column-count|columns|flex|flex-(grow|positive|shrink|negative|order)|grid-(area|(row|column)(-(start|end|span))?)|font-weight|line-clamp|line-height|opacity|order|orphans|scale|tab-size|widows|z-index|zoom|(fill|flood|stop|stroke)-opacity|stroke-(dasharray|dashoffset|miterlimit|width))$/
export function styleText(style: Style | null | undefined): string {
  if (typeof style !== 'object') return style ?? ''
  const lines = []
  for (const [name, value] of Object.entries(style ?? {})) {
    if (value == null || value === '' || typeof value === 'boolean') continue
    const own = name.startsWith('--')
    const css = own ? name : name.replace(/^ms(?=[A-Z])/, 'Ms').replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())
    lines.push(css + ':' + (typeof value === 'number' && value && !own && !unitless.test(css) ? value + 'px' : String(value).trim()))
  }
  return lines.join(';')
}
export type Attrs = Partial<Record<SvgAttribute, Text>> & {
  style?: Style
  lang?: string
  target?: string
  rel?: string
  download?: string | boolean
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
  formaction?: string | FormAction | ClientAction<[FormData], unknown>
  formenctype?: string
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
  /** <textarea> and <select> also have it, as in React. A <select multiple> receives a list. */
  value?: string | number | readonly string[]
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
  onInvalid?: EventHandler
  onReset?: EventHandler
  onSelect?: EventHandler
  onToggle?: EventHandler
  onLoad?: EventHandler
  onError?: EventHandler
  onScroll?: EventHandler
  onKeyUp?: EventHandler<KeyboardEvent>
  onDblClick?: EventHandler<MouseEvent>
  onMouseEnter?: EventHandler<MouseEvent>
  onMouseLeave?: EventHandler<MouseEvent>
  onPointerUp?: EventHandler<PointerEvent>
  onPointerMove?: EventHandler<PointerEvent>
  onPointerCancel?: EventHandler<PointerEvent>
  onWheel?: EventHandler<WheelEvent>
  onCopy?: EventHandler<ClipboardEvent>
  onCut?: EventHandler<ClipboardEvent>
  onPaste?: EventHandler<ClipboardEvent>
  onDragStart?: EventHandler<DragEvent>
  onDragOver?: EventHandler<DragEvent>
  onDragEnter?: EventHandler<DragEvent>
  onDragLeave?: EventHandler<DragEvent>
  onDragEnd?: EventHandler<DragEvent>
  onDrop?: EventHandler<DragEvent>
  onTransitionEnd?: EventHandler<TransitionEvent>
  onAnimationEnd?: EventHandler<AnimationEvent>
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
  /** Options of fetch on the server, as in Next.js. */
  interface RequestInit {
    next?: { revalidate?: number | false | undefined; tags?: string[] | undefined } | undefined
  }
  /** Packages for React write JSX.Element in their types. The JSX of this framework is in h.JSX. */
  namespace JSX {
    // biome-ignore lint/suspicious/noExplicitAny: an element of any library
    type Element = any
  }
}
/** TypeScript reads the types of the elements here. */
export declare namespace h {
  namespace JSX {
    type Element = HTMLElement
    /** Async components are awaited on the server, in .server.tsx pages and layouts. */
    type ElementType =
      | keyof IntrinsicElements
      // biome-ignore lint/suspicious/noExplicitAny: a component accepts any props
      | ((props: any) => HTMLElement | Promise<HTMLElement | null> | null)
    interface ElementChildrenAttribute {
      children: unknown
    }
    type IntrinsicElements = Record<
      Exclude<keyof HTMLElementTagNameMap, UnsupportedTag> | SvgTag,
      {
        [K in keyof Attrs]:
          | Attrs[K]
          | undefined
          | (K extends `on${string}` | 'ref' | 'children' | 'method' ? never : Binding)
          | (K extends 'style' ? Readable<Style | null | undefined> : never)
      }
    > & {
      /** CSS of this component: <style jsx>{`p { color: red }`}</style>. The build puts it in the style sheet. */
      style: { jsx: true; global?: boolean | undefined; children?: unknown }
    }
  }
}

interface Scope {
  cleanups: Set<Job>
  ready: Job[]
}
let scope: Scope | undefined

const mounts = new WeakMap<Element, () => void>()

/** Collect the subscriptions made while a view is built. start() runs its effects. */
function scoped<T>(create: () => T) {
  const previous = scope
  const { cleanups, ready } = (scope = { cleanups: new Set<Job>(), ready: [] as Job[] })
  const dispose = () => {
    for (const remove of cleanups) remove()
    cleanups.clear()
  }
  try {
    const value = untrack(create)
    return { value, dispose, start: () => ready.splice(0).forEach((run) => run()) }
  } catch (error) {
    dispose()
    throw error
  } finally {
    scope = previous
  }
}

export function mount(root: Element, view: () => Child): () => void {
  const outer = scope
  const { value, dispose, start } = scoped(() => Fragment({ children: view() }))
  const nodes = [...value.childNodes]
  // Nodes reused by the new view are already in the fragment, so the old view cannot remove them.
  mounts.get(root)?.()
  root.replaceChildren(value)
  const unmount = () => {
    if (mounts.get(root) !== unmount) return
    mounts.delete(root)
    dispose()
    for (const node of nodes) if (node.parentNode === root) root.removeChild(node)
  }
  mounts.set(root, unmount)
  if (outer) outer.ready.push(start)
  else start()
  return unmount
}

/** Groups children without adding an element. <>…</> compiles to it. */
export function Fragment({ children }: { children?: Child }): HTMLElement {
  const box = document.createDocumentFragment()
  append(box, children)
  return box as Node as HTMLElement
}

function append(parent: Node & ParentNode, child: Child): void {
  if (child == null || typeof child === 'boolean') return
  if (child instanceof Node) parent.append(child)
  else if (typeof child !== 'object') parent.append(String(child))
  else if ('subscribe' in child) {
    if (!scope) throw new Error('Use mount para criar uma interface reativa')
    const text = document.createTextNode('')
    scope.cleanups.add(
      child.subscribe((value) => {
        text.data = String(value ?? '')
      }),
    )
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
  'svg g path circle ellipse line polyline polygon rect text tspan textPath defs symbol use marker mask pattern clipPath linearGradient radialGradient stop filter feGaussianBlur feOffset feBlend feColorMatrix feMerge feMergeNode feFlood feComposite feDropShadow image desc title animate animateMotion animateTransform mpath set feComponentTransfer feConvolveMatrix feDiffuseLighting feDisplacementMap feDistantLight feFuncA feFuncB feFuncG feFuncR feMorphology fePointLight feSpecularLighting feSpotLight feTile feTurbulence',
)
const events = /* @__PURE__ */ words(
  'onPointerDown onClick onSubmit onInput onChange onKeyDown onFocus onBlur onClose onContextMenu onPointerEnter onPointerLeave onInvalid onReset onSelect onToggle onLoad onError onScroll onKeyUp onDblClick onMouseEnter onMouseLeave onPointerUp onPointerMove onPointerCancel onWheel onCopy onCut onPaste onDragStart onDragOver onDragEnter onDragLeave onDragEnd onDrop onTransitionEnd onAnimationEnd onNavigate',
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
export function isBinding(value: unknown): value is Binding {
  return typeof (value as Binding | null | undefined)?.subscribe === 'function'
}
/** Current value of a binding. */
export function read(value: unknown): unknown {
  if (!isBinding(value)) return value
  let current: unknown
  value.subscribe((next) => {
    current = next
  })()
  return current
}
/** The value of these fields is what they have inside: a text, or the chosen <option>. */
export const hasInside = (tag: string) => tag === 'textarea' || tag === 'select'
/** Texts of the value of <textarea> or <select>. A <select multiple> has a list. */
export const fieldValue = (attrs: Record<string, unknown>): string[] | undefined => {
  const value = read(attrs.value)
  return value == null ? undefined : [value].flat().map(String)
}
/** first: the server already wrote it, so what the person typed before the code arrived stays. */
function fillField(el: HTMLElement, value: unknown, first = false) {
  const texts = value == null ? [] : [value].flat().map(String)
  if (el.localName === 'textarea') {
    const area = el as HTMLTextAreaElement
    const text = texts[0] ?? ''
    // The browser reads \r\n as \n.
    if (!(first && area.defaultValue === text.replace(/\r\n?/g, '\n')) && area.value !== text) area.value = text
    return
  }
  const options = [...(el as HTMLSelectElement).options]
  const wanted = options.filter((option) => texts.includes(option.value))
  if (first && wanted.length && wanted.every((option) => option.defaultSelected)) return
  if ((el as HTMLSelectElement).multiple) for (const option of options) option.selected = wanted.includes(option)
  else (el as HTMLSelectElement).value = texts[0] ?? ''
}
/** One set of rules for HTML and DOM output, so SSR and later client renders agree. */
export function eachAttribute(
  tag: string,
  attrs: Record<string, unknown>,
  emit: (name: string, value: unknown, kind: 'text' | 'flag') => void,
) {
  if (tag === 'form' && attrs.action != null) {
    const action = String(read(attrs.action))
    if (/^([a-z][a-z\d+.-]*:|[\\/]{2})/i.test(action.replace(/[\0- ]+/g, '')))
      throw Error('Form action must be a local path')
    if (action.startsWith('/_actions/') && (attrs.method !== 'post' || !/^\/_actions\/[\w-]+$/.test(action)))
      throw Error('Expected POST action')
  }
  if (tag === 'img') {
    if (attrs.alt == null) emit('alt', '', 'text')
    const set = attrs.responsiveSet
    // Files of the project, or the addresses that a loader writes.
    const candidate = /^(\/_tessurix\/img\/[\w./ -]+|(https?:\/\/|\/(?!\/))[^\s\\]+[^\s\\,]) \d+w$/
    if (typeof set === 'string' && set.split(', ').every((item) => candidate.test(item)))
      emit('srcset', set.split(', ').map(withBase).join(', '), 'text')
  }
  for (const name of Object.keys(attrs)) {
    // HTML has no such attribute in these two. See fieldValue().
    if (name === 'value' && hasInside(tag)) continue
    const kind = attributeKind(name)
    const value = kind && read(attrs[name])
    if (value == null) continue
    if (kind === 'url') {
      const url = safeUrl(tag, value)
      if (url !== undefined) emit(name, (name === 'href' || name === 'action' || name === 'formaction' ? pageUrl : withBase)(url), 'text')
    } else if (name === 'download' && typeof value === 'boolean') {
      // download="true" would be the name of the file.
      if (value) emit(name, '', 'text')
    } else if (name === 'style') {
      const text = styleText(value as Style)
      if (text || typeof value === 'string') emit(name, text, 'text')
    } else if (kind === 'flag' || (kind && typeof value !== 'object' && typeof value !== 'function'))
      emit(name, value, kind)
  }
}
// The attribute only sets the initial state of a field. After that the property is what the user sees.
const properties = /* @__PURE__ */ words('value checked selected muted')
function applyAttribute(
  el: HTMLElement,
  name: string,
  value: Primitive,
  method: string | undefined,
  first: boolean,
) {
  if (name === 'value' && hasInside(el.localName)) return fillField(el, value, first)
  let text: string | undefined
  eachAttribute(el.localName, { method, [name]: value }, (key, next, kind) => {
    if (key === name && (kind === 'text' || next)) text = kind === 'text' ? String(next) : ''
  })
  // Text typed before hydration wins over the initial value.
  const typed = first && el.getAttribute(name) === (text ?? null)
  if (text === undefined) el.removeAttribute(name)
  else if (el.getAttribute(name) !== text) el.setAttribute(name, text)
  if (typed || !properties.has(name) || !(name in el)) return
  const next = attributeKind(name) === 'flag' ? text !== undefined : (text ?? '')
  if (Reflect.get(el, name) !== next) Reflect.set(el, name, next)
}
/** Repeats the event of an image that the browser finished before the code of the page arrived. */
export function lateImage(el: HTMLImageElement, event: string) {
  let over = !el.isConnected || !el.complete || !el.currentSrc
  const stop = () => {
    over = true
  }
  if (over) return stop
  el.addEventListener(event, stop, { once: true })
  const late = (name: string) => () => {
    if (name === event && !over) el.dispatchEvent(new Event(name))
  }
  el.decode().then(late('load'), late('error'))
  return stop
}
export function activateAttributes(el: HTMLElement, attrs: Attrs, own: (dispose: () => void) => void) {
  for (const [name, value] of Object.entries(attrs)) {
    if (events.has(name) && typeof value === 'function') {
      const event = name.slice(2).toLowerCase()
      const listener = value as EventListener
      el.addEventListener(event, listener)
      if (/^(load|error)$/.test(event) && el instanceof HTMLImageElement) own(lateImage(el, event))
      own(() => el.removeEventListener(event, listener))
    } else if (attributeKind(name) && isBinding(value)) {
      let first = true
      own(
        value.subscribe((next) => {
          applyAttribute(el, name, next, attrs.method, first)
          first = false
        }),
      )
    }
  }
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
    else el.toggleAttribute(name, Boolean(value))
  })
  append(el, native.children ?? null)
  if (hasInside(tag) && native.value != null && !isBinding(native.value)) {
    if (tag === 'textarea') (el as HTMLTextAreaElement).defaultValue = String(native.value)
    else fillField(el, native.value)
  }
  activateAttributes(el, native, (dispose) => scope?.cleanups.add(dispose))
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
/** The most rows that already follow the new order. Moving only the others keeps their focus, scroll and frames. */
function settled(host: Node, entries: Iterable<{ node: Node }>) {
  const nodes = Array.from(entries, ({ node }) => node)
  const kept = new Set<Node>()
  let from = 0
  let head = host.firstChild
  while (head && head === nodes[from]) {
    head = head.nextSibling
    from++
  }
  const places = new Map<Node, number>()
  for (let node = head; node; node = node.nextSibling) places.set(node, places.size)
  // ends[n]: the row that ends the best run of n + 1 rows. before: the row that comes before each one in its run.
  const ends: Node[] = []
  const before = new Map<Node, Node | undefined>()
  for (const node of nodes.slice(from)) {
    const place = places.get(node)
    if (place === undefined) continue
    let low = 0
    let high = ends.length
    // Most rows come after all the others, so the end is checked first.
    if (high && places.get(ends[high - 1]!)! < place) low = high
    while (low < high) {
      const middle = (low + high) >> 1
      if (places.get(ends[middle]!)! < place) low = middle + 1
      else high = middle
    }
    before.set(node, ends[low - 1])
    ends[low] = node
  }
  for (let node = ends.at(-1); node; node = before.get(node)) kept.add(node)
  return kept
}
/** Shared by keyedList and by List, which adopts rows already rendered on the server. */
export function keyedRows<T, K>(
  host: HTMLElement,
  key: (row: T) => K,
  view: (initial: T, bind: BindRow<T>) => HTMLElement,
  windowing?: ListWindow,
  adopted: readonly (readonly [K, ListEntry<T>])[] = [],
) {
  const build = keepContext(view)
  function create(item: T) {
    const state = signal(item)
    const { value: node, dispose, start } = scoped(() => build(item, state.bind))
    return { node, update: state.set, dispose, start }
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
    const added: ReturnType<typeof create>[] = []
    try {
      for (let i = start; i < end; i++) {
        const item = rows[i]!
        const id = key(item)
        if (next.has(id)) throw new Error('Duplicate list key')
        let entry = current.get(id)
        if (!entry) {
          const made = create(item)
          added.push(made)
          entry = made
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
    const still = settled(host, next.values())
    let cursor = host.firstChild
    let index = start
    for (const { node, update } of next.values()) {
      update(rows[index++]!)
      if (node === cursor || still.has(node)) cursor = node.nextSibling
      else host.insertBefore(node, cursor)
    }
    if (range) {
      host.style.paddingTop = range.before + 'px'
      host.style.paddingBottom = range.after + 'px'
    }
    first = start
    last = end
    current = next
    data = rows
    const activate = () => added.forEach((entry) => entry.start())
    if (scope) scope.ready.push(activate)
    else activate()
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
  scope?.cleanups.add(dispose)
  return { set: (rows: readonly T[]) => reconcile(rows), dispose }
}

export interface ListProps<T, K> extends Omit<Attrs, 'ref' | 'children'> {
  /** A signal with immutable rows. */
  each: Pick<Readable<readonly T[]>, 'get' | 'subscribe'>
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
      const stop = each.subscribe((rows) => list.set(rows))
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

type Watchable<T> = Pick<Readable<T>, 'get' | 'subscribe'>
/** A state-driven subtree. The factory must build fresh nodes on each update. */
export function controlled<T>(state: Watchable<T>, view: (value: T) => Child) {
  const build = keepContext(view)
  return h('div', {
    class: 'contents',
    ref: (el: HTMLElement) => {
      let release: () => void = () => {}
      const unsubscribe = state.subscribe((value) => {
        const focus = focusSnapshot(el)
        release = mount(el, () => build(value))
        focus()
      })
      return () => {
        unsubscribe()
        release()
      }
    },
  })
}
type Fallback = (error: unknown, retry: () => void) => Child
/**
 * Shows the fallback when the view, one of its bindings or one of its effects throws.
 * Errors in event handlers do not reach it: the page is still consistent when they happen.
 */
export function errorBoundary(view: () => Child, fallback: Fallback): HTMLElement {
  const [build, recover] = [keepContext(view), keepContext(fallback)]
  return h('div', {
    class: 'contents',
    ref: (el: HTMLElement) => superviseView(build, recover, (next) => mount(el, next)),
  })
}
/** Shared with the SSR adapter, whose first start hydrates instead of mounting. */
export function superviseView(
  view: () => Child,
  fallback: Fallback,
  show: (view: () => Child) => () => void,
  first: () => () => void = () => show(view),
) {
  const outer = guard
  let release: Job | undefined
  let turn = 0
  function attempt(handler: typeof guard, start: () => Job) {
    const id = ++turn
    release?.()
    release = undefined
    const stop = withGuard(handler, start)
    // The view may have failed and been replaced while it was starting.
    if (id === turn) release = stop
    else stop()
  }
  function fail(error: unknown) {
    if (turn < 0) return
    console.error(error)
    attempt(outer, () => show(() => fallback(error, () => run(() => show(view)))))
  }
  function run(start: () => Job) {
    try {
      attempt(fail, start)
    } catch (error) {
      fail(error)
    }
  }
  run(first)
  return () => {
    turn = -Infinity
    release?.()
  }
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
export interface CookieOptions {
  /** Default: '/'. */
  path?: string
  /** Also for the subdomains. Without it, only this host receives the cookie. */
  domain?: string
  /** Seconds. */
  maxAge?: number
  expires?: Date | number
  /** Default: true. false lets the JavaScript of the page read it. */
  httpOnly?: boolean
  /** Default: true when the site has HTTPS. */
  secure?: boolean
  /** Default: 'lax'. true is 'strict', and false leaves the attribute out. */
  sameSite?: boolean | 'lax' | 'strict' | 'none' | 'Lax' | 'Strict' | 'None'
  priority?: 'low' | 'medium' | 'high'
  /** One jar for each site that embeds this one (CHIPS). */
  partitioned?: boolean
}
export interface ServerCookies {
  get(name: string): string | undefined
  /** All of them, or the ones with this name. */
  getAll(name?: string): { name: string; value: string }[]
  has(name: string): boolean
  set(name: string, value: string, options?: CookieOptions): void
  set(cookie: CookieOptions & { name: string; value: string }): void
  /** Needs the same path and domain of the cookie. */
  delete(name: string, options?: Pick<CookieOptions, 'path' | 'domain' | 'secure' | 'sameSite' | 'partitioned'>): void
  delete(cookie: Pick<CookieOptions, 'path' | 'domain' | 'secure' | 'sameSite' | 'partitioned'> & { name: string }): void
  /** The form of the Cookie header. */
  toString(): string
}
export interface RouteContext<P = RouteParams> {
  params: P
  user: string | null
  cookies: ServerCookies
  locals: Locals
  redirect(path: string, status?: 301 | 302 | 303 | 307 | 308): Response
  /** type: the path is the one of the file, such as '/blog/[slug]', and every page of it is made again. */
  revalidatePath(path: string, type?: 'page' | 'layout'): Promise<void>
  /** profile: the old content is still sent for that time, such as 'max' or { expire: 60 }, while the new one is made. */
  revalidateTag(tag: string, profile?: string | { expire?: number }): Promise<void>
}
/** Values set by _middleware.server.ts. Extend it with declare module '@tessurix/runtime'. */
export interface Locals {
  [name: string]: unknown
}
/** Result of the form that was just sent to this page. */
export interface ActionState<T = unknown> {
  name: string
  ok: boolean
  data?: T
  errors: Record<string, string>
  /** Text fields to fill the form again. Passwords are left out. */
  values: Record<string, string>
}
export interface ActionContext<P = RouteParams>
  extends Pick<ServerProps<P>, 'params' | 'query' | 'cookies' | 'notFound' | 'redirect'> {
  locals: Locals
  user: string | null
  requestId: string
  /** type: the path is the one of the file, such as '/blog/[slug]', and every page of it is made again. */
  revalidatePath(path: string, type?: 'page' | 'layout'): Promise<void>
  /** profile: the old content is still sent for that time, such as 'max' or { expire: 60 }, while the new one is made. */
  revalidateTag(tag: string, profile?: string | { expire?: number }): Promise<void>
  /** Reject after a rule that needs data, such as an address already in use. */
  invalid(errors: Record<string, string>): never
}
export interface PageAction<I = unknown, R = unknown> {
  /** Mandatory, so that every action decides who may call it. */
  authorize: (context: ActionContext) => boolean | Promise<boolean>
  /** Reads and validates the form. Call invalid() with one message per field. */
  parse: (form: FormData, invalid: (errors: Record<string, string>) => never) => I | Promise<I>
  /** Without a result, the browser returns to the page with fresh data. */
  run: (input: I, context: ActionContext) => R | Promise<R>
  /** Limit of the whole request, files included. Default: 1 MiB. */
  maxBytes?: number
}
/** Declares an action of a page: export const actions = { save: defineAction({…}) }. */
export function defineAction<I, R>(action: PageAction<I, R>): PageAction<I, R> {
  return action
}
/** An action that any server component may put in a form. B: values that with() still has to receive. */
export interface FormAction<B extends unknown[] = []> {
  /** Values of this form, such as an id. The visitor cannot read or change them. */
  with: (...values: B) => FormAction
  toString(): string
}
export interface FormActionOptions {
  /** The name of this action, different from the others of the project. */
  key: string
  /** Mandatory, so that every action decides who may call it. */
  authorize: (context: ActionContext) => boolean | Promise<boolean>
  /** Limit of the whole request, files included. Default: 1 MiB. */
  maxBytes?: number
}
/**
 * Declares an action outside the page: const apagar = formAction(async (id: string, form: FormData) => {…}, { key, authorize }),
 * then <Form action={apagar.with(id)}> or <button formaction={apagar.with(id)}>.
 */
export function formAction<B extends unknown[] = []>(_run: (...args: [...B, FormData]) => unknown, _options: FormActionOptions): FormAction<B> {
  throw Error('formAction() only works in .server files')
}
/** An action that a server component passes to an island, which calls it as a function. It also works in forms. */
export interface ClientAction<A extends unknown[], R> {
  (...args: A): Promise<Awaited<R>>
  /** Values that go first, such as an id. The visitor cannot read or change them. */
  with: <B extends unknown[], C extends unknown[]>(this: (...args: [...B, ...C]) => Promise<Awaited<R>>, ...values: B) => ClientAction<C, R>
}
/**
 * Declares an action that islands receive in their props: const apagar = clientAction(async (id: string) => {…}, { key, authorize }),
 * then <Botao aoApagar={apagar} /> or <Botao aoApagar={apagar.with(id)} />.
 */
export function clientAction<A extends unknown[], R>(_run: (...args: A) => R, _options: FormActionOptions): ClientAction<A, R> {
  throw Error('clientAction() only works in .server files')
}
/** onRequestError of src/pages/_instrumentation.server.ts. */
export type RequestErrorHandler = (
  error: unknown,
  request: {
    /** The one of X-Request-Id. Empty when no visitor was waiting. */
    id: string
    method: string
    /** The pattern, such as /pedidos/:id. */
    route: string
    /** The address with its values and its query. */
    path: string
    headers: Record<string, string | string[] | undefined>
    /** What was running: a page, a handler, an action or the middleware. */
    type: 'render' | 'route' | 'action' | 'middleware'
    /** 'stale': a stored page or a result of cache() was being made again, and the old one stays. */
    revalidate?: 'stale'
  },
) => void | Promise<void>
export interface MiddlewareContext {
  path: string
  /** With i18n: the language of the address. */
  locale: string | undefined
  requestId: string
  cookies: ServerCookies
  /** Headers added to the final response. */
  headers: Headers
  locals: Locals
  redirect(path: string, status?: 301 | 302 | 303 | 307 | 308): Response
  /** Answer with another page of the application, or with another server of redirectOrigins, keeping the address. A query in it replaces the one of the visitor. */
  rewrite(path: string): void
}
export interface Viewport {
  width?: string | number | undefined
  height?: string | number | undefined
  initialScale?: number | undefined
  minimumScale?: number | undefined
  maximumScale?: number | undefined
  userScalable?: boolean | undefined
  viewportFit?: 'auto' | 'contain' | 'cover' | undefined
  interactiveWidget?: 'resizes-visual' | 'resizes-content' | 'overlays-content' | undefined
}
type Many<T> = T | readonly T[]
/** Local path, address relative to the page such as './', or a whole address. */
export type MetaUrl = string | URL
type MetaLink = MetaUrl | { url: MetaUrl; title?: string }
type MetaLinks = Record<string, Many<MetaLink>>
/** The template of a level is used by the pages inside it, never by the level itself: { default: 'Loja', template: '%s | Loja' }. */
export type MetaTitle = string | { default?: string; template?: string; absolute?: string }
export interface MetaMedia {
  url: MetaUrl
  secureUrl?: MetaUrl
  type?: string
  width?: string | number
  height?: string | number
  alt?: string
}
export interface MetaIcon {
  url: MetaUrl
  type?: string
  sizes?: string
  color?: string
  rel?: string
  media?: string
  fetchPriority?: 'high' | 'low' | 'auto'
}
interface RobotRules {
  index?: boolean
  follow?: boolean
  noarchive?: boolean
  nosnippet?: boolean
  noimageindex?: boolean
  nocache?: boolean
  notranslate?: boolean
  indexifembedded?: boolean
  nositelinkssearchbox?: boolean
  unavailable_after?: string
  'max-video-preview'?: number | string
  'max-image-preview'?: 'none' | 'standard' | 'large'
  'max-snippet'?: number
}
type MetaTrack = MetaUrl | { url: MetaUrl; disc?: number; track?: number }
interface MetaApple {
  url: MetaUrl
  app_store_id?: string | number
  app_name?: string
}
interface MetaWindows {
  url: MetaUrl
  app_id?: string
  app_name?: string
}
/** Metadata of a page, of a layout or of the site. The page wins over its layouts, and they win over the site. */
export interface Metadata {
  title?: MetaTitle
  description?: string
  keywords?: string | readonly string[]
  /** The same as alternates.canonical. Default: the address of the page. */
  canonical?: MetaUrl
  robots?: string | (RobotRules & { googleBot?: string | RobotRules })
  dir?: 'ltr' | 'rtl'
  /** One color, or one for each condition, such as { media: '(prefers-color-scheme: dark)', color: 'black' }. */
  themeColor?: string | readonly { color: string; media?: string }[]
  colorScheme?: 'normal' | 'light' | 'dark' | 'light dark' | 'dark light' | 'only light'
  /** Fields of <meta name="viewport">. Default: width 'device-width' and initialScale 1. */
  viewport?: Viewport
  openGraph?: {
    title?: MetaTitle
    description?: string
    type?: string
    siteName?: string
    /** One image. imageAlt describes it, or the image drawn by openGraphImage. */
    image?: MetaUrl
    imageAlt?: string
    images?: Many<MetaUrl | MetaMedia>
    videos?: Many<MetaUrl | MetaMedia>
    audio?: Many<MetaUrl | MetaMedia>
    url?: MetaUrl
    locale?: string
    alternateLocale?: Many<string>
    determiner?: 'a' | 'an' | 'the' | 'auto' | ''
    countryName?: string
    ttl?: number
    emails?: Many<string>
    phoneNumbers?: Many<string>
    faxNumbers?: Many<string>
    // article, book and profile
    publishedTime?: string | Date
    modifiedTime?: string | Date
    expirationTime?: string | Date
    authors?: Many<MetaUrl>
    section?: string
    tags?: Many<string>
    isbn?: string
    releaseDate?: string | Date
    firstName?: string
    lastName?: string
    username?: string
    gender?: string
    // music.* and video.*
    duration?: number
    albums?: Many<MetaTrack>
    songs?: Many<MetaTrack>
    musicians?: Many<MetaUrl>
    creators?: Many<MetaUrl>
    actors?: Many<MetaUrl | { url: MetaUrl; role?: string }>
    directors?: Many<MetaUrl>
    writers?: Many<MetaUrl>
    series?: MetaUrl
  }
  twitter?: {
    card?: 'summary' | 'summary_large_image' | 'player' | 'app'
    site?: string
    siteId?: string
    creator?: string
    creatorId?: string
    title?: MetaTitle
    description?: string
    image?: MetaUrl
    images?: Many<MetaUrl | MetaMedia>
    players?: Many<{ playerUrl: MetaUrl; streamUrl?: MetaUrl; width: number; height: number }>
    app?: {
      name?: string
      id: { iphone?: string | number; ipad?: string | number; googleplay?: string }
      url?: { iphone?: MetaUrl; ipad?: MetaUrl; googleplay?: MetaUrl }
    }
  }
  /** Local paths, or https URLs allowed by the CSP. */
  icons?:
    | Many<MetaUrl | MetaIcon>
    | {
        icon?: Many<MetaUrl | MetaIcon>
        shortcut?: Many<MetaUrl | MetaIcon>
        apple?: Many<MetaUrl | MetaIcon>
        other?: Many<MetaIcon>
      }
  jsonLd?: object | readonly object[]
  /** Other <link> tags: { rel: 'preconnect', href: 'https://cdn.example' }. A style sheet of another site also goes in csp. */
  links?: Many<{ rel: string; href: MetaUrl; [attribute: string]: MetaUrl | number | boolean | undefined }>
  /** Other <meta name> tags. */
  other?: Record<string, Many<string | number>>
  applicationName?: string
  authors?: Many<{ name?: string; url?: MetaUrl }>
  generator?: string
  referrer?: 'no-referrer' | 'origin' | 'no-referrer-when-downgrade' | 'origin-when-cross-origin' | 'same-origin' | 'strict-origin' | 'strict-origin-when-cross-origin'
  creator?: string
  publisher?: string
  /** Other addresses of the page: by language, by media query and by type, such as { 'application/rss+xml': '/feed.xml' }. */
  alternates?: { canonical?: MetaLink; languages?: MetaLinks; media?: MetaLinks; types?: MetaLinks }
  /** Address of a manifest of your own. site.manifest writes one. */
  manifest?: MetaUrl
  facebook?: { appId?: string; admins?: Many<string> }
  pinterest?: { richPin?: string | boolean }
  /** Codes that prove who owns the site. */
  verification?: {
    google?: Many<string | number>
    yahoo?: Many<string | number>
    yandex?: Many<string | number>
    me?: Many<string | number>
    other?: Record<string, Many<string | number>>
  }
  appleWebApp?:
    | boolean
    | {
        capable?: boolean
        title?: string
        startupImage?: Many<string | { url: string; media?: string }>
        statusBarStyle?: 'default' | 'black' | 'black-translucent'
      }
  /** false tells the phone not to turn numbers and dates into links. */
  formatDetection?: { telephone?: boolean; date?: boolean; address?: boolean; email?: boolean; url?: boolean }
  itunes?: { appId: string; appArgument?: MetaUrl }
  appLinks?: {
    ios?: Many<MetaApple>
    iphone?: Many<MetaApple>
    ipad?: Many<MetaApple>
    android?: Many<{ package: string; url?: MetaUrl; class?: string; app_name?: string }>
    windows_phone?: Many<MetaWindows>
    windows?: Many<MetaWindows>
    windows_universal?: Many<MetaWindows>
    web?: Many<{ url: MetaUrl; should_fallback?: boolean }>
  }
  abstract?: string
  archives?: Many<string>
  assets?: Many<string>
  bookmarks?: Many<string>
  pagination?: { previous?: MetaUrl; next?: MetaUrl }
  category?: string
  classification?: string
}
type OpenGraph = NonNullable<Metadata['openGraph']>
/** What generateViewport returns, in a page or layout: the fields of viewport and the colors of the browser. */
export type PageViewport = Viewport & Pick<Metadata, 'themeColor' | 'colorScheme'>
/** Second argument of generateMetadata: what the site and the layouts above decided. */
export type ResolvingMetadata = Promise<
  Omit<Metadata, 'openGraph'> & { openGraph: Omit<OpenGraph, 'images'> & { images: readonly (MetaUrl | MetaMedia)[] } }
>
export interface SitemapVideo {
  title: string
  thumbnail_loc: string
  description: string
  content_loc?: string
  player_loc?: string
  /** Seconds. */
  duration?: number
  expiration_date?: string | Date
  rating?: number
  view_count?: number
  publication_date?: string | Date
  family_friendly?: boolean | 'yes' | 'no'
  restriction?: { relationship: 'allow' | 'deny'; content: string }
  platform?: { relationship: 'allow' | 'deny'; content: string }
  requires_subscription?: boolean | 'yes' | 'no'
  uploader?: { info?: string; content: string }
  live?: boolean | 'yes' | 'no'
  tag?: string | readonly string[]
}
/** site.robots of _routes.server.ts, and what _robots.server.ts returns. */
export interface Robots {
  rules?: Many<{
    /** Default: '*'. */
    userAgent?: Many<string>
    allow?: Many<string>
    /** The private paths of the site are always added. */
    disallow?: Many<string>
    crawlDelay?: number
    /** Other lines, as they are: { 'Request-Rate': '10/1m' }. */
    other?: Record<string, Many<string | number>>
  }>
  /** Default: '/sitemap.xml'. */
  sitemap?: Many<string>
  host?: string
}
/** An item of matcher in _middleware.server.ts. */
export interface Matcher {
  /** With the patterns of the rules, such as '/painel/:resto*' and '/((?!api).*)'. */
  source: string
  has?: readonly RuleCondition[]
  missing?: readonly RuleCondition[]
}
interface SitemapDetails {
  lastModified?: string | Date
  changeFrequency?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never'
  priority?: number
  /** Images of the page: a path of public/, or a whole address. */
  images?: readonly string[]
  /** Videos of the page, with the names of the format of Google. */
  videos?: readonly SitemapVideo[]
  /** The same page in other languages: { 'pt-BR': '/pt-BR/sobre' }. Also inside languages. */
  alternates?: Record<string, string> | { languages?: Record<string, string> }
}
/** path: a page of this site. url: a whole address. */
export type SitemapEntry = SitemapDetails & ({ path: string; url?: undefined } | { url: string; path?: undefined })
/** What _sitemap.server.ts returns. */
export type Sitemap = SitemapEntry[]
type ManifestImage = { src: string; type?: string; sizes?: string; label?: string; purpose?: 'any' | 'maskable' | 'monochrome' | 'badge' | (string & {}); form_factor?: 'narrow' | 'wide'; platform?: string }
type ManifestAddress = { action: string; method?: 'GET' | 'POST'; enctype?: string; params?: Record<string, unknown> }
type ManifestDisplay = 'fullscreen' | 'standalone' | 'minimal-ui' | 'browser' | 'window-controls-overlay'
/** What _manifest.server.ts returns, and site.manifest of _routes.server.ts. */
export interface WebManifest {
  name?: string
  short_name?: string
  description?: string
  id?: string
  start_url?: string
  scope?: string
  lang?: string
  dir?: 'ltr' | 'rtl' | 'auto'
  display?: Exclude<ManifestDisplay, 'window-controls-overlay'>
  display_override?: ManifestDisplay[]
  orientation?: 'any' | 'natural' | 'landscape' | 'landscape-primary' | 'landscape-secondary' | 'portrait' | 'portrait-primary' | 'portrait-secondary'
  theme_color?: string
  background_color?: string
  categories?: string[]
  icons?: ManifestImage[]
  screenshots?: ManifestImage[]
  shortcuts?: { name: string; url: string; short_name?: string; description?: string; icons?: ManifestImage[] }[]
  share_target?: ManifestAddress
  protocol_handlers?: { protocol: string; url: string }[]
  file_handlers?: { action: string; accept: Record<string, string | string[]> }[]
  launch_handler?: { client_mode: 'auto' | 'focus-existing' | 'navigate-existing' | 'navigate-new' | string[] }
  related_applications?: { platform: string; url: string; id?: string }[]
  prefer_related_applications?: boolean
  [other: string]: unknown
}
export interface ServerProps<P = RouteParams> {
  /** The visitor is in draft mode. */
  draft?: boolean
  /** Present while the page answers a form. */
  action?: ActionState
  /** Address of the page, without the query. */
  path: string
  locals: Locals
  /** For <Script nonce>. Requires "'nonce'" in csp['script-src']. */
  nonce?: string
  locale?: string
  params: P
  user?: string | null
  query: URLSearchParams
  cookies: ServerCookies
  notFound(): never
  /** Local path, or an absolute URL whose origin is in redirectOrigins (_routes.server.ts). */
  redirect(path: string, type?: RedirectType): never
}
/** In the browser, an action that redirects adds a page to the history ('push'), or takes the place of the form ('replace'). */
export type RedirectType = 'push' | 'replace'
/** Props of _error.server.tsx. */
export interface ErrorProps<P = RouteParams> extends ServerProps<P> {
  /** The same id that onRequestError, the logs and the X-Request-Id header have. The message never goes to the visitor. */
  errorId: string
}
/** Props of _layout.server.tsx. Request data is absent when the page is static. */
export interface LayoutProps<P = RouteParams>
  extends Pick<ServerProps<P>, 'path' | 'params' | 'query' | 'locale' | 'user'>,
    Partial<Pick<ServerProps<P>, 'cookies' | 'notFound' | 'redirect' | 'locals' | 'nonce'>> {
  children: HTMLElement
}

declare const __TX_IMAGES__: string
declare const __TX_BASE__: string
/** basePath of _routes.server.ts, for addresses that the framework does not write, such as in fetch(). */
export const basePath: string = /* @__PURE__ */ (() => (typeof __TX_BASE__ === 'undefined' ? '' : __TX_BASE__))()
/** /a becomes /loja/a. Addresses of Vercel stay in the root. */
export function withBase(url: string) {
  return basePath && /^\/(?![\\/]|_vercel\/)/.test(url) ? basePath + url.replace(/^\/(?=[?#]|$)/, '') : url
}
declare const __TX_SLASH__: boolean
/** withBase() for an address that opens a page: with trailingSlash it ends with a slash. */
export function pageUrl(url: string) {
  const full = withBase(url)
  if (typeof __TX_SLASH__ === 'undefined' || !__TX_SLASH__ || !/^\/(?![\\/])/.test(url)) return full
  const at = full.search(/[?#]|$/)
  const own = url.replace(/[?#].*$/s, '')
  // Files and what the server answers by itself.
  return full[at - 1] === '/' || /^\/(_tessurix|_actions|_vercel|api|auth|\.well-known)(\/|$)|\.[^/]*$/.test(own)
    ? full
    : full.slice(0, at) + '/' + full.slice(at)
}
/** Path of the page, from the address of the browser. */
export function withoutBase(path: string) {
  const own = basePath && (path + '/').startsWith(basePath + '/') ? path.slice(basePath.length) || '/' : path
  return typeof __TX_SLASH__ !== 'undefined' && __TX_SLASH__ && own.length > 1 ? own.replace(/\/$/, '') : own
}
declare const __TX_I18N__: string
/** The folder of each page, and its address in each language. The most specific ones come first. */
export type Pathnames = readonly (readonly [inner: string, outer: Record<string, string>])[]
const patterns = new Map<string, RegExp>()
/** Values of /blog/[slug] in /blog/oi. */
function valuesIn(pattern: string, path: string) {
  let known = patterns.get(pattern)
  if (!known) {
    let n = 0
    const text = pattern.replace(/\/\[\[\.\.\.[\w-]+\]\]|\[\.\.\.[\w-]+\]|\[[\w-]+\]|[.*+?^${}()|\\]/g, (part) => (part.startsWith('/') ? '(?<v' + n++ + '>/.+)?' : part.startsWith('[') ? '(?<v' + n++ + '>' + (part[1] === '.' ? '.+' : '[^/]+') + ')' : '\\' + part))
    patterns.set(pattern, (known = new RegExp('^' + text + '$')))
  }
  const found = known.exec(path)
  if (!found) return
  const values: Record<string, string> = {}
  ;[...pattern.matchAll(/\[+(?:\.\.\.)?([\w-]+)\]+/g)].forEach(([, name], i) => {
    values[name!] = found.groups?.['v' + i]?.replace(/^\//, '') ?? ''
  })
  return values
}
/** Changes the address of a page to the one of a language, or back to its folder. */
export function translatePath(list: Pathnames | undefined, path: string, locale: string, back = false): string | undefined {
  for (const [inner, outer] of list ?? []) {
    const other = outer[locale] ?? inner
    const values = valuesIn(back ? other : inner, path)
    if (values) return (back ? inner : other).replace(/\[+(?:\.\.\.)?([\w-]+)\]+/g, (_, name: string) => values[name] ?? '').replace(/(.)\/$/, '$1')
  }
}
/** The same, with a query and a hash that stay. */
const swapped = (path: string, locale: string, back?: boolean) => {
  const [address] = path.split(/[?#]/, 1)
  const next = translatePath(languages()?.pathnames, address!, locale, back)
  return next === undefined ? undefined : next + path.slice(address!.length)
}
interface Languages {
  locales: readonly string[]
  defaultLocale: string
  detect: boolean
  prefix: string
  prefixes?: Record<string, string>
  param: string
  pathnames?: Pathnames | undefined
  homes?: Record<string, [origin: string, bare: boolean]>
}
let written: Languages | undefined
/** i18n of _routes.server.ts. */
const languages = () => (typeof __TX_I18N__ === 'undefined' || !__TX_I18N__ ? undefined : (written ??= JSON.parse(__TX_I18N__) as Languages))
/** The language at the start of an address, and the size of that start. */
const start = (path: string): [locale: string, size: number] | undefined => {
  const own = languages()
  const low = path.replace(/[?#].*$/s, '').toLowerCase() + '/'
  const starts = own?.locales.flatMap((locale): [string, number][] =>
    [own.prefixes?.[locale], '/' + locale].flatMap((text): [string, number][] => (text && low.startsWith(text.toLowerCase() + '/') ? [[locale, text.length]] : [])),
  )
  return starts?.sort(([, a], [, b]) => b - a)[0]
}
const named = (path: string) => start(path)?.[0]
/** prefix: 'never': the page says its language, and not the address. */
function visitor(): string {
  const own = languages()!
  if (typeof document === 'undefined') return ((globalThis as Record<symbol, unknown>)[Symbol.for('tessurix.request')] as { get(): Asked | undefined } | undefined)?.get()?.said ?? own.defaultLocale
  const { params = '{}' } = document.querySelector<HTMLElement>('#tessurix [data-tx-page]')?.dataset ?? {}
  const given = [(JSON.parse(params) as Record<string, unknown>)[own.param], document.documentElement.lang]
  return own.locales.find((locale) => given.includes(locale)) ?? own.defaultLocale
}
/** Languages of i18n, in _routes.server.ts. */
export const getLocales = (): readonly string[] => languages()?.locales ?? []
/** domains of i18n, with the languages of each one. */
export function getDomains(): { domain: string; defaultLocale: string; locales?: string[]; http?: true }[] {
  const { homes = {} } = languages() ?? {}
  const origins = [...new Set(Object.values(homes).map(([origin]) => origin))]
  return origins.map((origin) => {
    const [first, ...locales] = Object.keys(homes).filter((locale) => homes[locale]![0] === origin)
    return { domain: new URL(origin).host, defaultLocale: first!, ...(locales.length && { locales }), ...(origin.startsWith('http:') && { http: true as const }) }
  })
}
/** Language of an address such as /en/about. Without one in it, the default language, or the one of this domain, or fallback. */
export function localeOf(path: string, fallback?: string): string {
  const own = languages()
  if (!own) return ''
  if (fallback !== undefined) return named(path) || fallback
  const home = typeof location === 'undefined' ? undefined : Object.entries(own.homes ?? {}).filter(([, [origin]]) => new URL(origin).host === location.host)
  return named(path) || ((home?.find(([, [, bare]]) => bare) ?? home?.[0])?.[0] ?? own.defaultLocale)
}
/** Language of a page. Two domains may have the same address, so the parameter comes first. */
export function localeAt([path, , params]: readonly [path: string, search: string, params?: Record<string, unknown>, ...rest: unknown[]]): string {
  const own = languages()
  return own?.locales.find((locale) => locale === params?.[own.param]) ?? (own?.prefix === 'never' && !named(path) ? visitor() : localeOf(path))
}
/** /en/about becomes /about. With pathnames, /pt/sobre also becomes /about, which is its folder. */
export function withoutLocale(path: string): string {
  const own = languages()
  if (!own) return path
  const [locale, size] = start(path) ?? ['', 0]
  const after = path.slice(size)
  const rest = after.startsWith('/') ? after : '/' + after
  return own.pathnames ? (swapped(rest, locale || (own.prefix === 'never' && !inCache() ? getLocale() : localeOf(path)), true) ?? rest) : locale ? rest : path
}
interface Asked {
  said?: string
  place?: string
  locale?: string
}
/** Language of the page: the one of the address, on the server and in the browser. '' without i18n. */
export function getLocale(): string {
  const own = languages()
  if (!own) return ''
  if (typeof document !== 'undefined') return localeAt([withoutBase(location.pathname), ''])
  const global = globalThis as Record<symbol, unknown>
  const at = (global[Symbol.for('tessurix.location')] ?? (global[Symbol.for('tessurix.rendering')] as { at(): unknown } | undefined)?.at()) as { text: string } | undefined
  const request = (global[Symbol.for('tessurix.request')] as { get(): Asked | undefined } | undefined)?.get()
  if (request?.place === 'cache' && own.locales.length > 1)
    throw Error('cache() is the same in every language: pass the locale as an argument, and as locale in Link and Form')
  return at ? localeAt(JSON.parse(at.text)) : (request?.locale ?? own.defaultLocale)
}
/**
 * Address of a page in a language, or in the current one: /about becomes /en/about, or stays without the prefix.
 * chooses: false gives / for the default language, and not /en, which a visitor opens to choose it.
 */
export function localePath(path: string, locale?: string, chooses = true): string {
  const own = languages()
  if (!own || !/^\/(?![\\/])/.test(path)) return path
  const from = path.replace(/[?#].*$/s, '')
  // Files, and what the server answers by itself, are the same in every language.
  if (/^\/(_tessurix|_actions|_vercel|api|auth|\.well-known)(\/|$)|\.[^/]*$/.test(from) || (locale === undefined && named(from))) return path
  const never = own.prefix === 'never'
  const now = locale === undefined || own.homes || never ? (locale !== undefined && typeof document === 'undefined' && inCache() ? undefined : getLocale()) : undefined
  const to = locale ?? now!
  if (!own.locales.includes(to)) throw Error('Unknown locale: ' + to)
  // What is written in the code is the folder of the page. An address with a language came from the browser.
  const folder = !own.pathnames || named(path) || swapped(path, to) === undefined ? withoutLocale(path) : path
  const rest = swapped(folder, to) ?? folder
  const home = own.homes?.[to]
  const [origin, first] = home ?? ['', own.prefix === 'as-needed' && to === own.defaultLocale]
  // Without a prefix, the server only changes the language when an address asks for it.
  const bare = never ? to === now || !chooses : first
  // The start page chooses a language, so the prefix says which one the visitor asked for.
  const asks = !never && chooses && locale !== undefined && own.detect && !home && withoutLocale(from) === '/'
  const local = bare && !asks ? rest : (own.prefixes?.[to] ?? '/' + to) + rest.replace(/^\/(?=[?#]|$)/, '')
  return home && own.homes![now ?? '']?.[0] !== origin ? origin + pageUrl(local) : local
}
const inCache = () => ((globalThis as Record<symbol, unknown>)[Symbol.for('tessurix.request')] as { get(): Asked | undefined } | undefined)?.get()?.place === 'cache'
/** Page of an address, without the language: /pt/noticia/7 is /item/[id] when i18n.pathnames has it. */
export function pageOf(path: string): string {
  const rest = withoutLocale(path)
  return languages()?.pathnames?.find(([inner]) => valuesIn(inner, rest))?.[0] ?? rest
}
/** The query as an object. A name that the address repeats becomes a list. The values come from the visitor, so T is only what you expect. */
export function searchValues<T = Record<string, string | string[] | undefined>>(query: URLSearchParams): T {
  const values: [string, string | string[]][] = [...new Set(query.keys())].map((name) => {
    const all = query.getAll(name)
    return [name, all.length > 1 ? all : all[0]!]
  })
  return Object.fromEntries(values) as T
}
/** params and searchParams as promises, the names and shapes of Next.js. */
export interface PromisedProps<P = RouteParams, Q = Record<string, string | string[] | undefined>> {
  params: Promise<P>
  searchParams: Promise<Q>
}
/** The props of a page for components that expect promises. The query is only read when somebody waits for it, so a page may still be static. The values come from the visitor, so T is only what you expect. */
export function pageProps<T extends object = PromisedProps>(props: { params: object; query: URLSearchParams }): T {
  type Query = Awaited<PromisedProps['searchParams']>
  let found: Promise<Query> | undefined
  const read = () => (found ??= new Promise((done) => done(searchValues(props.query))))
  const searchParams: PromisedProps['searchParams'] = {
    // biome-ignore lint/suspicious/noThenProperty: it is a promise
    then: (done, fail) => read().then(done, fail),
    catch: (fail) => read().catch(fail),
    finally: (done) => read().finally(done),
    [Symbol.toStringTag]: 'Promise',
  }
  return { params: Promise.resolve(props.params), searchParams } as unknown as T
}
/** Address that Link, Form and navigate() open. locale: false keeps it as it is written. */
export const pagePath = (path: string, locale?: string | false) => (locale === false ? path : localePath(path, locale))
/** Address, parameters and segments of the page that is in the document, for a component inside el. */
export function here(el?: Element) {
  const { params = '{}', segments = '[]', regions = '{}' } =
    document.querySelector<HTMLElement>('#tessurix [data-tx-page]')?.dataset ?? {}
  // Only a component of a layout has parts of the address below it.
  const layout = el?.closest<HTMLElement>('[data-tx-layout],[data-tx-region],[data-tx-page],dialog')?.dataset.txLayout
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
declare const __TX_REMOTE__: string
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
const nearest = (list: number[], quality: number) => list.reduce((best, q) => (Math.abs(q - quality) < Math.abs(best - quality) ? q : best))
/** /foto 1.png becomes /foto%201.png, the name that the build gives to a file of public/. */
function fileAddress(src: string) {
  if (/^\/[\w./-]+$/.test(src)) return src
  try {
    return src.split('/').map((part) => encodeURIComponent(decodeURIComponent(part))).join('/')
  } catch {
    // A name with %, as it is on the disk.
    return src.split('/').map(encodeURIComponent).join('/')
  }
}
export function imageSet(address: string, quality?: number) {
  if (typeof __TX_IMAGES__ === 'undefined' || !/^\/(?!\/)[^?#]+$/.test(address)) return ''
  const src = fileAddress(address)
  const widths = (imageWidths ??= JSON.parse(__TX_IMAGES__) as Record<string, number[]>)
  const own = quality !== undefined && widths[''] ? 'q' + nearest(widths['']!, quality) : ''
  return widths[src]?.map((w) => '/_tessurix/img/' + w + own + src + '.webp ' + w + 'w').join(', ') ?? ''
}
/** Resized versions of an image listed in images.remote or images.local (_routes.server.ts). */
export function remoteSet(src: string, width: number, quality?: number) {
  const own = /^\/(?!\/)/.test(src)
  if (typeof __TX_REMOTE__ === 'undefined' || !(own || (/^https?:/i.test(src) && URL.canParse(src)))) return
  const { allow, widths, path, qualities, svg } = JSON.parse(__TX_REMOTE__) as {
    allow: string[]
    svg: boolean
    qualities: number[]
    widths: number[]
    path: string
  }
  const url = own ? src.replace(/#.*/, '') : new URL(src).href
  // A drawing needs no sizes.
  if ((!svg && /\.svg([?#]|$)/i.test(url)) || !allow.some((pattern) => new RegExp(pattern).test(url))) return
  const q = quality === undefined ? qualities[0] : nearest(qualities, quality)
  const list = fitting(widths, width)
  const at = (w: number) => path + '?url=' + encodeURIComponent(url) + '&w=' + w + '&q=' + q
  return { src: at(list.at(-1)!), set: list.map((w) => at(w) + ' ' + w + 'w').join(', ') }
}
/** Address of an image in a service of its own, for one width. */
export type ImageLoader = (image: { src: string; width: number; quality?: number | undefined }) => string
/** The sizes of an image, from its loader or from images.remote. */
export function imageSizes(src: string, width = 0, quality?: number, loader?: ImageLoader) {
  loader ??= (globalThis as unknown as Record<symbol, ImageLoader | undefined>)[Symbol.for('tessurix.loader')]
  // src/image-loader.ts leaves alone what is already an address of a drawing or of data.
  if (!loader || /^(data|blob):/i.test(src)) return remoteSet(src, width, quality)
  const all =
    typeof __TX_REMOTE__ === 'undefined' ? [320, 640, 960, 1280, 1920] : (JSON.parse(__TX_REMOTE__) as { widths: number[] }).widths
  const list = fitting(all, width)
  const at = (w: number) => loader({ src, width: w, quality })
  return { src: at(list.at(-1)!), set: list.map((w) => at(w) + ' ' + w + 'w').join(', ') }
}
/** The widths up to twice the size on the page, for dense screens. */
function fitting(widths: number[], width: number) {
  const enough = width ? widths.findIndex((w) => w >= width * 2) : -1
  return enough < 0 ? widths : widths.slice(0, enough + 1)
}
export interface ImageLook {
  /** Fills the parent, which needs a position, such as relative. Use it instead of width and height. */
  fill?: boolean | undefined
  /** With fill or an image cut by its box. Default: cover. */
  fit?: 'cover' | 'contain' | undefined
  /** blur shows a small copy of an image of public/ while the image arrives. Another image needs blurDataURL. */
  placeholder?: 'blur' | 'empty' | `data:image/${string}` | undefined
  /** A very small image in base64. Requires 'data:' in csp['img-src']. */
  blurDataURL?: string | undefined
}
/** Address of the small copy, or undefined. */
function imageBlur(src: string, { placeholder, blurDataURL }: ImageLook) {
  if (!placeholder || placeholder === 'empty') return
  const own = placeholder === 'blur' ? blurDataURL : placeholder
  if (own === undefined) return imageSet(src) ? withBase('/_tessurix/img/blur' + fileAddress(src)) + '.webp' : undefined
  if (!/^data:image\/[\w.+-]+;base64,[\w+/=]+$/.test(own)) throw Error('blurDataURL needs an image in base64: data:image/png;base64,…')
  return own
}
/** Style shared by the images of Tessurix and React. */
export function imageLook(src: string, look: ImageLook): [string, string][] {
  const { fill, fit } = look
  const style: [string, string][] = fill
    ? [['position', 'absolute'], ['inset', '0'], ['width', '100%'], ['height', '100%'], ['object-fit', fit ?? 'cover']]
    : fit
      ? [['object-fit', fit]]
      : []
  const blur = imageBlur(src, look)
  if (blur) style.push(['background', 'url("' + blur + '") center/' + (fit === 'contain' ? 'contain' : 'cover') + ' no-repeat'])
  return style
}
export function checkImage(alt: unknown, fill: boolean | undefined, sizes: (number | undefined)[]) {
  if (typeof alt !== 'string' || (fill ? sizes.some((n) => n !== undefined) : !sizes.every((n) => Number.isSafeInteger(n) && n! > 0)))
    throw Error(fill ? 'Image with fill requires alt, without width and height' : 'Image requires alt and dimensions')
}
/** What `import foto from './foto.png'` gives. */
export interface StaticImage {
  src: string
  width: number
  height: number
  blurDataURL?: string | undefined
}
/** The size of an imported image, or the other side of the one that is written. */
export function withStatic<P extends { src: string | StaticImage; width?: number | undefined; height?: number | undefined; fill?: boolean | undefined }>(props: P): Omit<P, 'src'> & { src: string } {
  const { src, width, height, fill } = props
  if (typeof src === 'string') return props as P & { src: string }
  const size = fill
    ? {}
    : {
        width: width ?? (height === undefined ? src.width : Math.round((height * src.width) / src.height)),
        height: height ?? (width === undefined ? src.height : Math.round((width * src.height) / src.width)),
      }
  return { ...props, ...size, src: src.src }
}
export interface ImageOptimization extends ImageLook {
  /** Address, or an imported image, which already has its size. */
  src: string | StaticImage
  alt: string
  width?: number | undefined
  height?: number | undefined
  /** The closest one of images.qualities is used. */
  quality?: number | undefined
  /** Writes the address of each size, for an image service. Its origin goes in csp['img-src']. */
  loader?: ImageLoader | undefined
  /** For the main image of the page. */
  priority?: boolean | undefined
  /** The same as priority. */
  preload?: boolean | undefined
  /** Sends the file as it is. For animations, drawings in SVG and very small images. */
  unoptimized?: boolean | undefined
  /** Address of the src attribute, when it must not change, such as for search engines. The sizes stay the same. */
  overrideSrc?: string | undefined
  sizes?: string | undefined
}
/** What the images of Tessurix and React have in common. */
export function imageParts({ src, alt, width, height, quality, loader, priority, preload, unoptimized, overrideSrc, sizes = '100vw', fill, fit, placeholder, blurDataURL }: Omit<ImageOptimization, 'src'> & { src: string }) {
  checkImage(alt, fill, [width, height])
  const look = { fill, fit, placeholder, blurDataURL }
  const remote = unoptimized ? undefined : imageSizes(src, width, quality, loader)
  // A file of public/ is already resized by the build, unless a loader takes its place.
  const set = unoptimized ? '' : (remote?.set ?? imageSet(src, quality))
  const main = priority || preload
  return {
    style: imageLook(src, look),
    blur: !!imageBlur(src, look),
    src: overrideSrc ?? remote?.src ?? src,
    set,
    sizes: set ? sizes : undefined,
    loading: main ? ('eager' as const) : ('lazy' as const),
    priority: main ? ('high' as const) : ('auto' as const),
  }
}
export type ImageProps = ImageOptimization & {
  class?: string
  loading?: 'eager' | 'lazy'
  decoding?: 'async' | 'sync' | 'auto'
} & Omit<Attrs, keyof ImageOptimization | 'srcset' | 'loading' | 'decoding'>
function imageAttributes(props: ImageProps) {
  const { src, alt, width, height, quality, loader, priority, preload, unoptimized, overrideSrc, sizes, fill, fit, placeholder, blurDataURL, style, ...rest } = withStatic(props)
  const parts = imageParts({ src, alt, width, height, quality, loader, priority, preload, unoptimized, overrideSrc, sizes, fill, fit, placeholder, blurDataURL })
  const attrs: Attrs = {
    src: parts.src,
    alt,
    ...(width !== undefined && { width }),
    ...(height !== undefined && { height }),
    ...(parts.sizes && { sizes: parts.sizes }),
    loading: parts.loading,
    decoding: 'async',
    fetchpriority: parts.priority,
    ...rest,
  }
  const text = [...parts.style.map((pair) => pair.join(':')), ...(style ? [styleText(style)] : [])].join(';')
  if (text) attrs.style = text
  if (parts.blur) attrs['data-blur'] = ''
  return { attrs, set: parts.set }
}
/** The attributes that Image would write, for <picture>, a background or another element. */
export function getImageProps(props: Omit<ImageProps, 'placeholder' | 'blurDataURL'>): { props: Attrs & { src: string } } {
  const { attrs, set } = imageAttributes(props)
  return { props: { ...attrs, src: attrs.src!, ...(set && { srcset: set.split(', ').map(withBase).join(', ') }) } }
}
export function makeImage(create: typeof h) {
  return function Image(props: ImageProps) {
    const { attrs, set } = imageAttributes(props)
    return create('img', { ...attrs, responsiveSet: set })
  }
}
// Addresses written as { pathname: '/blog/[slug]', query: { slug: 'a' } }.
type AddressValue = string | number | bigint | boolean
export interface Address {
  protocol?: string | null | undefined
  host?: string | null | undefined
  hostname?: string | null | undefined
  port?: string | number | null | undefined
  pathname?: string | null | undefined
  query?: string | { [name: string]: AddressValue | readonly AddressValue[] | null | undefined } | null | undefined
  search?: string | null | undefined
  hash?: string | null | undefined
}
export type Url = string | Address
/** A part of an address with a parameter: [id], [...path] or [[...path]]. */
export const parameter = /^\[(\[?)(\.\.\.)?([^[\]]+)\]\]?$/
const addressItems = (value: AddressValue | readonly AddressValue[] | null | undefined) => (Array.isArray(value) ? (value as readonly AddressValue[]) : [value as AddressValue | null | undefined]).filter((item) => item != null).map(String)
/** Text of an address. The parameters of the page leave the query and enter the path. here: for an address without pathname. */
export function addressOf(url: Url, here = ''): string {
  if (typeof url === 'string') {
    // Only the query: the path is the one of the browser.
    return url.startsWith('?') ? here.replace(/[?#].*$/s, '') + url : url
  }
  const { protocol, hostname, port, pathname, search, hash } = url
  const query = typeof url.query === 'string' ? Object.fromEntries(new URLSearchParams(url.query)) : { ...url.query }
  const path = (pathname ?? here.replace(/[?#].*$/s, ''))
    .split('/')
    .flatMap((part) => {
      const [, , many, key] = parameter.exec(part) ?? []
      if (!key) return [part]
      const values = addressItems(query[key])
      delete query[key]
      return many ? values.map(encodeURIComponent) : [values[0] === undefined ? part : encodeURIComponent(values[0])]
    })
    .join('/')
  const text = new URLSearchParams()
  for (const [name, value] of Object.entries(query)) for (const item of addressItems(value)) text.append(name, item)
  const host = url.host ?? (hostname ? hostname + (port ? ':' + port : '') : '')
  const start = host ? (protocol ? protocol.replace(/:?$/, ':') : '') + '//' + host : ''
  const tail = search ? search.replace(/^\??/, '?') : text.size ? '?' + text : ''
  return start + path + tail + (hash ? hash.replace(/^#?/, '#') : '')
}
/** With typedRoutes, the build writes the addresses of the project here. */
// biome-ignore lint/suspicious/noEmptyInterface: completed by src/tessurix-routes.d.ts
export interface Register {}
/** Address accepted by Link, navigate() and redirect(). With typedRoutes, only the ones that exist. */
export type Route<T extends string = string> = Register extends { routes: infer R extends string; patterns: infer P extends string }
  ? string extends T
    ? R | `${R}${'?' | '#'}${string}` | `${'?' | '#'}${string}` | `${string}:${string}`
    : Known<T, P>
  : string
/** The address itself, or the ones that exist, which the message of the compiler shows. */
type Known<T extends string, P extends string> = T extends `${'?' | '#'}${string}` | `${string}:${string}`
  ? T
  : true extends (P extends P ? Fits<Bare<T>, P> : never)
    ? T
    : P
type Bare<T extends string> = T extends `${infer A}#${string}` ? Bare<A> : T extends `${infer A}?${string}` ? A : T
/** Compares each part of the address with a pattern such as /item/[id]. */
type Fits<T extends string, P extends string> = P extends `[...${string}]`
  ? T extends '' ? false : true
  : P extends `${infer A}/${infer B}`
    ? T extends `${infer X}/${infer Y}`
      ? A extends `[${string}]`
        ? X extends '' ? false : Fits<Y, B>
        : X extends A ? Fits<Y, B> : false
      : false
    : P extends `[${string}]`
      ? T extends '' | `${string}/${string}` ? false : true
      : T extends P ? true : false
export function makeLink(create: typeof h) {
  return function Link<T extends string>({
    href,
    prefetch = 'auto',
    scroll = true,
    replace = false,
    transitionTypes,
    locale,
    children,
    ...rest
  }: Omit<Attrs, 'href'> & {
    /** Also { pathname: '/blog/[slug]', query: { slug: 'a' } }. */
    href: Route<T> | Address
    /** With i18n: opens the page in another language. Without it, in the current one. false keeps the address as it is written. */
    locale?: string | false | undefined
    /**
     * When the page is prepared: 'intent' when the visitor points at the link, 'visible' when it is on the screen, or 'none'.
     * 'full' is like 'visible', and also brings the data of the visitor. 'navigation' is like 'full', and also brings what waits for navigation(). 'auto' is 'intent', or 'visible' with partialPrefetching.
     */
    prefetch?: 'auto' | 'intent' | 'visible' | 'full' | 'navigation' | 'none'
    /** Takes the place of the current page in the history. */
    replace?: boolean
    /** With viewTransitions: names for the CSS, in :active-view-transition-type(name). */
    transitionTypes?: readonly string[]
    /** Runs when the link opens a page of the site without loading it whole. preventDefault() stays in the page. */
    onNavigate?: (event: CustomEvent<{ url: URL }>) => void
    /** false keeps the scroll and the focus where they are. */
    scroll?: boolean
    children?: Child
  }) {
    return create(
      'a',
      {
        ...rest,
        href: href && pagePath(addressOf(href), locale),
        'data-prefetch': prefetch,
        'data-scroll': scroll ? undefined : 'false',
        ...(replace && { 'data-replace': '' }),
        ...(transitionTypes?.length && { 'data-transition': transitionTypes.join(' ') }),
      },
      children,
    )
  }
}
export type LinkProps = Parameters<typeof Link>[0]
export type FormProps<A = Record<string, unknown>> = Omit<Attrs, 'action' | 'method' | 'enctype'> & {
  /** Name of an action exported by this page. A path, such as /busca, opens it with the fields in the query. '' is the current page. */
  action: (keyof A & string) | `/${string}` | '' | FormAction | ClientAction<[FormData], unknown> | ClientAction<[], unknown>
  /** false sends the form with a full page load. */
  enhance?: boolean
  /** With a path: takes the place of the current page in the history. */
  replace?: boolean
  /** With a path: false keeps the scroll and the focus where they are. */
  scroll?: boolean
  /** With a path and cacheComponents: false does not prepare the page when the form is on the screen. */
  prefetch?: boolean
  /** With a path and i18n: another language, or false for the address as it is written. */
  locale?: string | false | undefined
  children?: Child
}
export function makeForm(create: typeof h) {
  return function Form<A = Record<string, unknown>>({
    action,
    enhance = true,
    replace = false,
    scroll = true,
    prefetch = true,
    locale,
    children,
    ...rest
  }: FormProps<A>) {
    const own = typeof action === 'object' || typeof action === 'function' ? String(action) : undefined
    if (typeof action === 'string' && (action === '' || action.startsWith('/')))
      return create(
        'form',
        {
          ...rest,
          action: action ? pagePath(action, locale) : undefined,
          'data-navigate': enhance ? '' : undefined,
          'data-replace': replace ? '' : undefined,
          'data-prefetch': prefetch ? undefined : 'none',
          'data-scroll': scroll ? undefined : 'false',
        },
        children,
      )
    if (own === undefined && !/^[\w-]+$/.test(String(action))) throw Error('Invalid action name: ' + action)
    return create(
      'form',
      {
        ...rest,
        action: own ?? '?_action=' + action,
        method: 'post',
        enctype: 'multipart/form-data',
        'data-enhance': enhance ? '' : undefined,
      },
      children,
    )
  }
}
export interface ScriptProps {
  src?: string
  /**
   * beforeInteractive: in the place where it is written. afterInteractive: without blocking the page.
   * lazyOnload: after the page and its images. Default: exactly the attributes that you write.
   */
  strategy?: 'beforeInteractive' | 'afterInteractive' | 'lazyOnload'
  /** Inline code. The policy of the page accepts it by its hash. */
  children?: string
  nonce?: string | undefined
  type?: string
  async?: boolean
  defer?: boolean
  id?: string
  crossorigin?: string
  integrity?: string
  [key: `data-${string}`]: string
}
export interface GoogleAnalyticsProps {
  /** Starts with G-. */
  gaId: string
  /** Default: dataLayer. */
  dataLayerName?: string | undefined
  debugMode?: boolean | undefined
  nonce?: string | undefined
}
export interface GoogleTagManagerProps {
  /** Starts with GTM-. Only optional with gtmScriptUrl. */
  gtmId?: string | undefined
  /** Default: https://www.googletagmanager.com/gtm.js. */
  gtmScriptUrl?: string | undefined
  /** First values of the queue. */
  dataLayer?: Record<string, unknown> | undefined
  dataLayerName?: string | undefined
  auth?: string | undefined
  preview?: string | undefined
  nonce?: string | undefined
}
/** Google Analytics 4, after the page and its images. Only in .server.tsx pages and layouts. */
export function GoogleAnalytics(_: GoogleAnalyticsProps): HTMLElement {
  throw Error('GoogleAnalytics only works in .server.tsx pages and layouts')
}
/** Google Tag Manager, after the page and its images. Only in .server.tsx pages and layouts. */
export function GoogleTagManager(_: GoogleTagManagerProps): HTMLElement {
  throw Error('GoogleTagManager only works in .server.tsx pages and layouts')
}
/** Address of the file and what the browser puts in the queue. */
export function googleTag(kind: 'ga' | 'gtm', props: Partial<GoogleAnalyticsProps> & GoogleTagManagerProps) {
  const { gaId, gtmId, gtmScriptUrl, dataLayerName: layer = 'dataLayer', auth, preview, debugMode, dataLayer: data } = props
  const id = kind === 'ga' ? gaId : gtmId
  if (id === undefined ? kind === 'ga' || !gtmScriptUrl : !/^[\w-]+$/.test(id)) throw Error(kind === 'ga' ? 'GoogleAnalytics needs a valid gaId' : 'GoogleTagManager needs a valid gtmId or gtmScriptUrl')
  if (!/^[a-z$][\w$]*$/i.test(layer)) throw Error('Invalid dataLayerName: ' + layer)
  const query = new URLSearchParams({
    ...(id && { id }),
    ...(layer !== 'dataLayer' && { l: layer }),
    ...(auth && { gtm_auth: auth }),
    ...(preview && { gtm_preview: preview, gtm_cookies_win: 'x' }),
  })
  const file = kind === 'ga' ? 'https://www.googletagmanager.com/gtag/js' : (gtmScriptUrl ?? 'https://www.googletagmanager.com/gtm.js')
  return { src: file + (query.size ? (file.includes('?') ? '&' : '?') + query : ''), tag: { kind, id, layer, debug: debugMode || undefined, data } }
}
function googleQueue(kind: 'ga' | 'gtm', name?: string): unknown[] {
  const names = Reflect.get(globalThis, Symbol.for('tessurix.google')) as Record<string, string> | undefined
  const layer = name ?? names?.[kind] ?? 'dataLayer'
  const queue = (Reflect.get(globalThis, layer) as unknown[] | undefined) ?? []
  Reflect.set(globalThis, layer, queue)
  return queue
}
/** Sends an event to Google Analytics: sendGAEvent('event', 'comprou', { value: 10 }). Only in the browser. */
export function sendGAEvent(..._args: unknown[]): void {
  // The file of Google expects the object arguments, not a list.
  // biome-ignore lint/complexity/noArguments: see above
  googleQueue('ga').push(arguments)
}
/** Sends an event to Google Tag Manager: sendGTMEvent({ event: 'comprou', value: 10 }). Only in the browser. */
export function sendGTMEvent(data: Record<string, unknown>, dataLayerName?: string): void {
  googleQueue('gtm', dataLayerName).push(data)
}
export interface GoogleMapsParts {
  apiKey: string
  mode: 'place' | 'view' | 'directions' | 'streetview' | 'search'
  q?: string | undefined
  center?: string | undefined
  zoom?: string | number | undefined
  maptype?: string | undefined
  language?: string | undefined
  region?: string | undefined
}
export interface GoogleMapsEmbedProps extends GoogleMapsParts {
  width?: string | number
  height?: string | number
  style?: Style
  title?: string
  loading?: 'lazy' | 'eager'
  allowfullscreen?: boolean
  id?: string
  class?: string
}
export function mapAddress({ apiKey, mode, q, center, zoom, maptype, language, region }: GoogleMapsParts): string {
  if (!/^(place|view|directions|streetview|search)$/.test(mode)) throw Error('Invalid map mode: ' + mode)
  const query = new URLSearchParams({ key: apiKey })
  // As in the examples of Google, q may arrive with + between the words.
  for (const [name, value] of Object.entries({ q: q?.replaceAll('+', ' '), center, zoom, maptype, language, region })) if (value !== undefined) query.set(name, String(value))
  return 'https://www.google.com/maps/embed/v1/' + mode + '?' + query
}
export function makeGoogleMaps(create: typeof h) {
  return function GoogleMapsEmbed({ apiKey, mode, q, center, zoom, maptype, language, region, style, title = 'Google Maps', loading = 'lazy', ...rest }: GoogleMapsEmbedProps) {
    return create('iframe', {
      src: mapAddress({ apiKey, mode, q, center, zoom, maptype, language, region }),
      title,
      loading,
      referrerpolicy: 'strict-origin-when-cross-origin',
      style: 'border:0' + (style ? ';' + styleText(style) : ''),
      ...rest,
    })
  }
}
export interface YouTubeParts {
  videoid: string
  /** Parameters of the player: controls=0&start=10. */
  params?: string | undefined
}
export interface YouTubeEmbedProps extends YouTubeParts {
  width?: string | number
  height?: string | number
  /** Name of the button for screen readers. */
  playlabel?: string
  style?: string
  id?: string
  class?: string
}
export function videoAddress({ videoid, params }: YouTubeParts) {
  if (!/^[\w-]+$/.test(videoid)) throw Error('Invalid videoid: ' + videoid)
  const query = new URLSearchParams(params)
  query.set('autoplay', '1')
  return {
    page: 'https://www.youtube.com/watch?v=' + videoid,
    player: 'https://www.youtube-nocookie.com/embed/' + videoid + '?' + query,
    poster: 'https://i.ytimg.com/vi/' + videoid + '/hqdefault.jpg',
  }
}
const length = (value: string | number) => (typeof value === 'number' || /^\d+$/.test(value) ? value + 'px' : value)
export function makeYouTube(create: typeof h) {
  return function YouTubeEmbed({ videoid, params, width, height, playlabel = 'Play', style, ...rest }: YouTubeEmbedProps) {
    const { page, player, poster } = videoAddress({ videoid, params })
    const size = (width === undefined ? (height === undefined ? ';width:100%' : '') : ';width:' + length(width)) + (height === undefined ? '' : ';height:' + length(height))
    return create(
      'a',
      {
        ...rest,
        href: page,
        'aria-label': playlabel,
        'data-video': player,
        style: 'display:block;position:relative;overflow:hidden;max-width:100%;aspect-ratio:16/9;background:#000' + size + (style ? ';' + styleText(style) : ''),
      },
      create('img', { src: poster, alt: '', loading: 'lazy', decoding: 'async', style: 'display:block;width:100%;height:100%;object-fit:cover' }),
      create(
        'span',
        {
          'aria-hidden': 'true',
          style: 'position:absolute;inset:0;margin:auto;width:68px;height:48px;border-radius:12px;background:#c00;color:#fff;font:24px/48px sans-serif;text-align:center',
        },
        '▶\uFE0E',
      ),
    )
  }
}
const scripts = /* @__PURE__ */ new Map<string, Promise<void>>()
/** Loads a script in the browser once, however many components ask for it, and waits until it runs. */
export function loadScript(src: string, attributes: Record<string, string> = {}): Promise<void> {
  if (!/^(https:\/\/|\/(?!\/))/.test(src)) throw Error('loadScript needs https or a local path')
  let job = scripts.get(src)
  if (!job) {
    job = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value)
      script.src = withBase(src)
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => {
        // The next call tries again.
        scripts.delete(src)
        script.remove()
        reject(Error('Script did not load: ' + src))
      }
      document.head.append(script)
    })
    scripts.set(src, job)
  }
  return job
}
/** reportWebVitals of src/pages/_instrumentation.client.ts receives one of these for each value. */
export interface WebVital {
  name: 'TTFB' | 'FCP' | 'LCP' | 'CLS' | 'INP'
  /** Milliseconds, except in CLS. */
  value: number
  /** What changed since the last report with the same id. */
  delta: number
  rating: 'good' | 'needs-improvement' | 'poor'
  id: string
  entries: PerformanceEntry[]
  navigationType: 'navigate' | 'reload' | 'back-forward' | 'back-forward-cache' | 'prerender' | 'restore' | 'soft-navigation'
  /** The visit that was measured: the document, or a page opened without loading it whole. */
  navigationURL: string
  /** Milliseconds since the document opened. */
  navigationStartTime: number
  /** From the browser. 0 where it has none. */
  navigationId: number
  /** soft-navigation: the interaction that opened the page. */
  navigationInteractionId?: number
  /** What caused the value: the main image, what moved, or what was clicked. TTFB and FCP have none. */
  attribution: {
    /** Short CSS address of the element. */
    target?: string
    /** LCP: address of the image. */
    url?: string
    /** INP: name of the event. */
    type?: string
    /** CLS: the largest movement. */
    value?: number
    /** Milliseconds since the page opened. */
    time?: number
  }
}
/** onNavigationStart of src/pages/_instrumentation.client.ts. */
export type NavigationStart = (url: string, type: 'push' | 'replace' | 'traverse' | 'submit') => void
/** External or inline script, only in .server.tsx pages and layouts. */
export function Script(_: ScriptProps): HTMLElement {
  throw Error('Script only works in .server.tsx pages and layouts')
}
/**
 * Sends the page first, with the fallback in this place, and this region when it is ready.
 * Only in .server.tsx. In stored pages, cached components and layouts the region is part of the HTML.
 */
export function Defer(_: {
  fallback?: Child | readonly Child[]
  children: () => HTMLElement | Promise<HTMLElement>
}): HTMLElement {
  throw Error('Defer only works in .server.tsx')
}
export interface CacheOptions<A extends unknown[]> {
  /** Identifies the function. Use another key for another result. */
  key: string
  /** Seconds until the result is refreshed. Without it, only the tags refresh it. */
  revalidate?: number
  /**
   * Ready pair of revalidate and stale, or a name of cacheLife (_routes.server.ts). The other options replace its values.
   * 'default' is 15 minutes, or less when a cached function inside this one asks for it.
   */
  life?: 'default' | 'seconds' | 'minutes' | 'hours' | 'days' | 'weeks' | 'max' | (string & {})
  /** Seconds in which an old result is still sent while a new one is produced. Default: the same as revalidate. */
  stale?: number
  /** Refreshed by revalidateTag(). */
  tags?: readonly string[] | ((...args: A) => readonly string[])
}
/**
 * Stores the result of a function, or the HTML of a component, for each group of arguments.
 * The result is shared by all visitors, so pass everything that changes it as an argument.
 * A component may receive elements, such as children. They are drawn again each time, so it cannot read what they have.
 */
export function cache<A extends unknown[], T>(
  _run: (...args: A) => T | Promise<T>,
  _options: CacheOptions<A>,
): (...args: A) => Promise<T> {
  throw Error('cache() only works in .server files')
}
/**
 * Runs once for the same arguments while a page is drawn, for the layout, the metadata and the components that need the same data.
 * Nothing is kept for another visitor or another page. Outside a page, such as in an action, it always runs.
 */
export function remember<A extends unknown[], T>(run: (...args: A) => T): (...args: A) => T {
  return (...args) => run(...args)
}
/**
 * Adds tags to the cache() function that is running, when they depend on what it read:
 * const post = await db.post(slug); cacheTag('post:' + post.id)
 */
export function cacheTag(..._tags: string[]): void {
  throw Error('cacheTag() only works in .server files')
}
/**
 * Chooses the period of the cache() function that is running, when it depends on what it read. The last call counts.
 * Inside privateCache(), stale is the time in the browser.
 */
export function cacheLife(_life: NonNullable<CacheOptions<[]>['life']> | { revalidate?: number; stale?: number }): void {
  throw Error('cacheLife() only works in .server files')
}
/**
 * Makes a stored page again, with new data: revalidatePath('/blog/1').
 * With a type, the path is the one of the file, and every page of it is made again: revalidatePath('/blog/[slug]', 'page').
 * 'layout' includes the pages below it. It works in handlers, actions and in the functions they call.
 */
export function revalidatePath(_path: string, _type?: 'page' | 'layout'): Promise<void> {
  throw Error('revalidatePath() only works in .server files')
}
/** Discards what has the tag. With a profile, such as 'max' or { expire: 60 }, the old content is still sent while the new one is made. */
export function revalidateTag(_tag: string, _profile?: string | { expire?: number }): Promise<void> {
  throw Error('revalidateTag() only works in .server files')
}
/** Discards what has the tag, so the next read of this same action already sees the change. */
export function updateTag(_tag: string): Promise<void> {
  throw Error('updateTag() only works in .server files')
}
/** The page that sent the action is read again when it ends. Nothing stored is discarded. */
export function refresh(): void {
  throw Error('refresh() only works in .server files')
}
export interface PrivateCacheOptions {
  /** Seconds in which the browser shows the region again without asking the server. Default: 300. Infinity leaves the time to the others. */
  stale?: number
}
/**
 * Reads the data, or draws the component, of one visitor. It may use cookies() and headers(), runs once per request for
 * each group of arguments and is never stored in the server. With cacheComponents, the browser keeps the <Defer> that uses it.
 */
export function privateCache<A extends unknown[], T>(
  _run: (...args: A) => T | Promise<T>,
  _options?: PrivateCacheOptions,
): (...args: A) => Promise<T> {
  throw Error('privateCache() only works in .server files')
}
/** Ends the page with the closest _not-found. Works in any component or function of the server. */
export function notFound(): never {
  throw Error('notFound() only works in .server files')
}
/** 403 with the closest _forbidden.server.tsx: the visitor is known, but may not see this page. */
export function forbidden(): never {
  throw Error('forbidden() only works in .server files')
}
/** 401 with the closest _unauthorized.server.tsx: the visitor has to sign in. */
export function unauthorized(): never {
  throw Error('unauthorized() only works in .server files')
}
/**
 * Runs a task when the answer ends, such as a log or a statistic. The visitor does not wait for it.
 * It is not repeated after a failure. Use a queue for what cannot be lost.
 */
export function after(_task: () => unknown): void {
  throw Error('after() only works in .server files')
}
export interface ImageOptions {
  /** Default: 1200 by 630. */
  width?: number
  height?: number
  /** Font files: TTF, OTF, WOFF or WOFF2. The ones of public/fonts are already known by the name of the family. */
  fonts?: readonly { name: string; data: ArrayBuffer | Uint8Array; weight?: number; style?: 'normal' | 'italic' }[]
  status?: number
  statusText?: string
  headers?: HeadersInit
  /**
   * Pictures of the emojis. Default: 'twemoji'. They come from cdn.jsdelivr.net, and the font of the system takes their place when they do not arrive.
   * A function gives other addresses: (code) => '/emoji/' + code + '.svg'. false always uses the font.
   */
  emoji?: 'twemoji' | 'openmoji' | 'blobmoji' | 'noto' | ((code: string, text: string) => string) | false
  /** Draws the outline of each box. */
  debug?: boolean
}
/** A PNG drawn from HTML with CSS, for openGraphImage, for icons and for endpoints. */
export class ImageResponse extends Response {
  constructor(_element: HTMLElement | Promise<HTMLElement>, _options?: ImageOptions) {
    super()
    throw Error('ImageResponse only works in .server files')
  }
}
/** Unpublished content for who has the cookie of enable(). Pages and cache() skip what is stored. */
export function draftMode(): { readonly isEnabled: boolean; enable(): void; disable(): void } {
  throw Error('draftMode() only works in .server files')
}
/** export const i18n in _routes.server.ts. The pages are in src/pages/[locale]/. */
export interface I18n {
  /** Names such as 'pt-BR', which are the start of the address. */
  locales: readonly string[]
  /** For who has no known language. Its addresses have no prefix. */
  defaultLocale: string
  /**
   * 'always' also writes the prefix of the default language. Default: 'as-needed'.
   * 'never': one address for all the languages. The cookie and the browser choose, and a link to another language changes the cookie.
   */
  prefix?: 'as-needed' | 'always' | 'never'
  /** Another start for the addresses of a language: { 'pt-BR': '/br', 'de-AT': '/eu/at' }. The folder still receives the name in locales. */
  prefixes?: Readonly<Record<string, string>>
  /** Name of the folder: 'lang' for src/pages/[lang]/. Default: 'locale'. */
  param?: string
  /** false does not choose the language of the first visit by the cookie and by the browser. */
  detect?: boolean
  /** Cookie with the language that the visitor chose, or false. Default: 'locale'. */
  cookie?: string | false
  /**
   * Addresses in each language, with the folder of the page first: { '/about': { 'pt-BR': '/sobre' }, '/blog/[slug]': '/news/[slug]' }.
   * Links, redirect() and navigate() receive the folder.
   */
  pathnames?: Readonly<Record<string, string | Readonly<Record<string, string>>>>
  /** Each language in one domain, which shows its default one without a prefix. http is for development. */
  domains?: readonly { domain: string; defaultLocale: string; locales?: readonly string[]; http?: boolean }[]
}
/** The best of the languages for the Accept-Language header. */
export function matchLocale(_acceptLanguage: string | null | undefined, _locales: readonly string[], _fallback: string): string {
  throw Error('matchLocale() only works in .server files')
}
/** One condition of a rule. Without value, any value matches. A group (?<name>…) becomes :name. */
export type RuleCondition =
  | { type: 'header' | 'cookie' | 'query'; key: string; value?: string }
  | { type: 'host'; value: string }
interface Rule {
  /** With i18n: false compares the whole address, with its language, and does not translate the destination. */
  locale?: false
  /** false compares the whole address, without basePath, and does not add it to the destination. */
  basePath?: false
  /** /blog/:slug, /docs/:path*, /post/:id(\\d+) */
  source: string
  has?: readonly RuleCondition[]
  missing?: readonly RuleCondition[]
}
/** export const redirects: Redirect[] in _routes.server.ts. */
export type Redirect = Rule & { destination: string } & ({ permanent: boolean } | { statusCode: 301 | 302 | 303 | 307 | 308 })
/** Local path, or an address in a fixed https origin, which answers through this server. */
export type Rewrite = Rule & { destination: string }
export type Rewrites =
  | readonly Rewrite[]
  | { beforeFiles?: readonly Rewrite[]; afterFiles?: readonly Rewrite[]; fallback?: readonly Rewrite[] }
export type HeaderRule = Rule & { headers: readonly { key: string; value: string }[] }
/** 308, which browsers and search engines remember. */
export function permanentRedirect(_path: string): never {
  throw Error('permanentRedirect() only works in .server files')
}
/** Headers of the request. Stored pages and cache() cannot read them, because their result is shared. */
export function headers(): Headers {
  throw Error('headers() only works in .server files')
}
/**
 * With cacheComponents, what comes after `await io()` runs on each request. Use it before a clock, a random number
 * or a database without promises. Inside cache(), in the browser and without cacheComponents it does nothing.
 */
export function io(): Promise<void> {
  return Object.assign(Promise.resolve(), { status: 'fulfilled', value: undefined })
}
/** The same as io(), but it needs a request, so it fails inside cache(). */
export async function connection(): Promise<void> {
  throw Error('connection() only works in .server files')
}
/**
 * With cacheComponents, what comes after `await navigation()` in a <Defer> is left out of <Link prefetch="full"> and arrives
 * after the click. The shared part of the page may still have it.
 */
export async function navigation(): Promise<void> {
  throw Error('navigation() only works in .server files')
}
/** @internal For the libraries that read the address by themselves. */
export function asksRequest(_name: string): void {}
/** Cookies of the request. Set them before the answer starts, in a handler, action or page. */
export function cookies(): ServerCookies {
  throw Error('cookies() only works in .server files')
}
export interface UserAgent {
  ua: string
  isBot: boolean
  browser: { name: string | undefined; version: string | undefined }
  /** type is undefined in computers. */
  device: {
    type: 'mobile' | 'tablet' | 'console' | 'smarttv' | 'wearable' | undefined
    vendor: string | undefined
    model: string | undefined
  }
  engine: { name: string | undefined; version: string | undefined }
  os: { name: string | undefined; version: string | undefined }
  cpu: { architecture: string | undefined }
}
/** What the User-Agent header says. The visitor can change it, so never use it for security. */
export function userAgent(_request?: Request | Headers): UserAgent {
  throw Error('userAgent() only works in .server files')
}
/** Local path, or an absolute URL whose origin is in redirectOrigins (_routes.server.ts). */
export function redirect<T extends string>(_path: Route<T>, _type?: RedirectType): never {
  throw Error('redirect() only works in .server files. In the browser, use navigate()')
}
/**
 * Component whose code the browser loads when it is first shown. Call it outside of components:
 * const Mapa = dynamic(() => import('./mapa.js'), { loading: () => <p>Carregando</p> })
 */
export function dynamic<P extends object>(
  _load: () => Promise<{ default: (props: P) => Child } | ((props: P) => Child)>,
  _options: {
    /** false draws the component only in the browser. The server sends loading. */
    ssr?: boolean
    /** Shown until the code arrives. error is set when it could not be loaded. */
    loading?: (state: { error?: unknown; retry: () => void }) => Child
  } = {},
): (props: P) => HTMLElement {
  throw Error('dynamic() needs the Tessurix build')
}
/** Where the results of cache(), fetch() and the stored pages are kept, in place of the memory or Redis. */
export interface CacheHandler {
  /** The last value of this key, or nothing. */
  get(key: string): Uint8Array | null | undefined | Promise<Uint8Array | null | undefined>
  /** ttl: seconds after which the value may be deleted. */
  set(key: string, value: Uint8Array, options: { ttl: number }): unknown
}
/** With i18n: language of the page, inside a component. It changes on each navigation. */
export function useLocale(): Readable<string> {
  throw Error('useLocale() needs the Tessurix build')
}
/** Path of the page, inside a component. It changes on each navigation. */
export function usePathname(): Readable<string> {
  throw Error('usePathname() needs the Tessurix build')
}
/** Query of the page, only for reading. Stored pages start without it. */
export function useSearchParams(): Readable<URLSearchParams> {
  throw Error('useSearchParams() needs the Tessurix build')
}
/** Dynamic segments of the page. */
export function useParams<T extends Record<string, string | string[] | undefined> = RouteParams>(): Readable<T> {
  throw Error('useParams() needs the Tessurix build')
}
/** In a component of a layout: the active parts of the address below it, with the groups. region: name of a _slot. */
export function useSelectedLayoutSegments(_region?: string): Readable<string[]> {
  throw Error('useSelectedLayoutSegments() needs the Tessurix build')
}
/** The first of those parts, or null. */
export function useSelectedLayoutSegment(_region?: string): Readable<string | null> {
  throw Error('useSelectedLayoutSegment() needs the Tessurix build')
}
/** Opens a page from browser code. Without a path, it loads the current page again. */
export function navigate<T extends string>(
  path?: Route<T>,
  options: {
    replace?: boolean
    scroll?: boolean
    /** With viewTransitions: names for the CSS, in :active-view-transition-type(name). */
    transitionTypes?: readonly string[]
    /** With i18n: another language, or false for the address as it is written. */
    locale?: string | false | undefined
    /** Changes only the address. The page is not asked again, and useSearchParams() and usePathname() follow it. */
    shallow?: boolean | undefined
  } = {},
): void {
  const url = new URL(path === undefined ? location.href : pageUrl(pagePath(path, options.locale)), location.href)
  const detail = { url, replace: options.replace || path === undefined, scroll: options.scroll !== false, types: options.transitionTypes, shallow: options.shallow, refresh: path === undefined }
  // Without the navigation script, the browser opens the address.
  if (!document.dispatchEvent(new CustomEvent('tessurix:navigate', { detail, cancelable: true }))) return
  if (detail.replace) location.replace(url)
  else location.assign(url)
}
export interface PrefetchOptions {
  /** Also with the data of the visitor. The same as kind: 'full'. */
  full?: boolean
  /** How much comes: 'shell', the part that is equal for everyone, 'full', or 'navigation', also with what waits for navigation(). */
  kind?: 'auto' | 'shell' | 'full' | 'prefetch' | 'navigation'
  /** With i18n: another language, or false for the address as it is written. */
  locale?: string | false | undefined
  /** Runs once, when what came gets old and the page can be prepared again. Needs cacheComponents. */
  onInvalidate?: () => void
}
/** Prepares a page before the visitor asks for it, such as the next step of a form. */
export function prefetch<T extends string>(path: Route<T>, { full = false, kind = full ? 'full' : 'auto', onInvalidate, locale }: PrefetchOptions = {}): void {
  document.dispatchEvent(new CustomEvent('tessurix:prefetch', { detail: { url: new URL(pageUrl(pagePath(path, locale)), location.href), kind, ended: onInvalidate } }))
}
/** True while the server cannot be reached. Pages asked meanwhile, and forms, wait for the connection. */
export function useOffline(): Readable<boolean> {
  throw Error('useOffline() needs the Tessurix build')
}
/** Inside a catch: lets redirect(), notFound(), forbidden() and unauthorized() continue. */
export function unstable_rethrow(_error: unknown): void {
  throw Error('unstable_rethrow() only works in .server files')
}
/**
 * Refuses this object as a prop of a client component, with this message. A copy of it is another object.
 * The best protection is still to load only the fields that the page shows.
 */
export function taintObjectReference(_message: string | undefined, _object: object): void {
  throw Error('taintObjectReference() only works in .server files')
}
/** Refuses this text or number, such as a token, as a prop of a client component, while lifetime is in memory. */
export function taintUniqueValue(_message: string | undefined, _lifetime: object, _value: string | bigint | ArrayBufferView): void {
  throw Error('taintUniqueValue() only works in .server files')
}
/** Tessurix elements inside a region drawn by another library. */
export interface Embedded {
  readonly node: unknown
  /** With another key, the children are drawn again. */
  html(key?: object): string
  adopt(el: HTMLElement): void
  attach(el: HTMLElement): () => void
  dispose(): void
}
export interface ForeignView {
  /** Without attributes, the region is static and never runs in the browser. */
  html(attrs?: Record<string, string>): string
  attach(el: HTMLElement, first: boolean): () => void
  inner?: Embedded[]
  /** Lets components of the same library share one tree. */
  element?: unknown
}
/** Base of the integrations with other libraries, such as @tessurix/react. */
export function foreign(_view: ForeignView): HTMLElement {
  throw Error('foreign() needs the Tessurix build')
}
export function embed(_value: unknown): Embedded {
  throw Error('embed() needs the Tessurix build')
}
export const Form = /* @__PURE__ */ makeForm(h)
export const GoogleMapsEmbed = /* @__PURE__ */ makeGoogleMaps(h)
export const YouTubeEmbed = /* @__PURE__ */ makeYouTube(h)
export const Image = /* @__PURE__ */ makeImage(h)
export const Link = /* @__PURE__ */ makeLink(h)
interface FontOptions {
  family: string
  display?: 'auto' | 'block' | 'swap' | 'fallback' | 'optional'
  /** Loads the file together with the page. Default: true. */
  preload?: boolean
  /** Name of a CSS variable with this font and its fallback, such as --font-text. */
  variable?: `--${string}`
  /** System font that takes the measures of this one while it loads. Default: chosen from the file. A list also goes at the end of the variable. */
  fallback?: 'Arial' | 'Times New Roman' | boolean | readonly string[]
}
interface FontFace {
  /** In a variable font, a range such as '100 900'. Default: 400. */
  weight?: number | string
  style?: 'normal' | 'italic'
}
/** One or more files of public/. */
export function localFont(
  options: FontOptions &
    FontFace & {
      src: string | readonly (FontFace & { path: string })[]
      /** Other descriptors of @font-face, such as { 'ascent-override': '90%' }. */
      declarations?: Readonly<Record<string, string>>
    },
) {
  return { ...options, preload: options.preload ?? true }
}
/** A family of Google Fonts, downloaded by the build and served by the site. */
export function googleFont(
  options: FontOptions & {
    /** 400, [400, 700] or, in a variable font, a range such as '100..900'. Default: 400. */
    weight?: number | string | (number | string)[]
    style?: 'normal' | 'italic' | ('normal' | 'italic')[]
    /** Parts loaded together with the page. The others load when a text needs them. Default: latin. */
    subsets?: string[]
    /** Other axes of a variable font, such as { opsz: '14..32' }. */
    axes?: Record<string, number | string>
  },
) {
  return { ...options, google: true as const }
}
// Values that go between the server and the browser, with the ones that JSON loses, such as dates. For the other packages of Tessurix.
type Tag = { $: string; v?: unknown }
// biome-ignore lint/suspicious/noExplicitAny: accepts any function of the server
export type AnyAction = (...args: any[]) => unknown
const bytes = /^(Uint8|Uint8Clamped|Int8|Uint16|Int16|Uint32|Int32|Float32|Float64|BigUint64|BigInt64)Array$/
const actionMark = Symbol.for('tessurix.action')
const mark = Symbol.for('tessurix.element')
const kindOf = (value: object) => Object.prototype.toString.call(value).slice(8, -1)

/** Whether pack() is needed: JSON would lose this value. */
export const special = (value: unknown): boolean => {
  if (typeof value === 'bigint') return true
  if (typeof value === 'function') return actionMark in value
  if (!value || typeof value !== 'object') return false
  return typeof (value as { then?: unknown }).then === 'function' || value instanceof Date || value instanceof Map || value instanceof Set || value instanceof ArrayBuffer || ArrayBuffer.isView(value) || Object.hasOwn(value, '$')
}
/** The value as JSON. Files go to body, which only exists from the browser to the server. own: what this place knows how to send, such as promises. */
export function pack(value: unknown, body?: FormData, own?: (value: object) => Tag | undefined): unknown {
  let count = 0
  const tag = (name: string, v?: unknown): Tag => ({ $: name, v })
  const part = (kind: string) => {
    if (!body) throw Error(kind + ' só pode ir do navegador para o servidor')
    return String(count++)
  }
  const walk = (value: unknown): unknown => {
    if (value === undefined) return tag('undefined')
    if (typeof value === 'bigint') return tag('BigInt', String(value))
    if (typeof value === 'number') return Number.isFinite(value) && !Object.is(value, -0) ? value : tag('Number', Object.is(value, -0) ? '-0' : String(value))
    if (typeof value === 'function' && actionMark in value) return tag('Action', String(value).replace('?_action=', ''))
    if (typeof value === 'function' || typeof value === 'symbol') throw Error('Funções e símbolos não passam entre o servidor e o navegador')
    if (value === null || typeof value !== 'object') return value
    const known = own?.(value)
    if (known) return known
    if (Array.isArray(value)) return Array.from(value, walk)
    if ('then' in value && typeof value.then === 'function') throw Error('Uma promessa só pode ir em uma propriedade de um componente do cliente. Aqui, use await')
    if (mark in value) throw Error('Um elemento só pode ir na resposta de uma ação')
    if (value instanceof Date) return tag('Date', value.getTime())
    if (value instanceof Map) return tag('Map', Array.from(value, ([key, item]) => [walk(key), walk(item)]))
    if (value instanceof Set) return tag('Set', Array.from(value, walk))
    if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
      const view = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
      let text = ''
      for (let i = 0; i < view.length; i += 8192) text += String.fromCharCode(...view.subarray(i, i + 8192))
      return tag(kindOf(value), btoa(text))
    }
    if (value instanceof FormData) {
      const id = part('FormData')
      for (const [key, item] of value) body!.append(id + '.' + key, item)
      return tag('FormData', id)
    }
    if (value instanceof Blob) {
      const id = part('Um arquivo')
      body!.append(id + '.', value)
      return tag('File', id)
    }
    if ('toJSON' in value && typeof value.toJSON === 'function') return walk(value.toJSON())
    const entries = Object.entries(value).map(([key, item]) => [key, walk(item)] as const)
    return Object.hasOwn(value, '$') ? tag('Object', entries) : Object.fromEntries(entries)
  }
  return walk(value)
}
/** What pack() received. Anything else is an error, because the text may come from a visitor. readers: for what pack() sent with own. */
export function unpack(value: unknown, body?: FormData, readers: Record<string, (v: never) => unknown> = {}): unknown {
  let parts: Map<string, [string, FormDataEntryValue][]> | undefined
  // Each part is used once, so a short text cannot ask for many copies.
  const take = (id: unknown) => {
    if (!parts) {
      parts = new Map()
      for (const [name, item] of body ?? []) {
        const [, id, key] = /^(\d+)\.(.*)$/s.exec(name) ?? []
        if (id === undefined) continue
        if (!parts.has(id)) parts.set(id, [])
        parts.get(id)!.push([key!, item])
      }
    }
    const found = parts.get(String(id)) ?? []
    parts.delete(String(id))
    return found
  }
  const walk = (value: unknown): unknown => {
    if (!value || typeof value !== 'object') return value
    if (Array.isArray(value)) return value.map(walk)
    if (!Object.hasOwn(value, '$')) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item)]))
    const { $: name, v } = value as Tag
    const list = () => {
      if (!Array.isArray(v)) throw Error('Invalid value')
      return v as unknown[]
    }
    const pairs = () => (list() as [unknown, unknown][]).map(([key, item]) => [walk(key), walk(item)] as [string, unknown])
    if (name === 'undefined') return undefined
    if (name === 'Number') return Number(v)
    if (name === 'Date') return new Date(typeof v === 'number' ? v : NaN)
    // Reading a very long number takes a long time.
    if (name === 'BigInt' && typeof v === 'string' && v.length <= 1000) return BigInt(v)
    if (name === 'Map') return new Map(pairs())
    if (name === 'Set') return new Set(list().map(walk))
    if (name === 'Object') return Object.fromEntries(pairs())
    if (Object.hasOwn(readers, name) && (typeof v === 'string' || typeof v === 'number')) return readers[name]!(v as never)
    if (name === 'File' && body) {
      const [file] = take(v)
      if (file && typeof file[1] !== 'string') return file[1]
    }
    if (name === 'FormData' && body) {
      const form = new FormData()
      for (const [key, item] of take(v)) form.append(key, item)
      return form
    }
    if ((name === 'ArrayBuffer' || bytes.test(name)) && typeof v === 'string') {
      const { buffer } = Uint8Array.from(atob(v), (letter) => letter.charCodeAt(0))
      return name === 'ArrayBuffer' ? buffer : new (Reflect.get(globalThis, name) as Uint8ArrayConstructor)(buffer)
    }
    throw Error('Invalid value')
  }
  return walk(value)
}
const drawnMark = Symbol.for('tessurix.drawn')
let drawings = 0
/** Elements that an action returned, as an element of React and of Tessurix. The islands in them start when they enter the page. */
function drawing(html: string): object {
  const ready = new WeakSet<Element>()
  const attach = (el: HTMLElement | null) => {
    if (!el) return
    queueMicrotask(() => {
      if (ready.has(el) || !el.isConnected) return
      ready.add(el)
      document.dispatchEvent(new CustomEvent('tessurix:slot', { detail: [...el.childNodes] }))
    })
    return () =>
      queueMicrotask(() => {
        if (!el.isConnected) document.dispatchEvent(new CustomEvent('tessurix:gone', { detail: el }))
      })
  }
  const create = Reflect.get(globalThis, Symbol.for('tessurix.react')) as ((tag: string, props: object) => object) | undefined
  const view = create?.('span', { key: 'tx-' + drawings++, className: 'contents', ref: attach, dangerouslySetInnerHTML: { __html: html } })
  // The element of React is frozen in development.
  return Object.defineProperties({} as object, {
    ...(view && Object.getOwnPropertyDescriptors(view)),
    ...Object.getOwnPropertyDescriptors({
      [mark]: true,
      [drawnMark]: true,
      tag: 'span',
      attrs: { class: 'contents' },
      items: [],
      dynamic(el: HTMLElement) {
        el.innerHTML = html
        return attach(el)
      },
    }),
  })
}
/** Sends the arguments to a function of the server, and does what its answer asks. */
export async function callServer(address: () => string, name: string, args: unknown[]): Promise<unknown> {
  const body = new FormData()
  // What an action drew before may come back in its answer, such as the previous state of useActionState.
  const drawn: object[] = []
  const keep = (value: object) => (drawnMark in value ? { $: 'Kept', v: drawn.push(value) - 1 } : undefined)
  body.append('call', JSON.stringify({ name, args: pack(args, body, keep), place: here() }))
  const connection = Reflect.get(globalThis, Symbol.for('tessurix.connection')) as { offline: boolean; online(): Promise<void> } | undefined
  // It waits before sending. After that nobody knows if the server received it, so it is not repeated.
  if (connection && (connection.offline || navigator.onLine === false)) await connection.online()
  const response = await fetch(address(), { method: 'POST', body, headers: { 'X-Tessurix-Action': '1', 'X-Tessurix-Call': '1' }, redirect: 'error' })
  if (!response.ok) throw Error('A ação ' + name + ' falhou: ' + response.status)
  // The pages that were already open may have changed.
  document.dispatchEvent(new Event('tessurix:changed'))
  const result = (await response.json()) as { redirect?: string; replace?: boolean; refresh?: boolean; value?: unknown }
  const value = unpack(result.value, undefined, { Html: drawing, Kept: (i: number) => drawn[i] })
  if (result.redirect !== undefined || result.refresh) {
    const arrived = new Promise((done) => document.addEventListener('tessurix:navigated', done, { once: true }))
    navigate(result.redirect as never, { replace: result.replace === true })
    await arrived
    // useActionState passes the previous state before the form. Without an answer, the state stays.
    if (value === undefined && args.length > 1) return args.at(-2)
  }
  return value
}
/** The value that an action returned, ready to send. The server version also draws the elements in it, for the page at place. */
export async function answered(value: unknown, _place?: unknown): Promise<unknown> {
  return value === undefined ? undefined : pack(value)
}
/** The arguments of an action, as the browser sent them. */
export const received = (args: unknown, body: FormData): unknown => unpack(args, body, { Kept: (kept: number) => ({ [mark]: true, kept, items: [] }) })
