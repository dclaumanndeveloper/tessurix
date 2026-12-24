import { makeImage, makeLink } from '../dist/runtime.js'
export const Image = /* @__PURE__ */ makeImage(h)
export const Link = /* @__PURE__ */ makeLink(h)
import { h as dom, mount as domMount, focusSnapshot } from '../dist/runtime.js'
import { eachAttribute, activateAttributes, svgTags } from '../dist/runtime.js'
import { keyedList as domList, keyedRows, listView } from '../dist/runtime.js'
import { signal as createSignal } from '../dist/runtime.js'
export { createTranslator, localFont, visibleRange, focusSnapshot, imageSet } from '../dist/runtime.js'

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

const words = (text) => new Set(text.split(' '))
const tags = /* @__PURE__ */ words(
  'a abbr address area article aside audio b bdi bdo blockquote br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr i iframe img input ins kbd label legend li main map mark menu meter nav ol optgroup option output p picture pre progress q rp rt ruby s samp search section select small source span strong sub summary sup table tbody td textarea tfoot th thead time tr track u ul var video wbr',
)
const voids = /* @__PURE__ */ words('area br col hr img input source track wbr')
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
function check(tag, props) {
  if (!tags.has(tag) && !svgTags.has(tag)) throw Error('Unsupported SSR element: ' + tag)
  // Fail here, while the stack still points to the component.
  if (tag === 'form' && props?.action != null) eachAttribute(tag, props, () => {})
}
export function h(tag, props, ...children) {
  if (typeof tag === 'function') return tag(children.length ? { ...props, children } : { ...props })
  // The server already validated this tree, so browser bundles drop the check and its lists.
  if (typeof __TX_BROWSER__ === 'undefined' || !__TX_BROWSER__) check(tag, props)
  const attrs = props == null ? empty : { ...props }
  const items = normalize(children.length || attrs.children === undefined ? children : [attrs.children])
  return { [marker]: true, tag, attrs, items }
}
export async function frame(Layout, props) {
  const pair = render(await Layout({ ...props, children: outlet })).split('<!--outlet-->')
  if (pair.length !== 2) throw Error('Layout must render children exactly once')
  return pair
}

