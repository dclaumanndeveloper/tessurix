// Enter and exit of what comes to the page: the react-transition-group package.
import { Children, Component, cloneElement, type ComponentType, type Context, createContext, createElement, type ElementType, Fragment, isValidElement, type ReactElement, type ReactNode, type Ref, type RefObject } from 'react'

export type TransitionStatus = 'entering' | 'entered' | 'exiting' | 'exited' | 'unmounted'
export const UNMOUNTED = 'unmounted'
export const EXITED = 'exited'
export const ENTERING = 'entering'
export const ENTERED = 'entered'
export const EXITING = 'exiting'
/** Set `disabled` in the tests, and nothing waits. */
export const config: { disabled: boolean } = { disabled: false }

// biome-ignore lint/suspicious/noExplicitAny: the page has its own signature, with or without nodeRef.
type Any = any
type Hook = (...args: Any[]) => void
interface Around {
  isMounting: boolean
}
const Group: Context<Around | null> = /* @__PURE__ */ createContext<Around | null>(null)

export interface TransitionActions {
  appear?: boolean | undefined
  enter?: boolean | undefined
  exit?: boolean | undefined
}
export type TransitionTimeout = number | { appear?: number | undefined; enter?: number | undefined; exit?: number | undefined }
export type TransitionChildren = ReactNode | ((status: TransitionStatus, childProps?: Record<string, unknown>) => ReactNode)
export interface TransitionProps extends TransitionActions {
  in?: boolean | undefined
  mountOnEnter?: boolean | undefined
  unmountOnExit?: boolean | undefined
  timeout?: TransitionTimeout | null | undefined
  addEndListener?: Hook | undefined
  onEnter?: Hook | undefined
  onEntering?: Hook | undefined
  onEntered?: Hook | undefined
  onExit?: Hook | undefined
  onExiting?: Hook | undefined
  onExited?: Hook | undefined
  nodeRef?: RefObject<Any> | undefined
  children?: TransitionChildren
  [prop: string]: unknown
}
type Step = 'appear' | 'enter' | 'exit'

