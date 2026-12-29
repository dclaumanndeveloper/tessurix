// Tab stays inside of the child: the component of the focus-trap-react package.
import { Children, Component, cloneElement, Fragment, type ReactElement, type ReactNode, type Ref } from 'react'
import { createFocusTrap, type FocusTrapOptions, isFocusable, type FocusTrap as Trap } from '../../small/focus-trap.js'

export interface FocusTrapProps {
  children?: ReactNode
  active?: boolean | undefined
  paused?: boolean | undefined
  focusTrapOptions?: FocusTrapOptions | undefined
  /** Other elements, in the place of the child. */
  containerElements?: (HTMLElement | null)[] | undefined
}
export class FocusTrap extends Component<FocusTrapProps> {
  private options: FocusTrapOptions
  private trap: Trap | undefined
  private boxes: (Element | null)[]
  /** What had the focus before the child came to the page. */
  private before: HTMLElement | null = null
  private clicked: Element | null = null
  constructor(props: FocusTrapProps) {
    super(props)
    // The ones of the first render, always.
    this.options = props.focusTrapOptions ?? {}
    this.boxes = props.containerElements ?? []
    this.remember()
  }
  private remember() {
    const page = this.options.document ?? (typeof document === 'undefined' ? undefined : document)
    this.before = (page?.activeElement as HTMLElement | null) ?? null
  }
  private back(): HTMLElement | false | null {
    const { setReturnFocus: own, document: page = document } = this.options
    const value = typeof own === 'function' ? own(this.before as HTMLElement) : own
    if (value === false) return false
    const node = typeof value === 'string' ? page.querySelector<HTMLElement>(value) : value
    if (typeof value === 'string' && !node) throw new Error('`setReturnFocus` as selector refers to no known node')
    return (node as HTMLElement | undefined) || this.before
  }
  private closed = () => {
    const { returnFocusOnDeactivate = true, checkCanReturnFocus: wait, onPostDeactivate, preventScroll = false, tabbableOptions } = this.options
    const done = () => {
      // Who clicked in another field stays there.
      const node = this.clicked && isFocusable(this.clicked, tabbableOptions) ? null : this.back()
      if (returnFocusOnDeactivate && node) node.focus?.({ preventScroll })
      ;(onPostDeactivate as (() => void) | undefined)?.()
      this.clicked = null
    }
    const node = this.back()
    if (wait) wait(node as HTMLElement).then(done, done)
    else done()
  }
  private close() {
    if (this.trap?.active) this.trap.deactivate({ returnFocus: false })
  }
  private open() {
    if (!this.trap && this.boxes.some(Boolean)) {
      const { clickOutsideDeactivates: outside = false, onDeactivate } = this.options
      this.trap = createFocusTrap(this.boxes as HTMLElement[], {
        ...this.options,
        returnFocusOnDeactivate: false,
        checkCanReturnFocus: null,
        onDeactivate: () => (onDeactivate as (() => void) | undefined)?.(),
        onPostDeactivate: this.closed,
        clickOutsideDeactivates: (event) => {
          const yes = typeof outside === 'function' ? outside(event) : outside
          if (yes) this.clicked = event.target as Element
          return yes
        },
      })
    }
    if (!this.trap || this.trap.active) return
    this.trap.activate()
    if (this.props.paused) this.trap.pause()
  }
  override componentDidMount(): void {
    if (this.props.active ?? true) this.open()
  }
  override componentDidUpdate(prev: FocusTrapProps): void {
    const { active = true, paused = false, containerElements } = this.props
    if (prev.containerElements !== containerElements && containerElements) {
      this.boxes = containerElements
      this.trap?.updateContainerElements(containerElements)
    }
    if (active && (!this.trap || prev.active === false)) {
      this.remember()
      this.open()
    }
    if (!active && (prev.active ?? true)) this.close()
    else if (paused !== (prev.paused ?? false)) this.trap?.[paused ? 'pause' : 'unpause']()
  }
  override componentWillUnmount(): void {
    this.close()
  }
  private place = (node: Element | null) => {
    if (this.child) {
      const { ref } = this.child.props
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    }
    if (!this.props.containerElements) this.boxes = [node]
  }
  private child: ReactElement<{ ref?: Ref<Element> }> | undefined
  override render(): ReactNode {
    const { children } = this.props
    if (!children) return null
    this.child = Children.only(children) as ReactElement<{ ref?: Ref<Element> }>
    if (this.child.type === Fragment) throw new Error('A focus-trap cannot use a Fragment as its child container. Try replacing it with a <div> element.')
    return cloneElement(this.child, { ref: this.place })
  }
}
export { FocusTrap as default }