export function render(node) {
  if (node === outlet) return '<!--outlet-->'
  if (!node?.[marker]) throw Error('Expected a TSX element')
  if (node.slot) return renderSlot(node)
  const { tag, attrs, items } = node
  let html = '<' + tag
  if (attrs !== empty || tag === 'img')
    eachAttribute(tag, attrs, (name, value, kind) => {
      if (kind === 'text') html += ' ' + name + '="' + escape(value) + '"'
      else if (read(value)) html += ' ' + name
    })
  html += '>'
  if (voids.has(tag)) return html
  html += renderItems(items)
  if (node.unused) html += renderUnused(node.unused)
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
      effects.push(() => activateAttributes(el, attrs, (fn) => cleanup.push(fn)))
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
      if (item.slot) cursor = adoptSlot(child, item)
      else if (item[marker]) visit(child, item)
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
  if (tree.slot) return slotNodes(tree)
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

const rowView = (view) => (row, bind) => materialize(view(row, bind))
export function keyedList(host, key, view, windowing) {
  return domList(host, key, rowView(view), windowing)
}
/** Render every row on the server, then keep those nodes and update them by key. */
export function List({ each, by, as = 'ul', children, ...attrs }) {
  const view = listView(children)
  const rows = each.get().map((row) => {
    const state = createSignal(row)
    return { key: by(row), state, tree: view(row, state.bind) }
  })
  if (new Set(rows.map((row) => row.key)).size !== rows.length) throw Error('Duplicate list key')
  const root = h(as, attrs, ...rows.map((row) => row.tree))
  root.dynamic = (el, first = true) => {
    const adopted = first
      ? rows.map(({ key, state, tree }, i) => {
          const node = el.children[i]
          return [key, { node, update: state.set, dispose: hydrate(node, tree) }]
        })
      : []
    if (first && el.childNodes.length !== rows.length) throw Error('Hydration mismatch: ' + as)
    const list = keyedRows(el, by, rowView(view), undefined, adopted)
    const stop = each.bind(() => '').subscribe(() => list.set(each.get()))
    return () => {
      stop()
      list.dispose()
    }
  }
  return root
}

// Client boundaries. JSON props travel in an attribute. Elements stay in the HTML as
// named slots, delimited by comments, and the browser reuses those same nodes.
let inline = false
/** Components inside a hydrated tree belong to its bundle and need no boundary. */
export function hydrated(view) {
  const previous = inline
  inline = true
  try {
    return view()
  } finally {
    inline = previous
  }
}
const hasElement = (value) =>
  Array.isArray(value) ? value.some(hasElement) : typeof value === 'object' && !!value?.[marker]
const slotNode = (slot, items) => ({ [marker]: true, slot, items })
function rooted(tree) {
  return tree?.slot ? h('div', { class: 'contents' }, tree) : tree
}
export function island(View, id, mode, props) {
  if (inline) return View(props)
  const data = {},
    slots = []
  for (const [name, value] of Object.entries(props)) {
    if (hasElement(value)) {
      if (!/^[a-zA-Z]\w*$/.test(name)) throw Error('Invalid element prop: ' + name)
      slots.push(slotNode(name, normalize([value])))
    } else data[name] = value
  }
  const json = JSON.stringify(data, (key, value) => {
    if (typeof value === 'function' || typeof value === 'symbol' || value?.[marker])
      throw Error('Client props must be JSON or elements passed directly as a prop: ' + key)
    return value
  })
  const attrs = { 'data-island': id, 'data-hydrate': mode ?? 'eager', 'data-props': json }
  if (slots.length) attrs['data-slots'] = slots.map((s) => s.slot).join(' ')
  const view = hydrated(() =>
    rooted(View({ ...JSON.parse(json), ...Object.fromEntries(slots.map((s) => [s.slot, s])) })),
  )
  const root = h('div', attrs, view)
  root.unused = slots
  return root
}
function renderItems(items) {
  let html = ''
  let previousText = false
  for (const item of items) {
    if (item[marker]) html += render(item)
    else html += (previousText ? '<!--sep-->' : '') + (escape(read(item)) || '<!--empty-->')
    previousText = !item[marker]
  }
  return html
}
function renderSlot(node) {
  if (node.used) throw Error('Render the "' + node.slot + '" prop only once in a client component')
  node.used = true
  return '<!--tx:' + node.slot + '-->' + renderItems(node.items) + '<!--/tx-->'
}
// Children hidden in the first render still have to reach the browser.
function renderUnused(slots) {
  let html = ''
  for (const node of slots) {
    if (node.used) continue
    const content = renderItems(node.items)
    if (content.includes('<!--outlet-->'))
      throw Error('A client component around the layout children must render them on the server')
    html += '<template data-slot="' + node.slot + '">' + content + '</template>'
  }
  return html
}
function adoptSlot(start, node) {
  if (start.nodeType !== 8 || start.data !== 'tx:' + node.slot)
    throw Error('Hydration mismatch: ' + node.slot)
  node.nodes = []
  let depth = 1
  let cursor = start.nextSibling
  for (; cursor; cursor = cursor.nextSibling) {
    if (cursor.nodeType === 8) {
      if (cursor.data.startsWith('tx:')) depth++
      else if (cursor.data === '/tx' && !--depth) return cursor.nextSibling
    }
    node.nodes.push(cursor)
  }
  throw Error('Unclosed slot: ' + node.slot)
}
function slotNodes(node) {
  if (!node.nodes) {
    node.nodes = [...document.importNode(node.template.content, true).childNodes]
    const nodes = node.nodes
    // Islands inside these children start after they enter the page.
    queueMicrotask(() => document.dispatchEvent(new CustomEvent('tessurix:slot', { detail: nodes })))
  }
  return node.nodes
}
export function hydrateIsland(root, View) {
  const slots = (root.dataset.slots?.split(' ') ?? []).map((name) => {
    const node = slotNode(name, [])
    node.template = [...root.children].find((el) => el.localName === 'template' && el.dataset.slot === name)
    return [name, node]
  })
  return hydrate(
    root.firstElementChild,
    rooted(View({ ...JSON.parse(root.dataset.props), ...Object.fromEntries(slots) })),
  )
}
