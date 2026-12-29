// A window over the page: the component of the react-modal package.
import { type ComponentPropsWithRef, Component, createElement, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode, type ReactPortal } from 'react'
import { createPortal } from 'react-dom'

export interface Styles {
  content?: CSSProperties | undefined
  overlay?: CSSProperties | undefined
}
export interface Classes {
  base: string
  afterOpen: string
  beforeClose: string
}
export interface Aria {
  labelledby?: string | undefined
  describedby?: string | undefined
  modal?: boolean | 'false' | 'true' | undefined
}
type Elements = HTMLElement | HTMLElement[] | HTMLCollection | NodeList
type Close = (event: MouseEvent | KeyboardEvent) => void
export interface OnAfterOpenCallbackOptions {
  overlayEl: Element
  contentEl: HTMLDivElement
}
export type OnAfterOpenCallback = (elements?: OnAfterOpenCallbackOptions) => void
export interface Props {
  children?: ReactNode
  isOpen: boolean
  style?: Styles | undefined
  portalClassName?: string | undefined
  bodyOpenClassName?: string | null | undefined
  htmlOpenClassName?: string | null | undefined
  className?: string | Classes | undefined
  overlayClassName?: string | Classes | undefined
  /** What is hidden from the screen reader while it is open. */
  appElement?: Elements | undefined
  onAfterOpen?: OnAfterOpenCallback | undefined
  onAfterClose?: (() => void) | undefined
  onRequestClose?: Close | undefined
  /** How long it stays on the page after it closes, for an animation. */
  closeTimeoutMS?: number | undefined
  ariaHideApp?: boolean | undefined
  shouldFocusAfterRender?: boolean | undefined
  shouldCloseOnOverlayClick?: boolean | undefined
  shouldCloseOnEsc?: boolean | undefined
  shouldReturnFocusAfterClose?: boolean | undefined
  preventScroll?: boolean | undefined
  parentSelector?: (() => HTMLElement) | undefined
  aria?: Aria | undefined
  // biome-ignore lint/suspicious/noExplicitAny: each one becomes a data- attribute.
  data?: any
  role?: string | null | undefined
  contentLabel?: string | undefined
  contentRef?: ((node: HTMLDivElement) => void) | undefined
  overlayRef?: ((node: HTMLDivElement) => void) | undefined
  overlayElement?: ((props: ComponentPropsWithRef<'div'>, content: ReactElement) => ReactElement) | undefined
  contentElement?: ((props: ComponentPropsWithRef<'div'>, children: ReactNode) => ReactElement) | undefined
  testId?: string | undefined
  id?: string | undefined
}

// ---------- What all of them share ----------
let app: Element[] = []
/** setAppElement('#__next'), the box of Next.js: here it is the whole page, without these. */
let everything = false
const portals = /* @__PURE__ */ new Set<Element>()
const covered = /* @__PURE__ */ new Map<Element, number>()
const classes = /* @__PURE__ */ new Map<string, number>()
const open: Body[] = []
const listOf = (value: Elements): HTMLElement[] => ('tagName' in value ? [value as HTMLElement] : ([...value] as HTMLElement[]))
function hide(nodes: Element[]): () => void {
  for (const node of nodes) {
    covered.set(node, (covered.get(node) ?? 0) + 1)
    node.setAttribute('aria-hidden', 'true')
  }
  return () => {
    for (const node of nodes) {
      const left = (covered.get(node) ?? 1) - 1
      covered.set(node, left)
      if (left) continue
      covered.delete(node)
      node.removeAttribute('aria-hidden')
    }
  }
}
/** A class stays until the last one that asked for it closes. */
function mark(node: Element, names: string | null | undefined): () => void {
  const all = names?.split(/\s+/).filter(Boolean) ?? []
  const key = (name: string) => node.localName + ' ' + name
  for (const name of all) {
    classes.set(key(name), (classes.get(key(name)) ?? 0) + 1)
    node.classList.add(name)
  }
  return () => {
    for (const name of all) {
      const left = (classes.get(key(name)) ?? 1) - 1
      classes.set(key(name), left)
      if (!left) node.classList.remove(name)
    }
  }
}
/** One stop at each end of the page: the focus that goes out of it comes back. */
let ends: HTMLElement[] | undefined
function guard() {
  if (!open.length) {
    for (const end of ends ?? []) end.remove()
    return
  }
  ends ??= [0, 1].map(() => {
    const end = document.createElement('div')
    end.setAttribute('data-react-modal-body-trap', '')
    Object.assign(end.style, { position: 'absolute', opacity: '0' })
    end.tabIndex = 0
    end.addEventListener('focus', () => open[open.length - 1]?.focus())
    return end
  })
  const [first, last] = ends as [HTMLElement, HTMLElement]
  if (document.body.firstChild !== first) document.body.prepend(first)
  if (document.body.lastChild !== last) document.body.append(last)
}
const focused = (root: DocumentOrShadowRoot = document): Element | null => (root.activeElement?.shadowRoot ? focused(root.activeElement.shadowRoot) : root.activeElement)
const stops = (box: ParentNode): HTMLElement[] =>
  [...box.querySelectorAll<HTMLElement>('*')].flatMap((node) => [
    ...((/^(input|select|textarea|button|object|iframe)$/.test(node.localName) ? !(node as HTMLInputElement).disabled : (node as HTMLAnchorElement).href || node.hasAttribute('tabindex')) && !(Number(node.getAttribute('tabindex')) < 0) && node.checkVisibility() ? [node] : []),
    ...(node.shadowRoot ? stops(node.shadowRoot) : []),
  ])