export class Transition extends Component<TransitionProps, { status: TransitionStatus }> {
  static override contextType = Group
  declare context: Around | null
  static UNMOUNTED = 0
  static EXITED = 1
  static ENTERING = 2
  static ENTERED = 3
  static EXITING = 4
  private first: 'entering' | null = null
  private stop: (() => void) | undefined
  /** Without nodeRef, React gives the element of the child. */
  private own: { current: HTMLElement | null } = { current: null }
  private childRef: Ref<HTMLElement> | undefined
  constructor(props: TransitionProps, context?: Around | null) {
    super(props)
    const { in: shown = false, appear = false, enter = true, unmountOnExit, mountOnEnter } = props
    // What comes later to a group enters, and does not appear.
    const moves = context && !context.isMounting ? enter : appear
    if (shown && moves) this.first = ENTERING
    this.state = { status: shown ? (moves ? EXITED : ENTERED) : unmountOnExit || mountOnEnter ? UNMOUNTED : EXITED }
  }
  static getDerivedStateFromProps(props: TransitionProps, { status }: { status: TransitionStatus }): { status: TransitionStatus } | null {
    return props.in && status === UNMOUNTED ? { status: EXITED } : null
  }
  override componentDidMount(): void {
    this.go(true, this.first)
  }
  override componentDidUpdate(before: TransitionProps): void {
    let next: 'entering' | 'exiting' | null = null
    if (before !== this.props) {
      const inside = this.state.status === ENTERING || this.state.status === ENTERED
      if (this.props.in && !inside) next = ENTERING
      if (!this.props.in && inside) next = EXITING
    }
    this.go(false, next)
  }
  override componentWillUnmount(): void {
    this.cancel()
  }
  private get node(): HTMLElement | null {
    return (this.props.nodeRef ?? this.own).current
  }
  private cancel() {
    this.stop?.()
    this.stop = undefined
  }
  /** Runs only if nothing else began before it. */
  private last(run: () => void): () => void {
    let active = true
    this.stop = () => {
      active = false
    }
    return () => {
      if (!active) return
      active = false
      this.stop = undefined
      run()
    }
  }
  private set(status: TransitionStatus, then: () => void) {
    this.setState({ status }, this.last(then))
  }
  private go(mounting: boolean, next: 'entering' | 'exiting' | null) {
    const { unmountOnExit, mountOnEnter, enter = true, exit = true, timeout, nodeRef } = this.props
    if (!next) {
      if (unmountOnExit && this.state.status === EXITED) this.setState({ status: UNMOUNTED })
      return
    }
    this.cancel()
    const { onEnter, onExit } = this.props
    const node = nodeRef ? [] : [this.node]
    const time = (step: Step) => (timeout == null || typeof timeout === 'number' ? timeout : step === 'appear' ? (timeout.appear ?? timeout.enter) : timeout[step])
    if (next === ENTERING) {
      // Its first state has to be in the page before it changes.
      if (unmountOnExit || mountOnEnter) void this.node?.scrollTop
      const appearing = this.context ? this.context.isMounting : mounting
      if ((!mounting && !enter) || config.disabled) {
        this.set(ENTERED, () => this.props.onEntered?.(...node))
        return
      }
      onEnter?.(...node, appearing)
      this.set(ENTERING, () => {
        this.props.onEntering?.(...node, appearing)
        this.wait(time(appearing ? 'appear' : 'enter'), () => this.set(ENTERED, () => this.props.onEntered?.(...node, appearing)))
      })
      return
    }
    if (!exit || config.disabled) {
      this.set(EXITED, () => this.props.onExited?.(...node))
      return
    }
    onExit?.(...node)
    this.set(EXITING, () => {
      this.props.onExiting?.(...node)
      this.wait(time('exit'), () => this.set(EXITED, () => this.props.onExited?.(...node)))
    })
  }
  private wait(timeout: number | null | undefined, then: () => void) {
    const { addEndListener, nodeRef } = this.props
    const done = this.last(then)
    if (!this.node || (timeout == null && !addEndListener)) {
      setTimeout(done)
      return
    }
    if (nodeRef) addEndListener?.(done)
    else addEndListener?.(this.node, done)
    if (timeout != null) setTimeout(done, timeout)
  }
  private place = (node: HTMLElement | null) => {
    this.own.current = node
    if (typeof this.childRef === 'function') this.childRef(node)
    else if (this.childRef) this.childRef.current = node
  }
  override render(): ReactNode {
    const { status } = this.state
    if (status === UNMOUNTED) return null
    const { children, in: _in, mountOnEnter: _m, unmountOnExit: _u, appear: _a, enter: _e, exit: _x, timeout: _t, addEndListener: _l, onEnter: _1, onEntering: _2, onEntered: _3, onExit: _4, onExiting: _5, onExited: _6, nodeRef, ...others } = this.props
    let child = typeof children === 'function' ? children(status, others) : cloneElement(Children.only(children) as ReactElement, others)
    if (!nodeRef && isValidElement<{ ref?: Ref<HTMLElement> }>(child) && child.type !== Fragment) {
      this.childRef = child.props.ref
      child = cloneElement(child, { ref: this.place })
    }
    // A transition inside of it is not one of the group.
    return createElement(Group.Provider, { value: null }, child)
  }
}

