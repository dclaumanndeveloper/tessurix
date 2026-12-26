// Drag and drop: with the mouse, a finger or the keyboard, in lists and between them.
import { type Readable, type Signal, signal } from './runtime.js'

// biome-ignore lint/suspicious/noExplicitAny: the data of an item may be anything
type Any = any
export type UniqueIdentifier = string | number
export interface Coordinates {
  x: number
  y: number
}
export type Translate = Coordinates
export interface Transform extends Coordinates {
  scaleX: number
  scaleY: number
}
export interface Transition {
  property: string
  easing: string
  duration: number
}
export interface ClientRect {
  width: number
  height: number
  top: number
  left: number
  right: number
  bottom: number
}
/** A place for a value that changes, as useRef(). */
export interface Ref<T> {
  current: T
}
export type Data<T = Record<string, Any>> = T & Record<string, Any>
export type DataRef<T = Record<string, Any>> = Ref<Data<T> | undefined>

const inBrowser = typeof window !== 'undefined'
const noop = () => {}

// ---- small things
export const defaultCoordinates: Coordinates = /* @__PURE__ */ Object.freeze({ x: 0, y: 0 })
const adjust =
  (sign: 1 | -1) =>
  <T extends object>(object: T, ...others: Partial<T>[]): T => {
    const result = { ...object } as Record<string, number>
    for (const other of others) for (const [key, value] of Object.entries(other)) if (result[key] !== undefined && result[key] !== null) result[key] += sign * (value as number)
    return result as T
  }
export const add = /* @__PURE__ */ adjust(1)
export const subtract = /* @__PURE__ */ adjust(-1)
const distance = (a: Coordinates, b: Coordinates) => Math.hypot(a.x - b.x, a.y - b.y)
export const isKeyboardEvent = (event: Event | null | undefined): event is KeyboardEvent => !!event && typeof KeyboardEvent !== 'undefined' && event instanceof KeyboardEvent
export const isTouchEvent = (event: Event | null | undefined): event is TouchEvent => !!event && typeof TouchEvent !== 'undefined' && event instanceof TouchEvent
export const hasViewportRelativeCoordinates = (event: Event): event is Event & Pick<PointerEvent, 'clientX' | 'clientY'> => 'clientX' in event && 'clientY' in event
/** Where the pointer or the finger is. */
export function getEventCoordinates(event: Event): Coordinates | null {
  const point = isTouchEvent(event) ? (event.touches[0] ?? event.changedTouches[0]) : undefined
  if (point) return { x: point.clientX, y: point.clientY }
  return hasViewportRelativeCoordinates(event) ? { x: event.clientX, y: event.clientY } : null
}
const focusable = 'a,frame,iframe,input:not([type=hidden]):not(:disabled),select:not(:disabled),textarea:not(:disabled),button:not(:disabled),*[tabindex]'
export const findFirstFocusableNode = (element: HTMLElement): HTMLElement | null => (element.matches(focusable) ? element : element.querySelector<HTMLElement>(focusable))
/** Texts for style. */
export const CSS = {
  Translate: { toString: (transform: Transform | null): string | undefined => (transform ? `translate3d(${Math.round(transform.x || 0)}px, ${Math.round(transform.y || 0)}px, 0)` : undefined) },
  Scale: { toString: (transform: Transform | null): string | undefined => (transform ? `scaleX(${transform.scaleX}) scaleY(${transform.scaleY})` : undefined) },
  Transform: { toString: (transform: Transform | null): string | undefined => (transform ? CSS.Translate.toString(transform) + ' ' + CSS.Scale.toString(transform) : undefined) },
  Transition: { toString: ({ property, duration, easing }: Transition): string => `${property} ${duration}ms ${easing}` },
}

// ---- rectangles
const parts = (transform: string): Transform | null => {
  const values = /^matrix(3d)?\((.*)\)$/.exec(transform)
  if (!values) return null
  const n = values[2]!.split(',').map(Number)
  return values[1] ? { x: n[12]!, y: n[13]!, scaleX: n[0]!, scaleY: n[5]! } : { x: n[4]!, y: n[5]!, scaleX: n[0]!, scaleY: n[3]! }
}
const rectOf = (left: number, top: number, width: number, height: number): ClientRect => ({ top, left, width, height, bottom: top + height, right: left + width })
/** The place of an element on the screen. ignoreTransform: where it would be without its transform. */
export function getClientRect(element: Element, { ignoreTransform = false }: { ignoreTransform?: boolean } = {}): ClientRect {
  const { left, top, width, height } = element.getBoundingClientRect()
  if (ignoreTransform) {
    const { transform, transformOrigin } = getComputedStyle(element)
    const moved = parts(transform)
    if (moved) {
      const { x, y, scaleX, scaleY } = moved
      const [originX = 0, originY = 0] = transformOrigin.split(' ').map(parseFloat)
      return rectOf(left - x - (1 - scaleX) * originX, top - y - (1 - scaleY) * originY, scaleX ? width / scaleX : width, scaleY ? height / scaleY : height)
    }
  }
  return rectOf(left, top, width, height)
}
const measureStill = (element: HTMLElement) => getClientRect(element, { ignoreTransform: true })
const isWindowScroller = (element: Element | null) => element === document.scrollingElement
/** The elements around it that scroll, from the nearest one to the page. */
export function getScrollableAncestors(element: Node | null, limit?: number): Element[] {
  const found: Element[] = []
  for (let node = element; node && !(limit !== undefined && found.length >= limit); node = node.parentNode) {
    if (node instanceof Document) {
      if (node.scrollingElement && !found.includes(node.scrollingElement)) found.push(node.scrollingElement)
      break
    }
    if (!(node instanceof HTMLElement)) break
    const style = getComputedStyle(node)
    if (node !== element && [style.overflow, style.overflowX, style.overflowY].some((value) => /auto|scroll|overlay/.test(value))) found.push(node)
    if (style.position === 'fixed') break
  }
  return found
}
const scrollOf = (element: Element): Coordinates => (isWindowScroller(element) ? { x: window.scrollX, y: window.scrollY } : { x: element.scrollLeft, y: element.scrollTop })
/** A place that is still right after the elements around it scroll. */
function liveRect(rect: ClientRect, element: Element): ClientRect {
  const around = getScrollableAncestors(element)
  const sum = () => around.map(scrollOf).reduce((all, one) => add(all, one), defaultCoordinates)
  const start = sum()
  const { width, height } = rect
  const live = { width, height } as ClientRect
  for (const [key, axis] of [['top', 'y'], ['left', 'x'], ['bottom', 'y'], ['right', 'x']] as const) Object.defineProperty(live, key, { enumerable: true, get: () => rect[key] + start[axis] - sum()[axis] })
  return live
}
const moveRect = ({ top, left, width, height }: ClientRect, { x, y }: Coordinates) => rectOf(left + x, top + y, width, height)
const windowPlace = () => rectOf(0, 0, innerWidth, innerHeight)
const sameRect = (a: ClientRect | null, b: ClientRect | null) => a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height)
/** With one child, that child is what the visitor sees. */
const measurable = (element: HTMLElement): HTMLElement => (element.children.length === 1 && element.firstElementChild instanceof HTMLElement ? element.firstElementChild : element)
function showIfHidden(element: HTMLElement, measure = getClientRect as MeasuringFunction) {
  const { top, left, bottom, right } = measure(element)
  if ((bottom <= 0 || right <= 0 || top >= innerHeight || left >= innerWidth) && getScrollableAncestors(element, 1).length) element.scrollIntoView({ block: 'center', inline: 'center' })
}

// ---- what may be dragged, and where to
export interface DraggableNode {
  id: UniqueIdentifier
  key: UniqueIdentifier
  node: Ref<HTMLElement | null>
  activatorNode: Ref<HTMLElement | null>
  data: DataRef
}
export type DraggableNodes = Map<UniqueIdentifier, DraggableNode | undefined>
export interface DroppableContainer {
  id: UniqueIdentifier
  key: UniqueIdentifier
  data: DataRef
  disabled: boolean
  node: Ref<HTMLElement | null>
  rect: Ref<ClientRect | null>
}
export class DroppableContainers extends Map<UniqueIdentifier, DroppableContainer> {
  toArray(): DroppableContainer[] {
    return [...this.values()]
  }
  getEnabled(): DroppableContainer[] {
    return this.toArray().filter(({ disabled }) => !disabled)
  }
  getNodeFor(id: UniqueIdentifier | null | undefined): HTMLElement | undefined {
    return (id !== null && id !== undefined && this.get(id)?.node.current) || undefined
  }
}
export type RectMap = Map<UniqueIdentifier, ClientRect>
export interface Active {
  id: UniqueIdentifier
  data: DataRef
  rect: Ref<{ initial: ClientRect | null; translated: ClientRect | null }>
}
export interface Over {
  id: UniqueIdentifier
  rect: ClientRect
  disabled: boolean
  data: DataRef
}

