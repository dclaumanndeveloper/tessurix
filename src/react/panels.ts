// Panels side by side whose edges the person drags, with the names and the HTML of react-resizable-panels 4: Group, Panel and Separator.
import {
  createContext, createElement, type CSSProperties, type Dispatch, type HTMLAttributes, isValidElement, type ReactElement, type ReactNode, type Ref, type RefObject, type SetStateAction,
  useCallback, useContext, useEffect, useId as useReactId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore,
} from 'react'
import { type Box, type How, isCoarsePointer, isCovered, type Rule as Limits, sums } from './panel-parts.js'
import { part, type Part, useRefs } from './primitives/base.js'

export type Orientation = 'horizontal' | 'vertical'
/** The size of each panel, in percentages. */
export type Layout = { [id: string]: number }
export type SizeUnit = 'px' | '%' | 'em' | 'rem' | 'vh' | 'vw'
export type SnapBehavior = 'on-drag' | 'on-release'
export type ResizePreviewMode = 'panel' | 'separator'
export type PanelSize = { asPercentage: number; inPixels: number }
export type LayoutChangedMeta<RequestedLayout = Layout> = { isUserInteraction: boolean; requestedLayout?: RequestedLayout | undefined }
export type LayoutStorage = Pick<Storage, 'getItem' | 'setItem'>
type Size = number | string
type GroupResizeBehavior = 'preserve-relative-size' | 'preserve-pixel-size'

export interface GroupImperativeHandle {
  getLayout: () => Layout
  setLayout: (layout: Layout) => Layout
}
export interface PanelImperativeHandle {
  collapse: () => void
  expand: () => void
  getSize: () => PanelSize
  isCollapsed: () => boolean
  /** A number is in pixels. A text may have a unit, and without one it is a percentage. */
  resize: (size: Size) => void
}
export type ParentGroup = GroupImperativeHandle & { id: string; orientation: Orientation }
export type ParentPanel = PanelImperativeHandle & { groupId: string; id: string }

export type GroupProps = HTMLAttributes<HTMLDivElement> & {
  children?: ReactNode | undefined
  className?: string | undefined
  defaultLayout?: Layout | undefined
  disableCursor?: boolean | undefined
  disabled?: boolean | undefined
  elementRef?: Ref<HTMLDivElement | null> | undefined
  groupRef?: Ref<GroupImperativeHandle | null> | undefined
  id?: string | number | undefined
  /** On each movement. */
  onLayoutChange?: ((layout: Layout) => void) | undefined
  /** When the pointer goes up. */
  onLayoutChanged?: ((layout: Layout, meta: LayoutChangedMeta) => void) | undefined
  resizePreviewMode?: ResizePreviewMode | undefined
  /** How many pixels around an edge accept the pointer. */
  resizeTargetMinimumSize?: { coarse: number; fine: number } | undefined
  snapBehavior?: SnapBehavior | undefined
  orientation?: Orientation | undefined
  style?: CSSProperties | undefined
}
export type OnGroupLayoutChange = GroupProps['onLayoutChange']
export type OnGroupLayoutChanged = GroupProps['onLayoutChanged']
export type PanelProps = Omit<HTMLAttributes<HTMLDivElement>, 'onResize'> & {
  className?: string | undefined
  collapsedSize?: Size | undefined
  collapsedThreshold?: Size | undefined
  collapsible?: boolean | undefined
  defaultSize?: Size | undefined
  disabled?: boolean | undefined
  elementRef?: Ref<HTMLDivElement | null> | undefined
  groupResizeBehavior?: GroupResizeBehavior | undefined
  id?: string | number | undefined
  maxSize?: Size | undefined
  minSize?: Size | undefined
  onResize?: ((panelSize: PanelSize, id: string | number | undefined, prevPanelSize: PanelSize | undefined) => void) | undefined
  panelRef?: Ref<PanelImperativeHandle | null> | undefined
  snapSizes?: readonly Size[] | undefined
  style?: CSSProperties | undefined
}
export type OnPanelResize = PanelProps['onResize']
export type SeparatorProps = Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'tabIndex'> & {
  className?: string | undefined
  disabled?: boolean | undefined
  /** Two clicks bring back the first size. */
  disableDoubleClick?: boolean | undefined
  elementRef?: Ref<HTMLDivElement> | undefined
  id?: string | number | undefined
  /** What moves with the pointer, with resizePreviewMode="separator". */
  preview?: ReactNode
  style?: CSSProperties | undefined
}
export type SeparatorOverlayProps = HTMLAttributes<HTMLDivElement>

// ---------- What is on the page ----------
interface Rule extends Limits {
  id: string
  snaps: number[]
}
interface Item {
  element: HTMLElement
  id: string
  onResize: ((size: PanelSize, before: PanelSize | undefined) => void) | undefined
  last?: PanelSize
  disabled: boolean | undefined
  props: Pick<PanelProps, 'collapsedSize' | 'collapsedThreshold' | 'collapsible' | 'defaultSize' | 'maxSize' | 'minSize' | 'snapSizes'> & { behavior: GroupResizeBehavior }
}
interface Edge {
  element: HTMLElement
  id: string
  disabled: boolean | undefined
  disableDoubleClick: boolean | undefined
  readonly preview: ReactNode
}
type Pair = [Item, Item]
/** A layout, and the space in pixels that it was made for. */
interface Made {
  layout: Layout
  size: number
}
interface State extends Made {
  /** The group has no size yet, as in a closed tab. */
  waiting: boolean
  rules: Rule[]
  /** What was asked for, before the limits. */
  wanted: Made
  pairs: Map<Edge, Pair>
}
interface Kept {
  layouts: Record<string, Made & { behaviors: GroupResizeBehavior[] }>
  opened: Record<string, { size: number; space: number }>
}
interface GroupData {
  id: string
  element: HTMLElement
  disabled: boolean
  horizontal: boolean
  items: Item[]
  edges: Edge[]
  previews: boolean
  readonly look: Look
  defaultLayout: Layout | undefined
  kept: Kept
  state: State
}
interface Look {
  defaultLayout: Layout | undefined
  disableCursor: boolean | undefined
  targets: { coarse: number; fine: number }
  snapBehavior: SnapBehavior
}
/** A place that accepts the pointer. */
interface Hit {
  group: GroupData
  space: number
  items: Pair
  edge: Edge | undefined
  box: Box
}
interface Preview {
  active: boolean
  group: GroupData
  key: string
  offset: number
  index: number
  box: Box
  edge: Edge | undefined
}
interface Hover {
  kind: 'hover'
  hits: Hit[]
  flags: number
  document: Document
}
interface Active extends Omit<Hover, 'kind'> {
  kind: 'active'
  start: Map<GroupData, Layout>
  shown: Map<GroupData, Layout>
  point: { x: number; y: number }
  pointerId: number | undefined
  pointerType: string | undefined
  previews: Preview[]
  moved: boolean
}
type Interaction = { kind: 'inactive' } | Hover | Active
interface Change {
  next: State
  before: State | undefined
  user: boolean
}

const { round, same, compare, fit, move, settle } = sums(3)
const sizesOf = (layout: Layout, rules: { id: string }[]) => rules.map(({ id }) => layout[id] as number)
const named = (sizes: number[], rules: { id: string }[]): Layout => Object.fromEntries(rules.map(({ id }, i) => [id, sizes[i]!]))
const equal = (a: Layout, b: Layout) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([id, size]) => b[id] !== undefined && same(size, b[id]))
const shift = (delta: number, start: Layout, rules: Rule[], pair: readonly [number, number], before: Layout, how: How): Layout => {
  const last = sizesOf(before, rules)
  const next = move(delta, sizesOf(start, rules), rules, pair, last, how)
  return next === last ? before : named(next, rules)
}
const settled = (layout: Layout, rules: Rule[]): Layout => {
  if (Object.keys(layout).length !== rules.length) settle(Object.values(layout), rules)
  return named(settle(sizesOf(layout, rules), rules), rules)
}

export { isCoarsePointer }

