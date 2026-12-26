// Animations for React, with the names of motion and framer-motion.
import {
  Children,
  Component,
  type ComponentProps,
  type ComponentType,
  type CSSProperties,
  createContext,
  createElement,
  type DependencyList,
  type FocusEvent,
  Fragment,
  forwardRef,
  isValidElement,
  type JSX,
  type KeyboardEvent,
  type PropsWithChildren,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefCallback,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { flushSync } from 'react-dom'
import {
  type Animate,
  type AnimationController,
  type AnimationControls,
  type AnimationScope,
  animate,
  animationControls,
  type AutoAnimateOptions,
  attachFollow,
  autoAnimate,
  type Box,
  cancelFrame,
  createScopedAnimate,
  DragControls,
  type FrameCallback,
  followValues,
  frame,
  type InterpolateOptions,
  inView,
  isMotionValue,
  MotionGlobalConfig,
  MotionNode,
  type MotionOptions,
  type MotionSettings,
  type MotionValue,
  type MotionValueEventCallbacks,
  motionProps,
  motionValue,
  readsOf,
  type ScrollOffset,
  scrollInfo,
  settle,
  takePlaces,
  time,
  transform,
  type ValueTransition,
  type Variants,
  wrap,
} from '../motion.js'

export * from '../motion.js'
export type { AnimationControls as LegacyAnimationControls } from '../motion.js'

// biome-ignore lint/suspicious/noExplicitAny: a value may be a number, a color or a text
type Any = any
const inBrowser = typeof window !== 'undefined'
export const useIsomorphicLayoutEffect: typeof useLayoutEffect = inBrowser ? useLayoutEffect : useEffect
function useOnce<T>(make: () => T): T {
  const [value] = useState(make)
  return value
}
function useLatest<T>(value: T): RefObject<T> {
  const latest = useRef(value)
  useIsomorphicLayoutEffect(() => {
    latest.current = value
  })
  return latest
}

// ---- what the elements above decide
export interface MotionConfigContext extends MotionSettings {
  nonce?: string | undefined
  isStatic?: boolean | undefined
  isValidProp?: ((name: string) => boolean) | undefined
  transformPagePoint?: Any
}
export const MotionConfigContext = /* @__PURE__ */ createContext<MotionConfigContext>({ reducedMotion: 'never' })
export type MotionConfigProps = PropsWithChildren<MotionConfigContext>
export function MotionConfig({ children, ...own }: MotionConfigProps): ReactElement {
  const above = useContext(MotionConfigContext)
  const all = { ...above, ...own }
  if (own.transition?.inherit) all.transition = { ...above.transition, ...own.transition }
  const value = useMemo(() => all, [JSON.stringify(all.transition), all.reducedMotion, all.skipAnimations, all.isValidProp, all.nonce])
  return createElement(MotionConfigContext.Provider, { value }, children)
}
const Above = /* @__PURE__ */ createContext<MotionNode | undefined>(undefined)
export interface PresenceContextProps {
  id: string
  isPresent: boolean
  initial?: boolean | undefined
  custom?: Any
  register: (id: string) => () => void
  onExitComplete: (id: string) => void
}
export const PresenceContext = /* @__PURE__ */ createContext<PresenceContextProps | null>(null)
export interface LayoutGroupContextProps {
  id?: string | undefined
  forceRender?: (() => void) | undefined
}
export const LayoutGroupContext = /* @__PURE__ */ createContext<LayoutGroupContextProps>({})
/** Its layoutId names do not mix with those of other groups. */
export function LayoutGroup({ children, id, inherit = true }: PropsWithChildren<{ id?: string | undefined; inherit?: boolean | 'id' }>): ReactElement {
  const above = useContext(LayoutGroupContext)
  const [, forceRender] = useReducer((n: number) => n + 1, 0)
  const outer = inherit === false ? undefined : above.id
  const whole = [outer, id].filter(Boolean).join('-') || undefined
  const value = useMemo(() => ({ id: whole, forceRender }), [whole])
  return createElement(LayoutGroupContext.Provider, { value }, createElement(Before, null, children))
}
/** React calls it before it changes the page. */
class Before extends Component<{ children?: ReactNode; skip?: boolean }> {
  override getSnapshotBeforeUpdate() {
    if (!this.props.skip) takePlaces()
    return null
  }
  override componentDidUpdate() {
    if (!this.props.skip) settle()
  }
  override render() {
    return this.props.children
  }
}

// ---- the components
type Moving<T> = { [K in keyof T]: T[K] | MotionValue<number> | MotionValue<string> | MotionValue<Any> }
type Short = 'x' | 'y' | 'z' | 'translateX' | 'translateY' | 'translateZ' | 'rotate' | 'rotateX' | 'rotateY' | 'rotateZ' | 'scale' | 'scaleX' | 'scaleY' | 'scaleZ' | 'skew' | 'skewX' | 'skewY' | 'originX' | 'originY' | 'originZ' | 'perspective' | 'transformPerspective' | 'pathLength' | 'pathOffset' | 'pathSpacing'
export type MotionStyle = Moving<Omit<CSSProperties, Short>> & { [K in Short]?: number | string | MotionValue<number> | MotionValue<string> | MotionValue<Any> | undefined }
export interface MotionProps extends Omit<MotionOptions, 'style'> {
  style?: MotionStyle | undefined
  children?: ReactNode | MotionValue<number> | MotionValue<string>
}
type Tags = JSX.IntrinsicElements
export type HTMLMotionProps<T extends keyof Tags> = Omit<ComponentProps<T>, keyof MotionOptions | 'children'> & MotionProps
export type SVGMotionProps<T> = Moving<Omit<import('react').SVGAttributes<T>, keyof MotionOptions | 'children'>> & MotionProps & { ref?: Ref<T> }
const drawings = 'animate circle defs desc ellipse g image line filter marker mask metadata path pattern polygon polyline rect stop svg switch symbol text tspan use view clipPath feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feImage feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence foreignObject linearGradient radialGradient textPath'
const svgTags = /* @__PURE__ */ new Set(drawings.split(' '))
type SvgTag = 'circle' | 'ellipse' | 'g' | 'line' | 'path' | 'polygon' | 'polyline' | 'rect' | 'svg' | 'text' | 'tspan' | 'use' | 'mask' | 'pattern' | 'stop' | 'linearGradient' | 'radialGradient' | 'clipPath' | 'defs' | 'filter' | 'marker' | 'symbol' | 'foreignObject' | 'textPath' | 'image' | 'feGaussianBlur' | 'feOffset' | 'feTurbulence' | 'feDisplacementMap' | 'feColorMatrix'
export type MotionComponents = { [T in keyof Tags]: ComponentType<T extends SvgTag ? SVGMotionProps<Tags[T] extends import('react').SVGProps<infer E> ? E : Element> : HTMLMotionProps<T>> }
export interface MotionComponentOptions {
  forwardMotionProps?: boolean
  type?: 'html' | 'svg'
}
export type MotionComponent<P> = ComponentType<Omit<P, keyof MotionOptions | 'children'> & MotionProps & { ref?: Ref<Any> }>
const place = (ref: Ref<Any> | undefined, el: Any): (() => void) | undefined => {
  if (typeof ref === 'function') {
    const end = ref(el)
    return typeof end === 'function' ? end : () => void ref(null)
  }
  if (!ref) return
  ref.current = el
  return () => {
    ref.current = null
  }
}
/** Many refs in one. */
export function useComposedRefs<T>(...refs: (Ref<T> | undefined)[]): RefCallback<T> {
  return useCallback((el: T | null) => {
    const ends = refs.map((ref) => place(ref, el))
    return () => {
      for (const end of ends) end?.()
    }
  }, refs)
}
function makeMotion(tag: string | ComponentType<Any>, { forwardMotionProps = false, type }: MotionComponentOptions = {}) {
  const plain = typeof tag === 'string'
  const svg = type ? type === 'svg' : plain && svgTags.has(tag)
  const Moves = forwardRef<Any, Any>(function Moves(props, outer) {
    const parent = useContext(Above)
    const config = useContext(MotionConfigContext)
    const presence = useContext(PresenceContext)
    const group = useContext(LayoutGroupContext)
    const id = useId()
    const options = useOptions(props, svg)
    const node = useOnce(() => new MotionNode(options, { parent, svg: svg && tag !== 'svg', settings: config, presence: presence ?? undefined }))
    const first = useOnce(() => node.firstDrawing)
    const el = useRef<Any>(null)
    const places = props.layout || props.layoutId !== undefined
    if (inBrowser && places && !node.el) takePlaces('drawing')
    const latest = useRef(presence)
    useIsomorphicLayoutEffect(() => {
      latest.current = presence
      if (!node.started && !node.el) return
      if (node.layout) node.layout.group = group.id ? group.id + '-' : ''
      const left = node.presence?.isPresent !== false && presence?.isPresent === false
      const done = node.update(options, config, presence ?? undefined)
      if (left) void done.then(() => latest.current === presence && presence.onExitComplete(id))
    })
    useIsomorphicLayoutEffect(() => {
      if (!el.current) return
      node.mount(el.current)
      if (node.layout) node.layout.group = group.id ? group.id + '-' : ''
      return () => {
        node.unmount()
        node.el = undefined
      }
    }, [node])
    const register = presence?.register
    useEffect(() => register?.(id), [register, id])
    const { children } = props
    useEffect(() => (isMotionValue(children) ? children.on('change', (value) => el.current && (el.current.textContent = value)) : undefined), [children])
    const ref = useComposedRefs(el, outer)
    const own: Any = {}
    const isValid = config.isValidProp
    for (const key in props) {
      const value = props[key]
      if (key === 'style' || key === 'children' || (isMotionValue(value) && plain)) continue
      const ours = motionProps.has(key)
      if (forwardMotionProps || !ours) if (ours || !plain || !isValid || key.startsWith('on') || key.startsWith('data-') || isValid(key)) own[key] = value
    }
    if (props.drag && props.dragListener !== false) own.draggable ??= false
    const style: Any = {}
    for (const key in props.style) if (!node.values.has(key)) style[key] = props.style[key]
    own.style = { ...style, ...first.style }
    for (const key in first.attrs) own[key === 'stroke-dasharray' ? 'strokeDasharray' : key === 'stroke-dashoffset' ? 'strokeDashoffset' : key] = first.attrs[key]
    if (props.drag && props.dragListener !== false) Object.assign(own.style, { userSelect: 'none', WebkitUserSelect: 'none', touchAction: props.drag === true ? 'none' : `pan-${props.drag === 'x' ? 'y' : 'x'}` })
    if (!svg && (props.onTap || props.onTapStart || props.whileTap) && own.tabIndex === undefined && plain && !/^(?:button|a|input|select|textarea)$/.test(tag)) own.tabIndex = 0
    const inside = isMotionValue(children) ? children.get() : children
    const drawn = createElement(tag as string, { ...own, ref }, ...(inside === undefined ? [] : [inside]))
    const dependency = useRef(props.layoutDependency)
    const skip = props.layoutDependency !== undefined && dependency.current === props.layoutDependency && presence?.isPresent !== false
    useEffect(() => {
      dependency.current = props.layoutDependency
    })
    return createElement(Above.Provider, { value: node }, places ? createElement(Before, { skip }, drawn) : drawn)
  })
  Moves.displayName = `motion.${plain ? tag : (tag.displayName ?? tag.name ?? 'Component')}`
  components.set(Moves, tag)
  return Moves
}
const components = /* @__PURE__ */ new WeakMap<object, string | ComponentType<Any>>()
export const isMotionComponent = (component: unknown): boolean => !!component && typeof component === 'object' && components.has(component)
export const unwrapMotionComponent = (component: unknown): string | ComponentType<Any> | undefined => components.get(component as object)
/** In SVG the attributes may also be values that move: <motion.circle cx={x} />. */
function useOptions(props: Any, svg: boolean): MotionOptions {
  if (!svg) return props
  let style = props.style
  for (const key in props) if (isMotionValue(props[key]) && key !== 'children') style = { ...style, [key === 'x' || key === 'y' ? 'attr' + key.toUpperCase() : key]: props[key] }
  return style === props.style ? props : { ...props, style }
}
export interface MotionFactory {
  <P>(component: string | ComponentType<P>, options?: MotionComponentOptions): MotionComponent<P>
  create: { <T extends keyof Tags>(component: T, options?: MotionComponentOptions): MotionComponents[T]; <P>(component: string | ComponentType<P>, options?: MotionComponentOptions): MotionComponent<P> }
}
const cached = /* @__PURE__ */ new Map<string, Any>()
/** <motion.div animate={{ x: 100 }} />, or motion.create(Component). */
export const motion: MotionComponents & MotionFactory = /* @__PURE__ */ new Proxy(makeMotion as Any, {
  get(make, name: string) {
    if (name === 'create') return make
    if (typeof name !== 'string' || name === '$$typeof' || name === 'prototype') return undefined
    if (!cached.has(name)) cached.set(name, make(name))
    return cached.get(name)
  },
})
export const m: typeof motion = motion
export type FeatureBundle = Record<string, never>
export type LazyFeatureBundle = () => Promise<FeatureBundle>
const bundle: FeatureBundle = {}
/** The library is small, so there is nothing to bring later. */
export const domMin: FeatureBundle = bundle
export const domAnimation: FeatureBundle = bundle
export const domMax: FeatureBundle = bundle
export function LazyMotion({ children }: { children?: ReactNode; features: FeatureBundle | LazyFeatureBundle; strict?: boolean }): ReactElement {
  return createElement(Fragment, null, children)
}

// ---- elements that leave
interface Popped {
  width: number
  height: number
  top: number
  left: number
  right: number
  bottom: number
}
interface PopProps {
  children?: ReactNode
  pop: boolean
  isPresent: boolean
  anchorX: 'left' | 'right'
  anchorY: 'top' | 'bottom'
  first: () => HTMLElement | undefined
}
/** With mode="popLayout" the others take the place at once. */
class Pop extends Component<PopProps> {
  private undo: (() => void) | undefined
  override getSnapshotBeforeUpdate(before: PopProps): Popped | null {
    const { pop, isPresent, first } = this.props
    if (!pop || !before.isPresent || isPresent) return null
    takePlaces()
    const el = first()
    if (!(el instanceof HTMLElement)) return null
    const outer = el.offsetParent as HTMLElement | null
    const { width, height } = getComputedStyle(el)
    const size = { width: parseFloat(width), height: parseFloat(height), top: el.offsetTop, left: el.offsetLeft }
    return { ...size, right: (outer?.offsetWidth ?? 0) - size.width - size.left, bottom: (outer?.offsetHeight ?? 0) - size.height - size.top }
  }
  override componentDidUpdate(before: PopProps, _: unknown, place: Popped | null) {
    const { isPresent, anchorX, anchorY, first } = this.props
    if (isPresent && !before.isPresent) {
      this.undo?.()
      this.undo = undefined
    }
    const el = first()
    if (!place || !el || !place.width || !place.height) return
    const { style } = el
    const rules: Record<string, string> = { position: 'absolute', width: place.width + 'px', height: place.height + 'px', [anchorX]: place[anchorX] + 'px', [anchorY]: place[anchorY] + 'px' }
    const old = Object.keys(rules).map((key) => [key, style.getPropertyValue(key), style.getPropertyPriority(key)] as const)
    for (const key in rules) style.setProperty(key, rules[key]!, 'important')
    this.undo = () => {
      for (const [key, value, priority] of old) style.setProperty(key, value, priority)
    }
    settle()
  }
  override render() {
    return this.props.children
  }
}
export interface AnimatePresenceProps {
  children?: ReactNode
  initial?: boolean
  custom?: Any
  onExitComplete?: (() => void) | undefined
  mode?: 'sync' | 'wait' | 'popLayout'
  presenceAffectsLayout?: boolean
  propagate?: boolean
  anchorX?: 'left' | 'right'
  anchorY?: 'top' | 'bottom'
  root?: HTMLElement | ShadowRoot
}
interface PresenceChildProps extends Pick<AnimatePresenceProps, 'custom' | 'initial'> {
  children: ReactNode
  isPresent: boolean
  onExit: () => void
  pop: boolean
  anchorX: 'left' | 'right'
  anchorY: 'top' | 'bottom'
}
function PresenceChild({ children, isPresent, onExit, custom, initial, pop, anchorX, anchorY }: PresenceChildProps) {
  const id = useId()
  const waiting = useOnce(() => new Map<string, boolean>())
  const exit = useLatest(() => !isPresent && onExit())
  const register = useCallback(
    (one: string) => {
      waiting.set(one, false)
      return () => {
        waiting.delete(one)
        if (!waiting.size) exit.current()
      }
    },
    [waiting, exit],
  )
  const value = useMemo<PresenceContextProps>(() => {
    for (const one of waiting.keys()) waiting.set(one, false)
    return {
      id,
      isPresent,
      initial,
      custom,
      register,
      onExitComplete(one) {
        waiting.set(one, true)
        if ([...waiting.values()].every(Boolean)) exit.current()
      },
    }
    // What changes while it is on the page does not start it again.
  }, [isPresent, custom, id, register])
  useEffect(() => {
    if (!isPresent && !waiting.size) exit.current()
  }, [isPresent, waiting, exit])
  const outer = useContext(Above)
  const top = useOnce(() => new MotionNode({}, { parent: outer }))
  top.parent = outer
  useIsomorphicLayoutEffect(() => {
    // It only passes on what comes from above, and finds the first element inside.
    outer?.children.add(top)
    top.started = true
    top.el ??= undefined
    return () => void outer?.children.delete(top)
  }, [outer, top])
  const first = () => [...top.children][0]?.el as HTMLElement | undefined
  return createElement(PresenceContext.Provider, { value }, createElement(Above.Provider, { value: top }, createElement(Pop, { pop, isPresent, anchorX, anchorY, first }, children)))
}
const keyOf = (child: ReactElement) => String(child.key ?? '')
/** Keeps an element on the page until its exit ends. Each child needs a key. */
export function AnimatePresence({ children, initial = true, custom, onExitComplete, mode = 'sync', propagate = false, anchorX = 'left', anchorY = 'top' }: AnimatePresenceProps): ReactElement {
  const [parentPresent, safeToRemove] = usePresence(propagate)
  const leaves = propagate && !parentPresent
  const given = useMemo(() => Children.toArray(children).filter((child): child is ReactElement => isValidElement(child)), [children])
  const present = leaves ? [] : given
  const keys = new Set(present.map(keyOf))
  const [round, again] = useReducer((n: number) => n + 1, 0)
  const shown = useRef<ReactElement[]>([])
  const gone = useRef(new Map<string, boolean>())
  const first = useRef(true)
  const list = useMemo(() => {
    const going = shown.current.filter((child) => !keys.has(keyOf(child)))
    if (!going.length || (gone.current.size && going.every((child) => gone.current.get(keyOf(child))))) return present
    if (mode === 'wait') return going
    const all: ReactElement[] = [...present]
    let at = 0
    let left = 0
    for (const child of shown.current) {
      const now = present.findIndex((one) => keyOf(one) === keyOf(child))
      if (now < 0) {
        all.splice(at++, 0, child)
        left++
      } else at = now + left + 1
    }
    return all
  }, [given, leaves, round, mode])
  const complete = useRef<(() => void) | undefined>(undefined)
  useIsomorphicLayoutEffect(() => {
    first.current = false
    shown.current = list
    for (const key of [...gone.current.keys()]) if (keys.has(key) || !list.some((child) => keyOf(child) === key)) gone.current.delete(key)
    for (const child of list) if (!keys.has(keyOf(child)) && !gone.current.has(keyOf(child))) gone.current.set(keyOf(child), false)
    if (leaves && !list.length) safeToRemove?.()
  })
  useEffect(() => {
    const run = complete.current
    complete.current = undefined
    run?.()
  }, [list])
  return createElement(
    Fragment,
    null,
    list.map((child) => {
      const key = keyOf(child)
      return createElement(PresenceChild, {
        key,
        isPresent: keys.has(key),
        initial: first.current && !initial ? false : undefined,
        custom,
        pop: mode === 'popLayout',
        anchorX,
        anchorY,
        onExit() {
          if (gone.current.get(key) !== false) return
          gone.current.set(key, true)
          if (![...gone.current.values()].every(Boolean)) return
          complete.current = onExitComplete
          again()
        },
        children: child,
      } as Any)
    }),
  )
}
/** The component stays on the page until safeToRemove(). */
export function usePresence(subscribe = true): [isPresent: true, safeToRemove: null] | [isPresent: boolean, safeToRemove: () => void] {
  const presence = useContext(PresenceContext)
  const id = useId()
  const register = subscribe ? presence?.register : undefined
  useEffect(() => register?.(id), [register, id])
  const safeToRemove = useCallback(() => subscribe && presence?.onExitComplete(id), [presence, id, subscribe])
  return presence ? [presence.isPresent, safeToRemove] : [true, null]
}
export const useIsPresent = (): boolean => useContext(PresenceContext)?.isPresent ?? true
export const usePresenceData = (): Any => useContext(PresenceContext)?.custom

// ---- values
export function useMotionValue<T>(initial: T): MotionValue<T> {
  return useOnce(() => motionValue(initial))
}
export function useMotionValueEvent<V, E extends keyof MotionValueEventCallbacks<V>>(value: MotionValue<V>, event: E, run: MotionValueEventCallbacks<V>[E]): void {
  useInsertion(() => value.on(event, run), [value, event, run])
}
const useInsertion = (run: () => () => void, on: DependencyList) => {
  useIsomorphicLayoutEffect(run, on)
}
function useFollowing<T>(compute: () => T, given?: MotionValue[]): MotionValue<T> {
  const value = useOnce(() => motionValue(compute()))
  const latest = useLatest(compute)
  useIsomorphicLayoutEffect(() => {
    let stop = () => {}
    const start = () => {
      stop()
      const [now, read] = given ? [latest.current(), new Set(given)] : readsOf(latest.current)
      value.set(now)
      // A function may read others the next time.
      stop = followValues(
        value,
        () => {
          const [next, reads] = readsOf(latest.current)
          if (!given && [...reads].some((one) => !read.has(one))) queueMicrotask(start)
          return next
        },
        read,
      )
    }
    start()
    return () => stop()
    // The values are the same ones in the same places.
  }, [value, latest, ...(given ?? [])])
  useIsomorphicLayoutEffect(() => {
    value.set(latest.current())
  })
  return value
}
type Ranges<T> = { [K in keyof T]: MotionValue<T[K] extends (infer V)[] ? V : never> }
/** A value made from others: useTransform(y, [0, 100], ['#fff', '#000']), or useTransform(() => x.get() * 2). */
export function useTransform<T extends Record<string, Any[]>>(value: MotionValue<number>, input: number[], output: T, options?: InterpolateOptions): Ranges<T>
export function useTransform<I, O>(value: MotionValue<number>, input: number[], output: O[], options?: InterpolateOptions<O>): MotionValue<O>
export function useTransform<I, O>(value: MotionValue<I>, change: (latest: I) => O): MotionValue<O>
export function useTransform<I, O>(values: MotionValue<Any>[], change: (latest: I[]) => O): MotionValue<O>
export function useTransform<O>(compute: () => O): MotionValue<O>
export function useTransform(from: Any, input?: Any, output?: Any, options?: Any): Any {
  if (typeof from === 'function') return useFollowing(from)
  if (output && !Array.isArray(output)) {
    const keys = useOnce(() => Object.keys(output))
    return Object.fromEntries(keys.map((key) => [key, useTransform(from, input, output[key], options)]))
  }
  const change = typeof input === 'function' ? input : transform(input, output, options)
  const list = Array.isArray(from)
  const sources: MotionValue[] = list ? from : [from]
  return useFollowing(() => change(list ? sources.map((one) => one.get()) : (from as MotionValue).get()), sources)
}
export function useMotionTemplate(parts: TemplateStringsArray, ...values: (MotionValue | number | string)[]): MotionValue<string> {
  return useFollowing(
    () => parts.reduce((text, part, i) => text + part + (i < values.length ? (isMotionValue(values[i]) ? (values[i] as MotionValue).get() : values[i]) : ''), ''),
    values.filter(isMotionValue),
  )
}
export type UseSpringOptions = ValueTransition & { skipInitialAnimation?: boolean }
/** Goes after a value, or after what .set() gives, with a transition. */
export function useFollowValue<T extends string | number>(source: MotionValue<T> | T, options: UseSpringOptions = {}): MotionValue<T> {
  const value = useOnce(() => motionValue(isMotionValue(source) ? source.get() : source) as MotionValue<T>)
  const settings = JSON.stringify(options)
  useIsomorphicLayoutEffect(() => attachFollow(value, source, options), [value, source, settings])
  return value
}
export function useSpring<T extends string | number>(source: MotionValue<T> | T, options: UseSpringOptions = {}): MotionValue<T> {
  return useFollowValue(source, { type: 'spring', ...options })
}
export function useVelocity(value: MotionValue<number>): MotionValue<number> {
  const speed = useMotionValue(value.getVelocity())
  const update = useOnce(() => () => {
    const now = value.getVelocity()
    speed.set(now)
    if (now) frame.update(update)
  })
  useMotionValueEvent(value, 'change', () => void frame.update(update))
  return speed
}
export interface UseScrollOptions {
  container?: RefObject<Element | null>
  target?: RefObject<Element | null>
  axis?: 'x' | 'y'
  offset?: ScrollOffset
  trackContentSize?: boolean
}
export interface ScrollValues {
  scrollX: MotionValue<number>
  scrollY: MotionValue<number>
  scrollXProgress: MotionValue<number>
  scrollYProgress: MotionValue<number>
}
export function useScroll({ container, target, offset, trackContentSize }: UseScrollOptions = {}): ScrollValues {
  const values = useOnce(() => ({ scrollX: motionValue(0), scrollY: motionValue(0), scrollXProgress: motionValue(0), scrollYProgress: motionValue(0) }))
  const places = JSON.stringify(offset)
  useEffect(() => {
    if ((container && !container.current) || (target && !target.current)) return
    return scrollInfo(
      ({ x, y }) => {
        values.scrollX.set(x.current)
        values.scrollY.set(y.current)
        values.scrollXProgress.set(x.progress)
        values.scrollYProgress.set(y.progress)
      },
      { ...(container && { container: container.current! }), ...(target && { target: target.current! }), ...(offset && { offset }), ...(trackContentSize && { trackContentSize }) },
    )
  }, [container, target, places, values, trackContentSize])
  return values
}
export function useAnimationFrame(run: (time: number, delta: number) => void): void {
  const latest = useLatest(run)
  useEffect(() => {
    let start = 0
    const step: FrameCallback = ({ timestamp, delta }) => {
      start ||= timestamp
      latest.current(timestamp - start, delta)
    }
    frame.update(step, true)
    return () => cancelFrame(step)
  }, [latest])
}
export function useTime(): MotionValue<number> {
  const value = useMotionValue(0)
  useAnimationFrame((now) => value.set(now))
  return value
}
export function useWillChange(): MotionValue<string> {
  return useMotionValue('auto')
}

// ---- starting from the code
export function useAnimate<T extends Element = Any>(): [AnimationScope<T>, Animate] {
  const settings = useContext(MotionConfigContext)
  const scope = useOnce<AnimationScope<Any>>(() => ({ current: null, animations: [] }))
  const run = useOnce(() => createScopedAnimate({ scope }))
  useEffect(() => () => {
    for (const animation of [...scope.animations]) animation.stop()
    scope.animations.length = 0
  }, [scope])
  const latest = useLatest(settings.skipAnimations)
  const start = useCallback((...args: Any[]) => {
    const group = (run as Any)(...args)
    if (latest.current) group.complete()
    return group
  }, [run, latest])
  return [scope, start as Animate]
}
export const useAnimateMini: typeof useAnimate = useAnimate
export function useAnimationControls(): AnimationControls {
  const controls = useOnce(animationControls)
  useIsomorphicLayoutEffect(controls.mount, [])
  return controls
}
export const useAnimation: typeof useAnimationControls = useAnimationControls
export function useDragControls(): DragControls {
  return useOnce(() => new DragControls())
}
export function useCycle<T>(...items: T[]): [T, (next?: number) => void] {
  const [index, set] = useState(0)
  const count = items.length
  return [items[index]!, useCallback((next) => set((now) => (typeof next === 'number' ? next : wrap(0, count, now + 1))), [count])]
}
export interface UseInViewOptions {
  root?: RefObject<Element | null>
  margin?: string
  amount?: 'some' | 'all' | number
  once?: boolean
  initial?: boolean
}
export function useInView(ref: RefObject<Element | null>, { root, margin, amount, once = false, initial = false }: UseInViewOptions = {}): boolean {
  const [seen, set] = useState(initial)
  useEffect(() => {
    if (!ref.current || (once && seen)) return
    return inView(
      ref.current,
      () => {
        set(true)
        return once ? undefined : () => set(false)
      },
      { ...(root?.current && { root: root.current }), ...(margin && { margin }), ...(amount !== undefined && { amount }) },
    )
  }, [root, ref, margin, once, amount])
  return seen
}
const subscribeMotion = (run: () => void) => {
  const query = matchMedia('(prefers-reduced-motion: reduce)')
  query.addEventListener('change', run)
  return () => query.removeEventListener('change', run)
}
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, () => matchMedia('(prefers-reduced-motion: reduce)').matches, () => false)
}
export function useReducedMotionConfig(): boolean {
  const { reducedMotion } = useContext(MotionConfigContext)
  const asks = useReducedMotion()
  return reducedMotion === 'never' ? false : reducedMotion === 'always' ? true : asks
}
const subscribePage = (run: () => void) => {
  document.addEventListener('visibilitychange', run)
  return () => document.removeEventListener('visibilitychange', run)
}
export function usePageInView(): boolean {
  return useSyncExternalStore(subscribePage, () => !document.hidden, () => true)
}
export function useDomEvent(ref: RefObject<EventTarget | null>, name: string, run?: EventListener, options?: AddEventListenerOptions): void {
  useEffect(() => {
    const target = ref.current
    if (!target || !run) return
    target.addEventListener(name, run, options)
    return () => target.removeEventListener(name, run, options)
  }, [ref, name, run, options])
}
export function useUnmountEffect(run: () => void): void {
  const latest = useLatest(run)
  useEffect(() => () => latest.current(), [latest])
}
export function useForceUpdate(): [force: () => void, times: number] {
  const [times, force] = useReducer((n: number) => n + 1, 0)
  return [force, times]
}

