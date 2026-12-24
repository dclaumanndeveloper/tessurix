import { makeImage, makeLink, imageSet } from '../dist/runtime.js'
export const Image = /* @__PURE__ */ makeImage(h)
export const Link = /* @__PURE__ */ makeLink(h)
import { h as dom, mount as domMount, focusSnapshot } from '../dist/runtime.js'
import { attributeKind, activateAttributes } from '../dist/runtime.js'
import { signal as createSignal } from '../dist/runtime.js'
export { createTranslator, localFont } from '../dist/runtime.js'

let collecting
export function capture(signals, mount) {
  const previous = collecting
  collecting = signals
  try {
    return mount()
  } finally {
    collecting = previous
  }
}
function trackedSignal(initial) {
  const state = createSignal(initial)
  collecting?.push({ initial, state })
  return state
}
export const signal =
  typeof __TX_CAPTURE__ !== 'undefined' && __TX_CAPTURE__ ? trackedSignal : createSignal

const tags = new Set(
  'img video main header footer section article div h1 h2 h3 h4 h5 h6 small p span b strong em ul ol li button nav aside label code pre a input form dialog details summary fieldset legend select optgroup option textarea progress table caption thead tbody tr th td kbd hr blockquote figure figcaption time output'.split(
    ' ',
  ),
)
const marker = Symbol('element')
const outlet = { [marker]: true }
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export function escape(value) {
  const text = String(value)
  return /[&<>"']/.test(text) ? text.replace(/[&<>"']/g, (c) => entities[c]) : text
}
const binding = (value) => typeof value?.subscribe === 'function'
function read(value) {
  if (!binding(value)) return value
  let result
  const unsubscribe = value.subscribe((v) => {
    result = v
  })
  unsubscribe()
  return result
}

const empty = Object.freeze({})

function omitted(value) {
  return value == null || typeof value === 'boolean'
}
function normalize(items) {
  for (const item of items) {
    if (Array.isArray(item) || omitted(item)) return items.flat(Infinity).filter((x) => !omitted(x))
  }
  return items
}
export function h(tag, props, ...children) {
  if (typeof tag === 'function') return tag(children.length ? { ...props, children } : { ...props })
  if (!tags.has(tag)) throw Error('Unsupported SSR element: ' + tag)
  const attrs = props == null ? empty : { ...props }
  const items = normalize(children.length || attrs.children === undefined ? children : [attrs.children])
  return { [marker]: true, tag, attrs, items }
}
export function frame(Layout) {
  const pair = render(Layout({ children: outlet })).split('<!--outlet-->')
  if (pair.length !== 2) throw Error('Layout must render children exactly once')
  return pair
}

export function render(node) {
  if (node === outlet) return '<!--outlet-->'
  if (!node?.[marker]) throw Error('Expected a TSX element')
  const { tag, attrs, items } = node
  let html = '<' + tag
  if (tag === 'form' && attrs.action != null) {
    if (!/^\/_actions\/[\w-]+$/.test(attrs.action) || attrs.method !== 'post')
      throw Error('Expected POST action')
    html += ' action="' + escape(attrs.action) + '"'
  }
  if (tag === 'img' || tag === 'video') {
    if (typeof attrs.src !== 'string' || !/^\/(?!\/)[^\\\s]+$/.test(attrs.src))
      throw Error('Expected local media')
    html += ' src="' + escape(attrs.src) + '"'
    if (tag === 'img' && attrs.responsiveSet && imageSet(attrs.src))
      html += ' srcset="' + escape(imageSet(attrs.src)) + '"'
    if (tag === 'img') html += ' alt="' + escape(attrs.alt ?? '') + '"'
  }
  if (tag === 'a') {
    if (typeof attrs.href !== 'string' || !/^\/(?!\/)/.test(attrs.href) || /[\\\s]/.test(attrs.href))
      throw Error('Expected local link')
    html += ' href="' + escape(attrs.href) + '"'
  }
  if (attrs !== empty) {
    for (const name of Object.keys(attrs)) {
      const kind = attributeKind(name)
      if (kind === 'text' && attrs[name] != null) html += ' ' + name + '="' + escape(attrs[name]) + '"'
      if (kind === 'flag' && read(attrs[name])) html += ' ' + name
    }
  }
  html += '>'
  if (tag === 'input' || tag === 'img' || tag === 'hr') return html
  let previousText = false
  for (const item of items) {
    if (item[marker]) {
      html += render(item)
      previousText = false
    } else {
      const value = escape(read(item))
      if (previousText) html += '<!--sep-->'
      html += value || '<!--empty-->'
      previousText = true
    }
  }
  return html + '</' + tag + '>'
}

// Validate the complete tree before installing handlers. Keep server nodes in place.
export function hydrate(root, tree) {
  const effects = [],
    cleanup = []
  function visit(el, node) {
    if (el?.localName !== node.tag) throw Error('Hydration mismatch: ' + node.tag)
    const { attrs, items } = node
    if (node.dynamic) {
      effects.push(() => node.dynamic(el))
      return
    }
    if (attrs !== empty) effects.push(() => activateAttributes(el, attrs, (fn) => cleanup.push(fn)))
    let cursor = el.firstChild
    for (const item of items) {
      if (cursor?.nodeType === 8 && cursor.data === 'sep') cursor = cursor.nextSibling
      const child = cursor
      if (!child) throw Error('Missing SSR child')
      cursor = child.nextSibling
      if (item[marker]) visit(child, item)
      else {
        const empty = child.nodeType === 8 && child.data === 'empty'
        if (!empty && child.nodeType !== 3) throw Error('Expected SSR text')
        if (binding(item))
          effects.push(() => {
            const text = empty ? document.createTextNode('') : child
            if (empty) child.replaceWith(text)
            return item.subscribe((value) => {
              if (text.data !== String(value)) text.data = String(value)
            })
          })
        else if ((empty ? '' : child.data) !== String(item).replace(/\r\n?/g, '\n'))
          throw Error('SSR text mismatch')
      }
    }
    if (cursor) throw Error('Extra SSR child')
  }
  visit(root, tree)
  const dispose = () => {
    for (const fn of cleanup.splice(0)) fn()
  }
  try {
    for (const effect of effects) {
      const release = effect()
      if (typeof release === 'function') cleanup.push(release)
    }
  } catch (error) {
    dispose()
    throw error
  }
  return dispose
}

export function uiComponent(slot, view) {
  return ({ className, rootId, ...props }) => {
    const node = view(props)
    const attrs = { ...node.attrs, 'data-slot': slot }
    if (className) attrs.class = ((attrs.class ?? '') + ' ' + className).trim()
    if (rootId && !attrs.id) attrs.id = rootId
    return { ...node, attrs }
  }
}

function materialize(tree) {
  if (!tree?.[marker]) return tree
  const { tag, attrs, items } = tree
  if (tree.dynamic) return dom(tag, { ...attrs, ref: (el) => tree.dynamic(el, false) })
  return dom(tag, attrs, ...items.map(materialize))
}
export function mount(root, view) {
  return domMount(root, () => materialize(view()))
}
export function controlled(state, view) {
  const initial = view(state.get())
  const root = h('div', { class: 'contents' }, initial)
  root.dynamic = (el, first = true) => {
    let release = () => {}
    const unsubscribe = state
      .bind(() => '')
      .subscribe(() => {
        if (first) {
          first = false
          release = hydrate(el.firstElementChild, initial)
          return
        }
        const focus = focusSnapshot(el)
        release()
        release = mount(el, () => view(state.get()))
        focus()
      })
    return () => {
      unsubscribe()
      release()
    }
  }
  return root
}
