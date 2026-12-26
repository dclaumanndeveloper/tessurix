// Parallel regions with pages of their own: src/pages/painel/_slot-equipe/ajustes.server.tsx.
import { isGroup, match, rank } from './patterns.mjs'

export const slotPart = /^_slot-([\w-]+)$/
/** (.)foto, (..)foto, (..)(..)foto and (...)foto show another address inside the page that has the link. */
export const markPart = /^(\(\.\)|\(\.\.\.\)|(?:\(\.\.\))+)(.+)$/
/** Parts of the address that a file with one of these marks takes. */
export function intercepted(parts) {
  const at = parts.findIndex((part) => markPart.test(part))
  const plain = (list) => list.filter((part) => !isGroup(part) && !slotPart.test(part))
  const before = plain(parts.slice(0, at))
  const [, mark, name] = markPart.exec(parts[at])
  const up = mark === '(.)' ? 0 : mark === '(...)' ? before.length : mark.length / 4
  if (up > before.length) throw Error(parts.join('/') + ': ' + mark + ' passa da raiz')
  return { before, target: [...before.slice(0, before.length - up), name, ...plain(parts.slice(at + 1))] }
}
/** Names of the parameters do not change which addresses a pattern answers. */
export const shape = (segments) => segments.map((s) => s.replace(/^:([?*]*)[\w-]+$/, ':$1')).join('/')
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
    const [, name] = /^:[?*]*([\w-]+)$/.exec(part) ?? []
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
    return { View: Fallback ? nested(Fallback, around, tools) : () => null, params: {}, from, segments: [], missed: true }
  }
  return { pick }
}
/** The properties of a shared part are only read by the views. */
export const withProps = (props, more) => props[Symbol.for('tessurix.join')]?.(more) ?? { ...props, ...more }
export function nested(View, levels = [], { errorBoundary, Defer } = {}) {
  if (!levels.length) return View
  return (props) =>
    levels.reduceRight(
      (inner, { layout, loading }, i) => {
        // The error file covers what arrives later too, which has left the levels around it.
        const error = levels.slice(0, i + 1).findLast((level) => level.error)?.error
        const safe = error && (loading || levels[i].error) ? () => errorBoundary(inner, () => error(props)) : inner
        const view = loading ? () => Defer({ fallback: loading(props), children: safe }) : safe
        return layout ? () => layout(withProps(props, { children: view() })) : view
      },
      () => View(props),
    )()
}
