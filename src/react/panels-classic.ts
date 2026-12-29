// Panels side by side whose edges the person drags, with the names and the HTML of react-resizable-panels 2 and 3: PanelGroup, Panel and PanelResizeHandle.
import {
  createContext, createElement, type CSSProperties, type HTMLAttributes, type PropsWithChildren, type RefAttributes, useContext, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useReducer, useRef, useState,
} from 'react'
import { type Box, isCoarsePointer, isCovered, type Rule, sums, touches } from './panel-parts.js'
import { part, type Part } from './primitives/base.js'

type Direction = 'horizontal' | 'vertical'
type Tag = keyof HTMLElementTagNameMap
export type PanelOnCollapse = () => void
export type PanelOnExpand = () => void
export type PanelOnResize = (size: number, prevSize: number | undefined) => void
export type PanelGroupOnLayout = (layout: number[]) => void
export type PanelResizeHandleOnDragging = (isDragging: boolean) => void
/** How many pixels around the handle accept the pointer. */
export type PointerHitAreaMargins = { coarse: number; fine: number }
export type ImperativePanelHandle = {
  collapse: () => void
  expand: (minSize?: number) => void
  getId(): string
  getSize(): number
  isCollapsed: () => boolean
  isExpanded: () => boolean
  resize: (size: number) => void
}
export type ImperativePanelGroupHandle = {
  getId: () => string
  getLayout: () => number[]
  setLayout: (layout: number[]) => void
}
export type PanelGroupStorage = { getItem(name: string): string | null; setItem(name: string, value: string): void }
export type CustomCursorStyleConfig = {
  exceedsHorizontalMaximum: boolean
  exceedsHorizontalMinimum: boolean
  exceedsVerticalMaximum: boolean
  exceedsVerticalMinimum: boolean
  intersectsHorizontalDragHandle: boolean
  intersectsVerticalDragHandle: boolean
  isPointerDown: boolean
}
type Sizes = {
  collapsedSize?: number | undefined
  collapsible?: boolean | undefined
  defaultSize?: number | undefined
  maxSize?: number | undefined
  minSize?: number | undefined
}
export type PanelProps<T extends Tag = Tag> = Omit<HTMLAttributes<HTMLElementTagNameMap[T]>, 'id' | 'onResize'> &
  PropsWithChildren<
    Sizes & {
      className?: string | undefined
      id?: string | undefined
      onCollapse?: PanelOnCollapse | undefined
      onExpand?: PanelOnExpand | undefined
      onResize?: PanelOnResize | undefined
      order?: number | undefined
      style?: object | undefined
      tagName?: T | undefined
    }
  >
export type PanelGroupProps = Omit<HTMLAttributes<Tag>, 'id'> &
  PropsWithChildren<{
    /** Keeps the layout in the storage, with this name. */
    autoSaveId?: string | null | undefined
    className?: string | undefined
    direction: Direction
    id?: string | null | undefined
    keyboardResizeBy?: number | null | undefined
    onLayout?: PanelGroupOnLayout | null | undefined
    storage?: PanelGroupStorage | undefined
    style?: CSSProperties | undefined
    tagName?: Tag | undefined
    dir?: 'auto' | 'ltr' | 'rtl' | undefined
  }>
export type PanelResizeHandleProps = Omit<HTMLAttributes<Tag>, 'id' | 'onBlur' | 'onClick' | 'onFocus' | 'onPointerDown' | 'onPointerUp'> &
  PropsWithChildren<{
    className?: string | undefined
    disabled?: boolean | undefined
    hitAreaMargins?: PointerHitAreaMargins | undefined
    id?: string | null | undefined
    onBlur?: (() => void) | undefined
    onClick?: (() => void) | undefined
    onDragging?: PanelResizeHandleOnDragging | undefined
    onFocus?: (() => void) | undefined
    onPointerDown?: (() => void) | undefined
    onPointerUp?: (() => void) | undefined
    style?: CSSProperties | undefined
    tabIndex?: number | undefined
    tagName?: Tag | undefined
  }>

