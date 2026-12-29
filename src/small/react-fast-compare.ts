// Two sets of properties with the same content, for memo(). The elements of React and of the page are safe to compare.
// biome-ignore lint/suspicious/noExplicitAny: any value can be compared.
type Any = any
const units = ['years', 'months', 'weeks', 'days', 'hours', 'minutes', 'seconds', 'milliseconds', 'microseconds', 'nanoseconds']

function same(a: Any, b: Any): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return Number.isNaN(a) && Number.isNaN(b)
  if (a.constructor !== b.constructor) return false
  if (Array.isArray(a)) {
    let at = a.length
    if (at !== b.length) return false
    while (at--) if (!same(a[at], b[at])) return false
    return true
  }
  const map = a instanceof Map && b instanceof Map
  if (map || (a instanceof Set && b instanceof Set)) {
    if (a.size !== b.size) return false
    for (const key of a.keys()) if (!b.has(key)) return false
    if (map) for (const [key, value] of a) if (!same(value, b.get(key))) return false
    return true
  }
  if (ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) {
    const read = (view: Any): Any => (view instanceof DataView ? new Uint8Array(view.buffer, view.byteOffset, view.byteLength) : view)
    const [one, other] = [read(a), read(b)]
    let at = one.length
    if (at !== other.length) return false
    while (at--) if (one[at] !== other[at]) return false
    return true
  }
  if (a.constructor === RegExp) return a.source === b.source && a.flags === b.flags
  if (a.valueOf !== Object.prototype.valueOf && typeof a.valueOf === 'function' && typeof b.valueOf === 'function') {
    // The dates of Temporal throw in valueOf().
    const tag = Object.prototype.toString.call(a)
    if (!tag.startsWith('[object Temporal.')) return a.valueOf() === b.valueOf()
    if (typeof a.equals === 'function') return a.equals(b)
    if (tag === '[object Temporal.Duration]') return units.every((unit) => a[unit] === b[unit])
  }
  if (a.toString !== Object.prototype.toString && typeof a.toString === 'function' && typeof b.toString === 'function') return a.toString() === b.toString()
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  for (const key of keys) if (!Object.hasOwn(b, key)) return false
  if (typeof Element !== 'undefined' && a instanceof Element) return false
  for (let at = keys.length; at--; ) {
    const key = keys[at] as string
    // React and Preact keep the owner here, and it goes round in circles.
    if (!((key === '_owner' || key === '__v' || key === '__o') && a.$$typeof) && !same(a[key], b[key])) return false
  }
  return true
}
// biome-ignore lint/suspicious/noExplicitAny: any value can be compared.
export default function isEqual<A = any, B = any>(a: A, b: B): boolean {
  try {
    return same(a, b)
  } catch (error) {
    if (!/stack|recursion/i.test((error as Error).message || '')) throw error
    console.warn('react-fast-compare cannot handle circular refs')
    return false
  }
}
