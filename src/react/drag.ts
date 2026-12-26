// Drag and drop for React, with the names of @dnd-kit/core, sortable, utilities and modifiers.
import {
  type CSSProperties,
  cloneElement,
  createContext,
  createElement,
  Fragment,
  type JSX,
  type ReactElement,
  type ReactNode,
  type SyntheticEvent,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import {
  type AccessibilityOptions,
  type Active,
  applyModifiers,
  arrayMove,
  type ClientRect,
  type Collision,
  CSS,
  type Data,
  type DndMonitorListener,
  DragArea,
  type DragAreaOptions,
  type DragCancelEvent,
  type DraggableNodes,
  type DropAnimation,
  type DroppableContainer,
  type DroppableContainers,
  dropInPlace,
  getClientRect,
  hiddenLook,
  isKeyboardEvent,
  type Modifiers,
  type Over,
  overlayStyle,
  type RectMap,
  type Ref,
  rectSortingStrategy,
  type SensorDescriptor,
  type SensorOptions,
  type SortableData,
  type SortingStrategy,
  type Transform,
  type Transition,
  type UniqueIdentifier,
} from '../drag.js'

export {
  type AbstractPointerSensorOptions,
  type AbstractPointerSensorProps,
  type Activator,
  type Activators,
  type Active,
  type Announcements,
  AutoScrollActivator,
  type AutoScrollOptions,
  add,
  applyModifiers,
  arrayMove,
  arraySwap,
  type CancelDrop,
  type ClientRect,
  type Collision,
  type CollisionDescriptor,
  type CollisionDetection,
  type Coordinates,
  CSS,
  closestCenter,
  closestCorners,
  createSnapModifier,
  type Data,
  type DataRef,
  type DistanceMeasurement,
  type DndMonitorListener,
  type DragAbortEvent,
  type DragCancelEvent,
  type DragEndEvent,
  type DraggableMeasuring,
  type DraggableNode,
  type DragMoveEvent,
  type DragOverEvent,
  type DragPendingEvent,
  type DragStartEvent,
  type DropAnimation,
  type DropAnimationFunction,
  type DropAnimationFunctionArguments,
  type DropAnimationKeyframeResolver,
  type DropAnimationSideEffects,
  type DroppableContainer,
  type DroppableContainers,
  type DroppableMeasuring,
  defaultAnnouncements,
  defaultCoordinates,
  defaultDropAnimation,
  defaultDropAnimationSideEffects,
  defaultKeyboardCoordinateGetter,
  defaultScreenReaderInstructions,
  findFirstFocusableNode,
  getClientRect,
  getEventCoordinates,
  getFirstCollision,
  getScrollableAncestors,
  hasSortableData,
  hasViewportRelativeCoordinates,
  horizontalListSortingStrategy,
  isKeyboardEvent,
  isTouchEvent,
  KeyboardCode,
  type KeyboardCodes,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  type KeyboardSensorOptions,
  type KeyboardSensorProps,
  type MeasuringConfiguration,
  MeasuringFrequency,
  MeasuringStrategy,
  type Modifier,
  type Modifiers,
  MouseSensor,
  type MouseSensorOptions,
  type MouseSensorProps,
  type Over,
  type PointerActivationConstraint,
  type PointerEventHandlers,
  PointerSensor,
  type PointerSensorOptions,
  type PointerSensorProps,
  pointerWithin,
  rectIntersection,
  rectSortingStrategy,
  rectSwappingStrategy,
  restrictToFirstScrollableAncestor,
  restrictToHorizontalAxis,
  restrictToParentElement,
  restrictToVerticalAxis,
  restrictToWindowEdges,
  type ScreenReaderInstructions,
  type Sensor,
  type SensorActivatorFunction,
  type SensorContext,
  type SensorDescriptor,
  type SensorInstance,
  type SensorOptions,
  type SensorProps,
  type Sensors,
  type SortableData,
  type SortingStrategy,
  snapCenterToCursor,
  sortableKeyboardCoordinates,
  subtract,
  TouchSensor,
  type TouchSensorOptions,
  type TouchSensorProps,
  type Transform,
  type Transition,
  type Translate,
  TraversalOrder,
  type UniqueIdentifier,
  verticalListSortingStrategy,
} from '../drag.js'

// biome-ignore lint/suspicious/noExplicitAny: the data of an item may be anything
type Any = any

// ---- small hooks and tests of an element
export type Arguments<T extends (...args: Any[]) => unknown> = Parameters<T>
export type FirstArgument<T> = T extends (first: infer A, ...rest: Any[]) => unknown ? A : never
export type Without<T, U> = { [P in Exclude<keyof T, keyof U>]?: never }
export type DeepRequired<T, K extends keyof T = keyof T> = Required<{ [P in K]: Required<T[P]> }>
export const canUseDOM: boolean = typeof window !== 'undefined'
export const isWindow = (element: unknown): element is Window => /^\[object (Window|global)\]$/.test(Object.prototype.toString.call(element))
export const isNode = (node: object): node is Node => 'nodeType' in node
export function getWindow(target: Event['target']): typeof window {
  if (target && isWindow(target)) return target as typeof window
  return ((target && isNode(target) && (target.ownerDocument?.defaultView ?? (target as Document).defaultView)) || window) as typeof window
}
export const isDocument = (node: Node): node is Document => node instanceof getWindow(node).Document
export const isHTMLElement = (node: Node | Window | null | undefined): node is HTMLElement => !!node && !isWindow(node) && node instanceof getWindow(node).HTMLElement
export const isSVGElement = (node: Node): node is SVGElement => node instanceof getWindow(node).SVGElement
export const getOwnerDocument = (target: Event['target']): Document => getWindow(target).document
export const useIsomorphicLayoutEffect: typeof useLayoutEffect = canUseDOM ? useLayoutEffect : useEffect
export function useLatestValue<T>(value: T, dependencies: readonly unknown[] = [value]): Ref<T> {
  const latest = useRef(value)
  useIsomorphicLayoutEffect(() => {
    latest.current = value
  }, dependencies)
  return latest
}
/** The same function always, that runs the last one. */
export function useEvent<T extends (...args: Any[]) => unknown>(handler: T | undefined): (...args: Parameters<T>) => ReturnType<T> | undefined {
  const latest = useRef(handler)
  useIsomorphicLayoutEffect(() => {
    latest.current = handler
  })
  return useCallback((...args: Parameters<T>) => latest.current?.(...args) as ReturnType<T> | undefined, [])
}
export const useCombinedRefs = <T>(...refs: ((node: T) => void)[]): ((node: T) => void) =>
  useCallback((node: T) => {
    for (const ref of refs) ref(node)
  }, refs)
export function useInterval(): readonly [set: (listener: () => void, duration: number) => void, clear: () => void] {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const set = useCallback((listener: () => void, duration: number) => {
    timer.current = setInterval(listener, duration)
  }, [])
  const clear = useCallback(() => {
    if (timer.current !== null) clearInterval(timer.current)
    timer.current = null
  }, [])
  return [set, clear]
}
export function useLazyMemo<T>(callback: (previous: T | undefined) => T, dependencies: readonly unknown[]): T {
  const last = useRef<T | undefined>(undefined)
  return useMemo(() => (last.current = callback(last.current)), [...dependencies])
}
export function useNodeRef(onChange?: (element: HTMLElement | null, previous: HTMLElement | null) => void): readonly [Ref<HTMLElement | null>, (element: HTMLElement | null) => void] {
  const changed = useEvent(onChange)
  const node = useRef<HTMLElement | null>(null)
  const set = useCallback(
    (element: HTMLElement | null) => {
      if (element !== node.current) changed(element, node.current)
      node.current = element
    },
    [changed],
  )
  return [node, set]
}
export function usePrevious<T>(value: T): T | undefined {
  const last = useRef<T | undefined>(undefined)
  useEffect(() => {
    last.current = value
  }, [value])
  return last.current
}
/** The same one in the server and in the browser. */
export function useUniqueId(prefix: string, value?: string): string {
  const own = useId()
  return value || prefix + '-' + own
}

// ---- where things are dragged
interface Place {
  area: DragArea
  sensors: SensorDescriptor<Any>[] | undefined
}
const outside: Place = { area: new DragArea('', true), sensors: undefined }
/** What takes part. The copy that follows the pointer does not. */
const Inner = /* @__PURE__ */ createContext<Place>(outside)
const Outer = /* @__PURE__ */ createContext<Place | null>(null)
/** Draws again only when one of these parts changes, in the same drawing as the state of the page. */
function useParts<T extends readonly unknown[]>(area: DragArea, get: (area: DragArea) => T): T {
  const [, redraw] = useReducer((times: number) => times + 1, 0)
  const now = get(area)
  const last = useRef({ now, get })
  useIsomorphicLayoutEffect(() => {
    last.current = { now, get }
  })
  useIsomorphicLayoutEffect(() => {
    const check = () => {
      const next = last.current.get(area)
      if (next.some((part, i) => !Object.is(part, last.current.now[i]))) redraw()
    }
    check()
    return area.subscribe(check)
  }, [area])
  return now
}
export interface DndContextProps extends DragAreaOptions {
  id?: string | undefined
  children?: ReactNode
}
export type DndContextDescriptor = PublicContextDescriptor
export type CancelDropArguments = DragCancelEvent
export type DndMonitorArguments = DndMonitorListener
export type SensorHandler = (event: SyntheticEvent, active: UniqueIdentifier) => boolean | undefined
export function DndContext({ id, children, ...options }: DndContextProps): ReactElement {
  const description = useUniqueId('DndDescribedBy', id)
  const [area] = useState(() => new DragArea(description, true))
  const last = useRef<DragAreaOptions>(options)
  useParts(area, (own) => [own.now])
  useIsomorphicLayoutEffect(() => {
    const before = last.current
    area.options = last.current = options
    if (before.modifiers !== options.modifiers || before.collisionDetection !== options.collisionDetection) area.again()
    area.settled()
  })
  const { sensors, accessibility } = options
  useEffect(() => area.mount(), [area, sensors?.map(({ sensor }) => sensor.name).join()])
  const place = useMemo(() => ({ area, sensors }), [area, sensors])
  return createElement(Outer.Provider, { value: place }, createElement(Inner.Provider, { value: place }, children), createElement(Texts, { area, accessibility }))
}
/** For screen readers, in the same place of the page: what is outside a dialog may not be read. */
function Texts({ area, accessibility }: { area: DragArea; accessibility: AccessibilityOptions | undefined }) {
  const [shown, show] = useState(false)
  useEffect(() => show(true), [])
  if (!shown) return null
  const texts = createElement(
    Fragment,
    null,
    createElement('div', { id: area.descriptionId, style: { display: 'none' } }, accessibility?.screenReaderInstructions?.draggable ?? area.help),
    createElement('div', {
      role: 'status',
      'aria-live': 'assertive',
      'aria-atomic': true,
      style: hiddenLook,
      ref: (el: HTMLElement | null) => {
        area.region = el
      },
    }),
  )
  return accessibility?.container ? createPortal(texts, accessibility.container) : texts
}
/** Listens from inside the area. */
export function useDndMonitor(listener: DndMonitorListener): void {
  const area = useContext(Outer)?.area
  useEffect(() => {
    if (!area) throw Error('useDndMonitor must be used within a children of <DndContext>')
    area.monitors.add(listener)
    return () => void area.monitors.delete(listener)
  }, [area, listener])
}
export interface PublicContextDescriptor {
  activatorEvent: Event | null
  active: Active | null
  activeNode: HTMLElement | null
  activeNodeRect: ClientRect | null
  collisions: Collision[] | null
  containerNodeRect: ClientRect | null
  draggableNodes: DraggableNodes
  droppableContainers: DroppableContainers
  droppableRects: RectMap
  over: Over | null
  dragOverlay: { nodeRef: Ref<HTMLElement | null>; rect: ClientRect | null; setRef: (element: HTMLElement | null) => void }
  scrollableAncestors: Element[]
  scrollableAncestorRects: ClientRect[]
  measuringConfiguration: DragArea['measuring']
  measureDroppableContainers: (ids: UniqueIdentifier[]) => void
  measuringScheduled: boolean
  windowRect: ClientRect | null
}
export type UseDndContextReturnValue = PublicContextDescriptor
export function useDndContext(): PublicContextDescriptor {
  const { area } = useContext(Outer) ?? outside
  const [now, overlay, measuringScheduled] = useParts(area, (own) => [own.now, own.overlay, own.measuringScheduled] as const)
  return useMemo(() => {
    const { activatorEvent, active, activeNode, activeNodeRect, collisions, containerNodeRect, droppableRects, over, scrollableAncestors, scrollableAncestorRects, windowRect } = now
    return {
      activatorEvent, active, activeNode, activeNodeRect, collisions, containerNodeRect, droppableRects, over, scrollableAncestors, scrollableAncestorRects, windowRect,
      draggableNodes: area.draggables, droppableContainers: area.droppables, dragOverlay: { ...overlay, setRef: area.setOverlay },
      measuringConfiguration: area.measuring, measureDroppableContainers: area.measure, measuringScheduled,
    }
  }, [area, now, overlay, measuringScheduled])
}
export const useSensor = <T extends SensorOptions>(sensor: SensorDescriptor<Any>['sensor'], options?: T): SensorDescriptor<T> => useMemo(() => ({ sensor, options: options ?? ({} as T) }), [sensor, options])
export const useSensors = (...sensors: (SensorDescriptor<Any> | undefined | null)[]): SensorDescriptor<SensorOptions>[] =>
  useMemo(() => sensors.filter((sensor) => !!sensor), [...sensors])
/** What a sensor answers. */
export enum SensorResponse {
  Start = 'start',
  Move = 'move',
  End = 'end',
}

export interface UseDraggableArguments {
  id: UniqueIdentifier
  data?: Data | undefined
  disabled?: boolean | undefined
  attributes?: { role?: string; roleDescription?: string; tabIndex?: number } | undefined
}
export interface DraggableAttributes {
  role: string
  tabIndex: number
  'aria-disabled': boolean
  'aria-pressed': boolean | undefined
  'aria-roledescription': string
  'aria-describedby': string
}
// biome-ignore lint/complexity/noBannedTypes: the type of the original, that goes to any element
export type SyntheticListenerMap = Record<string, Function>
export type DraggableSyntheticListeners = SyntheticListenerMap | undefined
type SetNode = (element: HTMLElement | null) => void
export interface UseDraggableReturnValue {
  active: Active | null
  activatorEvent: Event | null
  activeNodeRect: ClientRect | null
  attributes: DraggableAttributes
  isDragging: boolean
  listeners: SyntheticListenerMap | undefined
  node: Ref<HTMLElement | null>
  over: Over | null
  setNodeRef: SetNode
  setActivatorNodeRef: SetNode
  transform: Transform | null
}
export function useDraggable({ id, data, disabled = false, attributes }: UseDraggableArguments): UseDraggableReturnValue {
  const { area, sensors } = useContext(Inner)
  const key = useId()
  const [active, activatorEvent, activeNodeRect, over, transform] = useParts(area, ({ now }) => [now.active, now.activatorEvent, now.activeNodeRect, now.over, now.active?.id === id ? now.transform : null] as const)
  const isDragging = active?.id === id
  const [node, setNodeRef] = useNodeRef((element) => element && area.changed(id))
  const [activatorNode, setActivatorNodeRef] = useNodeRef()
  const latest = useLatestValue(data)
  useIsomorphicLayoutEffect(() => area.addDraggable({ id, key, node, activatorNode, data: latest }), [area, id])
  const listeners = useMemo(() => area.listenersFor(id, sensors), [area, id, sensors])
  const { role = 'button', roleDescription = 'draggable', tabIndex = 0 } = attributes ?? {}
  const own = useMemo(
    () => ({
      role,
      tabIndex,
      'aria-disabled': disabled,
      'aria-pressed': isDragging && role === 'button' ? true : undefined,
      'aria-roledescription': roleDescription,
      'aria-describedby': area.descriptionId,
    }),
    [area, disabled, isDragging, role, roleDescription, tabIndex],
  )
  return { active, activatorEvent, activeNodeRect, attributes: own, isDragging, listeners: disabled ? undefined : listeners, node, over, setNodeRef, setActivatorNodeRef, transform }
}
export interface ResizeObserverConfig {
  disabled?: boolean
  /** The places that another size of this one moves. [] is all of them. */
  updateMeasurementsFor?: UniqueIdentifier[]
  timeout?: number
}
export interface UseDroppableArguments {
  id: UniqueIdentifier
  disabled?: boolean | undefined
  data?: Data | undefined
  resizeObserverConfig?: ResizeObserverConfig | undefined
}
export interface UseDroppableReturnValue {
  active: Active | null
  rect: Ref<ClientRect | null>
  isOver: boolean
  node: Ref<HTMLElement | null>
  over: Over | null
  setNodeRef: SetNode
}
export function useDroppable({ id, data, disabled = false, resizeObserverConfig }: UseDroppableArguments): UseDroppableReturnValue {
  const { area } = useContext(Inner)
  const key = useId()
  const [active, over] = useParts(area, ({ now }) => [now.active, now.over] as const)
  const rect = useRef<ClientRect | null>(null)
  const latest = useLatestValue(data)
  const config = useRef(resizeObserverConfig)
  useIsomorphicLayoutEffect(() => {
    config.current = resizeObserverConfig
  })
  const stop = useRef<(() => void) | undefined>(undefined)
  const [node, setNodeRef] = useNodeRef((element) => {
    stop.current?.()
    let timer: ReturnType<typeof setTimeout> | undefined
    const forget =
      element &&
      area.observe(element, () => {
        const { disabled: off, timeout = 25, updateMeasurementsFor = [id] } = config.current ?? {}
        clearTimeout(timer)
        if (!off) timer = setTimeout(() => area.measure(updateMeasurementsFor), timeout)
      })
    stop.current = () => {
      clearTimeout(timer)
      forget?.()
    }
  })
  const place = useRef<DroppableContainer | null>(null)
  useIsomorphicLayoutEffect(() => {
    place.current = { id, key, disabled, node, rect, data: latest }
    return area.addDroppable(place.current)
  }, [area, id])
  useIsomorphicLayoutEffect(() => {
    if (place.current) area.setDisabled(place.current, disabled)
  }, [area, disabled])
  return { active, rect, isOver: over?.id === id, node, over, setNodeRef }
}

// ---- the copy that follows the pointer
export interface DragOverlayProps {
  adjustScale?: boolean | undefined
  children?: ReactNode
  className?: string | undefined
  dropAnimation?: DropAnimation | null | undefined
  modifiers?: Modifiers | undefined
  style?: CSSProperties | undefined
  transition?: string | ((activatorEvent: Event | null) => string | undefined) | undefined
  wrapperElement?: keyof JSX.IntrinsicElements | undefined
  zIndex?: number | undefined
}
const slides = (event: Event | null) => (isKeyboardEvent(event) ? 'transform 250ms ease' : undefined)
export function DragOverlay({ adjustScale = false, children, className, dropAnimation, modifiers, style, transition = slides, wrapperElement = 'div', zIndex = 999 }: DragOverlayProps): ReactElement {
  const { area } = useContext(Outer) ?? outside
  const [now, overlay] = useParts(area, (own) => [own.now, own.overlay] as const)
  const { active, activatorEvent, activeNodeRect } = now
  const activeId = active?.id
  const turn = useRef(0)
  const key = useMemo(() => ++turn.current, [activeId])
  const first = useRef<ClientRect | null>(null)
  if (!active) first.current = null
  else first.current ??= activeNodeRect
  const rect = first.current
  const transform = active ? applyModifiers(modifiers, { ...now, draggingNodeRect: overlay.rect, overlayNodeRect: overlay.rect }) : now.transform
  const shown =
    active && rect
      ? createElement(
          wrapperElement as 'div',
          {
            key,
            id: undefined,
            className,
            ref: area.setOverlay,
            style: { ...(overlayStyle(rect, transform, activatorEvent, adjustScale) as CSSProperties), transition: typeof transition === 'function' ? transition(activatorEvent) : transition, zIndex, ...style },
          },
          children,
        )
      : null
  // The last one stays while it goes to its place.
  const [leaving, leave] = useState<{ id: UniqueIdentifier; view: ReactElement<{ ref?: unknown }> } | null>(null)
  const [element, setElement] = useState<HTMLElement | null>(null)
  const last = useRef<typeof leaving>(null)
  if (!shown && !leaving && last.current) leave(last.current)
  useEffect(() => {
    last.current = shown && activeId !== undefined ? { id: activeId, view: shown } : null
  })
  const drop = useEvent((id: UniqueIdentifier, node: HTMLElement) => dropInPlace(area, id, node, dropAnimation))
  useIsomorphicLayoutEffect(() => {
    if (!element || !leaving) return
    void Promise.resolve(drop(leaving.id, element)).then(() => leave(null))
  }, [drop, element, leaving])
  return createElement(Inner.Provider, { value: outside }, shown, leaving && cloneElement(leaving.view, { ref: setElement }))
}

// ---- lists
export interface Disabled {
  draggable?: boolean
  droppable?: boolean
}
interface SortableValue {
  activeIndex: number
  containerId: string
  disabled: Disabled
  disableTransforms: boolean
  items: UniqueIdentifier[]
  overIndex: number
  useDragOverlay: boolean
  sortedRects: ClientRect[]
  strategy: SortingStrategy
}
const SortableValues = /* @__PURE__ */ createContext<SortableValue>({
  activeIndex: -1, containerId: 'Sortable', disabled: { draggable: false, droppable: false }, disableTransforms: false, items: [], overIndex: -1, useDragOverlay: false, sortedRects: [], strategy: rectSortingStrategy,
})
export interface SortableContextProps {
  children: ReactNode
  items: (UniqueIdentifier | { id: UniqueIdentifier })[]
  strategy?: SortingStrategy | undefined
  id?: string | undefined
  disabled?: boolean | Disabled | undefined
}
export function SortableContext({ children, id, items: given, strategy = rectSortingStrategy, disabled: off = false }: SortableContextProps): ReactElement {
  const { area } = useContext(Outer) ?? outside
  const [activeId, overId, droppableRects, useDragOverlay] = useParts(area, ({ now, overlay }) => [now.active?.id, now.over?.id, now.droppableRects, overlay.rect !== null] as const)
  const containerId = useUniqueId('Sortable', id)
  const items = useMemo(() => given.map((item) => (typeof item === 'object' && 'id' in item ? item.id : item)), [given])
  const isDragging = activeId !== undefined
  const activeIndex = isDragging ? items.indexOf(activeId) : -1
  const overIndex = overId === undefined ? -1 : items.indexOf(overId)
  const before = useRef(items)
  const changed = items !== before.current && (items.length !== before.current.length || items.some((item, i) => item !== before.current[i]))
  const disableTransforms = (overIndex !== -1 && activeIndex === -1) || changed
  const { draggable, droppable } = typeof off === 'boolean' ? { draggable: off, droppable: off } : off
  useIsomorphicLayoutEffect(() => {
    if (changed && isDragging) area.measure(items)
  }, [area, changed, isDragging, items])
  useEffect(() => {
    before.current = items
  }, [items])
  const value = useMemo(
    () => ({
      activeIndex, containerId, disabled: { draggable: !!draggable, droppable: !!droppable }, disableTransforms, items, overIndex, useDragOverlay, strategy,
      sortedRects: items.map((item) => droppableRects.get(item)!),
    }),
    [activeIndex, containerId, draggable, droppable, disableTransforms, items, overIndex, droppableRects, useDragOverlay, strategy],
  )
  return createElement(SortableValues.Provider, { value }, children)
}
export type SortableTransition = Pick<Transition, 'easing' | 'duration'>
export type AnimateLayoutChanges = (args: {
  active: Active | null
  containerId: UniqueIdentifier
  isDragging: boolean
  isSorting: boolean
  id: UniqueIdentifier
  index: number
  items: UniqueIdentifier[]
  previousItems: UniqueIdentifier[]
  previousContainerId: UniqueIdentifier
  newIndex: number
  transition: SortableTransition | null
  wasDragging: boolean
}) => boolean
export interface NewIndexGetterArguments {
  id: UniqueIdentifier
  items: UniqueIdentifier[]
  activeIndex: number
  overIndex: number
}
export type NewIndexGetter = (args: NewIndexGetterArguments) => number
export const defaultNewIndexGetter: NewIndexGetter = ({ id, items, activeIndex, overIndex }) => arrayMove(items, activeIndex, overIndex).indexOf(id)
export const defaultAnimateLayoutChanges: AnimateLayoutChanges = ({ containerId, isSorting, wasDragging, index, items, newIndex, previousItems, previousContainerId, transition }) =>
  !!transition && wasDragging && !(previousItems !== items && index === newIndex) && (isSorting || (newIndex !== index && containerId === previousContainerId))
export interface UseSortableArguments extends Omit<UseDraggableArguments, 'disabled'>, Pick<UseDroppableArguments, 'resizeObserverConfig'> {
  animateLayoutChanges?: AnimateLayoutChanges | undefined
  disabled?: boolean | Disabled | undefined
  getNewIndex?: NewIndexGetter | undefined
  strategy?: SortingStrategy | undefined
  transition?: SortableTransition | null | undefined
}
export interface UseSortableReturnValue extends UseDraggableReturnValue {
  activeIndex: number
  data: SortableData & Record<string, Any>
  rect: Ref<ClientRect | null>
  index: number
  newIndex: number
  items: UniqueIdentifier[]
  isOver: boolean
  isSorting: boolean
  overIndex: number
  setDroppableNodeRef: SetNode
  setDraggableNodeRef: SetNode
  transition: string | undefined
}
const makeRoom: SortableTransition = { duration: 200, easing: 'ease' }
const atOnce = /* @__PURE__ */ CSS.Transition.toString({ property: 'transform', duration: 0, easing: 'linear' })
/** After the order changes: from where it was, to its place. */
function useDerivedTransform(disabled: boolean, index: number, node: Ref<HTMLElement | null>, rect: Ref<ClientRect | null>) {
  const [derived, setDerived] = useState<Transform | null>(null)
  const before = useRef(index)
  useIsomorphicLayoutEffect(() => {
    const from = rect.current
    if (!disabled && index !== before.current && node.current && from) {
      const to = getClientRect(node.current, { ignoreTransform: true })
      const move = { x: from.left - to.left, y: from.top - to.top, scaleX: from.width / to.width, scaleY: from.height / to.height }
      if (move.x || move.y) setDerived(move)
    }
    before.current = index
  }, [disabled, index, node, rect])
  useEffect(() => {
    if (derived) setDerived(null)
  }, [derived])
  return derived
}
export function useSortable({ animateLayoutChanges = defaultAnimateLayoutChanges, attributes: ownAttributes, disabled: off, data: ownData, getNewIndex = defaultNewIndexGetter, id, strategy: ownStrategy, resizeObserverConfig, transition = makeRoom }: UseSortableArguments): UseSortableReturnValue {
  const { items, containerId, activeIndex, disabled: allOff, disableTransforms, sortedRects, overIndex, useDragOverlay, strategy: listStrategy } = useContext(SortableValues)
  const disabled = typeof off === 'boolean' ? { draggable: off, droppable: false } : { draggable: off?.draggable ?? allOff.draggable, droppable: off?.droppable ?? allOff.droppable }
  const index = items.indexOf(id)
  const data = useMemo(() => ({ sortable: { containerId, index, items }, ...ownData }), [containerId, ownData, index, items])
  const { rect, node, isOver, setNodeRef: setDroppableNodeRef } = useDroppable({ id, data, disabled: disabled.droppable, resizeObserverConfig: { updateMeasurementsFor: items.slice(index), ...resizeObserverConfig } })
  const { active, activatorEvent, activeNodeRect, attributes, setNodeRef: setDraggableNodeRef, listeners, isDragging, over, setActivatorNodeRef, transform } = useDraggable({
    id,
    data,
    attributes: { roleDescription: 'sortable', ...ownAttributes },
    disabled: disabled.draggable,
  })
  const setNodeRef = useCombinedRefs(setDroppableNodeRef, setDraggableNodeRef)
  const isSorting = !!active
  const placed = activeIndex >= 0 && overIndex >= 0
  const moves = isSorting && !disableTransforms && placed
  const leads = !useDragOverlay && isDragging
  const final = moves ? ((leads ? transform : null) ?? (ownStrategy ?? listStrategy)({ rects: sortedRects, activeNodeRect, activeIndex, overIndex, index })) : null
  const newIndex = placed ? getNewIndex({ id, items, activeIndex, overIndex }) : index
  const activeId = active?.id
  const previous = useRef({ activeId, items, newIndex, containerId })
  const past = previous.current
  const animates = animateLayoutChanges({
    active, containerId, isDragging, isSorting, id, index, items, newIndex: past.newIndex, previousItems: past.items, previousContainerId: past.containerId, transition, wasDragging: past.activeId !== undefined,
  })
  const derived = useDerivedTransform(!animates, index, node, rect)
  useEffect(() => {
    if (isSorting) previous.current.newIndex = newIndex
    previous.current.containerId = containerId
    previous.current.items = items
  }, [isSorting, newIndex, containerId, items])
  useEffect(() => {
    if (activeId === previous.current.activeId) return
    if (activeId !== undefined && previous.current.activeId === undefined) {
      previous.current.activeId = activeId
      return
    }
    const timer = setTimeout(() => (previous.current.activeId = activeId), 50)
    return () => clearTimeout(timer)
  }, [activeId])
  const how =
    derived || (items !== past.items && past.newIndex === index)
      ? atOnce
      : (leads && !isKeyboardEvent(activatorEvent)) || !transition || !(isSorting || animates)
        ? undefined
        : CSS.Transition.toString({ ...transition, property: 'transform' })
  // Only for one drawing.
  const [, redraw] = useReducer((times: number) => times + 1, 0)
  useEffect(() => {
    if (how === atOnce) redraw()
  }, [how])
  return {
    active, activatorEvent, activeNodeRect, activeIndex, attributes, data, rect, index, newIndex, items, isOver, isSorting, isDragging, listeners, node, overIndex, over,
    setNodeRef, setActivatorNodeRef, setDroppableNodeRef, setDraggableNodeRef, transform: derived ?? final, transition: how,
  }
}