// ---- which place it is over
export interface Collision {
  id: UniqueIdentifier
  data?: Data
}
export interface CollisionDescriptor extends Collision {
  data: { droppableContainer: DroppableContainer; value: number; [key: string]: Any }
}
export interface CollisionArguments {
  active: Active
  collisionRect: ClientRect
  droppableRects: RectMap
  droppableContainers: DroppableContainer[]
  pointerCoordinates: Coordinates | null
}
export type CollisionDetection = (args: CollisionArguments) => Collision[]
export function getFirstCollision(collisions: Collision[] | null | undefined): Collision | null
export function getFirstCollision<K extends keyof Collision>(collisions: Collision[] | null | undefined, property: K): Collision[K] | null
export function getFirstCollision(collisions: Collision[] | null | undefined, property?: keyof Collision) {
  const first = collisions?.[0]
  return first ? (property ? first[property] : first) : null
}
const cornersOf = ({ left, top, width, height }: ClientRect) => [[left, top], [left + width, top], [left, top + height], [left + width, top + height]].map(([x, y]) => ({ x: x!, y: y! }))
const centerOf = ({ left, top, width, height }: ClientRect) => ({ x: left + width / 2, y: top + height / 2 })
/** value: a number for each place, or undefined when it does not count. */
function ranked({ droppableContainers, droppableRects }: CollisionArguments, order: 1 | -1, value: (rect: ClientRect) => number | undefined): CollisionDescriptor[] {
  const found: CollisionDescriptor[] = []
  for (const droppableContainer of droppableContainers) {
    const rect = droppableRects.get(droppableContainer.id)
    const now = rect && value(rect)
    if (now !== undefined) found.push({ id: droppableContainer.id, data: { droppableContainer, value: now } })
  }
  return found.sort((a, b) => order * (a.data.value - b.data.value))
}
const mean = (distances: number[]) => Number((distances.reduce((sum, one) => sum + one, 0) / 4).toFixed(4))
/** The nearest center. Good for lists. */
export const closestCenter: CollisionDetection = (args) => ranked(args, 1, (rect) => distance(centerOf(rect), centerOf(args.collisionRect)))
/** The nearest corners. Good for lists inside places, such as a board. */
export const closestCorners: CollisionDetection = (args) => ranked(args, 1, (rect) => mean(cornersOf(rect).map((corner, i) => distance(corner, cornersOf(args.collisionRect)[i]!))))
/** The one with more of it covered. */
export const rectIntersection: CollisionDetection = (args) =>
  ranked(args, -1, (rect) => {
    const own = args.collisionRect
    const width = Math.min(own.left + own.width, rect.left + rect.width) - Math.max(own.left, rect.left)
    const height = Math.min(own.top + own.height, rect.top + rect.height) - Math.max(own.top, rect.top)
    if (width <= 0 || height <= 0) return
    const both = width * height
    return Number((both / (own.width * own.height + rect.width * rect.height - both)).toFixed(4)) || undefined
  })
/** The one under the pointer. There is none with the keyboard. */
export const pointerWithin: CollisionDetection = (args) => {
  const point = args.pointerCoordinates
  if (!point) return []
  return ranked(args, 1, (rect) => (point.y >= rect.top && point.y <= rect.bottom && point.x >= rect.left && point.x <= rect.right ? mean(cornersOf(rect).map((corner) => distance(point, corner))) : undefined))
}

// ---- limits of the movement
export type Modifier = (args: {
  activatorEvent: Event | null
  active: Active | null
  activeNodeRect: ClientRect | null
  draggingNodeRect: ClientRect | null
  containerNodeRect: ClientRect | null
  over: Over | null
  overlayNodeRect: ClientRect | null
  scrollableAncestors: Element[]
  scrollableAncestorRects: ClientRect[]
  transform: Transform
  windowRect: ClientRect | null
}) => Transform
export type Modifiers = Modifier[]
export const applyModifiers = (modifiers: Modifiers | undefined, { transform, ...args }: Parameters<Modifier>[0]): Transform => (modifiers ?? []).reduce((now, modifier) => modifier({ ...args, transform: now }), transform)
export const restrictToHorizontalAxis: Modifier = ({ transform }) => ({ ...transform, y: 0 })
export const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 })
/** Moves in steps, as on a grid. */
export const createSnapModifier =
  (size: number): Modifier =>
  ({ transform }) => ({ ...transform, x: Math.ceil(transform.x / size) * size, y: Math.ceil(transform.y / size) * size })
function inside(transform: Transform, rect: ClientRect | null, limit: ClientRect | null | undefined): Transform {
  if (!rect || !limit) return transform
  const [bottom, right] = [limit.top + limit.height, limit.left + limit.width]
  return {
    ...transform,
    x: rect.left + transform.x <= limit.left ? limit.left - rect.left : rect.right + transform.x >= right ? right - rect.right : transform.x,
    y: rect.top + transform.y <= limit.top ? limit.top - rect.top : rect.bottom + transform.y >= bottom ? bottom - rect.bottom : transform.y,
  }
}
export const restrictToParentElement: Modifier = ({ transform, draggingNodeRect, containerNodeRect }) => inside(transform, draggingNodeRect, containerNodeRect)
export const restrictToFirstScrollableAncestor: Modifier = ({ transform, draggingNodeRect, scrollableAncestorRects }) => inside(transform, draggingNodeRect, scrollableAncestorRects[0])
export const restrictToWindowEdges: Modifier = ({ transform, draggingNodeRect, windowRect }) => inside(transform, draggingNodeRect, windowRect)
export const snapCenterToCursor: Modifier = ({ transform, activatorEvent, draggingNodeRect }) => {
  const point = activatorEvent && getEventCoordinates(activatorEvent)
  if (!point || !draggingNodeRect) return transform
  const { left, top, width, height } = draggingNodeRect
  return { ...transform, x: transform.x + point.x - left - width / 2, y: transform.y + point.y - top - height / 2 }
}

// ---- mouse, finger and keyboard
export enum KeyboardCode {
  Space = 'Space',
  Down = 'ArrowDown',
  Right = 'ArrowRight',
  Left = 'ArrowLeft',
  Up = 'ArrowUp',
  Esc = 'Escape',
  Enter = 'Enter',
  Tab = 'Tab',
}
export type DistanceMeasurement = number | Coordinates | Pick<Coordinates, 'x'> | Pick<Coordinates, 'y'>
interface DistanceConstraint {
  /** Starts after the pointer moves this much. */
  distance: DistanceMeasurement
  /** Gives up after this much. */
  tolerance?: DistanceMeasurement
}
interface DelayConstraint {
  /** Starts after this many milliseconds. */
  delay: number
  /** Gives up if the pointer moves more than this before. */
  tolerance: DistanceMeasurement
}
export type PointerActivationConstraint = DelayConstraint | DistanceConstraint | (DelayConstraint & DistanceConstraint)
export interface SensorContext {
  activatorEvent: Event | null
  active: Active | null
  activeNode: HTMLElement | null
  collisionRect: ClientRect | null
  collisions: Collision[] | null
  draggableNodes: DraggableNodes
  draggingNode: HTMLElement | null
  draggingNodeRect: ClientRect | null
  droppableRects: RectMap
  droppableContainers: DroppableContainers
  over: Over | null
  scrollableAncestors: Element[]
  scrollAdjustedTranslate: Translate | null
}
export type SensorOptions = object
export interface SensorProps<T> {
  active: UniqueIdentifier
  activeNode: DraggableNode
  event: Event
  context: Ref<SensorContext>
  options: T
  onAbort: (id: UniqueIdentifier) => void
  onPending: (id: UniqueIdentifier, constraint: PointerActivationConstraint, initialCoordinates: Coordinates, offset?: Coordinates) => void
  onStart: (coordinates: Coordinates) => void
  onCancel: () => void
  onMove: (coordinates: Coordinates) => void
  onEnd: () => void
}
export interface SensorInstance {
  autoScrollEnabled: boolean
}
/** Says if this event starts to drag. The event is in event.nativeEvent. */
export type SensorActivatorFunction<T> = (event: Any, options: T, context: { active: DraggableNode }) => boolean | undefined
export interface Activator<T> {
  eventName: Any
  handler: SensorActivatorFunction<T>
}
export type Activators<T> = Activator<T>[]
export interface Sensor<T extends object> {
  new (props: SensorProps<T>): SensorInstance
  activators: Activators<T>
  setup?: () => (() => void) | undefined
}
export type Sensors = Sensor<Any>[]
export interface SensorDescriptor<T extends object> {
  sensor: Sensor<T>
  options: T
}
class Listeners {
  private stops: (() => void)[] = []
  add(target: EventTarget, name: string, run: (event: Any) => void, options?: AddEventListenerOptions) {
    target.addEventListener(name, run, options)
    this.stops.push(() => target.removeEventListener(name, run, options))
  }
  clear = () => {
    for (const stop of this.stops.splice(0)) stop()
  }
}
const farther = ({ x, y }: Coordinates, limit: DistanceMeasurement | undefined) =>
  limit === undefined ? false : typeof limit === 'number' ? Math.hypot(x, y) > limit : (!('x' in limit) || Math.abs(x) > limit.x) && (!('y' in limit) || Math.abs(y) > limit.y)