// ---- lists that the visitor puts in order
interface Ordered {
  axis: 'x' | 'y' | 'xy'
  values: Any[]
  register: (value: Any, box: Box) => void
  move: (value: Any, offset: { x: number; y: number }, velocity: { x: number; y: number }) => void
  step: (value: Any, by: number) => void
}
const OrderContext = /* @__PURE__ */ createContext<Ordered | null>(null)
export type ReorderGroupProps<V, T extends keyof Tags = 'ul'> = Omit<HTMLMotionProps<T>, 'values'> & { as?: T; axis?: 'x' | 'y' | 'xy'; values: V[]; onReorder: (values: V[], moved?: V) => void; ref?: Ref<Any> }
const center = ({ min, max }: { min: number; max: number }) => (min + max) / 2
function Group<V, T extends keyof Tags = 'ul'>({ as, axis = 'y', values, onReorder, children, ...props }: ReorderGroupProps<V, T>): ReactElement {
  const boxes = useOnce(() => new Map<V, Box>())
  const changing = useRef(false)
  useEffect(() => {
    changing.current = false
    for (const value of [...boxes.keys()]) if (!values.includes(value)) boxes.delete(value)
  }, [values, boxes])
  const swap = (from: number, to: number) => {
    const next = [...values]
    next.splice(to, 0, next.splice(from, 1)[0]!)
    changing.current = true
    onReorder(next, values[from])
  }
  const value: Ordered = {
    axis,
    values,
    register: (one, box) => void boxes.set(one, box),
    move(one, offset, velocity) {
      if (changing.current) return
      const from = values.indexOf(one)
      const own = boxes.get(one)
      if (from < 0 || !own) return
      if (axis === 'xy') {
        const at = { x: center(own.x) + offset.x, y: center(own.y) + offset.y }
        const to = values.findIndex((other) => {
          const box = boxes.get(other)
          return other !== one && box && at.x > box.x.min && at.x < box.x.max && at.y > box.y.min && at.y < box.y.max
        })
        if (to >= 0) swap(from, to)
        return
      }
      const speed = velocity[axis]
      if (!speed) return
      const to = from + (speed > 0 ? 1 : -1)
      const next = boxes.get(values[to]!)
      if (!next) return
      if (speed > 0 ? own[axis].max + offset[axis] > center(next[axis]) : own[axis].min + offset[axis] < center(next[axis])) swap(from, to)
    },
    step(one, by) {
      const from = values.indexOf(one)
      const to = from + by
      if (from >= 0 && to >= 0 && to < values.length) swap(from, to)
    },
  }
  return createElement((motion as Any)[as ?? 'ul'], { ...props, style: { overflowAnchor: 'none', ...(props as Any).style } }, createElement(OrderContext.Provider, { value }, children as ReactNode))
}
export type ReorderItemProps<V, T extends keyof Tags = 'li'> = Omit<HTMLMotionProps<T>, 'value' | 'layout'> & { as?: T; value: V; layout?: true | 'position'; ref?: Ref<Any> }
function Item<V, T extends keyof Tags = 'li'>({ as, value, style, layout = true, children, ...given }: ReorderItemProps<V, T>): ReactElement {
  const list = useContext(OrderContext)
  if (!list) throw Error('Reorder.Item must be a child of Reorder.Group')
  const props = given as Any
  const usual = [useMotionValue(0), useMotionValue(0)] as const
  const [x, y] = [isMotionValue(style?.x) ? style.x : usual[0], isMotionValue(style?.y) ? style.y : usual[1]]
  const zIndex = useTransform([x, y], ([a, b]: number[]) => (a || b ? 1 : 'unset'))
  const held = useRef(false)
  return createElement(
    (motion as Any)[as ?? 'li'],
    {
      drag: list.axis === 'xy' ? true : list.axis,
      tabIndex: 0,
      ...props,
      dragSnapToOrigin: true,
      style: { ...style, x, y, zIndex },
      layout,
      onDrag(event: PointerEvent, info: Any) {
        list.move(value, { x: Number(x.get()), y: Number(y.get()) }, info.velocity)
        props.onDrag?.(event, info)
      },
      onLayoutMeasure(box: Box, before: Box) {
        list.register(value, box)
        props.onLayoutMeasure?.(box, before)
      },
      // Space holds the item, and the arrows take it to its place.
      onKeyDown(event: KeyboardEvent) {
        props.onKeyDown?.(event)
        if (event.defaultPrevented || event.target !== event.currentTarget) return
        const back = event.key === 'ArrowUp' || event.key === 'ArrowLeft'
        if (event.key === ' ') held.current = !held.current
        else if (event.key === 'Escape') held.current = false
        else if (held.current && (back || event.key === 'ArrowDown' || event.key === 'ArrowRight')) list.step(value, back ? -1 : 1)
        else return
        event.preventDefault()
      },
      onBlur(event: FocusEvent) {
        props.onBlur?.(event)
        held.current = false
      },
    },
    children as ReactNode,
  )
}
export const Reorder: { Group: typeof Group; Item: typeof Item } = { Group, Item }
export type { Variants }
export { time as frameTime }
/** As in the first versions of the original. */
export const AnimateSharedLayout: typeof LayoutGroup = LayoutGroup
export const isBrowser: boolean = inBrowser
export const animateMini: Animate = animate
export const useViewportScroll = (): ScrollValues => useScroll()
export const useElementScroll = (container: RefObject<Element | null>): ScrollValues => useScroll({ container })
/** The changes inside do not animate: const instant = useInstantTransition(); instant(() => setOpen(true)). */
export function useInstantTransition(): (change: () => void) => void {
  return useCallback((change) => {
    MotionGlobalConfig.instantAnimations = true
    flushSync(change)
    MotionGlobalConfig.instantAnimations = false
  }, [])
}
export const useInstantLayoutTransition: typeof useInstantTransition = useInstantTransition
export type CycleState<T> = [T, (next?: number) => void]
export type { MotionOptions as MotionNodeOptions, MotionOptions as DraggableProps }
export type ForwardRefComponent<_T, P> = ComponentType<P>
/** const [list] = useAutoAnimate(); <ul ref={list}>…</ul> */
export function useAutoAnimate<T extends HTMLElement = Any>(options?: Partial<AutoAnimateOptions>): [RefCallback<T>, (enabled: boolean) => void] {
  const controller = useRef<AnimationController | undefined>(undefined)
  const given = useRef(options)
  const ref = useCallback((el: T | null) => {
    if (!el) return
    controller.current = autoAnimate(el, given.current)
    return () => controller.current?.destroy()
  }, [])
  const enable = useCallback((enabled: boolean) => controller.current?.[enabled ? 'enable' : 'disable'](), [])
  return [ref, enable]
}