export const DATA_ATTRIBUTES = {
  group: 'data-panel-group',
  groupDirection: 'data-panel-group-direction',
  groupId: 'data-panel-group-id',
  panel: 'data-panel',
  panelCollapsible: 'data-panel-collapsible',
  panelId: 'data-panel-id',
  panelSize: 'data-panel-size',
  resizeHandle: 'data-resize-handle',
  resizeHandleActive: 'data-resize-handle-active',
  resizeHandleEnabled: 'data-panel-resize-handle-enabled',
  resizeHandleId: 'data-panel-resize-handle-id',
  resizeHandleState: 'data-resize-handle-state',
} as const

const { same, move, settle } = sums(10, true)

// ---------- What the page may look for ----------
export function assert(expectedCondition: unknown, message: string): asserts expectedCondition {
  if (expectedCondition) return
  console.error(message)
  throw Error(message)
}
type Scope = ParentNode | HTMLElement
export const getPanelElement = (id: string, scope: Scope = document): HTMLElement | null => scope.querySelector<HTMLElement>(`[data-panel-id="${id}"]`)
export const getPanelElementsForGroup = (groupId: string, scope: Scope = document): HTMLElement[] => [...scope.querySelectorAll<HTMLElement>(`[data-panel][data-panel-group-id="${groupId}"]`)]
export const getPanelGroupElement = (id: string, rootElement: Scope = document): HTMLElement | null =>
  'dataset' in rootElement && rootElement.dataset.panelGroupId === id ? rootElement : rootElement.querySelector<HTMLElement>(`[data-panel-group][data-panel-group-id="${id}"]`)
export const getResizeHandleElement = (id: string, scope: Scope = document): HTMLElement | null => scope.querySelector<HTMLElement>(`[data-panel-resize-handle-id="${id}"]`)
export const getResizeHandleElementsForGroup = (groupId: string, scope: Scope = document): HTMLElement[] => [
  ...scope.querySelectorAll<HTMLElement>(`[data-panel-resize-handle-id][data-panel-group-id="${groupId}"]`),
]
export const getResizeHandleElementIndex = (groupId: string, id: string, scope: Scope = document): number | null =>
  getResizeHandleElementsForGroup(groupId, scope).findIndex((handle) => handle.getAttribute('data-panel-resize-handle-id') === id)
export function getResizeHandlePanelIds(groupId: string, handleId: string, panelsArray: { id: string }[], scope: Scope = document): [idBefore: string | null, idAfter: string | null] {
  const index = getResizeHandleElementIndex(groupId, handleId, scope) ?? -1
  return [panelsArray[index]?.id ?? null, panelsArray[index + 1]?.id ?? null]
}
export const intersects = (rectOne: Box, rectTwo: Box, strict: boolean): boolean =>
  strict
    ? touches(rectOne, rectTwo)
    : rectOne.x <= rectTwo.x + rectTwo.width && rectOne.x + rectOne.width >= rectTwo.x && rectOne.y <= rectTwo.y + rectTwo.height && rectOne.y + rectOne.height >= rectTwo.y
export function getIntersectingRectangle(rectOne: Box, rectTwo: Box, strict: boolean): Box {
  if (!intersects(rectOne, rectTwo, strict)) return { x: 0, y: 0, width: 0, height: 0 }
  const [x, y] = [Math.max(rectOne.x, rectTwo.x), Math.max(rectOne.y, rectTwo.y)]
  return { x, y, width: Math.min(rectOne.x + rectOne.width, rectTwo.x + rectTwo.width) - x, height: Math.min(rectOne.y + rectOne.height, rectTwo.y + rectTwo.height) - y }
}

// ---------- The cursor ----------
let nonce: string | null | undefined
let withCursor = true
let ownCursor: ((config: CustomCursorStyleConfig) => string) | undefined
let sheet: HTMLStyleElement | undefined
let shown: string | undefined
export const setNonce = (value: string | null): void => void (nonce = value)
export const disableGlobalCursorStyles = (): void => void (withCursor = false)
export const enableGlobalCursorStyles = (): void => void (withCursor = true)
export const customizeGlobalCursorStyles = (callback: (config: CustomCursorStyleConfig) => string): void => void (ownCursor = callback)