export interface AbstractPointerSensorOptions {
  activationConstraint?: PointerActivationConstraint
  bypassActivationConstraint?: (props: Pick<SensorProps<AbstractPointerSensorOptions>, 'activeNode' | 'event' | 'options'>) => boolean
  onActivation?: (props: { event: Event }) => void
}
export interface PointerEventHandlers {
  cancel?: { name: string }
  move: { name: string }
  end: { name: string }
}
export type AbstractPointerSensorProps = SensorProps<AbstractPointerSensorOptions>
export class AbstractPointerSensor implements SensorInstance {
  autoScrollEnabled = true
  private activated = false
  private readonly start: Coordinates
  private timer: ReturnType<typeof setTimeout> | undefined
  private readonly listeners = new Listeners()
  private readonly later = new Listeners()
  constructor(
    protected readonly props: AbstractPointerSensorProps,
    events: PointerEventHandlers,
    // A touch keeps its first target, also after that element leaves the page.
    target: EventTarget = props.event.target ?? document,
  ) {
    this.start = getEventCoordinates(props.event) ?? defaultCoordinates
    const { listeners } = this
    listeners.add(target, events.move.name, this.move, { passive: false })
    listeners.add(target, events.end.name, () => this.finish(props.onEnd))
    if (events.cancel) listeners.add(target, events.cancel.name, this.cancel)
    listeners.add(window, 'resize', this.cancel)
    listeners.add(window, 'dragstart', (event: Event) => event.preventDefault())
    listeners.add(document, 'visibilitychange', this.cancel)
    listeners.add(window, 'contextmenu', (event: Event) => event.preventDefault())
    this.later.add(document, 'keydown', (event: KeyboardEvent) => event.code === KeyboardCode.Esc && this.cancel())
    const { activationConstraint: wait, bypassActivationConstraint } = props.options
    if (!wait || bypassActivationConstraint?.({ event: props.event, activeNode: props.activeNode, options: props.options })) {
      this.begin()
      return
    }
    if ('delay' in wait) this.timer = setTimeout(this.begin, wait.delay)
    props.onPending(props.active, wait, this.start)
  }
  private begin = () => {
    this.activated = true
    // The click after the movement is not for the element.
    this.later.add(document, 'click', (event: Event) => event.stopPropagation(), { capture: true })
    const unselect = () => document.getSelection()?.removeAllRanges()
    unselect()
    this.later.add(document, 'selectionchange', unselect)
    this.props.onStart(this.start)
  }
  private move = (event: Event) => {
    const { active, onMove, onPending, options } = this.props
    const wait = options.activationConstraint
    const place = getEventCoordinates(event) ?? defaultCoordinates
    if (!this.activated && wait) {
      const offset = subtract(this.start, place)
      if ('distance' in wait) {
        if (farther(offset, wait.tolerance)) return this.cancel()
        if (farther(offset, wait.distance)) return this.begin()
      }
      if ('delay' in wait && farther(offset, wait.tolerance)) return this.cancel()
      return onPending(active, wait, this.start, offset)
    }
    if (event.cancelable) event.preventDefault()
    onMove(place)
  }
  private finish(end: () => void) {
    this.listeners.clear()
    // The click comes after the end.
    setTimeout(this.later.clear, 50)
    clearTimeout(this.timer)
    if (!this.activated) this.props.onAbort(this.props.active)
    end()
  }
  private cancel = () => this.finish(this.props.onCancel)
}
export type PointerSensorOptions = AbstractPointerSensorOptions
export type PointerSensorProps = SensorProps<PointerSensorOptions>
/** The mouse, a pen or a finger. For a finger, the element needs touch-action: none. */
export class PointerSensor extends AbstractPointerSensor {
  constructor(props: PointerSensorProps) {
    super(props, { move: { name: 'pointermove' }, end: { name: 'pointerup' }, cancel: { name: 'pointercancel' } }, document)
  }
  static activators: Activators<PointerSensorOptions> = [
    {
      eventName: 'onPointerDown',
      handler: ({ nativeEvent: event }: { nativeEvent: PointerEvent }, { onActivation }) => {
        if (!event.isPrimary || event.button !== 0) return false
        onActivation?.({ event })
        return true
      },
    },
  ]
}
export type MouseSensorOptions = AbstractPointerSensorOptions
export type MouseSensorProps = SensorProps<MouseSensorOptions>
export class MouseSensor extends AbstractPointerSensor {
  constructor(props: MouseSensorProps) {
    super(props, { move: { name: 'mousemove' }, end: { name: 'mouseup' } }, document)
  }
  static activators: Activators<MouseSensorOptions> = [
    {
      eventName: 'onMouseDown',
      handler: ({ nativeEvent: event }: { nativeEvent: MouseEvent }, { onActivation }) => {
        if (event.button === 2) return false
        onActivation?.({ event })
        return true
      },
    },
  ]
}
export type TouchSensorOptions = AbstractPointerSensorOptions
export type TouchSensorProps = SensorProps<TouchSensorOptions>
/** Only fingers. With a delay, the page still scrolls with a quick gesture. */
export class TouchSensor extends AbstractPointerSensor {
  constructor(props: TouchSensorProps) {
    super(props, { move: { name: 'touchmove' }, end: { name: 'touchend' }, cancel: { name: 'touchcancel' } })
  }
  /** Safari only obeys preventDefault() when such a listener was there before the touch. */
  static setup(): () => void {
    const stay = () => {}
    window.addEventListener('touchmove', stay, { passive: false })
    return () => window.removeEventListener('touchmove', stay)
  }
  static activators: Activators<TouchSensorOptions> = [
    {
      eventName: 'onTouchStart',
      handler: ({ nativeEvent: event }: { nativeEvent: TouchEvent }, { onActivation }) => {
        if (event.touches.length > 1) return false
        onActivation?.({ event })
        return true
      },
    },
  ]
}
export interface KeyboardCodes {
  start: KeyboardEvent['code'][]
  cancel: KeyboardEvent['code'][]
  end: KeyboardEvent['code'][]
}
/** Where a key takes the element to. */
export type KeyboardCoordinateGetter = (event: KeyboardEvent, args: { active: UniqueIdentifier; currentCoordinates: Coordinates; context: SensorContext }) => Coordinates | undefined
export interface KeyboardSensorOptions {
  keyboardCodes?: KeyboardCodes
  coordinateGetter?: KeyboardCoordinateGetter
  scrollBehavior?: ScrollBehavior
  onActivation?: (props: { event: KeyboardEvent }) => void
}
export type KeyboardSensorProps = SensorProps<KeyboardSensorOptions>
const keys: KeyboardCodes = { start: [KeyboardCode.Space, KeyboardCode.Enter], cancel: [KeyboardCode.Esc], end: [KeyboardCode.Space, KeyboardCode.Enter, KeyboardCode.Tab] }
const arrows: Record<string, [axis: 'x' | 'y', sign: 1 | -1]> = { ArrowDown: ['y', 1], ArrowUp: ['y', -1], ArrowRight: ['x', 1], ArrowLeft: ['x', -1] }
export const defaultKeyboardCoordinateGetter: KeyboardCoordinateGetter = ({ code }, { currentCoordinates }) => {
  const arrow = arrows[code]
  return arrow && { ...currentCoordinates, [arrow[0]]: currentCoordinates[arrow[0]] + 25 * arrow[1] }
}
/** How far an element may scroll, and if it is at an end. */
function endsOf(element: Element) {
  const page = isWindowScroller(element)
  const most = { x: element.scrollWidth - (page ? innerWidth : element.clientWidth), y: element.scrollHeight - (page ? innerHeight : element.clientHeight) }
  return { most, before: { x: element.scrollLeft <= 0, y: element.scrollTop <= 0 }, after: { x: element.scrollLeft >= most.x, y: element.scrollTop >= most.y } }
}
const scrollerRect = (element: Element): ClientRect => {
  if (isWindowScroller(element)) return windowPlace()
  const { top, left, right, bottom } = element.getBoundingClientRect()
  return { top, left, right, bottom, width: element.clientWidth, height: element.clientHeight }
}
export class KeyboardSensor implements SensorInstance {
  autoScrollEnabled = false
  private first: Coordinates | undefined
  private readonly listeners = new Listeners()
  private done = false
  constructor(private readonly props: KeyboardSensorProps) {
    const node = props.activeNode.node.current
    if (node) showIfHidden(node)
    props.onStart(defaultCoordinates)
    this.listeners.add(window, 'resize', this.cancel)
    this.listeners.add(document, 'visibilitychange', this.cancel)
    // Not the key that started it.
    setTimeout(() => this.done || this.listeners.add(document, 'keydown', this.press))
  }
  private finish(event: Event, end: () => void) {
    event.preventDefault()
    this.done = true
    this.listeners.clear()
    end()
  }
  private cancel = (event: Event) => this.finish(event, this.props.onCancel)
  private press = (event: KeyboardEvent) => {
    const { active, context, options, onEnd, onMove } = this.props
    const { keyboardCodes = keys, coordinateGetter = defaultKeyboardCoordinateGetter, scrollBehavior: behavior = 'smooth' } = options
    if (keyboardCodes.end.includes(event.code)) return this.finish(event, onEnd)
    if (keyboardCodes.cancel.includes(event.code)) return this.cancel(event)
    const { collisionRect, scrollableAncestors } = context.current
    const now = collisionRect ? { x: collisionRect.left, y: collisionRect.top } : defaultCoordinates
    this.first ??= now
    const next = coordinateGetter(event, { active, context: context.current, currentCoordinates: now })
    if (!next) return
    const move = subtract(next, now)
    const scrolled = { x: 0, y: 0 }
    const [axis, sign] = arrows[event.code] ?? []
    if (axis && sign)
      for (const element of scrollableAncestors) {
        const { most, before, after } = endsOf(element)
        if (sign > 0 ? after[axis] : before[axis]) continue
        const place = scrollerRect(element)
        const [start, end, size] = axis === 'x' ? [place.left, place.right, place.width] : [place.top, place.bottom, place.height]
        // Outside the half that is in front.
        const kept = Math.min(sign > 0 ? end - size / 2 : end, Math.max(sign > 0 ? start : start + size / 2, next[axis]))
        if (kept === next[axis]) continue
        const [from, name] = axis === 'x' ? [element.scrollLeft, 'left'] : [element.scrollTop, 'top']
        const to = from + move[axis]
        const fits = sign > 0 ? to <= most[axis] : to >= 0
        // The scroll alone finds the new place.
        if (fits && !move[axis === 'x' ? 'y' : 'x']) return element.scrollTo({ [name]: to, behavior })
        scrolled[axis] = from - (fits ? to : sign > 0 ? most[axis] : 0)
        if (scrolled[axis]) element.scrollBy({ [name]: -scrolled[axis], behavior })
        break
      }
    event.preventDefault()
    onMove(add(subtract(next, this.first), scrolled))
  }
  static activators: Activators<KeyboardSensorOptions> = [
    {
      eventName: 'onKeyDown',
      handler: (event: { nativeEvent: KeyboardEvent; target: unknown; preventDefault: () => void }, { keyboardCodes = keys, onActivation }, { active }) => {
        if (!keyboardCodes.start.includes(event.nativeEvent.code)) return false
        const activator = active.activatorNode.current
        // A button inside the element has its own use for the key.
        if (activator && event.target !== activator) return false
        event.preventDefault()
        onActivation?.({ event: event.nativeEvent })
        return true
      },
    },
  ]
}
const defaultSensors: SensorDescriptor<Any>[] = [{ sensor: PointerSensor, options: {} }, { sensor: KeyboardSensor, options: {} }]

