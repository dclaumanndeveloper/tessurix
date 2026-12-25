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
 * from: folder of the region. options: [segments, tree, component, levels]. fallback: [component, levels] of _default.server.tsx.
 * levels: the layout, error and loading files of each folder of the region, from the outside.
 */
export function slotView(from, options, [Fallback, around] = [], tools) {
  const list = options.toSorted(([a], [b]) => bySegments(a, b))
  const pick = (path) => {
    for (const [segments, tree, View, levels] of list) {
      const params = match(segments, path)
      if (params) return { View: nested(View, levels, tools), params, from, segments: selected(tree, params), missed: false }
    }
    return { View: nested(Fallback, around, tools), params: {}, from, segments: [], missed: true }
  }
  return { pick }
}
function nested(View, levels = [], { errorBoundary, Defer } = {}) {
  if (!levels.length) return View
  return (props) =>
    levels.reduceRight(
      (inner, { layout, loading }, i) => {
        // The error file covers what arrives later too, which has left the levels around it.
        const error = levels.slice(0, i + 1).findLast((level) => level.error)?.error
        const safe = error && (loading || levels[i].error) ? () => errorBoundary(inner, () => error(props)) : inner
        const view = loading ? () => Defer({ fallback: loading(props), children: safe }) : safe
        return layout ? () => layout({ ...props, children: view() }) : view
      },
      () => View(props),
    )()
}