const [LEFT, RIGHT, UP, DOWN] = [1, 2, 4, 8] as const
/** An arrow for only one side, when the panels cannot go further to the other. */
function cursorOf(horizontal: boolean, vertical: boolean, flags: number): string {
  if (ownCursor)
    return ownCursor({
      exceedsHorizontalMaximum: !!(flags & RIGHT),
      exceedsHorizontalMinimum: !!(flags & LEFT),
      exceedsVerticalMaximum: !!(flags & DOWN),
      exceedsVerticalMinimum: !!(flags & UP),
      intersectsHorizontalDragHandle: horizontal,
      intersectsVerticalDragHandle: vertical,
      isPointerDown: down,
    })
  const side = (flags & UP ? 's' : flags & DOWN ? 'n' : '') + (flags & LEFT ? 'e' : flags & RIGHT ? 'w' : '')
  return side ? side + '-resize' : horizontal && vertical ? 'move' : horizontal ? 'ew-resize' : 'ns-resize'
}
function drawCursor() {
  if (!active.length) {
    sheet?.remove()
    sheet = shown = undefined
    return
  }
  if (!withCursor) return
  const kinds = active.map((handle) => handle.direction)
  const cursor = cursorOf(kinds.includes('horizontal'), kinds.includes('vertical'), active.length && [...handles].reduce((all, handle) => all | handle.stuck, 0))
  if (shown === cursor) return
  if (!sheet) {
    sheet = document.createElement('style')
    if (nonce) sheet.nonce = nonce
    document.head.append(sheet)
  }
  const rules = sheet.sheet
  if (shown !== undefined) rules?.deleteRule(0)
  shown = cursor
  rules?.insertRule(`*{cursor: ${cursor} !important;}`)
}

// ---------- The pointer: one place for all the handles, because it may take two of them at a corner ----------
interface Handle {
  element: HTMLElement
  direction: Direction
  margins: PointerHitAreaMargins | undefined
  /** To which side the panels cannot go further. */
  stuck: number
  tell(action: 'down' | 'move' | 'up', isActive: boolean, point: Point): void
}
type Point = { x: number; y: number }
const nowhere: Point = { x: Infinity, y: Infinity }
const handles = new Set<Handle>()
let active: Handle[] = []
let down = false
const tellAll = (action: 'down' | 'move' | 'up', point: Point) => {
  for (const handle of [...handles]) handle.tell(action, active.includes(handle), point)
}
function findActive({ x, y }: Point, target: EventTarget | null) {
  active = [...handles].filter(({ element, margins }) => {
    const box = element.getBoundingClientRect()
    const margin = isCoarsePointer() ? (margins?.coarse ?? 15) : (margins?.fine ?? 5)
    return x >= box.left - margin && x <= box.right + margin && y >= box.top - margin && y <= box.bottom + margin && !(target instanceof Element && isCovered(target, element, box))
  })
}
/** The page hears of the pointer only when it is on the handle, and not on what is around it. */
function keep(event: Event) {
  if (!active.length) return
  event.preventDefault()
  if (!(event.target instanceof Element && event.target.closest('[data-resize-handle]'))) event.stopImmediatePropagation()
}
const pointOf = (event: MouseEvent): Point => (event.type === 'contextmenu' ? nowhere : { x: event.clientX, y: event.clientY })
function onDown(event: PointerEvent) {
  if (down || !event.isPrimary) return
  down = true
  const point = pointOf(event)
  findActive(point, event.target)
  if (!active.length) return
  tellAll('down', point)
  drawCursor()
  keep(event)
}
function onMove(event: PointerEvent) {
  const isLeave = event.type === 'pointerleave'
  if (!event.isPrimary || (down ? !active.length : isLeave)) return
  const point = pointOf(event)
  // It went up outside of the window.
  if (down && !isLeave && event.buttons === 0) {
    down = false
    tellAll('up', point)
  }
  if (!down) findActive(point, event.target)
  tellAll('move', point)
  drawCursor()
  if (active.length) event.preventDefault()
}
function onUp(event: MouseEvent) {
  if (!down || (event.type === 'contextmenu' ? !active.length : !(event as PointerEvent).isPrimary)) return
  down = false
  for (const handle of handles) handle.stuck = 0
  keep(event)
  const point = pointOf(event)
  tellAll('up', point)
  findActive(point, event.target)
  drawCursor()
}
const documents = new Map<Document, { count: number; stop: AbortController }>()
function register(handle: Handle) {
  const { ownerDocument } = handle.element
  let own = documents.get(ownerDocument)
  if (!own) {
    own = { count: 0, stop: new AbortController() }
    documents.set(ownerDocument, own)
    const options = { capture: true, signal: own.stop.signal }
    ownerDocument.addEventListener('pointerdown', onDown, options)
    for (const name of ['pointermove', 'pointerleave'] as const) ownerDocument.addEventListener(name, onMove, options)
    for (const name of ['pointerup', 'pointercancel', 'contextmenu'] as const) ownerDocument.addEventListener(name, onUp, options)
  }
  own.count++
  handles.add(handle)
  return () => {
    handles.delete(handle)
    if (!--own.count) {
      own.stop.abort()
      documents.delete(ownerDocument)
      if (!documents.size) down = false
    }
    if (!active.includes(handle)) return
    active = active.filter((other) => other !== handle)
    drawCursor()
    handle.tell('up', true, nowhere)
  }
}