// ---------- Sizes ----------
function sizeAndUnit(size: Size): [number, SizeUnit] {
  if (typeof size === 'number') return [size, 'px']
  return [Number.parseFloat(size), (/(%|px|rem|em|vh|vw)$/.exec(size.trimEnd().toLowerCase())?.[1] ?? '%') as SizeUnit]
}
function toPercentage(value: Size, space: number, { ownerDocument, ...rest }: { ownerDocument: Document; element: HTMLElement }): number {
  const [size, unit] = sizeAndUnit(value)
  const view = ownerDocument.defaultView ?? window
  const font = (element: Element) => Number.parseFloat(view.getComputedStyle(element).fontSize)
  const pixels =
    unit === '%' ? (size / 100) * space
    : unit === 'px' ? size
    : unit === 'rem' ? size * font(ownerDocument.documentElement)
    : unit === 'em' ? size * font(rest.element)
    : (size / 100) * (unit === 'vh' ? view.innerHeight : view.innerWidth)
  return round((pixels / space) * 100)
}
const lengthOf = (group: GroupData, element: HTMLElement) => (group.horizontal ? element.offsetWidth : element.offsetHeight)
const extentOf = (group: GroupData, box: { width: number; height: number }) => (group.horizontal ? box.width : box.height)
/** What a transform of the page does to the pixels of the pointer. */
function scaleOf(group: GroupData): number {
  const own = lengthOf(group, group.element)
  const seen = extentOf(group, group.element.getBoundingClientRect())
  return !own || seen <= 0 || Math.abs(seen - own) < 1 ? 1 : seen / own
}
/** The pixels that the panels share. */
function spaceOf(group: GroupData): number {
  const scale = scaleOf(group)
  let total = 0
  let grown = 0
  let grows = true
  for (const { element } of group.items) {
    const exact = extentOf(group, element.getBoundingClientRect()) / scale
    const own = lengthOf(group, element)
    total += Math.abs(exact - own) < 1 ? exact : own
    const style = getComputedStyle(element)
    const grow = Number.parseFloat(style.flexGrow)
    if (!Number.isFinite(grow) || Number.parseFloat(style.flexBasis) !== 0) grows = false
    grown += grow
  }
  return grows && total > 0 && grown > 0 && grown < 1 ? total / grown : total
}
function rulesOf(group: GroupData, space: number): Rule[] {
  return group.items.map(({ element, id, disabled, props }) => {
    const read = (value: Size) => toPercentage(value, space, { ownerDocument: element.ownerDocument, element })
    const some = <T>(value: Size | undefined, other: T) => (value === undefined || !space ? other : read(value))
    return {
      id,
      disabled,
      collapsible: props.collapsible === true,
      collapsed: some(props.collapsedSize, 0),
      threshold: some(props.collapsedThreshold, undefined),
      min: some(props.minSize, 0),
      max: some(props.maxSize, 100),
      snaps: space ? (props.snapSizes ?? []).map(read) : [],
    }
  })
}
const sameRules = (a: Rule[], b: Rule[]) => JSON.stringify(a) === JSON.stringify(b)
const behaviorsOf = (group: GroupData) => group.items.map((item) => item.props.behavior)

/** The panels with groupResizeBehavior="preserve-pixel-size" keep their pixels, and the others share the rest. */
function withPixels(group: GroupData, { layout, size: before }: Made, space: number, behaviors = behaviorsOf(group)): Layout {
  if (before <= 0 || space <= 0 || before === space || !behaviors.includes('preserve-pixel-size') || !behaviors.includes('preserve-relative-size')) return layout
  const next = { ...layout }
  const others: string[] = []
  let left = 100
  let total = 0
  for (const [i, { id }] of group.items.entries()) {
    const size = layout[id] ?? 0
    if (behaviors[i] === 'preserve-pixel-size') {
      next[id] = round((((size / 100) * before) / space) * 100)
      left -= next[id]
    } else {
      others.push(id)
      total += size
    }
  }
  for (const id of others) next[id] = round(total > 0 ? ((layout[id] ?? 0) / total) * left : left / others.length)
  return next
}
function firstLayout(group: GroupData, space: number): Made {
  const kept = group.kept.layouts[group.items.map(({ id }) => id).join(',')]
  if (kept) return kept.behaviors.every((behavior, i) => behavior === group.items[i]?.props.behavior) ? kept : { size: space, layout: withPixels(group, kept, space, kept.behaviors) }
  const given = group.defaultLayout
  if (given && Object.keys(given).length === group.items.length && group.items.every(({ id }) => id in given)) return { size: space, layout: given }
  const sizes = group.items.map(({ element, props }) => (props.defaultSize === undefined || !space ? undefined : toPercentage(props.defaultSize, space, { ownerDocument: element.ownerDocument, element })))
  const free = sizes.filter((size) => size === undefined).length
  const each = round((100 - sizes.reduce<number>((sum, size) => sum + (size ?? 0), 0)) / free)
  return { size: space, layout: named(sizes.map((size) => size ?? each), group.items) }
}
/** Without the limits, only with a total of 100. */
const whole = (group: GroupData, layout: Layout) => settled(layout, group.items.map(({ id }) => ({ id, min: 0, max: 100, collapsed: 0, collapsible: false, snaps: [] })))
const limited = (layout: Layout, rules: Rule[]) => snapped(settled(layout, rules), rules)

// ---------- The sizes that attract an edge ----------
function snapDeltas(start: Layout, rules: Rule[], pair: readonly [number, number], how: How, sides = [0, 1], close = true): number[] {
  const deltas: number[] = []
  for (const side of sides) {
    const rule = rules[pair[side]!]
    if (!rule?.snaps.length) continue
    const at = start[rule.id]!
    const isClosed = (id: Rule, layout: Layout) => same(layout[id.id]!, id.collapsed)
    const sizes = !rule.collapsible ? rule.snaps : close ? [...rule.snaps, rule.collapsed] : isClosed(rule, start) ? [rule.collapsed] : rule.snaps
    for (const size of sizes) {
      const delta = (side ? -1 : 1) * (size - at)
      if (deltas.some((other) => same(other, delta))) continue
      const next = shift(delta, start, rules, pair, start, how)
      const allowed = rules.every((other, i) => {
        const size = next[other.id]!
        if (same(start[other.id]!, size)) return true
        if (!close && other.collapsible && isClosed(other, start) !== isClosed(other, next)) return false
        return pair.includes(i) || !other.snaps.length || other.snaps.some((snap) => same(snap, size)) || (other.collapsible && isClosed(other, next))
      })
      if (same(next[rule.id]!, size) && allowed) deltas.push(delta)
    }
  }
  return deltas
}
const nearest = (values: number[], to: number): number | undefined => values.reduce<number | undefined>((best, value) => (best === undefined || Math.abs(value - to) < Math.abs(best - to) ? value : best), undefined)
function snapped(layout: Layout, rules: Rule[]): Layout {
  if (!rules.some((rule) => rule.snaps.length)) return layout
  for (let i = 0; i < rules.length - 1; i++)
    for (const side of i === rules.length - 2 ? [0, 1] : [0]) {
      const delta = nearest(snapDeltas(layout, rules, [i, i + 1], 'code', [side], false), 0)
      if (delta === undefined) continue
      layout = shift(delta, layout, rules, [i, i + 1], layout, 'code')
      break
    }
  return layout
}
function snapPointer(delta: number, start: Layout, rules: Rule[], pair: readonly [number, number], behavior: SnapBehavior, released: boolean): number {
  if (behavior === 'on-release' && !released) return delta
  const deltas = snapDeltas(start, rules, pair, 'mouse')
  return deltas.length ? nearest([...deltas, 0], delta)! : delta
}

// ---------- The groups of the page ----------
const groups = new Map<string, GroupData>()
const listeners = new Map<string, Set<(change: Change) => void>>()
const queue: [string, Change][] = []
let depth = 0
const stateOf = (id: string) => groups.get(id)?.state
function listen(id: string, listener: (change: Change) => void) {
  const all = listeners.get(id) ?? new Set()
  listeners.set(id, all.add(listener))
  return () => {
    all.delete(listener)
    if (!all.size && listeners.get(id) === all) listeners.delete(id)
  }
}
/** All of them run, and then the first error goes up. */
function callAll(calls: Iterable<() => void>) {
  const errors: unknown[] = []
  for (const call of calls)
    try {
      call()
    } catch (error) {
      errors.push(error)
    }
  if (errors.length) throw errors[0]
}
const tell = (id: string, change: Change) => callAll([...(listeners.get(id) ?? [])].map((listener) => () => listener(change)))
function flush() {
  callAll(
    (function* () {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [id, change] = next
        yield () => tell(id, change)
      }
    })(),
  )
}
/** The page hears of the changes only when all of them are made. */
function together(run: () => void) {
  depth++
  try {
    run()
    if (depth === 1) flush()
  } finally {
    depth--
  }
}
function setState(group: GroupData, next: State, user = false) {
  const change = { next, before: groups.get(group.id) === group ? group.state : undefined, user }
  group.state = next
  groups.set(group.id, group)
  if (depth) queue.push([group.id, change])
  else tell(group.id, change)
}
const setLayout = (group: GroupData, state: State, layout: Layout, user = false) => setState(group, { ...state, layout, wanted: { layout, size: state.size } }, user)
const found = (id: string) => {
  const group = groups.get(id)
  if (!group) throw Error(`Could not find Group with id "${id}"`)
  return group
}
/** The state for the size that the group has now. */
function current(group: GroupData): { changed: boolean; state: State } | undefined {
  const { state } = group
  const size = spaceOf(group)
  if (!size) return
  const rules = rulesOf(group, size)
  let { wanted } = state
  if (state.waiting) {
    const first = firstLayout(group, size)
    wanted = { size: first.size, layout: whole(group, first.layout) }
  }
  const layout = limited(withPixels(group, wanted, size), rules)
  return { changed: state.waiting || state.size !== size || !equal(state.layout, layout) || !sameRules(state.rules, rules), state: { waiting: false, rules, size, layout, wanted, pairs: state.pairs } }
}