// ---- options
export type MeasuringFunction = (node: HTMLElement) => ClientRect
export enum MeasuringStrategy {
  Always = 0,
  BeforeDragging = 1,
  WhileDragging = 2,
}
export enum MeasuringFrequency {
  Optimized = 'optimized',
}
export interface DraggableMeasuring {
  measure: MeasuringFunction
}
export interface DroppableMeasuring extends DraggableMeasuring {
  strategy: MeasuringStrategy
  /** 'optimized', or measures again each so many milliseconds. */
  frequency: MeasuringFrequency | number
}
export interface MeasuringConfiguration {
  draggable?: Partial<DraggableMeasuring>
  droppable?: Partial<DroppableMeasuring>
  dragOverlay?: Partial<DraggableMeasuring>
}
export enum AutoScrollActivator {
  Pointer = 0,
  DraggableRect = 1,
}
export enum TraversalOrder {
  TreeOrder = 0,
  ReversedTreeOrder = 1,
}
export interface AutoScrollOptions {
  acceleration?: number
  activator?: AutoScrollActivator
  canScroll?: (element: Element) => boolean
  enabled?: boolean
  interval?: number
  layoutShiftCompensation?: boolean | { x: boolean; y: boolean }
  order?: TraversalOrder
  /** The part of the element, from 0 to 1, where it scrolls. */
  threshold?: { x: number; y: number }
}
interface DragEventBase {
  activatorEvent: Event
  active: Active
  collisions: Collision[] | null
  delta: Translate
  over: Over | null
}
export interface DragAbortEvent {
  id: UniqueIdentifier
}
export interface DragPendingEvent {
  id: UniqueIdentifier
  constraint: PointerActivationConstraint
  initialCoordinates: Coordinates
  offset?: Coordinates | undefined
}
export type DragStartEvent = Pick<DragEventBase, 'active' | 'activatorEvent'>
export type DragMoveEvent = DragEventBase
export type DragOverEvent = DragEventBase
export type DragEndEvent = DragEventBase
export type DragCancelEvent = DragEventBase
export interface DndMonitorListener {
  onDragAbort?: ((event: DragAbortEvent) => void) | undefined
  onDragPending?: ((event: DragPendingEvent) => void) | undefined
  onDragStart?: ((event: DragStartEvent) => void) | undefined
  onDragMove?: ((event: DragMoveEvent) => void) | undefined
  onDragOver?: ((event: DragOverEvent) => void) | undefined
  onDragEnd?: ((event: DragEndEvent) => void) | undefined
  onDragCancel?: ((event: DragCancelEvent) => void) | undefined
}
export type CancelDrop = (args: DragEndEvent) => boolean | Promise<boolean>
export interface Announcements {
  onDragStart: (args: { active: Active }) => string | undefined
  onDragMove?: (args: { active: Active; over: Over | null }) => string | undefined
  onDragOver: (args: { active: Active; over: Over | null }) => string | undefined
  onDragEnd: (args: { active: Active; over: Over | null }) => string | undefined
  onDragCancel: (args: { active: Active; over: Over | null }) => string | undefined
}
export interface ScreenReaderInstructions {
  draggable: string
}
export const defaultScreenReaderInstructions: ScreenReaderInstructions = {
  draggable: `
    To pick up a draggable item, press the space bar.
    While dragging, use the arrow keys to move the item.
    Press space again to drop the item in its new position, or press escape to cancel.
  `,
}
export const defaultAnnouncements: Announcements = {
  onDragStart: ({ active }) => `Picked up draggable item ${active.id}.`,
  onDragOver: ({ active, over }) => (over ? `Draggable item ${active.id} was moved over droppable area ${over.id}.` : `Draggable item ${active.id} is no longer over a droppable area.`),
  onDragEnd: ({ active, over }) => (over ? `Draggable item ${active.id} was dropped over droppable area ${over.id}` : `Draggable item ${active.id} was dropped.`),
  onDragCancel: ({ active }) => `Dragging was cancelled. Draggable item ${active.id} was dropped.`,
}
const portuguese: Announcements & ScreenReaderInstructions = {
  draggable: 'Para pegar um item, aperte espaço. Use as setas para mover. Aperte espaço de novo para soltar, ou Esc para cancelar.',
  onDragStart: ({ active }) => `Item ${active.id} na mão.`,
  onDragOver: ({ active, over }) => (over ? `Item ${active.id} sobre ${over.id}.` : `Item ${active.id} fora de um lugar para soltar.`),
  onDragEnd: ({ active, over }) => (over ? `Item ${active.id} solto em ${over.id}.` : `Item ${active.id} solto.`),
  onDragCancel: ({ active }) => `Cancelado. Item ${active.id} de volta ao lugar.`,
}
export interface AccessibilityOptions {
  announcements?: Announcements | undefined
  /** Where the texts for screen readers go. */
  container?: Element | undefined
  /** Gives the focus back after the keyboard moved an element. */
  restoreFocus?: boolean | undefined
  screenReaderInstructions?: ScreenReaderInstructions | undefined
}
export interface DragAreaOptions extends DndMonitorListener {
  accessibility?: AccessibilityOptions | undefined
  autoScroll?: boolean | AutoScrollOptions | undefined
  /** With true, the element goes back. */
  cancelDrop?: CancelDrop | undefined
  collisionDetection?: CollisionDetection | undefined
  measuring?: MeasuringConfiguration | undefined
  modifiers?: Modifiers | undefined
  sensors?: SensorDescriptor<Any>[] | undefined
}

// ---- one place where things are dragged
export interface DragState {
  activatorEvent: Event | null
  active: Active | null
  activeNode: HTMLElement | null
  activeNodeRect: ClientRect | null
  collisions: Collision[] | null
  collisionRect: ClientRect | null
  containerNodeRect: ClientRect | null
  draggingNodeRect: ClientRect | null
  droppableRects: RectMap
  over: Over | null
  overlayNodeRect: ClientRect | null
  scrollableAncestors: Element[]
  scrollableAncestorRects: ClientRect[]
  scrollAdjustedTranslate: Translate | null
  /** Where the element of the page goes. */
  transform: Transform
  /** Without the limits of the overlay itself. */
  modified: Transform
  windowRect: ClientRect | null
}
const still: Transform = { x: 0, y: 0, scaleX: 1, scaleY: 1 }
const idle = (): DragState => ({
  activatorEvent: null, active: null, activeNode: null, activeNodeRect: null, collisions: null, collisionRect: null, containerNodeRect: null, draggingNodeRect: null, droppableRects: new Map(),
  over: null, overlayNodeRect: null, scrollableAncestors: [], scrollableAncestorRects: [], scrollAdjustedTranslate: null, transform: still, modified: still, windowRect: null,
})
let count = 0
export class DragArea {
  options: DragAreaOptions = {}
  readonly draggables: DraggableNodes = new Map()
  readonly droppables = new DroppableContainers()
  readonly monitors = new Set<DndMonitorListener>()
  now: DragState = idle()
  overlay: { nodeRef: Ref<HTMLElement | null>; rect: ClientRect | null } = { nodeRef: { current: null }, rect: null }
  /** Measures are waiting. */
  measuringScheduled = false
  private readonly watchers = new Set<() => void>()
  private readonly rects: Active['rect'] = { current: { initial: null, translated: null } }
  private readonly listeners = new Listeners()
  /** The element that a sensor has, also while it waits to start. */
  private held: UniqueIdentifier | null = null
  private sensor: SensorInstance | null = null
  private phase: 'idle' | 'starting' | 'on' = 'idle'
  private origin: Coordinates = defaultCoordinates
  private translate: Coordinates = defaultCoordinates
  /** Before anything moved, and the first one that was measured. */
  private before: ClientRect | null = null
  private first: ClientRect | null = null
  private overId: UniqueIdentifier | null = null
  /** The places to measure again. With none, all. */
  private queue: UniqueIdentifier[] | null = null
  private scrollStart = new Map<Element, Coordinates>()
  private scrollMeasured = new Map<Element, Coordinates>()
  private activeAncestors: Element[] = []
  private ancestorsOf: Element | null = null
  private waiting = false
  private observers: { disconnect: () => void }[] = []
  private readonly sizes = new Map<Element, () => void>()
  private sizeObserver: ResizeObserver | undefined
  private compensated = false
  private stopScroll: ReturnType<typeof setInterval> | undefined
  private speed: Coordinates = defaultCoordinates
  private scroller: Element | undefined
  private wants = { x: { before: false, after: false }, y: { before: false, after: false } }
  private frequent: ReturnType<typeof setTimeout> | undefined
  readonly descriptionId: string
  /** draws: the page changes later, and who draws it calls settled(). */
  constructor(id?: string, private readonly draws = false) {
    this.descriptionId = id ?? 'DndDescribedBy-' + count++
  }
  subscribe = (run: () => void): (() => void) => {
    this.watchers.add(run)
    return () => void this.watchers.delete(run)
  }
  private emit() {
    for (const run of [...this.watchers]) run()
    if (!this.draws) this.settled()
  }
  private tell<K extends keyof DndMonitorListener>(name: K, event: Any) {
    ;(this.options[name] as ((event: Any) => void) | undefined)?.(event)
    for (const monitor of [...this.monitors]) (monitor[name] as ((event: Any) => void) | undefined)?.(event)
    this.announce(name, event)
  }
  get measuring(): { draggable: DraggableMeasuring; droppable: DroppableMeasuring; dragOverlay: DraggableMeasuring } {
    const { draggable, droppable, dragOverlay } = this.options.measuring ?? {}
    return {
      draggable: { measure: measureStill, ...draggable },
      droppable: { measure: measureStill, strategy: MeasuringStrategy.WhileDragging, frequency: MeasuringFrequency.Optimized, ...droppable },
      dragOverlay: { measure: getClientRect as MeasuringFunction, ...dragOverlay },
    }
  }