// ---------- The layout of a group ----------
interface Data {
  id: string
  hasId: boolean
  order: number | undefined
  sizes: Sizes
  onCollapse: PanelOnCollapse | undefined
  onExpand: PanelOnExpand | undefined
  onResize: PanelOnResize | undefined
}
interface Saved {
  expandToSizes: Record<string, number>
  layout: number[]
}
const ruleOf = ({ sizes: { collapsedSize = 0, collapsible = false, maxSize = 100, minSize = 0 } }: Data): Rule => ({ collapsed: collapsedSize, collapsible, max: maxSize, min: minSize })
const equal = (a: number[], b: number[]) => a.length === b.length && a.every((size, i) => size === b[i])
const byOrder = ({ order: a }: Data, { order: b }: Data) => (a === undefined && b === undefined ? 0 : a === undefined ? -1 : b === undefined ? 1 : a - b)

const browser = (): Partial<PanelGroupStorage> => {
  try {
    return localStorage
  } catch (error) {
    console.error(error)
    return {}
  }
}
const defaultStorage: PanelGroupStorage = { getItem: (name) => browser().getItem?.(name) ?? null, setItem: (name, value) => browser().setItem?.(name, value) }
const storageKey = (name: string) => 'react-resizable-panels:' + name
const panelsKey = (panels: Data[]) =>
  panels
    .map(({ id, hasId, order, sizes }) => (hasId ? id : (order ? order + ':' : '') + JSON.stringify(sizes)))
    .sort((a, b) => a.localeCompare(b))
    .join(',')
function readSaved(name: string, storage: PanelGroupStorage): Record<string, Saved> {
  try {
    const saved: unknown = JSON.parse(storage.getItem(storageKey(name)) ?? '')
    if (saved && typeof saved === 'object') return saved as Record<string, Saved>
  } catch {}
  return {}
}
const timers: Record<string, ReturnType<typeof setTimeout>> = {}

/** What a group knows. It is the same object from the first drawing to the last. */
class Group {
  panels: Data[] = []
  changed = false
  layout: number[] = []
  told: Record<string, number> = {}
  opened = new Map<string, number>()
  drag: { from: number; layout: number[]; delta: number } | undefined
  element: HTMLElement | null = null
  props!: { id: string; direction: Direction; autoSaveId: string | null | undefined; keyboardResizeBy: number | null | undefined; onLayout: PanelGroupOnLayout | null | undefined; storage: PanelGroupStorage }
  constructor(readonly draw: () => void) {}

