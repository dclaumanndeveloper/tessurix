// Two values with the same content. There is one function for each entry of the fast-deep-equal package.
// biome-ignore lint/suspicious/noExplicitAny: any value can be compared.
type Any = any

/** collections: also Map, Set and typed arrays. elements: leaves out the owner of a React element, which goes round in circles. */
function compare(a: Any, b: Any, collections: boolean, elements: boolean): boolean {
  if (a === b) return true
  // NaN is the only value that is not the same as itself.
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return Number.isNaN(a) && Number.isNaN(b)
  if (a.constructor !== b.constructor) return false
  const same = (one: Any, other: Any) => compare(one, other, collections, elements)
  if (Array.isArray(a)) {
    let at = a.length
    if (at !== b.length) return false
    while (at--) if (!same(a[at], b[at])) return false
    return true
  }
  if (collections) {
    const map = a instanceof Map && b instanceof Map
    if (map || (a instanceof Set && b instanceof Set)) {
      if (a.size !== b.size) return false
      for (const key of a.keys()) if (!b.has(key)) return false
      if (map) for (const [key, value] of a) if (!same(value, b.get(key))) return false
      return true
    }
    if (ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) {
      let at = (a as Uint8Array).length
      if (at !== (b as Uint8Array).length) return false
      while (at-- > 0) if ((a as Uint8Array)[at] !== (b as Uint8Array)[at]) return false
      return true
    }
  }
  if (a.constructor === RegExp) return a.source === b.source && a.flags === b.flags
  for (const name of ['valueOf', 'toString'] as const) if (a[name] !== Object.prototype[name] && typeof a[name] === 'function' && typeof b[name] === 'function') return a[name]() === b[name]()
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  for (const key of keys) if (!Object.hasOwn(b, key)) return false
  for (let at = keys.length; at--; ) {
    const key = keys[at] as string
    if (!(elements && key === '_owner' && a.$$typeof) && !same(a[key], b[key])) return false
  }
  return true
}
export default function equal(a: Any, b: Any): boolean {
  return compare(a, b, false, false)
}
/** fast-deep-equal/es6 */
export function equalCollections(a: Any, b: Any): boolean {
  return compare(a, b, true, false)
}
/** fast-deep-equal/react */
export function equalElements(a: Any, b: Any): boolean {
  return compare(a, b, false, true)
}
/** fast-deep-equal/es6/react */
export function equalAll(a: Any, b: Any): boolean {
  return compare(a, b, true, true)
}