// ---------- Where the pointer may take an edge ----------
const byPlace = (a: Node, b: Node) => {
  const place = a.compareDocumentPosition(b)
  return place & Node.DOCUMENT_POSITION_DISCONNECTED ? 0 : place & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : place & Node.DOCUMENT_POSITION_PRECEDING ? 1 : 0
}
const sorted = <T extends { element: HTMLElement }>(horizontal: boolean, list: T[]): T[] =>
  [...list].sort(({ element: a }, { element: b }) => (horizontal ? a.offsetLeft - b.offsetLeft || a.offsetWidth - b.offsetWidth : a.offsetTop - b.offsetTop || a.offsetHeight - b.offsetHeight) || byPlace(a, b))
const inOrder = (horizontal: boolean, list: { element: HTMLElement }[]) => sorted(horizontal, list).every((one, i) => one === list[i])

const isElement = (value: unknown): value is HTMLElement => !!value && (value as Node).nodeType === 1
const grown = ({ x, y, width, height }: Box, least: number): Box => {
  const [w, h] = [Math.max(width, least), Math.max(height, least)]
  return { x: x - (w - width) / 2, y: y - (h - height) / 2, width: w, height: h }
}
const isEdge = (one: Box | Edge): one is Edge => 'element' in one
/** The edges of the group. all: the disabled ones too. */
function hitsOf(group: GroupData, { expand = true, all = false } = {}): Hit[] {
  const { horizontal, items, edges } = group
  const children = sorted(horizontal, [...group.element.children].filter((el): el is HTMLElement => isElement(el) && !el.hasAttribute('data-resize-preview')).map((element) => ({ element }))).map(({ element }) => element)
  const enabled = children.filter((el) => el.hasAttribute('data-panel')).flatMap((el, i) => (el.hasAttribute('data-disabled') ? [] : [i]))
  if (!all && enabled.length < 2) return []
  const least = expand ? group.look.targets[isCoarsePointer() ? 'coarse' : 'fine'] : 0
  const hits: Hit[] = []
  let before: { item: Item; box: DOMRect } | undefined
  let between: Edge[] = []
  let other = false
  let off = false
  let index = -1
  let space: number | undefined
  for (const child of children) {
    if (child.hasAttribute('data-panel')) {
      index++
      const item = items.find(({ element }) => element === child)
      if (!item) continue
      const box = child.getBoundingClientRect()
      if (before) {
        const last = before.box
        const line = (at: DOMRect, end: boolean): Box =>
          horizontal ? { x: end ? at.right : at.left, y: at.top, width: 0, height: at.height } : { x: at.left, y: end ? at.bottom : at.top, width: at.width, height: 0 }
        let places: (Box | Edge)[] = between
        if (other && between.length < 2) {
          // Something of the page is between the panels: each one has its own border.
          const [edge] = between
          places = [line(last, true), line(box, false)]
          if (edge) {
            const at = edge.element.getBoundingClientRect()
            const middle = horizontal ? at.x + at.width / 2 : at.y + at.height / 2
            const far = (one: DOMRect) => {
              const [from, to] = horizontal ? [one.left, one.right] : [one.top, one.bottom]
              return middle >= from && middle <= to ? 0 : Math.min(Math.abs(middle - from), Math.abs(middle - to))
            }
            places = [edge, places[far(box) < far(last) ? 0 : 1]!]
          }
        } else if (!between.length) places = [horizontal ? { x: last.right, y: box.top, width: box.left - last.right, height: box.height } : { x: box.left, y: last.bottom, width: box.width, height: box.top - last.bottom }]
        for (const place of places) {
          if (all || (!off && index > enabled[0]! && index <= enabled.at(-1)!)) {
            space ??= spaceOf(group) * scaleOf(group)
            hits.push({ group, space, items: [before.item, item], edge: isEdge(place) ? place : undefined, box: grown(isEdge(place) ? place.element.getBoundingClientRect() : place, least) })
          }
          off = false
        }
      }
      other = false
      before = { item, box }
      between = []
    } else if (child.hasAttribute('data-separator')) {
      if (child.hasAttribute('aria-disabled')) off = true
      const edge = edges.find(({ element }) => element === child)
      if (edge) between.push(edge)
      else {
        before = undefined
        between = []
      }
    } else other = true
  }
  return hits
}
const pairsOf = (group: GroupData) => new Map(hitsOf(group, { all: true }).flatMap(({ edge, items }) => (edge ? [[edge, items] as const] : [])))

const distance = ({ x, y }: { x: number; y: number }, box: Box) => {
  const far = (at: number, from: number, size: number) => (at >= from && at <= from + size ? 0 : Math.min(Math.abs(at - from), Math.abs(at - from - size)))
  return { x: far(x, box.x, box.width), y: far(y, box.y, box.height) }
}
const matches = (element: Element, selector: string) => {
  try {
    return element.matches(selector)
  } catch {
    return false
  }
}
/** If the pointer is on something that is over the group, as a window. */
function hidden(group: GroupData, target: EventTarget | null, box: Box): boolean {
  if (!isElement(target)) return false
  for (const [layer, open] of [['dialog', ':modal'], ['[popover]', ':popover-open']] as const) {
    const over = target.closest(layer)
    if (over && !over.contains(group.element) && matches(over, open)) return true
  }
  return isCovered(target, group.element, box)
}
function hitsAt({ clientX, clientY, target }: { clientX: number; clientY: number; target: EventTarget | null }, document: Document): Hit[] {
  const point = { x: clientX, y: clientY }
  const hits: Hit[] = []
  for (const group of groups.values()) {
    const { element, disabled, horizontal, look } = group
    if (disabled || !element.isConnected || element.ownerDocument !== document) continue
    const near = distance(point, element.getBoundingClientRect())
    if (Math.max(near.x, near.y) > Math.max(look.targets.coarse, look.targets.fine)) continue
    let best: { hit: Hit; x: number; y: number } | undefined
    for (const hit of hitsOf(group)) {
      const { x, y } = distance(point, hit.box)
      const [main, cross] = horizontal ? [x, y] : [y, x]
      const [bestMain, bestCross] = !best ? [Infinity, Infinity] : horizontal ? [best.x, best.y] : [best.y, best.x]
      if (main < bestMain || (main === bestMain && cross <= bestCross)) best = { hit, x, y }
    }
    if (best && best.x <= 0 && best.y <= 0 && !hidden(group, target, best.hit.box)) hits.push(best.hit)
  }
  return hits
}

// ---------- The cursor ----------
const [LEFT, RIGHT, UP, DOWN] = [1, 2, 4, 8] as const
const cursors = new WeakMap<Document, { sheet: CSSStyleSheet; shown: string | undefined }>()
/** An arrow for only one side, when the panels cannot go further to the other. Safari does not draw it. */
function cursorOf(state: Hover | Active): string | undefined {
  const kinds = state.hits.filter(({ group }) => !group.look.disableCursor).map(({ group }) => group.horizontal)
  if (!kinds.length) return
  const arrows = /Chrome|Firefox/.test(navigator.userAgent)
  const { flags } = state
  if (arrows && state.kind === 'active' && flags) {
    const side = (flags & UP ? 's' : flags & DOWN ? 'n' : '') + (flags & LEFT ? 'e' : flags & RIGHT ? 'w' : '')
    if (side) return side + '-resize'
  }
  if (kinds.includes(true) && kinds.includes(false)) return arrows ? 'move' : 'grab'
  return kinds.includes(true) ? (arrows ? 'ew-resize' : 'col-resize') : arrows ? 'ns-resize' : 'row-resize'
}
function drawCursor(document: Document) {
  if (!document.defaultView || !document.adoptedStyleSheets) return
  let own = cursors.get(document)
  if (!own) {
    own = { sheet: new document.defaultView.CSSStyleSheet(), shown: undefined }
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, own.sheet]
    cursors.set(document, own)
  }
  const cursor = interaction.kind !== 'inactive' && interaction.document === document ? cursorOf(interaction) : undefined
  if (own.shown === cursor) return
  own.shown = cursor
  own.sheet.replaceSync(cursor ? `*, *:hover {cursor: ${cursor} !important; }` : '')
}