  set(next: number[]) {
    if (equal(this.layout, next)) return false
    this.layout = next
    this.draw()
    this.props.onLayout?.(next)
    for (const [i, size] of next.entries()) {
      const { id, sizes: { collapsedSize = 0, collapsible }, onCollapse, onExpand, onResize } = this.panels[i]!
      const last = this.told[id]
      if (size === last) continue
      this.told[id] = size
      onResize?.(size, last)
      if (!collapsible) continue
      const closed = same(size, collapsedSize)
      const was = last === undefined ? undefined : same(last, collapsedSize)
      if (was !== false && !closed) onExpand?.()
      if (was !== true && closed) onCollapse?.()
    }
    return true
  }
  add(panel: Data) {
    this.panels = [...this.panels, panel].sort(byOrder)
    this.changed = true
    this.draw()
    return () => {
      this.panels = this.panels.filter((other) => other !== panel)
      delete this.told[panel.id]
      this.changed = true
      this.draw()
    }
  }
  /** The first layout for these panels: the one of the storage, or the sizes of the page. */
  start() {
    if (!this.changed) return
    this.changed = false
    const { panels, props } = this
    const saved = props.autoSaveId ? readSaved(props.autoSaveId, props.storage)[panelsKey(panels)] : undefined
    if (saved) this.opened = new Map(Object.entries(saved.expandToSizes))
    let layout = saved?.layout
    if (!layout) {
      const sizes = panels.map((panel) => panel.sizes.defaultSize)
      let free = sizes.filter((size) => size === undefined || size === null).length
      let left = 100 - sizes.reduce<number>((sum, size) => sum + (size ?? 0), 0)
      layout = sizes.map((size) => {
        if (size !== undefined && size !== null) return size
        const own = left / free--
        left -= own
        return own
      })
    }
    this.set(settle(layout, panels.map(ruleOf)))
  }
  save() {
    const { panels, layout, props: { autoSaveId, storage } } = this
    if (!autoSaveId || !layout.length || layout.length !== panels.length) return
    const opened = Object.fromEntries(this.opened)
    clearTimeout(timers[autoSaveId])
    timers[autoSaveId] = setTimeout(() => {
      try {
        storage.setItem(storageKey(autoSaveId), JSON.stringify({ ...readSaved(autoSaveId, storage), [panelsKey(panels)]: { expandToSizes: opened, layout } }))
      } catch (error) {
        console.error(error)
      }
    }, 100)
  }

  sizeOf(panel: Data) {
    const size = this.layout[this.panels.indexOf(panel)]
    assert(size !== undefined, `Panel size not found for panel "${panel.id}"`)
    return size
  }
  isClosed(panel: Data) {
    return panel.sizes.collapsible === true && same(this.sizeOf(panel), panel.sizes.collapsedSize ?? 0)
  }
  resize(panel: Data, size: number) {
    const i = this.panels.indexOf(panel)
    const delta = size - this.sizeOf(panel)
    const isLast = i === this.panels.length - 1
    // The only one has all of the space.
    if (this.panels.length < 2) return
    this.set(move(isLast ? -delta : delta, this.layout, this.panels.map(ruleOf), isLast ? [i - 1, i] : [i, i + 1], this.layout, 'code'))
  }
  collapse(panel: Data) {
    if (!panel.sizes.collapsible || this.isClosed(panel)) return
    this.opened.set(panel.id, this.sizeOf(panel))
    this.resize(panel, panel.sizes.collapsedSize ?? 0)
  }
  expand(panel: Data, min = panel.sizes.minSize ?? 0) {
    if (this.panels.includes(panel) && this.isClosed(panel)) this.resize(panel, Math.max(this.opened.get(panel.id) ?? min, min))
  }
  /** The page gave other limits to the panel. */
  check(panel: Data, before: Sizes) {
    const size = this.layout[this.panels.indexOf(panel)]
    if (size === undefined) return
    const { collapsedSize = 0, collapsible, maxSize = 100, minSize = 0 } = panel.sizes
    const closed = before.collapsedSize ?? 0
    if (before.collapsible && collapsible && same(size, closed)) {
      if (!same(closed, collapsedSize)) this.resize(panel, collapsedSize)
    } else if (size < minSize) this.resize(panel, minSize)
    else if (size > maxSize) this.resize(panel, maxSize)
  }