  // ---- who takes part
  addDraggable(node: DraggableNode): () => void {
    this.draggables.set(node.id, node)
    if (this.held === node.id) this.later()
    return () => {
      if (this.draggables.get(node.id)?.key === node.key) this.draggables.delete(node.id)
    }
  }
  addDroppable(place: DroppableContainer): () => void {
    this.droppables.set(place.id, place)
    this.measure()
    return () => {
      if (this.droppables.get(place.id)?.key !== place.key) return
      this.droppables.delete(place.id)
      this.measure()
    }
  }
  setDisabled(place: DroppableContainer, disabled: boolean) {
    if (place.disabled === disabled) return
    place.disabled = disabled
    this.measure()
  }
  /** The events that start it, for the element or its handle. */
  listenersFor(id: UniqueIdentifier, sensors: SensorDescriptor<Any>[] = this.options.sensors ?? defaultSensors): Record<string, (event: Any) => void> {
    const all: Record<string, ((event: Any) => void)[]> = {}
    for (const { sensor, options } of sensors)
      for (const { eventName, handler } of sensor.activators)
        (all[eventName] ??= []).push((event) => {
          const native = event.nativeEvent as Event & { dndKit?: object }
          const activeNode = this.draggables.get(id)
          if (this.held !== null || !activeNode || native.dndKit || native.defaultPrevented) return
          if (handler(event, options, { active: activeNode }) !== true) return
          // Another area around this one does not start too.
          native.dndKit = { capturedBy: sensor }
          this.held = id
          this.take(sensor, options, activeNode, native)
        })
    return Object.fromEntries(Object.entries(all).map(([name, runs]) => [name, (event: Any) => runs.forEach((run) => run(event.nativeEvent ? event : { nativeEvent: event, target: event.target, preventDefault: () => event.preventDefault() }))]))
  }
  private take(sensor: Sensor<Any>, options: object, activeNode: DraggableNode, event: Event) {
    const { id } = activeNode
    const area = this
    this.sensor = new sensor({
      active: id,
      activeNode,
      event,
      options,
      context: { get current() { return area.context } },
      onAbort: () => this.tell('onDragAbort', { id }),
      onPending: (_id, constraint, initialCoordinates, offset) => this.tell('onDragPending', { id, constraint, initialCoordinates, offset }),
      onStart: (origin) => this.start(id, origin, event),
      onMove: (place) => {
        if (this.phase === 'idle') return
        const next = subtract(place, this.origin)
        this.intend(next)
        this.translate = next
        if (this.phase === 'on') this.compute()
      },
      onEnd: () => void this.end('onDragEnd'),
      onCancel: () => void this.end('onDragCancel'),
    })
  }
  get context(): SensorContext {
    const { now, draggables: draggableNodes, droppables: droppableContainers } = this
    return { ...now, draggableNodes, droppableContainers, draggingNode: this.overlay.nodeRef.current ?? now.activeNode }
  }

  // ---- from the start to the end
  private start(id: UniqueIdentifier, origin: Coordinates, activatorEvent: Event) {
    const node = this.draggables.get(id)
    if (!node) return
    const active: Active = { id, data: node.data, rect: this.rects }
    this.rects.current = { initial: null, translated: null }
    this.before = node.node.current && this.measuring.draggable.measure(node.node.current)
    this.tell('onDragStart', { activatorEvent, active })
    this.phase = 'starting'
    this.origin = origin
    this.translate = defaultCoordinates
    this.now = { ...idle(), active, activatorEvent, activeNode: node.node.current }
    this.emit()
    // Nothing was drawn, as when no element of the page follows it.
    if (this.draws) this.later()
  }
  /** What an item asks may move another one, and so on: after some times, only once in each frame. */
  private turns = 0
  private later() {
    if (this.waiting || this.phase === 'idle') return
    this.waiting = true
    const run = () => {
      this.waiting = false
      this.settled()
    }
    if (this.turns++ > 20) {
      requestAnimationFrame(run)
      return
    }
    if (this.turns === 1) requestAnimationFrame(() => (this.turns = 0))
    queueMicrotask(run)
  }
  /** The options changed. */
  again() {
    if (this.phase === 'on') this.compute()
  }
  /** Another element of the page shows this item. */
  changed(id: UniqueIdentifier) {
    if (this.now.active?.id === id) this.later()
  }
  /** The page shows the last state. */
  settled = (): void => {
    if (this.phase === 'idle') return
    const { active } = this.now
    const el = this.draggables.get(active!.id)?.node.current ?? this.now.activeNode
    if (this.phase === 'starting') {
      if (!el) return
      const { measure } = this.measuring.draggable
      this.phase = 'on'
      this.compensate(el, measure)
      this.first = null
      this.now = { ...this.now, activeNode: el }
      this.measureActive(el, true)
      this.watch(el)
      this.queue = []
      this.compute()
      return
    }
    const other = el && el !== this.now.activeNode
    if (other) {
      this.now = { ...this.now, activeNode: el }
      this.measureActive(el, true)
      this.watch(el)
    }
    if (other || this.queue) this.compute()
  }
  /** The first drawing may move the page. */
  private compensate(el: HTMLElement, measure: MeasuringFunction) {
    const { autoScroll } = this.options
    const wanted = (typeof autoScroll === 'object' ? autoScroll.layoutShiftCompensation : undefined) ?? true
    const { x, y } = typeof wanted === 'object' ? wanted : { x: wanted, y: wanted }
    if (this.compensated || !this.before || !el.isConnected) return
    this.compensated = true
    const after = measure(el)
    const move = { left: x ? after.left - this.before.left : 0, top: y ? after.top - this.before.top : 0 }
    if (move.left || move.top) getScrollableAncestors(el, 1)[0]?.scrollBy(move)
  }
  private measureActive(el: HTMLElement, force = false) {
    if (!el.isConnected) return
    const rect = this.measuring.draggable.measure(el)
    if (!force && sameRect(rect, this.now.activeNodeRect)) return
    this.first ??= rect
    this.activeAncestors = getScrollableAncestors(el)
    this.scrollMeasured = new Map(this.activeAncestors.map((one) => [one, scrollOf(one)]))
    const parent = el.parentElement
    this.now = { ...this.now, activeNodeRect: rect, containerNodeRect: parent && liveRect(getClientRect(parent), parent) }
  }
  private watch(el: HTMLElement) {
    for (const observer of this.observers.splice(0)) observer.disconnect()
    this.listeners.clear()
    const again = () => {
      const last = this.now.activeNodeRect
      if (this.phase !== 'on' || !this.now.activeNode) return
      this.measureActive(this.now.activeNode)
      if (last !== this.now.activeNodeRect) this.compute()
    }
    const size = new ResizeObserver(again)
    size.observe(el)
    const page = new MutationObserver((records) => {
      const node = this.now.activeNode
      if (records.some(({ target }) => node && target.contains(node))) again()
    })
    page.observe(document.body, { childList: true, subtree: true })
    this.observers.push(size, page)
    this.listeners.add(
      document,
      'scroll',
      ({ target }: Event) => {
        const element = target === document ? document.scrollingElement : (target as Element)
        if (element && (this.now.scrollableAncestors.includes(element) || this.activeAncestors.includes(element))) this.compute()
      },
      { capture: true, passive: true },
    )
  }
  /** Measures the places again, or only some of them. */
  measure = (ids: UniqueIdentifier[] = []): void => {
    if (this.phase === 'idle' || this.measuring.droppable.strategy === MeasuringStrategy.BeforeDragging) return
    this.queue = this.queue && (!this.queue.length || !ids.length) ? [] : [...new Set([...(this.queue ?? []), ...ids])]
    this.measuringScheduled = true
    this.later()
  }
  private measured(): RectMap {
    if (!this.queue) return this.now.droppableRects
    const { queue } = this
    const { measure } = this.measuring.droppable
    this.queue = null
    this.measuringScheduled = false
    const rects: RectMap = new Map()
    for (const place of this.droppables.getEnabled()) {
      const el = place.node.current
      if (!queue.length || queue.includes(place.id) || !place.rect.current) place.rect.current = el && liveRect(measure(el), el)
      if (place.rect.current) rects.set(place.id, place.rect.current)
    }
    return rects
  }
  private compute() {
    const { options, translate } = this
    const { now, overlay } = this
    const { active, activatorEvent, activeNode, activeNodeRect } = now
    if (!active || !activeNodeRect) return
    const droppableRects = this.measured()
    const over = now.over
    const follows = !!(overlay.nodeRef.current && overlay.rect)
    const draggingNodeRect = overlay.rect ?? activeNodeRect
    const jump = follows || !this.first ? defaultCoordinates : { x: activeNodeRect.left - this.first.left, y: activeNodeRect.top - this.first.top }
    let { scrollableAncestors, scrollableAncestorRects } = now
    const near = this.droppables.getNodeFor(over?.id) ?? activeNode
    if (near && near !== this.ancestorsOf && (!this.ancestorsOf || near.parentNode !== this.ancestorsOf.parentNode)) {
      scrollableAncestors = getScrollableAncestors(near)
      scrollableAncestorRects = scrollableAncestors.map((one) => (isWindowScroller(one) ? windowPlace() : liveRect(getClientRect(one), one)))
      for (const one of scrollableAncestors) if (!this.scrollStart.has(one)) this.scrollStart.set(one, scrollOf(one))
    }
    this.ancestorsOf = near
    const windowRect = now.windowRect ?? windowPlace()
    const modified = applyModifiers(options.modifiers, {
      transform: { ...subtract(translate, jump), scaleX: 1, scaleY: 1 }, activatorEvent, active, activeNodeRect, containerNodeRect: now.containerNodeRect, draggingNodeRect, over,
      overlayNodeRect: overlay.rect, scrollableAncestors, scrollableAncestorRects, windowRect,
    })
    const scrolled = (since: Map<Element, Coordinates>) => [...since].reduce((sum, [one, start]) => add(sum, subtract(scrollOf(one), start)), defaultCoordinates)
    const moved = { x: modified.x, y: modified.y }
    const delta = add(moved, scrolled(new Map([...this.scrollStart].filter(([one]) => scrollableAncestors.includes(one)))))
    const collisionRect = moveRect(draggingNodeRect, modified)
    const start = activatorEvent && getEventCoordinates(activatorEvent)
    const pointerCoordinates = start && add(start, translate)
    const collisions = (options.collisionDetection ?? rectIntersection)({ active, collisionRect, droppableRects, droppableContainers: this.droppables.getEnabled(), pointerCoordinates })
    const applied = follows ? moved : add(moved, scrolled(this.scrollMeasured))
    const size = over?.rect
    const transform = { ...applied, scaleX: size && activeNodeRect.width ? size.width / activeNodeRect.width : 1, scaleY: size && activeNodeRect.height ? size.height / activeNodeRect.height : 1 }
    this.rects.current = { initial: draggingNodeRect, translated: collisionRect }
    const last = now.scrollAdjustedTranslate
    this.now = { ...now, droppableRects, scrollableAncestors, scrollableAncestorRects, windowRect, modified, collisionRect, collisions, scrollAdjustedTranslate: delta, draggingNodeRect, overlayNodeRect: overlay.rect, transform }
    const event = () => ({ active, activatorEvent, collisions, delta, over: this.now.over })
    if ((last ?? defaultCoordinates).x !== delta.x || (last ?? defaultCoordinates).y !== delta.y) this.tell('onDragMove', event())
    // An answer to the movement may have ended it.
    if (this.now.active !== active) return
    const overId = getFirstCollision(collisions, 'id')
    if (overId !== this.overId) {
      this.overId = overId
      const place = overId === null ? undefined : this.droppables.get(overId)
      const rect = place?.rect.current
      const next = place && rect ? { id: place.id, rect, data: place.data, disabled: place.disabled } : null
      this.now = { ...this.now, over: next, transform: { ...transform, scaleX: rect && activeNodeRect.width ? rect.width / activeNodeRect.width : 1, scaleY: rect && activeNodeRect.height ? rect.height / activeNodeRect.height : 1 } }
      this.tell('onDragOver', event())
    }
    this.scroll(pointerCoordinates, collisionRect)
    const { frequency } = this.measuring.droppable
    if (typeof frequency === 'number' && !this.frequent)
      this.frequent = setTimeout(() => {
        this.frequent = undefined
        this.measure()
      }, frequency)
    this.emit()
  }
  private async end(name: 'onDragEnd' | 'onDragCancel') {
    const { active, activatorEvent, collisions, over, scrollAdjustedTranslate: delta } = this.now
    const event = active && delta ? { activatorEvent, active, collisions, delta, over } : null
    let kind = name
    if (event && kind === 'onDragEnd' && this.options.cancelDrop && (await this.options.cancelDrop(event as DragEndEvent))) kind = 'onDragCancel'
    this.held = null
    this.sensor = null
    if (this.phase === 'idle') return
    this.clear()
    if (event) this.tell(kind, event)
    this.emit()
    if (active && isKeyboardEvent(activatorEvent) && this.options.accessibility?.restoreFocus !== false) this.refocus(active.id, activatorEvent)
  }
  private clear() {
    this.phase = 'idle'
    this.now = idle()
    this.overId = null
    this.queue = null
    this.measuringScheduled = false
    this.compensated = false
    this.ancestorsOf = null
    this.scrollStart.clear()
    this.listeners.clear()
    for (const observer of this.observers.splice(0)) observer.disconnect()
    clearTimeout(this.frequent)
    this.frequent = undefined
    this.wants = { x: { before: false, after: false }, y: { before: false, after: false } }
    this.stop()
  }
  private refocus(id: UniqueIdentifier, event: Event) {
    if (document.activeElement === event.target) return
    requestAnimationFrame(() => {
      const node = this.draggables.get(id)
      for (const el of [node?.activatorNode.current, node?.node.current]) {
        const target = el && findFirstFocusableNode(el)
        if (target) return target.focus()
      }
    })
  }
  /** The element that shows what is being dragged. */
  setOverlay = (element: HTMLElement | null): void => {
    this.overlaySize?.disconnect()
    this.overlay = { nodeRef: { current: element }, rect: null }
    if (!element) return
    const node = measurable(element)
    const { measure } = this.measuring.dragOverlay
    this.overlay.rect = measure(node)
    this.overlaySize = new ResizeObserver(() => {
      const { rect } = this.overlay
      const { width, height } = measure(node)
      if (!rect || (rect.width === width && rect.height === height)) return
      this.overlay = { ...this.overlay, rect: rectOf(rect.left, rect.top, width, height) }
      if (this.phase === 'on') this.compute()
    })
    this.overlaySize.observe(node)
    if (this.phase === 'on') queueMicrotask(() => this.phase === 'on' && this.compute())
  }
  private overlaySize: ResizeObserver | undefined
  /** Another size of a place moves the ones after it. */
  observe(element: Element, run: () => void): () => void {
    this.sizeObserver ??= new ResizeObserver((entries) => {
      for (const { target } of entries) this.sizes.get(target)?.()
    })
    let first = true
    this.sizes.set(element, () => {
      if (!first && this.phase !== 'idle') run()
      first = false
    })
    this.sizeObserver.observe(element)
    return () => {
      this.sizes.delete(element)
      this.sizeObserver?.unobserve(element)
    }
  }

