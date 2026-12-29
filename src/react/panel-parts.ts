// What the two kinds of panels share: the sum of the sizes, which is always 100, and what is above what on the page.
/** What a panel accepts, in percentages. */
export interface Rule {
  min: number
  max: number
  collapsed: number
  collapsible: boolean
  /** How far a drag goes before the panel opens or closes. Without it, half of the way. */
  threshold?: number | undefined
  disabled?: boolean | undefined
}
export type How = 'code' | 'key' | 'mouse'

/** The sums with sizes. digits: from which decimal place two sizes are the same. */
export function sums(digits: number, classic = false) {
  const round = (size: number) => Number.parseFloat(size.toFixed(digits))
  const same = (a: number, b: number, slack = 0) => Math.abs(round(a) - round(b)) <= slack
  const compare = (a: number, b: number) => (same(a, b) ? 0 : a > b ? 1 : -1)

  /** The size that the panel may have, closest to the wanted one. */
  function fit(rule: Rule, before: number, size: number, free = false): number {
    if (rule.disabled && !free) return before
    const { min, collapsed, threshold } = rule
    if (compare(size, min) < 0) {
      const far = threshold ?? (min - collapsed) / 2
      const closed = compare(before, collapsed) <= 0
      const side = compare(size, closed ? collapsed + far : min - far)
      size = rule.collapsible && (compare(size, collapsed) <= 0 || side < 0 || (threshold !== undefined && closed && !side)) ? collapsed : min
    }
    return round(Math.min(rule.max, size))
  }

  /**
   * Moves the edge between two panels. The ones after them give way too, when the first cannot.
   * start: the sizes when the drag began. before: the ones on the screen, and the answer when nothing can move.
   */
  function move(delta: number, start: number[], rules: Rule[], [left, right]: readonly [number, number], before: number[], how: How): number[] {
    if (same(delta, 0)) return start
    const free = how === 'code'
    const sign = delta < 0 ? -1 : 1
    const [grows, shrinks] = delta < 0 ? [right, left] : [left, right]
    const opening = rules[grows]
    const closing = rules[shrinks]
    if (!opening || !closing) throw Error(`Invalid pivot indices ${left} and ${right}`)
    let way = Math.abs(delta)
    if (how === 'key') {
      // One press of the key opens or closes, however far that is.
      const at = start[grows]!
      if (opening.collapsible && same(at, opening.collapsed) && compare(opening.min - at, way) > 0) way = opening.min - at
      const other = start[shrinks]!
      if (closing.collapsible && same(other, closing.min) && compare(other - closing.collapsed, way) > 0) way = other - closing.collapsed
    } else if (!classic && opening.collapsible && compare(start[grows]!, opening.min) < 0) {
      const gap = opening.min - opening.collapsed
      if (compare(start[grows]! + way, opening.min) < 0) {
        const passed = compare(way, opening.threshold ?? gap / 2)
        way = passed > 0 || (!passed && opening.threshold === undefined && delta < 0) ? gap : 0
      }
    }

    // How much the ones on the side that grows can take.
    let room = 0
    for (let i = grows; i >= 0 && i < rules.length; i -= sign) room += fit(rules[i]!, start[i]!, 100, free) - start[i]!
    way = Math.min(way, Math.abs(room))

    const next = [...start]
    let taken = 0
    for (let i = shrinks; i >= 0 && i < rules.length; i += sign) {
      const size = fit(rules[i]!, start[i]!, start[i]! - (way - Math.abs(taken)), free)
      if (same(start[i]!, size)) continue
      taken += start[i]! - size
      next[i] = size
      if (Number(taken.toFixed(3)) >= Number(way.toFixed(3))) break
    }
    if (classic ? next.every((size, i) => same(size, before[i]!)) : next.every((size, i) => size === before[i])) return before

    // What was taken goes to the panel of the edge, and what it does not want to the ones after it.
    const wanted = start[grows]! + taken
    next[grows] = fit(opening, start[grows]!, wanted, free)
    let left100 = wanted - next[grows]!
    if (!same(left100, 0))
      for (let i = grows; i >= 0 && i < rules.length; i -= sign) {
        const size = fit(rules[i]!, next[i]!, next[i]! + left100, free)
        if (!same(next[i]!, size)) {
          left100 -= size - next[i]!
          next[i] = size
        }
        if (same(left100, 0)) break
      }
    return same(next.reduce((sum, size) => sum + size, 0), 100, classic ? 0 : 0.1) ? next : before
  }

  /** The same proportions, with a total of 100 and inside of what each one accepts. */
  function settle(sizes: number[], rules: Rule[]): number[] {
    if (sizes.length !== rules.length) throw Error(`Invalid ${rules.length} panel layout: ${sizes.map((size) => size + '%').join(', ')}`)
    const total = sizes.reduce((sum, size) => sum + size, 0)
    const next = !rules.length || same(total, 100) ? [...sizes] : sizes.map((size) => (100 / total) * size)
    let extra = 0
    for (const [i, rule] of rules.entries()) {
      const size = fit(rule, sizes[i]!, next[i]!, true)
      if (size === next[i]) continue
      extra += next[i]! - size
      next[i] = size
    }
    if (!same(extra, 0))
      for (const [i, rule] of rules.entries()) {
        const size = fit(rule, next[i]!, next[i]! + extra, true)
        if (size === next[i]) continue
        extra -= size - next[i]!
        next[i] = size
        if (same(extra, 0)) break
      }
    // An open panel that did not shrink because half of the way closes it.
    if (!classic && extra < 0 && !same(extra, 0))
      for (const [i, rule] of rules.entries()) {
        if (rule.collapsible && same(next[i]!, rule.collapsed)) continue
        const size = Math.max(next[i]! + extra, rule.min)
        if (compare(size, next[i]!) >= 0) continue
        extra += next[i]! - size
        next[i] = round(size)
        if (same(extra, 0)) break
      }
    return next
  }
  return { round, same, compare, fit, move, settle }
}

