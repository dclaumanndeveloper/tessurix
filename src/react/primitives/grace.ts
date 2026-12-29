// The way of the mouse from one box to another: the triangle between the two does not count as out.
export interface Point {
  x: number
  y: number
}
export type Polygon = Point[]
/** The smallest polygon with all the points inside. */
export function around(points: Point[]): Polygon {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const half = (list: Point[]) => {
    const hull: Point[] = []
    for (const p of list) {
      for (;;) {
        const [r, q] = hull.slice(-2)
        if (!r || !q || (q.x - r.x) * (p.y - r.y) < (q.y - r.y) * (p.x - r.x)) break
        hull.pop()
      }
      hull.push(p)
    }
    return hull.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}
export function contains(polygon: Polygon, { x, y }: Point): boolean {
  let inside = false
  polygon.forEach((a, i) => {
    const b = polygon.at(i - 1) as Point
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  })
  return inside
}
/** From where the mouse left one box, with some space, to the other box. */
export function wayTo(from: Element, to: Element, { x, y }: Point, space = 5): Polygon {
  const box = from.getBoundingClientRect()
  const { left, right, top, bottom } = to.getBoundingClientRect()
  const out = { left: Math.abs(box.left - x), right: Math.abs(box.right - x), top: Math.abs(box.top - y), bottom: Math.abs(box.bottom - y) }
  const side = (['left', 'right', 'top', 'bottom'] as const).reduce((best, next) => (out[next] < out[best] ? next : best))
  const back = side === 'left' || side === 'top' ? space : -space
  const exit = side === 'left' || side === 'right' ? [{ x: x + back, y: y - space }, { x: x + back, y: y + space }] : [{ x: x - space, y: y + back }, { x: x + space, y: y + back }]
  return around([...exit, { x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }])
}