  handles() {
    return getResizeHandleElementsForGroup(this.props.id, this.element ?? document)
  }
  /** What a screen reader tells about each handle. */
  describe() {
    const all = this.handles()
    const rules = this.panels.map(ruleOf)
    const others = (i: number, name: 'min' | 'max') => rules.reduce((sum, rule, j) => (i === j ? sum : sum + rule[name]), 0)
    for (const [i, { id }] of this.panels.slice(0, -1).entries()) {
      const now = this.layout[i]
      const values = {
        'aria-controls': id,
        'aria-valuemax': Math.round(Math.min(rules[i]!.max, 100 - others(i, 'min'))),
        'aria-valuemin': Math.round(Math.max(rules[i]!.min, 100 - others(i, 'max'))),
        'aria-valuenow': now === undefined ? '' : Math.round(now),
      }
      for (const [name, value] of Object.entries(values)) all[i]?.setAttribute(name, String(value))
    }
    for (const handle of all.slice(Math.max(0, this.panels.length - 1))) for (const name of ['controls', 'valuemax', 'valuemin', 'valuenow']) handle.removeAttribute('aria-' + name)
  }
  at(point: Point) {
    return this.props.direction === 'horizontal' ? point.x : point.y
  }
  push(element: HTMLElement, delta: number, how: 'key' | 'mouse') {
    const i = this.handles().indexOf(element)
    if (i < 0 || i + 1 >= this.panels.length) return false
    if (this.props.direction === 'horizontal' && getComputedStyle(this.element!).direction === 'rtl') delta = -delta
    return this.set(move(delta, how === 'mouse' ? this.drag!.layout : this.layout, this.panels.map(ruleOf), [i, i + 1], this.layout, how))
  }
  follow(handle: Handle, point: Point) {
    const { drag, element } = this
    if (!drag || !element) return
    const horizontal = this.props.direction === 'horizontal'
    const { width, height } = element.getBoundingClientRect()
    const delta = ((this.at(point) - drag.from) / (horizontal ? width : height)) * 100
    const moved = this.push(handle.element, delta, 'mouse')
    if (delta === drag.delta) return
    drag.delta = delta
    const least = horizontal && getComputedStyle(element).direction === 'rtl' ? delta > 0 : delta < 0
    handle.stuck = moved || !delta ? 0 : horizontal ? (least ? LEFT : RIGHT) : least ? UP : DOWN
  }
  onKey(event: KeyboardEvent, disabled: boolean) {
    if (event.defaultPrevented) return
    const handle = event.currentTarget as HTMLElement
    const { direction, keyboardResizeBy } = this.props
    const arrow = { ArrowLeft: ['horizontal', -1], ArrowRight: ['horizontal', 1], ArrowUp: ['vertical', -1], ArrowDown: ['vertical', 1] }[event.key] as [Direction, number] | undefined
    if (event.key === 'Enter') {
      event.preventDefault()
      const panel = this.panels[this.handles().indexOf(handle)]
      if (!panel?.sizes.collapsible) return
      const { collapsedSize = 0, minSize = 0 } = panel.sizes
      const i = this.panels.indexOf(panel)
      if (i + 1 < this.panels.length) this.set(move((this.isClosed(panel) ? minSize : collapsedSize) - this.sizeOf(panel), this.layout, this.panels.map(ruleOf), [i, i + 1], this.layout, 'key'))
    } else if (disabled) return
    else if (arrow) {
      event.preventDefault()
      if (arrow[0] === direction) this.push(handle, arrow[1] * (event.shiftKey ? 100 : (keyboardResizeBy ?? 10)), 'key')
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      this.push(handle, event.key === 'End' ? 100 : -100, 'key')
    } else if (event.key === 'F6') {
      event.preventDefault()
      const all = this.handles()
      all.at((all.indexOf(handle) + (event.shiftKey ? -1 : 1)) % all.length)?.focus()
    }
  }
}

// ---------- React ----------
/** A new object on each drawing, so that the panels draw too. */
const GroupContext = /* @__PURE__ */ createContext<{ group: Group; id: string; direction: Direction } | null>(null)
export function usePanelGroupContext(): { direction: Direction | undefined; groupId: string | undefined } {
  const own = useContext(GroupContext)
  return { direction: own?.direction, groupId: own?.id }
}