// ---------- The pointer ----------
let interaction: Interaction = { kind: 'inactive' }
const watchers = new Set<(now: Interaction) => void>()
const watch = (watcher: (now: Interaction) => void) => {
  watchers.add(watcher)
  return () => void watchers.delete(watcher)
}
function interact(next: Interaction) {
  const before = interaction
  interaction = next
  if (before.kind === 'active' && next.kind !== 'active' && before.moved) {
    const { document, hits } = before
    for (const { edge } of hits) if (edge && document.activeElement === edge.element) edge.element.blur()
    // The end of a drag is not a click on what is there.
    const stop = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
      end()
    }
    const end = () => document.removeEventListener('click', stop, true)
    document.addEventListener('click', stop, true)
    setTimeout(end, 0)
  }
  const documents = new Set([before, next].flatMap((one) => (one.kind === 'inactive' ? [] : [one.document])))
  callAll([...[...documents].map((document) => () => drawCursor(document)), ...[...watchers].map((watcher) => () => watcher(next))])
}
type Pointer = { clientX: number; clientY: number; movementX: number; movementY: number }
const pairIn = ({ group, items }: Hit) => items.map((item) => group.items.indexOf(item)) as [number, number]
/** Takes the edges to the pointer. outside: it left the page. */
function follow(event: Pointer, commit: boolean, outside = false) {
  if (interaction.kind !== 'active') return
  const active = interaction
  const shown = new Map(active.shown)
  let { previews } = active
  let flags = 0
  together(() => {
    for (const hit of active.hits) {
      const { group, space } = hit
      const { horizontal, items, state } = group
      const { snapBehavior, disableCursor } = group.look
      const start = active.start.get(group)
      if ((commit && !group.previews && snapBehavior !== 'on-release') || !start || groups.get(group.id) !== group) continue
      const [at, from] = horizontal ? [event.clientX, active.point.x] : [event.clientY, active.point.y]
      const raw = outside ? (at < 0 ? -100 : 100) : ((at - from) / space) * 100
      const before = group.previews ? (shown.get(group) ?? state.layout) : state.layout
      const pair = pairIn(hit)
      const delta = snapPointer(raw, start, state.rules, pair, snapBehavior, commit || group.previews)
      const next = shift(delta, start, state.rules, pair, before, 'mouse')
      if (group.previews && !commit && !equal(next, before)) {
        shown.set(group, next)
        let total = 0
        const offsets = items.map(({ id }) => {
          total += next[id]! - start[id]!
          return total * (space / 100)
        })
        previews = previews.map((preview) => (preview.group !== group || offsets[preview.index] === preview.offset ? preview : { ...preview, offset: offsets[preview.index]! }))
      }
      const stuck = equal(next, before) && (delta === raw || equal(shift(raw, start, state.rules, pair, before, 'mouse'), before))
      if (stuck && raw && !disableCursor) flags |= horizontal ? (raw < 0 ? LEFT : RIGHT) : raw < 0 ? UP : DOWN
      if ((!group.previews || commit) && !equal(next, state.layout)) setLayout(group, state, next)
    }
    const [across, down] = [LEFT | RIGHT, UP | DOWN]
    interact({
      ...active,
      shown,
      previews,
      flags: ((event.movementX ? flags : active.flags) & across) | ((event.movementY ? flags : active.flags) & down),
      moved: active.moved || event.clientX !== active.point.x || event.clientY !== active.point.y,
    })
  })
}
const isSame = (active: Active, { pointerId, pointerType }: { pointerId?: number | undefined; pointerType?: string | undefined }) => pointerId === active.pointerId || (pointerType === 'pen' && active.pointerType === 'pen')
const mine = (document: Document, pointer: { pointerId?: number | undefined; pointerType?: string | undefined } = {}) =>
  interaction.kind === 'active' && interaction.document === document && (pointer.pointerId === undefined || isSame(interaction, pointer)) ? interaction : undefined
function finish(active: Active) {
  flush()
  interact({ kind: 'inactive' })
  for (const { group } of active.hits) if (groups.get(group.id) === group) setState(group, group.state, true)
}
/** The browser took the pointer away: what is on the screen stays. */
function abort(document: Document, pointer?: { pointerId?: number | undefined; pointerType?: string | undefined }) {
  const active = mine(document, pointer)
  if (!active) return
  together(() => {
    for (const [group, layout] of active.shown) if (group.previews && groups.get(group.id) === group && !equal(layout, group.state.layout)) setLayout(group, group.state, layout)
    for (const hit of active.hits) {
      const { group } = hit
      const { state } = group
      const start = active.start.get(group)
      if (group.look.snapBehavior !== 'on-release' || group.previews || !start || groups.get(group.id) !== group || !state.rules.some((rule) => rule.snaps.length)) continue
      const [first, second] = hit.items.map(({ id }) => state.layout[id]! - start[id]!) as [number, number]
      const pair = pairIn(hit)
      const next = shift(snapPointer(first || -second, start, state.rules, pair, 'on-release', true), start, state.rules, pair, state.layout, 'mouse')
      if (!equal(next, state.layout)) setLayout(group, state, next)
    }
    finish(active)
  })
}
function complete(document: Document, event: Pointer & { pointerId?: number; pointerType?: string }): boolean {
  const active = mine(document, event)
  if (!active) return false
  together(() => {
    follow(event, true)
    finish(active)
  })
  return active.hits.length > 0
}

const documentOf = (event: Event) => event.currentTarget as Document
function onPointerDown(event: PointerEvent) {
  if (event.defaultPrevented || (event.pointerType === 'mouse' && event.button > 0)) return
  if (interaction.kind === 'active') {
    if (isSame(interaction, event)) abort(interaction.document)
    return
  }
  const document = documentOf(event)
  const hits = hitsAt(event, document)
  if (!hits.length) return
  hits.find(({ edge }) => edge)?.edge?.element.focus({ focusVisible: false, preventScroll: true } as FocusOptions)
  const start = new Map(hits.map(({ group }) => [group, group.state.layout]))
  interact({
    kind: 'active',
    hits,
    flags: 0,
    document,
    start,
    shown: new Map(start),
    point: { x: event.clientX, y: event.clientY },
    pointerId: event.pointerId,
    pointerType: event.pointerType,
    previews: [...start.keys()].flatMap((group) => (group.previews ? previewsOf(group, hits) : [])),
    moved: false,
  })
  event.preventDefault()
}
function onPointerMove(event: PointerEvent) {
  if (event.defaultPrevented) return
  const document = documentOf(event)
  if (interaction.kind === 'active') {
    const active = mine(document, event)
    if (!active) return
    // It went up outside of the window.
    if (event.buttons === 0) return abort(document, event)
    for (const { edge } of active.hits) if (edge?.element.isConnected && !edge.element.hasPointerCapture?.(event.pointerId)) edge.element.setPointerCapture?.(event.pointerId)
    return follow(event, false)
  }
  const hits = hitsAt(event, document)
  if (!hits.length) {
    if (interaction.kind === 'hover') interact({ kind: 'inactive' })
    return
  }
  const before = interaction.kind === 'hover' && interaction.document === document ? interaction.hits : []
  if (before.length !== hits.length || hits.some(({ group, edge, items }, i) => before[i]!.group !== group || before[i]!.edge !== edge || before[i]!.items.some((item, side) => item !== items[side]))) interact({ kind: 'hover', flags: 0, hits, document })
}
const handlers = {
  contextmenu(event: MouseEvent) {
    if (event.defaultPrevented) return
    const { clientX, clientY, movementX, movementY } = event
    complete(documentOf(event), { clientX, clientY, movementX, movementY })
  },
  dblclick(event: MouseEvent) {
    if (event.defaultPrevented) return
    for (const { edge, group, items } of hitsAt(event, documentOf(event))) {
      const item = edge && !edge.disableDoubleClick && items.find(({ props }) => props.defaultSize !== undefined)
      if (!item) continue
      panelHandle(group.id, item.id, true).resize(item.props.defaultSize!)
      event.preventDefault()
    }
  },
  lostpointercapture(event: PointerEvent) {
    if (interaction.kind !== 'active') return
    const elements = interaction.hits.flatMap(({ edge }) => (edge ? [edge.element] : []))
    if (elements.some((element) => element === event.target) && !elements.some((element) => element.hasPointerCapture?.(event.pointerId))) abort(documentOf(event), event)
  },
  pointercancel: (event: PointerEvent) => abort(documentOf(event), event),
  pointerdown: onPointerDown,
  pointerup(event: PointerEvent) {
    if (event.defaultPrevented || (event.pointerType === 'mouse' && event.button > 0)) return
    if (complete(documentOf(event), event)) event.preventDefault()
  },
}
const laterHandlers = {
  pointermove: onPointerMove,
  pointerleave(event: PointerEvent) {
    if (mine(documentOf(event), event)) follow(event, false, true)
  },
  pointerout(event: PointerEvent) {
    // A page inside of this one does not tell where the pointer is.
    if (isElement(event.relatedTarget) && event.relatedTarget.localName === 'iframe' && interaction.kind === 'hover' && interaction.document === event.currentTarget) interact({ kind: 'inactive' })
  },
}
const windowHandlers = {
  blur: (event: Event) => event.target === event.currentTarget && abort((event.currentTarget as Window).document),
  pagehide: (event: Event) => abort((event.currentTarget as Window).document),
}
const documents = new Map<Document, { count: number; stop: AbortController }>()
function listenTo(document: Document) {
  let own = documents.get(document)
  if (!own) {
    own = { count: 0, stop: new AbortController() }
    documents.set(document, own)
    const { signal } = own.stop
    const add = (target: EventTarget | null, all: object, capture: boolean) => {
      for (const [name, handler] of Object.entries(all)) target?.addEventListener(name, handler, { capture, signal })
    }
    add(document, handlers, true)
    add(document, laterHandlers, false)
    add(document.defaultView, windowHandlers, false)
  }
  own.count++
  return () => {
    if (--own.count) return
    own.stop.abort()
    documents.delete(document)
  }
}