// ---------- With classes ----------
type Phase = '' | 'Active' | 'Done'
export type CSSTransitionClassNames = { [name in `${Step}${Phase}`]?: string | undefined }
export interface CSSTransitionProps extends TransitionProps {
  classNames?: string | CSSTransitionClassNames | undefined
}
const listOf = (names: string | undefined) => names?.split(' ').filter(Boolean) ?? []
export class CSSTransition extends Component<CSSTransitionProps> {
  private put: Record<Step, string[]> = { appear: [], enter: [], exit: [] }
  private add(node: Element | null | undefined, step: Step, phase: Phase) {
    const { classNames = '' } = this.props
    const name = (of: Step) => (typeof classNames === 'string' ? (classNames && classNames + '-') + of + (phase && '-' + phase.toLowerCase()) : classNames[`${of}${phase}`])
    const names = listOf(name(step))
    if (step === 'appear' && phase === 'Done') names.push(...listOf(name('enter')))
    // The one before has to be in the page, or there is nothing to animate.
    if (phase === 'Active') void node?.scrollTop
    this.put[step].push(...names)
    node?.classList.add(...names)
  }
  private remove(node: Element | null | undefined, step: Step) {
    node?.classList.remove(...this.put[step])
    this.put[step] = []
  }
  /** The transition tells it, then the page. */
  private hook(name: 'onEnter' | 'onEntering' | 'onEntered' | 'onExit' | 'onExiting' | 'onExited', run: (node: Element | null | undefined, step: 'appear' | 'enter') => void): Hook {
    return (...args) => {
      const { nodeRef } = this.props
      const appearing = args[nodeRef ? 0 : 1]
      run(nodeRef ? nodeRef.current : args[0], appearing ? 'appear' : 'enter')
      this.props[name]?.(...args)
    }
  }
  private hooks = {
    onEnter: this.hook('onEnter', (node, step) => {
      this.remove(node, 'exit')
      this.add(node, step, '')
    }),
    onEntering: this.hook('onEntering', (node, step) => this.add(node, step, 'Active')),
    onEntered: this.hook('onEntered', (node, step) => {
      this.remove(node, step)
      this.add(node, step, 'Done')
    }),
    onExit: this.hook('onExit', (node) => {
      this.remove(node, 'appear')
      this.remove(node, 'enter')
      this.add(node, 'exit', '')
    }),
    onExiting: this.hook('onExiting', (node) => this.add(node, 'exit', 'Active')),
    onExited: this.hook('onExited', (node) => {
      this.remove(node, 'exit')
      this.add(node, 'exit', 'Done')
    }),
  }
  override render(): ReactNode {
    const { classNames: _, ...props } = this.props
    return createElement(Transition, { ...props, ...this.hooks })
  }
}

// ---------- A list ----------
type Item = ReactElement<TransitionProps>
type Items = Map<string, Item>
export interface TransitionGroupProps extends TransitionActions {
  /** null: only the children. */
  component?: ElementType | null | undefined
  childFactory?: ((child: ReactElement) => ReactElement) | undefined
  children?: ReactNode
  [prop: string]: unknown
}
interface GroupState {
  around: Around
  items: Items | null
  exited: (child: Item, node?: HTMLElement) => void
}
const itemsOf = (children: ReactNode): Items => new Map(Children.map(children, (child) => child)?.flatMap((child) => (isValidElement<TransitionProps>(child) ? [[String(child.key), child] as const] : [])))
/** The new order, and the ones that leave stay before the one that came after them. */
function merge(before: Items, now: Items): string[] {
  const waiting = new Map<string, string[]>()
  let gone: string[] = []
  for (const key of before.keys()) {
    if (!now.has(key)) gone.push(key)
    else if (gone.length) {
      waiting.set(key, gone)
      gone = []
    }
  }
  return [...[...now.keys()].flatMap((key) => [...(waiting.get(key) ?? []), key]), ...gone]
}
export class TransitionGroup extends Component<TransitionGroupProps, GroupState> {
  private mounted = false
  override state: GroupState = {
    around: { isMounting: true },
    items: null,
    exited: (child, node) => {
      const key = String(child.key)
      if (itemsOf(this.props.children).has(key)) return
      child.props.onExited?.(node)
      if (this.mounted) this.setState(({ items }) => ({ items: new Map([...(items ?? [])].filter(([name]) => name !== key)) }))
    },
  }
  static getDerivedStateFromProps(props: TransitionGroupProps, { items: before, exited }: GroupState): Partial<GroupState> {
    const now = itemsOf(props.children)
    const action = (child: Item, name: keyof TransitionActions) => props[name] ?? child.props[name]
    const put = (child: Item, more: TransitionProps) => cloneElement(child, { onExited: (node: HTMLElement) => exited(child, node), enter: action(child, 'enter'), exit: action(child, 'exit'), ...more })
    if (!before) return { items: new Map([...now].map(([key, child]) => [key, put(child, { in: true, appear: action(child, 'appear') })])) }
    const items: Items = new Map()
    for (const key of merge(before, now)) {
      const old = before.get(key)
      const child = now.get(key)
      if (child) items.set(key, put(child, { in: old?.props.in || true }))
      else if (old) items.set(key, old.props.in ? cloneElement(old, { in: false }) : old)
    }
    return { items }
  }
  override componentDidMount(): void {
    this.mounted = true
    this.setState({ around: { isMounting: false } })
  }
  override componentWillUnmount(): void {
    this.mounted = false
  }
  override render(): ReactNode {
    const { component = 'div', childFactory = (child: ReactElement) => child, children: _, appear: _a, enter: _e, exit: _x, ...props } = this.props
    const items = [...(this.state.items ?? new Map<string, Item>()).values()].map(childFactory)
    return createElement(Group.Provider, { value: this.state.around }, component === null ? items : createElement(component as ComponentType<Record<string, unknown>>, props, items))
  }
}