  // ---- near an edge, the page scrolls
  private intend(next: Coordinates) {
    for (const axis of ['x', 'y'] as const) {
      if (next[axis] > this.translate[axis]) this.wants[axis].after = true
      if (next[axis] < this.translate[axis]) this.wants[axis].before = true
    }
  }
  private stop() {
    clearInterval(this.stopScroll)
    this.stopScroll = undefined
    this.scroller = undefined
  }
  private scroll(pointer: Coordinates | null, dragged: ClientRect) {
    const { autoScroll = true } = this.options
    const { acceleration = 10, activator = AutoScrollActivator.Pointer, canScroll, enabled = true, interval = 5, order = TraversalOrder.TreeOrder, threshold = { x: 0.2, y: 0.2 } } = typeof autoScroll === 'object' ? autoScroll : { enabled: autoScroll }
    const rect = activator === AutoScrollActivator.DraggableRect ? dragged : pointer && rectOf(pointer.x, pointer.y, 0, 0)
    if (!enabled || this.sensor?.autoScrollEnabled === false || !rect) return this.stop()
    const { scrollableAncestors: all, scrollableAncestorRects: rects } = this.now
    for (const element of order === TraversalOrder.TreeOrder ? [...all].reverse() : all) {
      const place = rects[all.indexOf(element)]
      if (!place || canScroll?.(element) === false) continue
      const { before, after } = endsOf(element)
      const speed = { x: 0, y: 0 }
      for (const [axis, from, to, size] of [['x', 'left', 'right', 'width'], ['y', 'top', 'bottom', 'height']] as const) {
        const edge = place[size] * threshold[axis]
        const [start, end] = [place[from] + edge, place[to] - edge]
        if (this.wants[axis].before && !before[axis] && rect[from] <= start) speed[axis] = (-acceleration * (start - rect[from])) / edge
        else if (this.wants[axis].after && !after[axis] && rect[to] >= end) speed[axis] = (acceleration * (rect[to] - end)) / edge
      }
      if (!speed.x && !speed.y) continue
      this.speed = speed
      this.scroller = element
      this.stopScroll ??= setInterval(() => this.scroller?.scrollBy(this.speed.x, this.speed.y), interval)
      return
    }
    this.stop()
  }