// ---------- The keys ----------
const byKey = (group: GroupData, state: State, pair: Pair, direction: 1 | -1, edge: boolean): number | undefined => {
  const deltas = snapDeltas(state.layout, state.rules, pair.map((item) => group.items.indexOf(item)) as [number, number], 'key')
  if (!deltas.length) return direction * (edge ? 100 : 5)
  const ahead = deltas.filter((delta) => direction * delta > 0 && (edge || !same(delta, 0)))
  return edge ? (ahead.length ? direction * Math.max(...ahead.map(Math.abs)) : undefined) : nearest(ahead, 0)
}
function onKeyDown(event: KeyboardEvent) {
  if (event.defaultPrevented) return
  const group = [...groups.values()].find(({ edges }) => edges.some(({ element }) => element === event.currentTarget))
  const edge = group?.edges.find(({ element }) => element === event.currentTarget)
  if (!group || !edge || group.disabled || edge.disabled) return
  const { state, horizontal } = group
  const pair = state.waiting ? undefined : state.pairs.get(edge)
  const by = (delta: number | undefined) => {
    if (delta === undefined || !pair) return
    const next = settled(shift(delta, state.layout, state.rules, pair.map((item) => group.items.indexOf(item)) as [number, number], state.layout, 'key'), state.rules)
    if (!equal(state.layout, next)) setLayout(group, state, next, true)
  }
  const arrow = { ArrowLeft: [true, -1], ArrowRight: [true, 1], ArrowUp: [false, -1], ArrowDown: [false, 1] }[event.key] as [boolean, 1 | -1] | undefined
  if (arrow) {
    event.preventDefault()
    if (arrow[0] === horizontal && pair) by(byKey(group, state, pair, arrow[1], false))
  } else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault()
    if (pair) by(byKey(group, state, pair, event.key === 'End' ? 1 : -1, true))
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const rule = pair && state.rules.find(({ id }) => id === pair[0].id)
    if (!pair || !rule?.collapsible) return
    const size = state.layout[rule.id]!
    by((size === rule.collapsed ? openSize(group, state, pair[0], rule) : rule.collapsed) - size)
  } else if (event.key === 'F6') {
    event.preventDefault()
    const all = group.edges.filter(({ disabled }) => !disabled)
    all.at((all.indexOf(edge) + (event.shiftKey ? -1 : 1)) % all.length)?.element.focus({ preventScroll: true })
  }
}
/** The size of the panel before it was closed, or the least that it accepts. */
function openSize(group: GroupData, state: State, item: Item, rule: Rule): number {
  const kept = group.kept.opened[item.id]
  if (kept) return item.props.behavior !== 'preserve-pixel-size' || kept.space <= 0 || state.size <= 0 || kept.space === state.size ? kept.size : round((kept.size * kept.space) / state.size)
  const snaps = rule.snaps.filter((snap) => compare(snap, rule.min) >= 0 && compare(snap, rule.max) <= 0)
  return snaps.length ? Math.min(...snaps) : rule.min
}

// ---------- What the page may call ----------
const groupHandle = (id: string): GroupImperativeHandle => ({
  getLayout() {
    const { state } = found(id)
    return state.waiting ? {} : state.layout
  },
  setLayout(layout) {
    const group = found(id)
    const now = current(group)
    const state = now?.state ?? group.state
    const next = limited(settled(layout, state.rules), state.rules)
    if (state.waiting) return state.layout
    if (!equal(state.layout, next)) setLayout(group, state, next)
    else if (now?.changed) setState(group, state)
    return next
  },
})
/** The new sizes of all when one of them has a size of its own. */
function withSize(size: number, index: number, before: number[], rules: Rule[], partial: boolean): number[] {
  const at = before[index]!
  const last = index === rules.length - 1
  const closed = (i: number, sizes: number[]) => rules[i]!.collapsible && same(sizes[i]!, rules[i]!.collapsed)
  // No one is left to take the space.
  if (last && size < at && rules.slice(0, index).every((_, i) => closed(i, before))) return [...before.slice(0, index), round(100 - before.slice(0, index).reduce((sum, one) => sum + one, 0))]
  const rule = rules[index]!
  const target = fit(rule, at, size, true)
  const next = [...before]
  const steps = index === 0 ? [1] : last ? [-1] : [1, -1]
  let left = target - at
  for (const step of steps)
    for (let i = index + step; i >= 0 && i < rules.length && !same(left, 0); i += step) {
      const { min, max } = rules[i]!
      const own = next[i]!
      if (closed(i, next) || (left > 0 ? compare(own, min) <= 0 : compare(own, max) >= 0)) continue
      const other = left > 0 ? Math.max(min, own - left) : Math.min(max, own - left)
      left -= own - other
      next[i] = round(other)
    }
  next[index] = round(target - left)
  if (same(left, 0) || (partial && compare(next[index]!, rule.min) >= 0)) return next

  const against = (step: number, sizes: number[], delta: number) => {
    const find = (accepts: (i: number) => boolean) => {
      for (let i = index + step; i >= 0 && i < rules.length; i += step) if (!closed(i, sizes) && accepts(i)) return i
      return
    }
    const other = find((i) => (delta > 0 ? compare(sizes[i]!, rules[i]!.min) > 0 : compare(sizes[i]!, rules[i]!.max) < 0)) ?? find(() => true) ?? index + step
    return move(step * delta, sizes, rules, step > 0 ? [index, other] : [other, index], sizes, 'code')
  }
  if (steps.length === 1) return against(steps[0]!, before, size - at)
  const both = (first: number) => {
    const sizes = against(first, before, size - at)
    return same(size, sizes[index]!) ? sizes : against(-first, sizes, size - sizes[index]!)
  }
  const opensOther = (sizes: number[]) => rules.some((_, i) => i !== index && closed(i, before) !== closed(i, sizes))
  const after = both(1)
  if (!opensOther(after)) return after
  const other = both(-1)
  return opensOther(other) ? after : other
}
function panelHandle(groupId: string, id: string, user = false): PanelImperativeHandle {
  const find = () => {
    const group = found(groupId)
    const index = group.items.findIndex((item) => item.id === id)
    const rule = group.state.rules.find((one) => one.id === id)
    if (index < 0 || !rule || group.state.layout[id] === undefined) throw Error(`Layout not found for Panel ${id}`)
    return { group, item: group.items[index]!, rule, size: group.state.layout[id] }
  }
  const synced = () => {
    const { group, item } = find()
    const now = current(group)
    const state = now?.state ?? group.state
    const index = state.rules.findIndex((one) => one.id === id)
    return { group, item, index, rule: state.rules[index]!, state, size: state.layout[id]!, changed: !!now?.changed }
  }
  const set = (size: number, { group, index, state, size: before, changed }: ReturnType<typeof synced>, partial = false) => {
    if (size === before) return
    const next = named(settle(withSize(size, index, sizesOf(state.layout, state.rules), state.rules, partial), state.rules), state.rules)
    if (!equal(state.layout, next)) setLayout(group, state, next, user)
    else if (changed) setState(group, state, user)
  }
  return {
    collapse() {
      const now = synced()
      if (!now.rule.collapsible || now.size === now.rule.collapsed) return
      now.group.kept.opened[id] = { space: now.state.size, size: now.size }
      set(now.rule.collapsed, now)
    },
    expand() {
      const now = synced()
      if (now.rule.collapsible && now.size === now.rule.collapsed) set(openSize(now.group, now.state, now.item, now.rule) || 1, now, true)
    },
    getSize() {
      const { group, item, size } = find()
      return { asPercentage: size, inPixels: lengthOf(group, item.element) }
    },
    isCollapsed() {
      const { rule, size } = find()
      return rule.collapsible && same(rule.collapsed, size)
    },
    resize(value) {
      const now = synced()
      const { rule, item, state } = now
      const size = toPercentage(value, state.size, { ownerDocument: item.element.ownerDocument, element: item.element })
      const snaps = rule.snaps.filter((snap) => compare(snap, rule.min) >= 0 && compare(snap, rule.max) <= 0)
      set(rule.snaps.length ? (nearest(rule.collapsible ? [...snaps, rule.collapsed] : snaps, size) ?? size) : size, now)
    },
  }
}