// ---------- One in the place of the other ----------
export interface SwitchTransitionProps {
  /** What moves first: the one that leaves, or the one that comes. */
  mode?: 'out-in' | 'in-out' | undefined
  children?: ReactElement | null | undefined
}
interface SwitchState {
  status: TransitionStatus
  current: Item | null
}
const after = (element: Item, name: 'onEntered' | 'onExited', then: () => void): Hook => (...args) => {
  element.props[name]?.(...args)
  then()
}
export class SwitchTransition extends Component<SwitchTransitionProps, SwitchState> {
  override state: SwitchState = { status: ENTERED, current: null }
  private appeared = false
  static getDerivedStateFromProps({ children, mode }: SwitchTransitionProps, { status, current }: SwitchState): Partial<SwitchState> {
    if (children == null) return { current: null }
    if (status === ENTERING && mode === 'in-out') return { status: ENTERING }
    const same = current === children || (isValidElement(current) && isValidElement(children) && current.key != null && current.key === children.key)
    return current && !same ? { status: EXITING } : { current: cloneElement(children as Item, { in: true }) }
  }
  override componentDidMount(): void {
    this.appeared = true
  }
  override render(): ReactNode {
    const { mode = 'out-in' } = this.props
    const { status, current } = this.state
    const next = this.props.children as Item
    const here = () => this.setState({ status: ENTERED, current: cloneElement(next, { in: true }) })
    let show: ReactNode = current
    if (status === EXITING && current)
      show = mode === 'out-in'
        ? cloneElement(current, { in: false, onExited: after(current, 'onExited', () => this.setState({ status: ENTERING, current: null })) })
        : [current, cloneElement(next, { in: true, onEntered: after(next, 'onEntered', () => this.setState({ status: ENTERING })) })]
    if (status === ENTERING && next)
      show = mode === 'out-in'
        ? cloneElement(next, { in: true, onEntered: after(next, 'onEntered', here) })
        : [current && cloneElement(current, { in: false, onExited: after(current, 'onExited', here) }), cloneElement(next, { in: true })]
    return createElement(Group.Provider, { value: { isMounting: !this.appeared } }, show)
  }
}
export interface ReplaceTransitionProps extends TransitionGroupProps {
  in: boolean
  children: [ReactElement, ReactElement]
}
/** The first of two while `in`, and then the second. */
export class ReplaceTransition extends Component<ReplaceTransitionProps> {
  private hook(index: 0 | 1, name: string): Hook {
    return (...args) => {
      const child = Children.toArray(this.props.children)[index] as Item
      for (const { props } of [child, this]) (props[name] as Hook | undefined)?.(...args)
    }
  }
  override render(): ReactNode {
    const { children, in: first, onEnter: _1, onEntering: _2, onEntered: _3, onExit: _4, onExiting: _5, onExited: _6, ...props } = this.props
    const index = first ? 0 : 1
    const step = first ? 'onEnter' : 'onExit'
    const child = Children.toArray(children)[index] as Item
    const ends = first ? ['onEntering', 'onEntered'] : ['onExiting', 'onExited']
    return createElement(TransitionGroup, props, cloneElement(child, { key: first ? 'first' : 'second', onEnter: this.hook(index, step), onEntering: this.hook(index, ends[0] as string), onEntered: this.hook(index, ends[1] as string) }))
  }
}
export const TransitionGroupContext: Context<Around | null> = Group