// ---------- The window ----------
interface State {
  isOpen: boolean
  afterOpen: boolean
  beforeClose: boolean
}
const closed: State = { isOpen: false, afterOpen: false, beforeClose: false }
class Body extends Component<Props & { defaultStyles: Styles }, State> {
  override state = closed
  overlay: HTMLDivElement | null = null
  content: HTMLDivElement | null = null
  private undo: (() => void)[] = []
  private before: HTMLElement | null = null
  private frame = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  /** False when the click began or ended inside. */
  private outside = true

  override componentDidMount(): void {
    if (this.props.isOpen) this.open()
  }
  override componentDidUpdate(prev: Props, was: State): void {
    const { isOpen, shouldFocusAfterRender = true } = this.props
    if (isOpen && !prev.isOpen) this.open()
    else if (!isOpen && prev.isOpen) this.close()
    if (shouldFocusAfterRender && this.state.isOpen && !was.isOpen) this.focus()
  }
  override componentWillUnmount(): void {
    if (this.state.isOpen || this.undo.length) this.after()
    clearTimeout(this.timer)
    cancelAnimationFrame(this.frame)
  }
  focus() {
    if (!this.content?.contains(document.activeElement)) this.content?.focus({ preventScroll: true })
  }
  private open() {
    if (this.state.isOpen) {
      // It was closing.
      clearTimeout(this.timer)
      return this.setState({ beforeClose: false })
    }
    const { ariaHideApp = true, appElement, parentSelector, bodyOpenClassName = 'ReactModal__Body--open', htmlOpenClassName } = this.props
    const page = parentSelector?.()?.ownerDocument ?? document
    this.undo = [mark(page.body, bodyOpenClassName), mark(page.documentElement, htmlOpenClassName)]
    if (ariaHideApp) {
      const nodes = appElement ? listOf(appElement) : everything ? [...page.body.children].filter((el) => !portals.has(el) && !/^(SCRIPT|STYLE|TEMPLATE|LINK)$/.test(el.tagName)) : app
      if (!nodes.length) console.error("Warning: react-modal: App element is not defined. Please use `Modal.setAppElement(el)` or set `appElement={el}`. This is needed so screen readers don't see main content when modal is opened. It is not recommended, but you can opt-out by setting `ariaHideApp={false}`.")
      this.undo.push(hide(nodes))
    }
    open.push(this)
    guard()
    this.before = document.activeElement as HTMLElement | null
    this.setState({ isOpen: true }, () => {
      this.frame = requestAnimationFrame(() => {
        this.setState({ afterOpen: true })
        if (this.props.isOpen) this.props.onAfterOpen?.({ overlayEl: this.overlay as Element, contentEl: this.content as HTMLDivElement })
      })
    })
  }
  close() {
    const { closeTimeoutMS: wait = 0 } = this.props
    const end = () => this.setState(closed, this.after)
    if (wait > 0) this.setState({ beforeClose: true }, () => (this.timer = setTimeout(end, wait)))
    else end()
  }
  private after = () => {
    const { shouldFocusAfterRender = true, shouldReturnFocusAfterClose = true, preventScroll = false, onAfterClose } = this.props
    for (const undo of this.undo) undo()
    this.undo = []
    if (shouldFocusAfterRender && shouldReturnFocusAfterClose) this.before?.focus?.({ preventScroll })
    onAfterClose?.()
    if (open.includes(this)) open.splice(open.indexOf(this), 1)
    guard()
  }
  private key = (event: KeyboardEvent) => {
    const { shouldCloseOnEsc = true, onRequestClose } = this.props
    if ((event.code === 'Tab' || event.keyCode === 9) && this.content) {
      const all = stops(this.content)
      const now = focused()
      const back = event.shiftKey
      const edge = back ? all[0] : all[all.length - 1]
      if (!edge) event.preventDefault()
      else if (now === edge || (now === this.content && back)) {
        event.preventDefault()
        ;(back ? all[all.length - 1] : all[0])?.focus()
      }
    }
    if (shouldCloseOnEsc && (event.code === 'Escape' || event.keyCode === 27)) {
      event.stopPropagation()
      onRequestClose?.(event)
    }
  }
  private click = (event: MouseEvent) => {
    const { shouldCloseOnOverlayClick = true, onRequestClose } = this.props
    if (this.outside && shouldCloseOnOverlayClick) {
      if (onRequestClose) onRequestClose(event)
      else this.focus()
    }
    this.outside = true
  }
  private inside = () => {
    this.outside = false
  }
  private name(which: 'overlay' | 'content', own: string | Classes | undefined) {
    const base = 'ReactModal__' + (which === 'overlay' ? 'Overlay' : 'Content')
    const names = typeof own === 'object' ? own : { base, afterOpen: base + '--after-open', beforeClose: base + '--before-close' }
    return [names.base, this.state.afterOpen && names.afterOpen, this.state.beforeClose && names.beforeClose, typeof own === 'string' && own].filter(Boolean).join(' ')
  }
  override render(): ReactNode {
    const { id, className, overlayClassName, defaultStyles, style, children, role = 'dialog', contentLabel, aria, data, testId, overlayElement, contentElement } = this.props
    if (!this.state.isOpen) return null
    const attributes = (prefix: string, values: object) => Object.fromEntries(Object.entries(values).map(([name, value]) => [prefix + name, value]))
    const content: ComponentPropsWithRef<'div'> = {
      id,
      ref: (node) => {
        this.content = node
        this.props.contentRef?.(node as HTMLDivElement)
      },
      style: { ...(!className && defaultStyles.content), ...style?.content },
      className: this.name('content', className),
      tabIndex: -1,
      onKeyDown: this.key,
      onMouseDown: this.inside,
      onMouseUp: this.inside,
      onClick: this.inside,
      role: role ?? undefined,
      'aria-label': contentLabel,
      ...attributes('aria-', { modal: true, ...aria }),
      ...attributes('data-', data ?? {}),
      ...({ 'data-testid': testId } as object),
    }
    const overlay: ComponentPropsWithRef<'div'> = {
      ref: (node) => {
        this.overlay = node
        this.props.overlayRef?.(node as HTMLDivElement)
      },
      className: this.name('overlay', overlayClassName),
      style: { ...(!overlayClassName && defaultStyles.overlay), ...style?.overlay },
      onClick: this.click,
      onMouseDown: (event) => {
        if (this.props.shouldCloseOnOverlayClick === false && event.target === this.overlay) event.preventDefault()
      },
    }
    const inner = contentElement ? contentElement(content, children) : createElement('div', content, children)
    return overlayElement ? overlayElement(overlay, inner) : createElement('div', overlay, inner)
  }
}
const parentOf = ({ parentSelector }: Props) => parentSelector?.() ?? document.body