// ---------- From the page to the list ----------
function mount(group: GroupData) {
  let on = true
  const unique = (kind: string, list: { id: string }[]) => {
    for (const [i, { id }] of list.entries()) if (list.findIndex((one) => one.id === id) !== i) throw Error(`${kind} ids must be unique; id "${id}" was used more than once`)
  }
  unique('Panel', group.items)
  unique('Separator', group.edges)
  const observer = new ResizeObserver((entries) => {
    // The browser gives the group first. In a closed tab, nobody hears of a size of zero.
    let closed = false
    together(() =>
      callAll(
        entries.map(({ target, borderBoxSize }) => () => {
          if (closed) return
          const own = target === group.element
          if (on && (own || group.state.waiting)) {
            const now = current(group)
            if (now?.changed) setState(group, now.state)
            closed = own && !now
          }
          if (!own) tellSize(group, target, borderBoxSize[0])
        }),
      ),
    )
  })
  for (const { element } of [group, ...group.items]) observer.observe(element)
  const size = spaceOf(group)
  const rules = rulesOf(group, size)
  const first = firstLayout(group, size)
  setState(group, {
    waiting: !size,
    rules,
    size,
    layout: limited(withPixels(group, first, size), rules),
    wanted: { size: first.size, layout: whole(group, first.layout) },
    pairs: pairsOf(group),
  })
  for (const { element } of group.edges) element.addEventListener('keydown', onKeyDown)
  const stop = listenTo(group.element.ownerDocument)
  return () => {
    on = false
    if (groups.get(group.id) === group) groups.delete(group.id)
    forget(group)
    for (const { element } of group.edges) element.removeEventListener('keydown', onKeyDown)
    stop()
    observer.disconnect()
  }
}
function tellSize(group: GroupData, target: Element, box: ResizeObserverSize | undefined) {
  const item = group.items.find(({ element }) => element === target)
  if (!item?.onResize || !box) return
  const inPixels = lengthOf(group, item.element)
  const exact = group.horizontal ? box.inlineSize : box.blockSize
  const { last } = item
  item.last = { asPercentage: round(((exact > 0 && Math.abs(exact - inPixels) < 1 ? exact : inPixels) / spaceOf(group)) * 100), inPixels }
  item.onResize(item.last, last)
}
/** The group left the page during a drag. */
function forget(group: GroupData) {
  if (interaction.kind === 'inactive') return
  const hits = interaction.hits.filter((hit) => hit.group !== group)
  if (hits.length === interaction.hits.length) return
  if (!hits.length) interact({ kind: 'inactive' })
  else if (interaction.kind === 'hover') interact({ ...interaction, hits })
  else {
    const without = <T>(map: Map<GroupData, T>) => new Map([...map].filter(([one]) => one !== group))
    interact({ ...interaction, flags: 0, hits, start: without(interaction.start), shown: without(interaction.shown), previews: interaction.previews.filter((preview) => preview.group !== group) })
  }
}
/** Keeps the layout of these panels, and the size of the ones that closed. */
function remember({ kept, items, ...group }: GroupData, { next, before }: Change) {
  kept.layouts[items.map(({ id }) => id).join(',')] = { ...next.wanted, behaviors: behaviorsOf({ ...group, items, kept }) }
  if (!before) return
  for (const rule of next.rules) {
    const size = before.layout[rule.id]!
    const old = before.rules.find(({ id }) => id === rule.id) ?? rule
    if (rule.collapsible && size !== undefined && same(rule.collapsed, next.layout[rule.id]!) && !same(old.collapsed, size)) kept.opened[rule.id] = { space: before.size, size }
  }
}
function previewsOf(group: GroupData, hits: Hit[]): Preview[] {
  const { element, horizontal, items } = group
  const own = element.getBoundingClientRect()
  const middle = (box: Box) => (horizontal ? box.x + box.width / 2 : box.y + box.height / 2)
  return hitsOf(group, { expand: false, all: true }).map(({ items: [first], box, edge }, i) => ({
    active: hits.some((hit) => hit.group === group && hit.items[0] === first && (edge || hit.edge ? hit.edge === edge : same(middle(box), middle(hit.box)))),
    group,
    key: edge ? 'separator-' + edge.id : `panel-${first.id}-${i}`,
    offset: 0,
    index: items.indexOf(first),
    box: {
      x: (horizontal && !edge ? middle(box) : box.x) - own.x - element.clientLeft + element.scrollLeft,
      y: (!horizontal && !edge ? middle(box) : box.y) - own.y - element.clientTop + element.scrollTop,
      width: horizontal && !edge ? 0 : box.width,
      height: !horizontal && !edge ? 0 : box.height,
    },
    edge,
  }))
}

// ---------- React ----------
/** The same function always, that calls the newest one. */
function useStable<A extends unknown[], R>(call: (...args: A) => R): (...args: A) => R {
  const last = useRef(call)
  useLayoutEffect(() => {
    last.current = call
  })
  return useCallback((...args: A) => last.current(...args), [])
}
const isId = (value: unknown): value is string | number => (typeof value === 'string' && value !== '') || typeof value === 'number'
function useOwnId(id: string | number | undefined): string {
  const made = useReactId()
  return isId(id) ? `${id}` : made
}
const testId = (props: object, id: unknown) => [(props as { 'data-testid'?: unknown })['data-testid'], id].filter(isId).map(String)[0]
const growOf = (size: number) => Number.parseFloat(((size / 100) * 1.001).toFixed(5))

interface GroupValue {
  id: string
  orientation: Orientation
  look: Look
  addItem(item: Item): () => void
  addEdge(edge: Edge): () => void
  setOverlay(props: SeparatorOverlayProps | undefined): void
  renewRules(): void
}
const GroupContext = /* @__PURE__ */ createContext<GroupValue | null>(null)
const ParentGroupContext = /* @__PURE__ */ createContext<ParentGroup | null>(null)
const ParentPanelContext = /* @__PURE__ */ createContext<ParentPanel | null>(null)
export const useParentGroup = (): ParentGroup | null => useContext(ParentGroupContext)
export const useParentPanel = (): ParentPanel | null => useContext(ParentPanelContext)
function useGroup(): GroupValue {
  const group = useContext(GroupContext)
  if (!group) throw Error('Group Context not found; did you render a Panel or Separator outside of a Group?')
  return group
}

export function useIsResizing(id?: string): boolean {
  const near = useContext(GroupContext)?.id
  const [is, setIs] = useState(false)
  const own = id ?? near
  useLayoutEffect(() => {
    const read = (now: Interaction) => setIs(now.kind === 'active' && now.hits.some(({ group }) => group.id === own))
    read(interaction)
    return watch(read)
  }, [own])
  return is
}
/** Until the group is drawn with its sizes, so that a transition of the page does not run on the first one. */
function useIsPending(id: string): boolean {
  const [pending, setPending] = useState(true)
  useLayoutEffect(() => {
    let frame: number | undefined
    let done = false
    const check = () => {
      if (stateOf(id)?.waiting !== false) {
        if (frame !== undefined) cancelAnimationFrame(frame)
        frame = undefined
        done = false
        setPending(true)
      } else if (!done && frame === undefined)
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            frame = undefined
            done = true
            setPending(false)
          })
        })
    }
    check()
    const stop = listen(id, check)
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      stop()
    }
  }, [id])
  return pending
}

export const Group: Part<GroupProps> = /* @__PURE__ */ part('Group', ({
  children, className, defaultLayout, disableCursor, disabled, elementRef, groupRef, id: givenId, onLayoutChange, onLayoutChanged, orientation = 'horizontal', resizePreviewMode = 'panel',
  resizeTargetMinimumSize = { coarse: 20, fine: 10 }, snapBehavior = 'on-drag', style, ...rest
}: GroupProps) => {
  const id = useOwnId(givenId)
  const horizontal = orientation === 'horizontal'
  const previews = resizePreviewMode === 'separator'
  const element = useRef<HTMLDivElement | null>(null)
  const [version, setVersion] = useState({})
  const [overlay, setOverlay] = useState<SeparatorOverlayProps>()
  const [shown, setShown] = useState<Preview[]>([])
  const [own] = useState(() => ({
    items: [] as Item[],
    edges: [] as Edge[],
    order: [] as HTMLElement[],
    kept: { layouts: {}, opened: {} } as Kept,
    look: { defaultLayout, disableCursor, targets: resizeTargetMinimumSize, snapBehavior } as Look,
    group: undefined as GroupData | undefined,
    told: [{}, {}] as [Layout, Layout],
  }))
  const resizing = useIsResizing(id)
  const pending = useIsPending(id)

  const tellPage = useStable((layout: Layout, done: boolean, user: boolean, requestedLayout: Layout) => {
    try {
      if (!equal(own.told[0], layout)) {
        own.told[0] = layout
        onLayoutChange?.(layout)
      }
    } finally {
      if (done && !equal(own.told[1], layout)) {
        own.told[1] = layout
        onLayoutChanged?.(layout, { isUserInteraction: user, requestedLayout })
      }
    }
  })

  const handle = useRef<GroupImperativeHandle>({ getLayout: () => ({}), setLayout: (layout) => layout })
  useImperativeHandle(groupRef, () => handle.current, [])
  useLayoutEffect(() => {
    Object.assign(handle.current, groupHandle(id))
    Object.assign(own.look, { defaultLayout, disableCursor, targets: resizeTargetMinimumSize, snapBehavior })
  })
  const parent = useMemo<ParentGroup>(() => ({ getLayout: () => handle.current.getLayout(), id, orientation, setLayout: (layout) => handle.current.setLayout(layout) }), [id, orientation])
  const context = useMemo<GroupValue>(() => {
    const adds =
      <T extends { element: HTMLElement }>(list: 'items' | 'edges') =>
      (one: T) => {
        const lists = own as unknown as Record<string, T[]>
        lists[list] = sorted(horizontal, [...lists[list]!, one])
        setVersion({})
        return () => {
          lists[list] = lists[list]!.filter((other) => other !== one)
          setVersion({})
        }
      }
    return {
      id,
      orientation,
      look: own.look,
      addItem: adds<Item>('items'),
      addEdge: adds<Edge>('edges'),
      setOverlay,
      renewRules() {
        const group = groups.get(id)
        if (group) setState(group, { ...group.state, rules: rulesOf(group, group.state.size) })
      },
    }
  }, [id, orientation])

  // version changes with the list of panels.
  useLayoutEffect(() => {
    if (!element.current) return
    own.items = sorted(horizontal, own.items)
    own.edges = sorted(horizontal, own.edges)
    own.order = [...own.items, ...own.edges].map((one) => one.element).sort(byPlace)
    const given = own.look.defaultLayout
    const group: GroupData = {
      id,
      element: element.current,
      disabled: !!disabled,
      horizontal,
      items: own.items,
      edges: own.edges,
      previews,
      look: own.look,
      defaultLayout: given && Object.keys(given).length === own.items.length ? Object.fromEntries(own.items.flatMap((item) => (given[item.id] === undefined ? [] : [[item.id, given[item.id]!]]))) : undefined,
      kept: own.kept,
      state: undefined as unknown as State,
    }
    own.group = group
    const unmount = mount(group)
    if (!group.state.waiting && group.state.rules.length)
      try {
        tellPage(group.state.layout, true, false, group.state.wanted.layout)
      } catch (error) {
        unmount()
        throw error
      }
    /** The page may have changed the order with CSS. */
    const sort = () => {
      const { width, height } = group.element.getBoundingClientRect()
      if ((!width && !height) || groups.get(id) !== group || (inOrder(horizontal, group.items) && inOrder(horizontal, group.edges))) return
      group.items.splice(0, Infinity, ...sorted(horizontal, group.items))
      group.edges.splice(0, Infinity, ...sorted(horizontal, group.edges))
      setState(group, { ...group.state, rules: rulesOf(group, group.state.size), pairs: pairsOf(group) })
    }
    const onFocus = (event: FocusEvent) => group.edges.some((edge) => edge.element === event.target) && sort()
    group.element.addEventListener('focusin', onFocus)
    const stop = listen(id, (change) => {
      const { next, user } = change
      if (next.waiting || !next.rules.length) return
      const waited = change.before?.waiting
      remember(group, waited ? { ...change, before: undefined } : change)
      if (waited) sort()
      tellPage(next.layout, interaction.kind !== 'active' || !interaction.hits.some((hit) => hit.group === group), user, next.wanted.layout)
    })
    return () => {
      own.group = undefined
      group.element.removeEventListener('focusin', onFocus)
      unmount()
      stop()
    }
  }, [disabled, id, horizontal, version, previews])
  // The panels changed places without a new one.
  useLayoutEffect(() => {
    if (own.order.some((one, i) => i && byPlace(own.order[i - 1]!, one) > 0)) setVersion({})
  })
  useEffect(() => {
    if (own.group) own.group.defaultLayout = defaultLayout
  })
  useLayoutEffect(() => {
    if (!previews) return setShown([])
    const read = (now: Interaction) => {
      const next = now.kind === 'active' ? now.previews.filter((one) => one.group.id === id && (one.active || !same(one.offset, 0))) : []
      setShown((last) => (last.length === next.length && next.every((one, i) => one === last[i]) ? last : next))
    }
    read(interaction)
    return watch(read)
  }, [id, previews])

  return createElement(ParentGroupContext.Provider, { value: parent }, createElement(GroupContext.Provider, { value: context }, createElement(
    'div',
    {
      ...rest,
      className,
      'data-group': true,
      'data-resizing': resizing || pending || undefined,
      'data-testid': testId(rest, givenId),
      id,
      ref: useRefs(element, elementRef),
      style: {
        height: '100%', width: '100%', overflow: 'hidden', position: previews ? 'relative' : undefined,
        ...style,
        display: 'flex', flexDirection: horizontal ? 'row' : 'column', flexWrap: 'nowrap', touchAction: horizontal ? 'pan-y' : 'pan-x',
      },
    } as HTMLAttributes<HTMLDivElement>,
    children,
    shown.map((preview) => createElement(PreviewOf, { key: preview.key, overlay, preview })),
  )))
})