  // ---- screen readers
  /** Where the announcements go. */
  region: HTMLElement | null = null
  private announce(name: keyof DndMonitorListener, event: Any) {
    const texts = this.options.accessibility?.announcements ?? (document.documentElement.lang.startsWith('pt') ? portuguese : defaultAnnouncements)
    const text = (texts as Record<string, Any>)[name]?.(event)
    if (this.region && typeof text === 'string') this.region.textContent = text
  }
  get help(): string {
    return (this.options.accessibility?.screenReaderInstructions ?? (document.documentElement.lang.startsWith('pt') ? portuguese : defaultScreenReaderInstructions)).draggable
  }
  /** Starts to work. The answer stops it. */
  mount(): () => void {
    const stops = [...new Set((this.options.sensors ?? defaultSensors).map(({ sensor }) => sensor))].map((sensor) => sensor.setup?.())
    return () => {
      for (const stop of stops) stop?.()
      this.overlaySize?.disconnect()
      this.held = null
      if (this.phase !== 'idle') this.clear()
    }
  }
}
/** Only for screen readers. */
export const hiddenLook = { position: 'fixed', top: 0, left: 0, width: 1, height: 1, margin: -1, border: 0, padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', clipPath: 'inset(100%)', whiteSpace: 'nowrap' } as const

// ---- what is dragged goes to its place
export type DropAnimationSideEffects = (args: DropAnimationArguments) => (() => void) | undefined
interface DropAnimationArguments {
  active: { id: UniqueIdentifier; data: DataRef; node: HTMLElement; rect: ClientRect }
  dragOverlay: { node: HTMLElement; rect: ClientRect }
  draggableNodes: DraggableNodes
  droppableContainers: DroppableContainers
  measuringConfiguration: DragArea['measuring']
}
export type DropAnimationFunctionArguments = DropAnimationArguments & { transform: Transform }
export type DropAnimationFunction = (args: DropAnimationFunctionArguments) => Promise<void> | undefined
export type DropAnimationKeyframeResolver = (args: DropAnimationArguments & { transform: { initial: Transform; final: Transform } }) => Keyframe[]
export interface DropAnimationOptions {
  duration?: number
  easing?: string
  keyframes?: DropAnimationKeyframeResolver
  sideEffects?: DropAnimationSideEffects | null
}
export type DropAnimation = DropAnimationFunction | DropAnimationOptions
type Look = Record<string, string | undefined>
/** Another look while it goes back. */
export const defaultDropAnimationSideEffects =
  ({ styles, className }: { className?: { active?: string; dragOverlay?: string }; styles?: { active?: Look; dragOverlay?: Look } }): DropAnimationSideEffects =>
  ({ active, dragOverlay }) => {
    const before: Look = {}
    for (const [key, value] of Object.entries(styles?.active ?? {}))
      if (value !== undefined) {
        before[key] = active.node.style.getPropertyValue(key)
        active.node.style.setProperty(key, value)
      }
    for (const [key, value] of Object.entries(styles?.dragOverlay ?? {})) if (value !== undefined) dragOverlay.node.style.setProperty(key, value)
    if (className?.active) active.node.classList.add(className.active)
    if (className?.dragOverlay) dragOverlay.node.classList.add(className.dragOverlay)
    return () => {
      for (const key in before) active.node.style.setProperty(key, before[key]!)
      if (className?.active) active.node.classList.remove(className.active)
    }
  }
export const defaultDropAnimation: Required<DropAnimationOptions> = {
  duration: 250,
  easing: 'ease',
  keyframes: ({ transform: { initial, final } }) => [{ transform: CSS.Transform.toString(initial)! }, { transform: CSS.Transform.toString(final)! }],
  sideEffects: /* @__PURE__ */ defaultDropAnimationSideEffects({ styles: { active: { opacity: '0' } } }),
}
/** node: the copy that followed the pointer. */
export async function dropInPlace(area: DragArea, id: UniqueIdentifier, node: HTMLElement, config: DropAnimation | null | undefined): Promise<void> {
  const item = area.draggables.get(id)
  const el = item?.node.current
  const transform = parts(getComputedStyle(node).transform)
  if (config === null || !item || !el || !transform) return
  const { draggable, dragOverlay } = area.measuring
  showIfHidden(el, draggable.measure)
  const args: DropAnimationArguments = {
    active: { id, data: item.data, node: el, rect: draggable.measure(el) }, dragOverlay: { node, rect: dragOverlay.measure(measurable(node)) },
    draggableNodes: area.draggables, droppableContainers: area.droppables, measuringConfiguration: area.measuring,
  }
  if (typeof config === 'function') return config({ ...args, transform })
  const { duration, easing, keyframes, sideEffects } = { ...defaultDropAnimation, ...config }
  if (!duration) return
  const [from, to] = [args.dragOverlay.rect, args.active.rect]
  const final = {
    x: transform.x - (from.left - to.left), y: transform.y - (from.top - to.top),
    scaleX: transform.scaleX === 1 ? 1 : (to.width * transform.scaleX) / from.width, scaleY: transform.scaleY === 1 ? 1 : (to.height * transform.scaleY) / from.height,
  }
  const frames = keyframes({ ...args, transform: { initial: transform, final } })
  if (JSON.stringify(frames[0]) === JSON.stringify(frames.at(-1))) return
  const clean = sideEffects?.(args)
  await node.animate(frames, { duration, easing, fill: 'forwards' }).finished.catch(noop)
  clean?.()
}
export function overlayStyle(rect: ClientRect, transform: Transform, activatorEvent: Event | null, adjustScale = false): Record<string, string | number> {
  const point = adjustScale && activatorEvent ? getEventCoordinates(activatorEvent) : null
  return {
    position: 'fixed', touchAction: 'none', width: rect.width, height: rect.height, top: rect.top, left: rect.left,
    transform: CSS.Transform.toString(adjustScale ? transform : { ...transform, scaleX: 1, scaleY: 1 })!,
    ...(adjustScale && activatorEvent && { transformOrigin: point ? `${((point.x - rect.left) / rect.width) * 100}% ${((point.y - rect.top) / rect.height) * 100}%` : '0 0' }),
  }
}

// ---- lists
/** The same list, with one item in another place. */
export function arrayMove<T>(array: T[], from: number, to: number): T[] {
  const next = array.slice()
  next.splice(to < 0 ? next.length + to : to, 0, next.splice(from, 1)[0]!)
  return next
}
export function arraySwap<T>(array: T[], from: number, to: number): T[] {
  const next = array.slice()
  next[from] = array[to]!
  next[to] = array[from]!
  return next
}
export interface SortableData {
  sortable: { containerId: UniqueIdentifier; items: UniqueIdentifier[]; index: number }
}
export function hasSortableData<T extends Active | Over | DraggableNode | DroppableContainer>(entry: T | null | undefined): entry is T & { data: { current: Data<SortableData> } } {
  const own = entry?.data.current?.sortable
  return !!own && typeof own === 'object' && 'containerId' in own && 'items' in own && 'index' in own
}
export type SortingStrategy = (args: { activeNodeRect: ClientRect | null; activeIndex: number; index: number; rects: ClientRect[]; overIndex: number }) => Transform | null
const line =
  (axis: 'x' | 'y', from: 'left' | 'top', size: 'width' | 'height'): SortingStrategy =>
  ({ rects, activeNodeRect, activeIndex, overIndex, index }) => {
    const active = rects[activeIndex] ?? activeNodeRect
    if (!active) return null
    const to = (move: number) => ({ ...still, [axis]: move })
    if (index === activeIndex) {
      const over = rects[overIndex]
      if (!over) return null
      return to(activeIndex < overIndex ? over[from] + over[size] - (active[from] + active[size]) : over[from] - active[from])
    }
    const [before, own, after] = [rects[index - 1], rects[index], rects[index + 1]]
    const start = own && before ? own[from] - (before[from] + before[size]) : undefined
    const end = own && after ? after[from] - (own[from] + own[size]) : undefined
    const gap = (activeIndex < index ? (start ?? end) : (end ?? start)) ?? 0
    if (index > activeIndex && index <= overIndex) return to(-active[size] - gap)
    if (index < activeIndex && index >= overIndex) return to(active[size] + gap)
    return still
  }
export const verticalListSortingStrategy: SortingStrategy = /* @__PURE__ */ line('y', 'top', 'height')
export const horizontalListSortingStrategy: SortingStrategy = /* @__PURE__ */ line('x', 'left', 'width')
const between = (from: ClientRect | undefined, to: ClientRect | undefined): Transform | null => (from && to ? { x: to.left - from.left, y: to.top - from.top, scaleX: to.width / from.width, scaleY: to.height / from.height } : null)
/** Lines and columns. */
export const rectSortingStrategy: SortingStrategy = ({ rects, activeIndex, overIndex, index }) => between(rects[index], arrayMove(rects, overIndex, activeIndex)[index])
/** The two change places, and the others stay. */
export const rectSwappingStrategy: SortingStrategy = ({ rects, activeIndex, overIndex, index }) => (index === activeIndex ? between(rects[index], rects[overIndex]) : index === overIndex ? between(rects[index], rects[activeIndex]) : null)
/** The arrows go from one item to the next one. */
export const sortableKeyboardCoordinates: KeyboardCoordinateGetter = (event, { context: { active, collisionRect, droppableRects, droppableContainers, over, scrollableAncestors } }) => {
  const [axis, sign] = arrows[event.code] ?? []
  if (!axis || !sign) return
  event.preventDefault()
  if (!active || !collisionRect) return
  const from = axis === 'x' ? 'left' : 'top'
  const ahead = droppableContainers.getEnabled().filter(({ id }) => {
    const rect = droppableRects.get(id)
    return rect && sign * (rect[from] - collisionRect[from]) > 0
  })
  const near = closestCorners({ active, collisionRect, droppableRects, droppableContainers: ahead, pointerCoordinates: null })
  const id = near[0] && near[0].id === over?.id && near.length > 1 ? near[1]!.id : near[0]?.id
  const [mine, next] = [droppableContainers.get(active.id), id === undefined ? undefined : droppableContainers.get(id)]
  const rect = next && droppableRects.get(next.id)
  if (!next?.node.current || !rect || !mine) return
  const around = getScrollableAncestors(next.node.current)
  const together = hasSortableData(mine) && hasSortableData(next) && mine.data.current.sortable.containerId === next.data.current.sortable.containerId
  // Going down, the ends are together, and not the starts.
  const after = together && mine.data.current!.sortable.index < next.data.current!.sortable.index && !around.some((one, i) => scrollableAncestors[i] !== one)
  const offset = after ? { x: collisionRect.width - rect.width, y: collisionRect.height - rect.height } : defaultCoordinates
  return offset.x && offset.y ? { x: rect.left, y: rect.top } : { x: rect.left - offset.x, y: rect.top - offset.y }
}

// ---- with signals
export interface UseDragOptions extends DragAreaOptions {
  id?: string
  /** A copy follows the pointer, and the element stays. */
  copy?: boolean | ((id: UniqueIdentifier) => HTMLElement) | undefined
  /** How the copy goes back. null: at once. */
  dropAnimation?: DropAnimation | null | undefined
}
export interface DraggableOptions {
  data?: Data | undefined
  disabled?: boolean | Readable<boolean> | undefined
  /** A selector: only this part of the element starts it. */
  handle?: string | undefined
  /** What a screen reader says that it is. */
  roleDescription?: string | undefined
}
export type DroppableOptions = Pick<DraggableOptions, 'data' | 'disabled'>
type Attach = (element: HTMLElement) => () => void
export interface SortableOptions<T> {
  /** What makes an item the same one. By default, the item or its id. */
  by?: ((item: T) => UniqueIdentifier) | undefined
  /** The place of the list, for when it is empty and items come from another one. */
  name?: UniqueIdentifier | undefined
  strategy?: SortingStrategy | undefined
  /** How the others make room. null: at once. */
  transition?: { duration?: number; easing?: string } | null | undefined
  /** After an item was dropped in another place. */
  onChange?: ((items: T[], event: DragEndEvent) => void) | undefined
}
export interface Sortable {
  /** The list itself: <ul ref={list.ref}>. Only needed when it may be empty. */
  ref: Attach
  /** One item: <li ref={list.item(id)}>. */
  item: (id: UniqueIdentifier, options?: DraggableOptions) => Attach
}
export interface Drag {
  area: DragArea
  /** What is being dragged. */
  active: Readable<UniqueIdentifier | null>
  /** The place under it. */
  over: Readable<UniqueIdentifier | null>
  draggable: (id: UniqueIdentifier, options?: DraggableOptions) => Attach
  droppable: (id: UniqueIdentifier, options?: DroppableOptions) => Attach
  /** Lists of the same area change items between them. */
  sortable: <T>(items: Signal<T[]>, options?: SortableOptions<T>) => Sortable
  monitor: (listener: DndMonitorListener) => () => void
}
interface OwnList {
  name: UniqueIdentifier
  ids: () => UniqueIdentifier[]
  items: Signal<Any[]>
  by: (item: Any) => UniqueIdentifier
  options: SortableOptions<Any>
  shown: Map<UniqueIdentifier, HTMLElement>
}
const watched = (value: boolean | Readable<boolean> | undefined, run: (now: boolean) => void) => (typeof value === 'object' ? value.subscribe(run) : (run(value ?? false), noop))
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** One place where things are dragged. */
export function useDrag({ copy, dropAnimation, id: areaId, ...options }: UseDragOptions = {}): Drag {
  const area = new DragArea(areaId)
  const active = signal<UniqueIdentifier | null>(null)
  const over = signal<UniqueIdentifier | null>(null)
  const lists = new Set<OwnList>()
  /** The lists before it started, for Esc. */
  let before = new Map<OwnList, unknown[]>()
  let clone: HTMLElement | null = null
  let used = 0
  let stop = noop
  const listOf = (id: UniqueIdentifier) => [...lists].find((list) => list.ids().includes(id))
  const elements = () => [...lists].flatMap((list) => [...list.shown])
  /** What changes place goes there little by little. */
  function moving(change: () => void, all: boolean) {
    const places = new Map(elements().map(([id, el]) => [id, el.getBoundingClientRect()]))
    change()
    for (const [id, el] of elements()) {
      const from = places.get(id)
      if (all) {
        el.style.transition = 'none'
        el.style.transform = ''
      }
      if (!from || calm() || (!all && id === area.now.active?.id) || (clone && id === active.get())) continue
      const to = el.getBoundingClientRect()
      const [x, y] = [from.left - to.left, from.top - to.top]
      const { duration = 200, easing = 'ease' } = listOf(id)?.options.transition ?? {}
      if (x || y) el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration, easing })
    }
  }
  function transfer(event: DragOverEvent) {
    const { id } = event.active
    const from = listOf(id)
    if (!from || !event.over) return
    const place = event.over.id
    const to = listOf(place) ?? [...lists].find(({ name }) => name === place)
    if (!to || to === from) return
    const at = to.ids().indexOf(place)
    // Below the middle, it goes after.
    const lower = at >= 0 && area.now.collisionRect && area.now.collisionRect.top > event.over.rect.top + event.over.rect.height / 2
    moving(() => {
      const item = from.items.get().find((one) => from.by(one) === id)
      from.items.set(from.items.get().filter((one) => one !== item))
      to.items.set(at < 0 ? [...to.items.get(), item] : [...to.items.get().slice(0, at + (lower ? 1 : 0)), item, ...to.items.get().slice(at + (lower ? 1 : 0))])
    }, false)
    area.measure()
  }
  function finish(event: DragEndEvent, dropped: boolean) {
    const { id } = event.active
    const own = listOf(id)
    moving(() => {
      if (!dropped) for (const [list, items] of before) list.items.set(items as Any[])
      else if (own) {
        const ids = own.ids()
        const [from, to] = [ids.indexOf(id), event.over ? ids.indexOf(event.over.id) : -1]
        if (to >= 0 && from !== to) own.items.set(arrayMove(own.items.get(), from, to))
      }
      options[dropped ? 'onDragEnd' : 'onDragCancel']?.(event)
    }, true)
    if (dropped) for (const [list, items] of before) if (items !== list.items.get()) list.options.onChange?.(list.items.get(), event)
    if (!clone) return
    const last = clone
    clone = null
    area.setOverlay(null)
    void dropInPlace(area, id, last, calm() ? null : dropAnimation).finally(() => last.remove())
  }
  area.options = {
    ...options,
    onDragStart(event) {
      before = new Map([...lists].map((list) => [list, list.items.get()]))
      options.onDragStart?.(event)
    },
    onDragOver(event) {
      transfer(event)
      options.onDragOver?.(event)
    },
    onDragEnd: (event) => finish(event, true),
    onDragCancel: (event) => finish(event, false),
  }
  area.subscribe(() => {
    const { now } = area
    const id = now.active?.id ?? null
    active.set(id)
    over.set(now.over?.id ?? null)
    const node = id === null ? undefined : area.draggables.get(id)
    const el = node?.node.current
    const rect = now.activeNodeRect
    if (copy && el && rect && !clone) {
      clone = typeof copy === 'function' ? copy(id!) : (el.cloneNode(true) as HTMLElement)
      clone.removeAttribute('id')
      clone.setAttribute('aria-hidden', 'true')
      clone.setAttribute('data-drag-copy', '')
      put(clone, { ...overlayStyle(rect, still, now.activatorEvent), zIndex: 999, margin: 0, boxSizing: 'border-box', pointerEvents: 'none' })
      ;(el.closest('dialog') ?? document.body).append(clone)
      area.setOverlay(clone)
    }
    const slide = isKeyboardEvent(now.activatorEvent) && !calm()
    if (clone) put(clone, { transform: CSS.Translate.toString(now.transform)!, transition: slide ? 'transform 250ms ease' : 'none' })
    const mine = id === null ? undefined : listOf(id)
    for (const one of lists) {
      if (id === null) continue
      const ids = one.ids()
      const [activeIndex, overIndex] = [ids.indexOf(id), now.over ? ids.indexOf(now.over.id) : -1]
      const rects = ids.map((each) => now.droppableRects.get(each)!)
      const { duration = 200, easing = 'ease' } = one.options.transition ?? {}
      for (const [each, item] of one.shown) {
        if (each === id) continue
        const index = ids.indexOf(each)
        const moved = one === mine && activeIndex >= 0 && overIndex >= 0 && index >= 0 && (one.options.strategy ?? verticalListSortingStrategy)({ rects, activeNodeRect: rect, activeIndex, overIndex, index })
        put(item, { transform: (moved && (moved.x || moved.y) && CSS.Translate.toString(moved)) || '', transition: calm() || one.options.transition === null ? 'none' : `transform ${duration}ms ${easing}` })
      }
    }
    if (el && !clone && rect) put(el, { transform: CSS.Translate.toString(now.transform)!, transition: slide ? 'transform 200ms ease' : 'none' })
  })
  const draggable = (id: UniqueIdentifier, { data, disabled, handle, roleDescription = 'draggable' }: DraggableOptions = {}): Attach =>
    (el) => {
      if (!used++) stop = appear(area, el)
      const activator = (handle && el.querySelector<HTMLElement>(handle)) || el
      const key = Symbol() as unknown as string
      const remove = area.addDraggable({ id, key, node: { current: el }, activatorNode: { current: activator }, data: { current: data } })
      if (!activator.matches('button,a,[role]')) activator.setAttribute('role', 'button')
      if (!activator.hasAttribute('tabindex')) activator.tabIndex = 0
      activator.setAttribute('aria-roledescription', roleDescription)
      activator.setAttribute('aria-describedby', area.descriptionId)
      const events = new Listeners()
      const undo = [
        watched(disabled, (off) => {
          activator.setAttribute('aria-disabled', String(off))
          events.clear()
          if (!off) for (const [name, run] of Object.entries(area.listenersFor(id))) events.add(activator, name.slice(2).toLowerCase(), run)
        }),
        active.subscribe((now) => {
          el.toggleAttribute('data-dragging', now === id)
          if (now !== id && !listOf(id)) put(el, { transform: '', transition: '' })
        }),
      ]
      return () => {
        remove()
        events.clear()
        for (const run of undo) run()
        if (!--used) stop()
      }
    }
  const droppable = (id: UniqueIdentifier, { data, disabled }: DroppableOptions = {}): Attach =>
    (el) => {
      const place: DroppableContainer = { id, key: Symbol() as unknown as string, data: { current: data }, disabled: false, node: { current: el }, rect: { current: null } }
      const undo = [
        watched(disabled, (off) => area.setDisabled(place, off)),
        area.addDroppable(place),
        area.observe(el, () => area.measure()),
        over.subscribe((now) => el.toggleAttribute('data-over', now === id)),
      ]
      return () => {
        for (const run of undo) run()
      }
    }
  return {
    area,
    active,
    over,
    draggable,
    droppable,
    monitor(listener) {
      area.monitors.add(listener)
      return () => void area.monitors.delete(listener)
    },
    sortable<T>(items: Signal<T[]>, settings: SortableOptions<T> = {}) {
      const by = settings.by ?? ((item: T) => (typeof item === 'object' ? (item as Any).id : item) as UniqueIdentifier)
      const list: OwnList = { name: settings.name ?? `list-${count++}`, ids: () => items.get().map(by), items, by, options: settings, shown: new Map() }
      if (inBrowser) lists.add(list)
      return {
        ref: droppable(list.name),
        item: (id, own = {}) => {
          const data = { sortable: { containerId: list.name, get items() { return list.ids() }, get index() { return list.ids().indexOf(id) } }, ...own.data }
          const attach = [draggable(id, { roleDescription: 'sortable', ...own, data }), droppable(id, { ...own, disabled: false, data })]
          return (el) => {
            list.shown.set(id, el)
            const undo = attach.map((run) => run(el))
            return () => {
              if (list.shown.get(id) === el) list.shown.delete(id)
              for (const run of undo) run()
            }
          }
        },
      }
    },
  }
}
const put = (el: HTMLElement, look: Record<string, string | number>) => {
  for (const [key, value] of Object.entries(look)) (el.style as Any)[key] = typeof value === 'number' && key !== 'zIndex' ? value + 'px' : value
}
/** The texts for screen readers, near the first element: what is outside a dialog may not be read. */
function appear(area: DragArea, near: HTMLElement): () => void {
  const [text, region] = [document.createElement('div'), document.createElement('div')]
  text.id = area.descriptionId
  text.hidden = true
  region.setAttribute('role', 'status')
  region.setAttribute('aria-live', 'assertive')
  region.setAttribute('aria-atomic', 'true')
  put(region, hiddenLook)
  area.region = region
  const stop = area.mount()
  queueMicrotask(() => {
    text.textContent = area.help
    if (area.region === region) (area.options.accessibility?.container ?? near.closest('dialog,[role=dialog]') ?? document.body).append(text, region)
  })
  return () => {
    stop()
    text.remove()
    region.remove()
    area.region = null
  }
}
/** A list that changes order. For lists that change items, use useDrag() and its sortable(). */
export function useSortable<T>(items: Signal<T[]>, { by, strategy, transition, onChange, ...options }: UseDragOptions & Omit<SortableOptions<T>, 'name'> = {}): Sortable & { drag: Drag } {
  const drag = useDrag({ collisionDetection: closestCenter, sensors: sortSensors, ...options })
  return { ...drag.sortable(items, { by, strategy, transition, onChange }), drag }
}
/** The arrows go to the next item, and a click still is a click. */
export const sortSensors: SensorDescriptor<Any>[] = [
  { sensor: PointerSensor, options: { activationConstraint: { distance: 4 } } },
  { sensor: KeyboardSensor, options: { coordinateGetter: sortableKeyboardCoordinates } },
]