export class ReactModal extends Component<Props> {
  /** Change them for all the windows. */
  static defaultStyles: Styles = {
    overlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255, 255, 255, 0.75)' },
    content: { position: 'absolute', top: '40px', left: '40px', right: '40px', bottom: '40px', border: '1px solid #ccc', background: '#fff', overflow: 'auto', WebkitOverflowScrolling: 'touch', borderRadius: '4px', outline: 'none', padding: '20px' },
  }
  static setAppElement(element: string | Elements): void {
    if (typeof element === 'string' && typeof document === 'undefined') return
    const nodes = listOf(typeof element === 'string' ? document.querySelectorAll(element) : element)
    everything = !nodes.length && element === '#__next'
    if (!nodes.length && !everything) throw new Error(`react-modal: No elements were found for selector ${element}.`)
    app = nodes
  }
  portal: Body | null = null
  private node: HTMLElement | undefined
  override componentDidMount(): void {
    if (!this.node) return
    portals.add(this.node)
    parentOf(this.props).append(this.node)
  }
  override componentDidUpdate(): void {
    const parent = parentOf(this.props)
    if (!this.node) return
    this.node.className = this.props.portalClassName ?? 'ReactModalPortal'
    if (this.node.parentNode !== parent) parent.append(this.node)
  }
  override componentWillUnmount(): void {
    if (!this.node) return
    this.node.remove()
    portals.delete(this.node)
  }
  override render(): ReactPortal | null {
    if (typeof document === 'undefined') return null
    if (!this.node) {
      this.node = document.createElement('div')
      portals.add(this.node)
      this.node.className = this.props.portalClassName ?? 'ReactModalPortal'
    }
    return createPortal(
      createElement(Body, {
        ...this.props,
        defaultStyles: ReactModal.defaultStyles,
        ref: (body: Body | null) => {
          this.portal = body
        },
      }),
      this.node,
    )
  }
}
type Looks = Styles
type Names = Classes
type Labels = Aria
type All = Props
/** The types with the names of the package: ReactModal.Styles. */
export declare namespace ReactModal {
  export type Styles = Looks
  export type Classes = Names
  export type Aria = Labels
  export type Props = All
}
export { ReactModal as default, ReactModal as Modal }