const reset: CSSProperties = { minHeight: 0, maxHeight: '100%', height: 'auto', minWidth: 0, maxWidth: '100%', width: 'auto', border: 'none', borderWidth: 0, padding: 0, margin: 0 }
const nothing = () => {}
export const Panel: Part<PanelProps> = /* @__PURE__ */ part('Panel', ({
  children, className, collapsedSize = '0%', collapsedThreshold, collapsible = false, defaultSize, disabled, elementRef, groupResizeBehavior = 'preserve-relative-size', id: givenId, maxSize = '100%', minSize = '0%',
  onResize, panelRef, snapSizes, style, ...rest
}: PanelProps) => {
  const id = useOwnId(givenId)
  const { id: groupId, orientation, look, addItem, renewRules } = useGroup()
  const element = useRef<HTMLDivElement | null>(null)
  const item = useRef<Item | undefined>(undefined)
  const first = useRef(disabled)
  const snaps = JSON.stringify(snapSizes)
  const told = useStable((size: PanelSize, before: PanelSize | undefined) => onResize?.(size, givenId, before))
  const listens = !!onResize
  useLayoutEffect(() => {
    first.current = disabled
  })
  useLayoutEffect(() => {
    if (!element.current) return
    item.current = {
      element: element.current,
      id,
      onResize: listens ? told : undefined,
      disabled: first.current,
      props: { behavior: groupResizeBehavior, collapsedSize, collapsedThreshold, collapsible, defaultSize, maxSize, minSize, snapSizes: snaps ? (JSON.parse(snaps) as Size[]) : undefined },
    }
    return addItem(item.current)
  }, [groupResizeBehavior, collapsedSize, collapsedThreshold, collapsible, defaultSize, listens, id, maxSize, minSize, addItem, snaps])
  useEffect(() => {
    if (!item.current || item.current.disabled === disabled) return
    item.current.disabled = disabled
    renewRules()
  }, [disabled, renewRules])

  const handle = useRef<PanelImperativeHandle>({ collapse: nothing, expand: nothing, getSize: () => ({ asPercentage: 0, inPixels: 0 }), isCollapsed: () => false, resize: nothing })
  useImperativeHandle(panelRef, () => handle.current, [])
  useLayoutEffect(() => {
    Object.assign(handle.current, panelHandle(groupId, id))
  })
  const parent = useMemo<ParentPanel>(
    () => ({
      collapse: () => handle.current.collapse(),
      expand: () => handle.current.expand(),
      getSize: () => handle.current.getSize(),
      groupId,
      id,
      isCollapsed: () => handle.current.isCollapsed(),
      resize: (size) => handle.current.resize(size),
    }),
    [groupId, id],
  )

  const read = () => {
    const state = stateOf(groupId)
    const size = (state?.layout ?? look.defaultLayout)?.[id]
    return size !== undefined ? growOf(size) : state ? (Object.keys(state.layout).length ? 0 : 1) : undefined
  }
  const flexGrow = useSyncExternalStore(useCallback((change) => listen(groupId, change), [groupId]), read, read)
  const own: CSSProperties = flexGrow !== undefined ? { flexGrow } : defaultSize !== undefined ? { flexGrow: undefined, flexShrink: undefined, flexBasis: sizeAndUnit(defaultSize).join('') } : { flexGrow: 1 }
  return createElement(
    'div',
    {
      ...rest,
      'data-disabled': disabled || undefined,
      'data-panel': true,
      'data-testid': testId(rest, givenId),
      id,
      ref: useRefs(element, elementRef),
      style: { ...reset, display: 'flex', flexBasis: 0, flexShrink: 1, overflow: 'visible', ...own },
    } as HTMLAttributes<HTMLDivElement>,
    createElement(
      'div',
      { className, style: { maxHeight: '100%', maxWidth: '100%', flexGrow: 1, overflow: 'auto', ...style, touchAction: orientation === 'horizontal' ? 'pan-y' : 'pan-x' } },
      createElement(ParentPanelContext.Provider, { value: parent }, children),
    ),
  )
})