let coarse: boolean | undefined
/** If the main pointer is a finger. */
export const isCoarsePointer = (): boolean => (coarse ??= typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches)

export interface Box {
  x: number
  y: number
  width: number
  height: number
}
export const touches = (a: Box, b: Box) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

const parentOf = (node: Node): Node | null => (node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode)
const pathOf = (node: Node | null) => {
  const path: Node[] = []
  for (; node; node = parentOf(node)) path.push(node)
  return path
}
/** If the element makes a layer of its own, as with z-index, opacity or transform. */
function isLayer(node: Node): boolean {
  if (!(node instanceof Element)) return false
  const style = getComputedStyle(node)
  const parent = parentOf(node)
  const inFlex = parent instanceof Element && /flex$/.test(getComputedStyle(parent).display)
  return (
    style.position === 'fixed' ||
    (style.zIndex !== 'auto' && (style.position !== 'static' || inFlex)) ||
    Number(style.opacity) < 1 ||
    style.transform !== 'none' ||
    style.mixBlendMode !== 'normal' ||
    style.filter !== 'none' ||
    style.isolation === 'isolate' ||
    /\b(position|z-?index|opacity|(webkit-?)?transform|mix-?blend-?mode|(webkit-?)?filter|isolation)\b/i.test(style.willChange)
  )
}
/** If the first element is painted over the second. */
export function isAbove(a: Element, b: Element): boolean {
  const paths = [pathOf(a), pathOf(b)] as const
  let common: Node | undefined
  while (paths[0].length && paths[0].at(-1) === paths[1].at(-1)) {
    common = paths[0].pop()
    paths[1].pop()
  }
  if (!common) return false
  const [first, second] = paths.map((path) => {
    const layer = path.reverse().find(isLayer)
    return (layer && Number(getComputedStyle(layer as Element).zIndex)) || 0
  }) as [number, number]
  if (first !== second) return first > second
  const [mine, other] = [paths[0][0], paths[1][0]]
  if (!mine || !other) return !!mine
  return !!(other.compareDocumentPosition(mine) & Node.DOCUMENT_POSITION_FOLLOWING)
}
/** If something that is over the edge, such as a window, is what the pointer is on. */
export function isCovered(target: Element, edge: Element, box: Box): boolean {
  if (target.contains(edge) || edge.contains(target) || !target.isConnected || !isAbove(target, edge)) return false
  for (let at: Element | null = target; at && !at.contains(edge); at = at.parentElement) if (touches(at.getBoundingClientRect(), box)) return true
  return false
}
