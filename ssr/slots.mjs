// Parallel regions with pages of their own: src/pages/painel/_slot-equipe/ajustes.server.tsx.
import { match, rank } from './patterns.mjs'

export const slotPart = /^_slot-([\w-]+)$/
/** Names of the parameters do not change which addresses a pattern answers. */
export const shape = (segments) => segments.map((s) => s.replace(/^:([?*]*)\w+$/, ':$1')).join('/')
export function bySegments(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const order = rank(a[i]) - rank(b[i])
    if (order) return order
  }
  return 0
}
/** Value of each part of a file address, with the groups. A catch-all is one text. */
export function selected(tree, params) {
  return tree.flatMap((part) => {
    const [, name] = /^:[?*]*(\w+)$/.exec(part) ?? []
    if (!name) return [part]
    const value = params[name]
    return value === undefined || value.length === 0 ? [] : [Array.isArray(value) ? value.join('/') : value]
  })
}
/**
 * The view of a region, chosen by the address of the page.
 * from: folder of the region. options: [segments, tree, component]. Fallback: _default.server.tsx.
 */
export function slotView(from, options, Fallback) {
  const list = options.toSorted(([a], [b]) => bySegments(a, b))
  const pick = (path) => {
    for (const [segments, tree, View] of list) {
      const params = match(segments, path)
      if (params) return { View, params, from, segments: selected(tree, params), missed: false }
    }
    return { View: Fallback, params: {}, from, segments: [], missed: true }
  }
  return { pick }
}