interface Values {
  controls?: string
  min?: number
  max?: number
  now?: number
}
/** What a screen reader tells about the edge: how small and how big the panel before it can be. */
function valuesOf({ layout, rules }: State, [{ id }]: Pair): Values {
  const index = rules.findIndex((rule) => rule.id === id)
  const rule = rules[index]
  const now = layout[id]!
  if (!rule) return { controls: id, now }
  const sizes = sizesOf(layout, rules)
  const limit = (size: number) => settle(move(size - now, sizes, rules, [index, index + 1], sizes, 'mouse'), rules)[index]!
  return { controls: id, min: limit(rule.collapsible ? rule.collapsed : rule.min), max: limit(rule.max), now }
}
export const Separator: Part<SeparatorProps> = /* @__PURE__ */ part('Separator', ({ children, className, disabled, disableDoubleClick, elementRef, id: givenId, preview, style, ...rest }: SeparatorProps) => {
  const id = useOwnId(givenId)
  const { id: groupId, orientation, look, addEdge } = useGroup()
  const element = useRef<HTMLDivElement | null>(null)
  const edge = useRef<Edge | undefined>(undefined)
  const last = useRef({ disabled, disableDoubleClick, preview })
  const [values, setValues] = useState<Values>({})
  const [state, setState] = useState<Interaction['kind']>('inactive')
  const [focused, setFocused] = useState(false)
  useLayoutEffect(() => {
    last.current = { disabled, disableDoubleClick, preview }
  })
  useLayoutEffect(() => {
    if (!element.current) return
    const own: Edge = {
      element: element.current,
      id,
      disabled: last.current.disabled,
      disableDoubleClick: last.current.disableDoubleClick,
      get preview() {
        return last.current.preview
      },
    }
    edge.current = own
    const remove = addEdge(own)
    const stops = [
      watch((now) => setState(now.kind !== 'inactive' && now.hits.some((hit) => hit.edge === own) ? now.kind : 'inactive')),
      listen(groupId, ({ next }) => {
        const pair = next.pairs.get(own)
        if (!pair) return
        const now = valuesOf(next, pair)
        setValues((before) => (JSON.stringify(before) === JSON.stringify(now) ? before : now))
      }),
    ]
    return () => {
      edge.current = undefined
      for (const stop of stops) stop()
      remove()
    }
  }, [groupId, id, addEdge])
  // A new preview during the drag.
  useLayoutEffect(() => {
    if (interaction.kind === 'active' && interaction.previews.some((one) => one.edge === edge.current)) interact({ ...interaction, previews: interaction.previews.map((one) => (one.edge === edge.current ? { ...one } : one)) })
  }, [preview])
  useEffect(() => {
    if (edge.current) Object.assign(edge.current, { disabled, disableDoubleClick })
  }, [disabled, disableDoubleClick])
  return createElement(
    'div',
    {
      ...rest,
      'aria-controls': values.controls,
      'aria-disabled': disabled || undefined,
      'aria-orientation': orientation === 'horizontal' ? 'vertical' : 'horizontal',
      'aria-valuemax': values.max,
      'aria-valuemin': values.min,
      'aria-valuenow': values.now,
      className,
      'data-separator': disabled ? 'disabled' : state !== 'active' && focused ? 'focus' : state,
      'data-testid': testId(rest, givenId),
      id,
      onBlur: () => setFocused(false),
      onFocus: () => setFocused(true),
      ref: useRefs(element, elementRef),
      role: 'separator',
      style: { flexBasis: 'auto', cursor: disabled && !look.disableCursor ? 'not-allowed' : undefined, ...style, flexGrow: 0, flexShrink: 0, touchAction: 'none' },
      tabIndex: disabled ? undefined : 0,
    } as HTMLAttributes<HTMLDivElement>,
    children,
  )
})

// ---------- resizePreviewMode="separator": the edge moves, and the panels only at the end ----------
/** The look of all the previews of the group that do not have one of their own. */
export const SeparatorOverlay: Part<SeparatorOverlayProps> = /* @__PURE__ */ part('SeparatorOverlay', (props: SeparatorOverlayProps) => {
  const { setOverlay } = useGroup()
  const last = useRef(props)
  const keys = Object.keys(props) as (keyof SeparatorOverlayProps)[]
  if (keys.length !== Object.keys(last.current).length || keys.some((key) => props[key] !== last.current[key])) last.current = props
  const stable = last.current
  useLayoutEffect(() => {
    setOverlay(stable)
    return () => setOverlay(undefined)
  }, [setOverlay, stable])
  return null
})
function PreviewOf({ overlay, preview: { active, group, edge, box, offset } }: { overlay: SeparatorOverlayProps | undefined; preview: Preview }): ReactElement {
  let drawn = edge?.preview
  if (isValidElement<SeparatorOverlayProps>(drawn) && drawn.type === SeparatorOverlay) {
    overlay = drawn.props
    drawn = undefined
  }
  if (drawn === undefined || drawn === null) {
    if (overlay) {
      const size = group.horizontal ? { height: '100%', minWidth: '1px' } : { minHeight: '1px', width: '100%' }
      drawn = createElement('div', { ...overlay, 'data-separator-overlay': active ? 'active' : 'inactive', style: { ...size, ...overlay.style, flexShrink: 0, pointerEvents: 'none' } } as HTMLAttributes<HTMLDivElement>)
    } else if (edge) drawn = createElement(Copy, { element: edge.element })
  }
  const style: CSSProperties = { height: box.height, left: box.x, pointerEvents: 'none', position: 'absolute', top: box.y, transform: `translate${group.horizontal ? 'X' : 'Y'}(${offset}px)`, width: box.width }
  return createElement('div', { 'aria-hidden': 'true', 'data-resize-preview': true, inert: true, style } as HTMLAttributes<HTMLDivElement>, drawn)
}
/** The separator again, with the look that it has now. */
function Copy({ element }: { element: HTMLElement }): ReactElement {
  const place = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const copy = element.cloneNode(true) as HTMLElement
    const copies = [copy, ...copy.querySelectorAll<HTMLElement>('*')]
    for (const [i, source] of [element, ...element.querySelectorAll('*')].entries()) {
      const { style } = copies[i]!
      const look = getComputedStyle(source)
      if (style) for (const name of look) style.setProperty(name, look.getPropertyValue(name))
      copies[i]!.removeAttribute('data-testid')
      copies[i]!.removeAttribute('id')
    }
    Object.assign(copy.style, { boxSizing: 'border-box', height: '100%', margin: '0', position: 'static', transform: 'none', width: '100%' })
    place.current!.append(copy)
    return () => copy.remove()
  }, [element])
  return createElement('div', { ref: place, style: { height: '100%', opacity: 0.65, pointerEvents: 'none', width: '100%' } })
}

// ---------- Hooks ----------
export const useGroupRef = (): RefObject<GroupImperativeHandle | null> => useRef<GroupImperativeHandle | null>(null)
export const usePanelRef = (): RefObject<PanelImperativeHandle | null> => useRef<PanelImperativeHandle | null>(null)
export const useGroupCallbackRef = (): [GroupImperativeHandle | null, Dispatch<SetStateAction<GroupImperativeHandle | null>>] => useState<GroupImperativeHandle | null>(null)
export const usePanelCallbackRef = (): [PanelImperativeHandle | null, Dispatch<SetStateAction<PanelImperativeHandle | null>>] => useState<PanelImperativeHandle | null>(null)

const keyOf = (id: string, panelIds: string[]) => 'react-resizable-panels:' + [id, ...Object.keys(Object.fromEntries(panelIds.map((one) => [one, true])))].join(':')
const parsed = (text: string | null): unknown => {
  try {
    return text ? JSON.parse(text) : undefined
  } catch {
    return
  }
}
const isLayout = (value: unknown): value is Layout => !!value && typeof value === 'object' && !Array.isArray(value) && Object.values(value).length > 0 && Object.values(value).every(Number.isFinite)
/** What the versions 2 and 3 saved: the sizes in a list, by the ids of the panels. */
function olderLayout(saved: unknown, panelIds: string[] | undefined): Layout | undefined {
  if (!saved || typeof saved !== 'object') return
  const keys = Object.keys(saved)
  const key = panelIds ? [...panelIds].sort((a, b) => a.localeCompare(b)).join(',') : keys.length === 1 ? keys[0]! : undefined
  const sizes = key === undefined ? undefined : (saved as Record<string, { layout?: unknown }>)[key]?.layout
  const ids = panelIds ?? key?.split(',') ?? []
  return Array.isArray(sizes) && sizes.length === ids.length ? Object.fromEntries(ids.map((id, i) => [id, sizes[i] as number])) : undefined
}
const never = () => nothing
/** Keeps the layout in the browser, or in the storage that the page gives. */
export function useDefaultLayout({
  debounceSaveMs = 100, onlySaveAfterUserInteractions, panelIds, storage = localStorage, ...rest
}: {
  debounceSaveMs?: number
  onlySaveAfterUserInteractions?: boolean
  panelIds?: string[] | undefined
  storage?: LayoutStorage
} & ({ groupId: string } | { id: string })): {
  defaultLayout: Layout | undefined
  /** @deprecated Use onLayoutChanged. */
  onLayoutChange: (layout: Layout) => void | undefined
  onLayoutChanged: (layout: Layout, meta: LayoutChangedMeta) => void
} {
  const id = 'id' in rest ? rest.id : rest.groupId
  const read = (key: string) => () => storage.getItem(key)
  const own = read(keyOf(id, panelIds ?? []))
  const saved = useSyncExternalStore(never, own, own)
  const ids = panelIds && JSON.stringify(panelIds)
  const defaultLayout = useMemo(() => {
    const layout = parsed(saved)
    return isLayout(layout) ? layout : olderLayout(parsed(storage.getItem(keyOf(id, []))), ids ? (JSON.parse(ids) as string[]) : undefined)
  }, [saved, id, ids, storage])
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useLayoutEffect(() => () => clearTimeout(timer.current), [])
  const byPanels = !!panelIds
  const onLayoutChanged = useCallback(
    (layout: Layout, { isUserInteraction, requestedLayout = layout }: LayoutChangedMeta) => {
      if (onlySaveAfterUserInteractions && !isUserInteraction) return
      clearTimeout(timer.current)
      try {
        storage.setItem(keyOf(id, byPanels ? Object.keys(requestedLayout) : []), JSON.stringify(requestedLayout))
      } catch (error) {
        console.error(error)
      }
    },
    [byPanels, id, onlySaveAfterUserInteractions, storage],
  )
  const onLayoutChange = useCallback(
    (layout: Layout) => {
      clearTimeout(timer.current)
      if (debounceSaveMs) timer.current = setTimeout(() => onLayoutChanged(layout, { isUserInteraction: false }), debounceSaveMs)
      else onLayoutChanged(layout, { isUserInteraction: false })
    },
    [debounceSaveMs, onLayoutChanged],
  )
  return { defaultLayout, onLayoutChange, onLayoutChanged }
}