export const PanelGroup: Part<PanelGroupProps & RefAttributes<ImperativePanelGroupHandle>> = /* @__PURE__ */ part('PanelGroup', ({
  autoSaveId, children, className = '', direction, id: givenId = null, onLayout, keyboardResizeBy, storage = defaultStorage, style, tagName = 'div', ref, ...rest
}: PanelGroupProps & RefAttributes<ImperativePanelGroupHandle>) => {
  const madeId = useId()
  const id = givenId ?? madeId
  const [version, draw] = useReducer((count: number) => count + 1, 0)
  const [group] = useState(() => new Group(draw))
  const { layout } = group
  useImperativeHandle(
    ref,
    () => ({
      getId: () => group.props.id,
      getLayout: () => group.layout,
      setLayout: (sizes) => void group.set(settle(sizes, group.panels.map(ruleOf))),
    }),
    [],
  )
  // The panels are on the list already: the effects of the children run first.
  useLayoutEffect(() => {
    group.props = { id, direction, autoSaveId, keyboardResizeBy, onLayout, storage }
    group.start()
    group.describe()
  })
  useLayoutEffect(
    () => () => {
      group.layout = []
    },
    [],
  )
  // Saves when the layout, or where to save it, changes.
  useEffect(() => group.save(), [autoSaveId, layout, storage])
  // Each drawing for a change of the layout gives the panels a new object.
  const value = useMemo(() => ({ group, id, direction }), [version, id, direction])
  return createElement(
    GroupContext.Provider,
    { value },
    createElement(
      tagName,
      {
        ...rest,
        className,
        id: givenId ?? undefined,
        ref: (element: HTMLElement | null) => {
          group.element = element
        },
        style: { display: 'flex', flexDirection: direction === 'horizontal' ? 'row' : 'column', height: '100%', overflow: 'hidden', width: '100%', ...style },
        [DATA_ATTRIBUTES.group]: '',
        [DATA_ATTRIBUTES.groupDirection]: direction,
        [DATA_ATTRIBUTES.groupId]: id,
      } as HTMLAttributes<HTMLElement>,
      children,
    ),
  )
})

const limits = ['collapsedSize', 'collapsible', 'maxSize', 'minSize'] as const
export const Panel: Part<PanelProps & RefAttributes<ImperativePanelHandle>> = /* @__PURE__ */ part('Panel', ({
  children, className = '', collapsedSize, collapsible, defaultSize, id: givenId, maxSize, minSize, onCollapse, onExpand, onResize, order, style, tagName = 'div', ref, ...rest
}: PanelProps & RefAttributes<ImperativePanelHandle>) => {
  const own = useContext(GroupContext)
  if (!own) throw Error('Panel components must be rendered within a PanelGroup container')
  const { group } = own
  const madeId = useId()
  const id = givenId ?? madeId
  // The order of the names is the one of the key in the storage.
  const newest: Data = { id, hasId: givenId !== undefined, order, sizes: { collapsedSize, collapsible, defaultSize, maxSize, minSize }, onCollapse, onExpand, onResize }
  const [data] = useState(newest)
  useLayoutEffect(() => {
    const before = data.sizes
    Object.assign(data, newest)
    if (limits.some((name) => before[name] !== data.sizes[name])) group.check(data, before)
  })
  useLayoutEffect(() => group.add(data), [group, order, id])
  useImperativeHandle(
    ref,
    () => ({
      collapse: () => group.collapse(data),
      expand: (min) => group.expand(data, min),
      getId: () => data.id,
      getSize: () => group.sizeOf(data),
      isCollapsed: () => group.isClosed(data),
      isExpanded: () => !group.isClosed(data),
      resize: (size) => group.resize(data, size),
    }),
    [group],
  )
  const size = group.layout[group.panels.indexOf(data)]
  const flexGrow = size === undefined ? (defaultSize?.toFixed(3) ?? '1') : group.panels.length === 1 ? '1' : size.toFixed(3)
  const all = { flexBasis: 0, flexGrow, flexShrink: 1, overflow: 'hidden', pointerEvents: group.drag ? 'none' : undefined, ...style }
  return createElement(
    tagName,
    {
      ...rest,
      className,
      id,
      style: all,
      [DATA_ATTRIBUTES.groupId]: own.id,
      [DATA_ATTRIBUTES.panel]: '',
      [DATA_ATTRIBUTES.panelCollapsible]: collapsible || undefined,
      [DATA_ATTRIBUTES.panelId]: id,
      [DATA_ATTRIBUTES.panelSize]: Number.parseFloat(String(all.flexGrow)).toFixed(1),
    } as HTMLAttributes<HTMLElement>,
    children,
  )
})

export function PanelResizeHandle({
  children, className = '', disabled = false, hitAreaMargins, id: givenId = null, onBlur, onClick, onDragging, onFocus, onPointerDown, onPointerUp, style, tabIndex = 0, tagName = 'div', ...rest
}: PanelResizeHandleProps) {
  const own = useContext(GroupContext)
  if (!own) throw Error('PanelResizeHandle components must be rendered within a PanelGroup container')
  const { group, direction } = own
  const madeId = useId()
  const id = givenId ?? madeId
  const element = useRef<HTMLElement | null>(null)
  const handle = useRef<Handle | undefined>(undefined)
  const [state, setState] = useState<'inactive' | 'hover' | 'drag'>('inactive')
  const [focused, setFocused] = useState(false)
  const last = useRef({ onClick, onDragging, onPointerDown, onPointerUp })
  useEffect(() => {
    last.current = { onClick, onDragging, onPointerDown, onPointerUp }
    if (handle.current) handle.current.margins = hitAreaMargins
  })
  useEffect(() => {
    if (disabled || !element.current) return
    let moved = false
    const own: Handle = {
      element: element.current,
      direction,
      margins: hitAreaMargins,
      stuck: 0,
      tell(action, isActive, point) {
        if (!isActive) return setState('inactive')
        if (action === 'move') {
          moved = true
          if (group.drag) group.follow(own, point)
          else setState('hover')
          return
        }
        const isDown = action === 'down'
        setState(isDown ? 'drag' : 'hover')
        group.drag = isDown ? { from: group.at(point), layout: group.layout, delta: 0 } : undefined
        group.draw()
        const { onClick, onDragging, onPointerDown, onPointerUp } = last.current
        onDragging?.(isDown)
        if (isDown) {
          moved = false
          onPointerDown?.()
        } else {
          onPointerUp?.()
          if (!moved) onClick?.()
        }
      },
    }
    handle.current = own
    return register(own)
  }, [disabled, direction, id, group])
  useEffect(() => {
    const place = element.current
    const onKey = (event: KeyboardEvent) => group.onKey(event, disabled)
    place?.addEventListener('keydown', onKey)
    return () => place?.removeEventListener('keydown', onKey)
  }, [disabled, group])
  return createElement(
    tagName,
    {
      ...rest,
      className,
      id: givenId ?? undefined,
      onBlur: () => {
        setFocused(false)
        onBlur?.()
      },
      onFocus: () => {
        setFocused(true)
        onFocus?.()
      },
      ref: element,
      role: 'separator',
      style: { touchAction: 'none', userSelect: 'none', ...style },
      tabIndex,
      [DATA_ATTRIBUTES.groupDirection]: direction,
      [DATA_ATTRIBUTES.groupId]: own.id,
      [DATA_ATTRIBUTES.resizeHandle]: '',
      [DATA_ATTRIBUTES.resizeHandleActive]: state === 'drag' ? 'pointer' : focused ? 'keyboard' : undefined,
      [DATA_ATTRIBUTES.resizeHandleEnabled]: !disabled,
      [DATA_ATTRIBUTES.resizeHandleId]: id,
      [DATA_ATTRIBUTES.resizeHandleState]: state,
    } as HTMLAttributes<HTMLElement>,
    children,
  )
}
PanelResizeHandle.displayName = 'PanelResizeHandle'
