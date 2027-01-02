import { parseAgent } from './agent.mjs'
import { headersOf } from './origins.mjs'
import { control, denial, departure } from './control.mjs'
import { makeImage, makeLink, makeForm, makeGoogleMaps, makeYouTube, googleTag } from '../dist/runtime.js'
export const GoogleMapsEmbed = /* @__PURE__ */ makeGoogleMaps(h)
export const YouTubeEmbed = /* @__PURE__ */ makeYouTube(h)
export const Form = /* @__PURE__ */ makeForm(h)
export const Image = /* @__PURE__ */ makeImage(h)
export const Link = /* @__PURE__ */ makeLink(h)
import { h as dom, mount as domMount, focusSnapshot } from '../dist/runtime.js'
import { localeAt, localeOf, localePath as inLanguage, withoutLocale } from '../dist/runtime.js'
import { eachAttribute, activateAttributes, fieldValue, hasInside, svgTags, withBase } from '../dist/runtime.js'
import { keyedList as domList, keyedRows, listView } from '../dist/runtime.js'
import { effect as domEffect, superviseView, keepContext, living, read } from '../dist/runtime.js'
import { signal as createSignal, computed as derive, here as whereabouts } from '../dist/runtime.js'
import { pack, special, unpack } from '../dist/runtime.js'
export { searchValues, pageProps, sendGAEvent, sendGTMEvent, getDomains, getLocale, getLocales, localeAt, localeOf, localePath, withoutLocale, translatePath, pageOf, pagePath, mapAddress, videoAddress, basePath, withBase, withoutBase, createTranslator, localFont, googleFont, visibleRange, focusSnapshot, imageSet, imageLook, checkImage, imageParts, lateImage, getImageProps, loadScript, imageSizes, pageUrl, here, styleText, withStatic, parameter, addressOf } from '../dist/runtime.js'
export { css, computed, batch, untrack, createContext, defineAction, navigate, prefetch, isBinding, lifeNow, read, special, pack, unpack, callServer } from '../dist/runtime.js'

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
// Shared by the copies of this file in the page bundles and in the server modules.
const marker = Symbol.for('tessurix.element')
const outlet = { [marker]: true, outlet: true }
/** Where a layout places a region. */
export const regionMark = (name) => '<!--tx-region:' + name + '-->'
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export function escape(value) {
  const text = String(value)
  return /[&<>"']/.test(text) ? text.replace(/[&<>"']/g, (c) => entities[c]) : text
}
const binding = (value) => typeof value?.subscribe === 'function'
const empty = Object.freeze({})

function omitted(value) {
  return value == null || typeof value === 'boolean'
}
function normalize(items) {
  for (const item of items) if (Array.isArray(item) || omitted(item) || item.fragment) return flatten(items, [])
  return items
}
function flatten(items, out) {
  for (const item of items) {
    if (Array.isArray(item)) flatten(item, out)
    else if (item?.fragment) flatten(item.items, out)
    else if (!omitted(item)) out.push(item)
  }
  return out
}
const thenable = (value) => typeof value?.then === 'function'
// The promises of async components. In a prop, any other promise is data.
const made = /* @__PURE__ */ (() => (globalThis[Symbol.for('tessurix.made')] ??= new WeakSet()))()
// Drawing only to know whether a component can show something before its promises.
let probing = false
const waiting = (item) => item.pending === true || thenable(item)
export function Fragment({ children }) {
  return finish({ [marker]: true, fragment: true, items: normalize([children]) })
}
/** Only the server waits for async components. Mark the path to them, so other trees cost nothing. */
function finish(node) {
  if ((typeof __TX_BROWSER__ === 'undefined' || !__TX_BROWSER__) && node.items.some(waiting))
    node.pending = true
  return node
}
/**
 * Await the async components of a tree. With regions, each Defer is left for later and added to the list.
 * With 'holes', each one stays in the tree, and render() lists them in at.holes by the order of the HTML.
 */
export async function settle(value, regions) {
  const node = await value
  if (Array.isArray(node)) return Promise.all(node.map((item) => settle(item, regions)))
  if (!node?.pending) return node
  // Children of a client component are reached by two paths. Both wait for the same work.
  return (node.settling ??= arrive(node, regions))
}
async function arrive(node, regions) {
  if (node.defer) {
    const { fallback } = node.defer
    // The region may have a text, a list or nothing.
    const view = async () => finish({ [marker]: true, fragment: true, items: normalize([await node.defer.view()]) })
    if (regions === 'holes') {
      node.hole = view
      node.items = normalize([await settle(fallback)])
    } else if (!regions) {
      node.items = normalize([await settle(view())])
      node.fragment = true
    } else {
      const id = regions.push({ view }) - 1
      Object.assign(node, { tag: 'div', attrs: { class: 'contents', 'data-tx-defer': id, 'aria-busy': 'true' } })
      node.items = normalize([await settle(fallback)])
    }
    node.pending = false
    return node
  }
  const { unused = [], inner = [], recover } = node
  try {
    const [items] = await Promise.all([
      Promise.all(node.items.map((item) => settle(item, regions))),
      ...[...unused, ...inner].map((item) => settle(item, regions)),
    ])
    node.items = normalize(items)
  } catch (error) {
    if (!recover) throw error
    node.items = normalize([await settle(recover(error))])
  }
  await node.late?.(regions)
  node.pending = false
  return node
}
function check(tag, props) {
  if (!tags.has(tag) && !svgTags.has(tag)) throw Error('Unsupported SSR element: ' + tag)
  // Fail here, while the stack still points to the component.
  if (tag === 'form' && props?.action != null) eachAttribute(tag, props, () => {})
}
export function h(tag, props, ...children) {
  if (typeof tag === 'function') {
    const view = tag(children.length ? { ...props, children } : { ...props })
    if ((typeof __TX_BROWSER__ === 'undefined' || !__TX_BROWSER__) && thenable(view)) {
      if (inline) throw Error('Async components only work in .server.tsx: ' + (tag.name || 'component'))
      // It may fail before anyone awaits it. The awaited copy still reports the error.
      view.then(undefined, () => {})
      made.add(view)
    }
    return view
  }
  // The server already validated this tree, so browser bundles drop the check and its lists.
  if (typeof __TX_BROWSER__ === 'undefined' || !__TX_BROWSER__) check(tag, props)
  const attrs = props == null ? empty : { ...props }
  const items = normalize(children.length || attrs.children === undefined ? children : [attrs.children])
  return finish({ [marker]: true, tag, attrs, items })
}
/** changes: parts that follow the address by themselves, so they do not identify the layout. */
export async function frame(Layout, props, at, regions = [], marks, before) {
  const changes = []
  const places = Object.fromEntries(regions.filter((name) => !(name in props)).map((name) => [name, { [marker]: true, region: name }]))
  const more = { ...places, children: outlet }
  const view = () => settle(Layout(props[Symbol.for('tessurix.join')]?.(more) ?? { ...props, ...more }), marks)
  const tree = await (at && globalThis[rendering] ? globalThis[rendering].run(at, view) : view())
  // The contexts of React in the layouts around this one.
  await before
  const html = await complete(render(tree, at && { ...at, changes }))
  for (const name of regions)
    if (html.split(regionMark(name)).length > 2) throw Error('Layout must render the region "' + name + '" only once')
  const pair = html.split('<!--outlet-->')
  if (pair.length !== 2) throw Error('Layout must render children exactly once')
  return [...pair, await Promise.all(changes.map((pair) => Promise.all(pair.map(complete))))]
}

// The address being rendered. Rendering is synchronous, so one value for the process is enough.
const place = Symbol.for('tessurix.location')
// The same while the components still run, which may be asynchronous.
const rendering = Symbol.for('tessurix.rendering')
/** What is drawn later in this place has the contexts of the component of React around it. */
function keepAround(name) {
  const at = globalThis[place]
  if (at?.contexts) at.contexts[name] = at.context
}
const waits = Symbol.for('tessurix.waits')
/** Another library needs more time to draw its part. complete() puts it in the place of the mark. */
function wait(job) {
  const jobs = (globalThis[waits] ??= new Map())
  const id = crypto.randomUUID()
  const timer = setTimeout(() => jobs.delete(id), 60_000)
  timer.unref?.()
  jobs.set(id, { job, timer })
  return '<!--tx-wait:' + id + '-->'
}
/** The HTML of render(), with the parts that arrive later. */
export async function complete(html, keep = false) {
  if (typeof html !== 'string' || !html.includes('<!--tx-wait:')) return html
  const parts = html.split(/<!--tx-wait:([\w-]+)-->/)
  const jobs = globalThis[waits]
  return (
    await Promise.all(
      parts.map((part, i) => {
        if (!(i % 2)) return part
        const entry = jobs?.get(part)
        if (entry && !keep) {
          clearTimeout(entry.timer)
          jobs.delete(part)
        }
        return Promise.resolve(entry?.job).then((value) => complete(value, keep))
      }),
    )
  ).join('')
}
async function lateChildren(html, slots) {
  const at = globalThis[place]
  const { context } = at
  await complete(html, true)
  const previous = globalThis[place]
  const before = at.context
  globalThis[place] = Object.assign(at, { context })
  try {
    return renderUnused(slots)
  } finally {
    at.context = before
    globalThis[place] = previous
  }
}
/** Values of the <select> being drawn. */
let chosen
const plainOf = (items) => items.map((item) => (typeof item === 'string' || typeof item === 'number' ? item : '')).join('').trim()
/** at: address and scope of the tree, for the libraries that draw their own part. The result goes through complete(). */
export function render(node, at) {
  if (at) {
    const previous = globalThis[place]
    globalThis[place] = { count: 0, wait, context: at.contexts?.[at.under?.find((name) => name in at.contexts)], ...at }
    try {
      return render(node)
    } finally {
      globalThis[place] = previous
    }
  }
  if (probing && (node?.slot || node?.hole)) return ''
  if (node?.kept !== undefined) throw Error('What an action drew before can only be returned as it came, outside other elements')
  if (node?.outlet) {
    keepAround('page')
    return '<!--outlet-->'
  }
  if (node?.region) {
    keepAround('region:' + node.region)
    return regionMark(node.region)
  }
  if (thenable(node)) throw Error('Async components only work in .server.tsx pages and layouts')
  if (!node?.[marker]) throw Error('Expected a TSX element')
  if (node.slot) return renderSlot(node)
  if (node.raw !== undefined) return node.raw
  if (node.hole) {
    const { holes, key } = globalThis[place]
    let i = holes.findIndex((hole) => hole.node === node)
    if (i < 0) i = holes.push({ node, view: node.hole, fallback: render({ ...node, hole: undefined, fragment: true }) }) - 1
    keepAround('r' + (key + '-' + i).replaceAll('.', '-'))
    return '<!--tx-hole:' + key + '.' + i + '-->'
  }
  if (node.fragment) return renderItems(node.items)
  // The page does not wait for the promises of its props.
  if (node.waiting?.()) return waitingFor(undefined, () => render({ ...node, waiting: undefined }))
  const { tag, attrs, items } = node
  // It may add attributes, so it runs before them.
  const inside = node.html?.()
  if (attrs?.['data-tx-defer'] !== undefined) keepAround('r' + attrs['data-tx-defer'])
  if (!tag) return inside
  let html = '<' + tag
  if (attrs !== empty || tag === 'img')
    eachAttribute(tag, attrs, (name, value, kind) => {
      if (kind === 'text') html += ' ' + name + '="' + escape(value) + '"'
      else if (value) html += ' ' + name
    })
  if (tag === 'option' && chosen && attrs.selected == null && chosen.includes(String(fieldValue(attrs) ?? plainOf(items)))) html += ' selected'
  html += '>'
  if (voids.has(tag)) return html
  const value = attrs !== empty && hasInside(tag) ? fieldValue(attrs) : undefined
  if (value && tag === 'select') {
    const around = chosen
    chosen = value
    try {
      html += inside ?? renderItems(items)
    } finally {
      chosen = around
    }
    // The parser drops the first line break of a <textarea>.
  } else if (value && !items.length) html += (/^\r?\n/.test(value[0]) ? '\n' : '') + escape(value[0])
  else html += inside ?? renderItems(items)
  const { unused = [] } = node
  // Which children it shows is only known when it has everything that it asked for.
  const late = unused.length && inside === undefined && html.includes('<!--tx-wait:') ? lateChildren(html, unused) : undefined
  html += late ? wait(late) : renderUnused(unused)
  html += '</' + tag + '>'
  // An island that follows the address does not identify its layout. Its props and children do.
  if (node.follows) globalThis[place]?.changes?.push([html, node.follows + (late ? wait(late.then(() => unused.map((slot) => slot.html).join(''))) : unused.map((slot) => slot.html).join(''))])
  return html
}

// Effects declared while a view is built run only after its HTML was validated.
let declared
function collect(view) {
  const previous = declared
  const effects = (declared = [])
  try {
    return { tree: view(), effects }
  } finally {
    declared = previous
  }
}
export function effect(run) {
  if (typeof document === 'undefined') return () => {}
  if (!declared) return domEffect(run)
  let stop
  const start = keepContext(() => domEffect(run))
  declared.push(() => {
    if (stop) return
    stop = start()
    return stop
  })
  return () => {
    stop?.()
    stop ??= () => {}
  }
}
// Validate the complete tree before installing handlers. Keep server nodes in place.
export function hydrate(root, tree, declared = []) {
  const effects = []
  visit(root, tree, effects)
  return activate(effects, declared)
}
function hydrateItems(root, { tree, effects: declared }) {
  const effects = []
  visitItems(root, normalize([tree]), effects)
  return activate(effects, declared)
}
/** The function that releases a part also hides it and shows it again. */
const withLife = (dispose, { hide, show }) => Object.assign(dispose, { hide, show })
/** A shared page may return one element, a fragment or text. */
export function hydratePage(root, view) {
  return living((life) => withLife(hydrateItems(root, starting(root, () => collect(view))), life))
}
function visit(el, node, effects) {
  if (el?.localName !== node.tag) throw Error('Hydration mismatch: ' + node.tag)
  const { attrs, items } = node
  if (attrs !== empty) effects.push((own) => activateAttributes(el, attrs, own))
  if (node.dynamic) effects.push(() => node.dynamic(el))
  // The text of a <textarea> comes from its value.
  else if (node.tag !== 'textarea' || items.length) visitItems(el, items, effects)
}
function visitItems(el, items, effects) {
  let cursor = el.firstChild
  for (const item of items) {
    if (cursor?.nodeType === 8 && cursor.data === 'sep') cursor = cursor.nextSibling
    const child = cursor
    if (!child) throw Error('Missing SSR child')
    cursor = child.nextSibling
    if (item.slot) cursor = adoptSlot(child, item)
    else if (item[marker]) visit(child, item, effects)
    else {
      const empty = child.nodeType === 8 && child.data === 'empty'
      if (!empty && child.nodeType !== 3) throw Error('Expected SSR text')
      if (binding(item))
        effects.push(() => {
          const text = empty ? document.createTextNode('') : child
          if (empty) child.replaceWith(text)
          return item.subscribe((value) => {
            const next = String(value ?? '')
            if (text.data !== next) text.data = next
          })
        })
      else if ((empty ? '' : child.data) !== String(item).replace(/\r\n?/g, '\n'))
        throw Error('SSR text mismatch')
    }
  }
  if (cursor) throw Error('Extra SSR child')
}
function activate(effects, declared) {
  const cleanup = []
  const own = (fn) => cleanup.push(fn)
  const dispose = () => {
    for (const fn of cleanup.splice(0)) fn()
  }
  try {
    for (const effect of [...effects, ...declared]) {
      const release = effect(own)
      if (typeof release === 'function') own(release)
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
  if (Array.isArray(tree)) return tree.map(materialize)
  if (!tree?.[marker]) return tree
  if (tree.slot) return slotNodes(tree)
  const { tag, attrs, items } = tree
  if (tree.fragment) return items.map(materialize)
  if (tree.dynamic) return dom(tag, { ...attrs, ref: (el) => tree.dynamic(el, false) })
  return dom(tag, attrs, ...items.map(materialize))
}
export function mount(root, view) {
  return domMount(root, () => materialize(view()))
}
export function controlled(state, view) {
  const build = keepContext(view)
  const initial = collect(() => build(state.get()))
  const root = h('div', { class: 'contents' }, initial.tree)
  root.dynamic = (el, first = true) => {
    let release = () => {}
    const unsubscribe = state.subscribe((value) => {
      if (first) {
        first = false
        release = hydrateItems(el, initial)
        return
      }
      const focus = focusSnapshot(el)
      release()
      release = mount(el, () => build(value))
      focus()
    })
    return () => {
      unsubscribe()
      release()
    }
  }
  return root
}
// Code that the server loads before it draws the page.
const codes = Symbol.for('tessurix.loading')
export async function loaded() {
  while (globalThis[codes]?.size) await Promise.all(globalThis[codes])
}
/** Component whose code the browser loads when it is first shown. The server sends its HTML at once. */
export function dynamic(load, { ssr = true, loading } = {}) {
  let View, broken, running
  const start = () =>
    (running ??= Promise.resolve()
      .then(load)
      .then((found) => {
        const view = found?.default ?? found
        if (typeof view !== 'function') throw Error('dynamic() needs a module with a default component')
        View = view
      })
      .finally(() => (running = undefined)))
  const server = typeof document === 'undefined'
  if (server && ssr) {
    globalThis[codes] ??= new Set()
    const job = start()
      .catch((error) => (broken = error))
      .finally(() => globalThis[codes].delete(job))
    globalThis[codes].add(job)
  }
  return (props) => {
    if (server && ssr && !View) throw broken ?? Error('Call dynamic() outside of components')
    if (server && !inline) {
      if (!ssr) throw Error('dynamic() with ssr: false only works in components of the browser')
      return h(View, props)
    }
    const from = region
    const view = keepContext(() => starting(from, () => h(View, props)))
    const wait = keepContext((failure, retry) => {
      if (failure && !loading) throw failure
      return loading?.({ error: failure, retry })
    })
    const root = h('div', { class: 'contents' }, server ? (ssr ? view() : wait()) : undefined)
    root.dynamic = (el, first = true) => {
      // The HTML of the server stays in place while the code arrives.
      let adopting = first && ssr && !el.closest('[data-failed]')
      let gone, failure
      let release = () => {}
      const state = createSignal(0)
      const update = () => gone || state.set(state.get() + 1)
      const go = () =>
        start().then(update, (error) => {
          failure = error
          update()
        })
      const retry = () => {
        failure = undefined
        update()
        go()
      }
      const stop = state.subscribe(() => {
        if (adopting && !View && !failure) return
        const last = release
        release = () => {}
        last()
        const adopt = adopting && View
        adopting = false
        release = adopt ? hydrateItems(el, collect(view)) : mount(el, View ? view : () => wait(failure, retry))
      })
      if (!View) go()
      return () => {
        gone = true
        stop()
        release()
      }
    }
    return root
  }
}
/** A redirect or notFound() is an answer, not a failure. */
const stops = (error) => control(error)?.txDynamic || error?.txRedirect || error?.txNotFound || error?.txDenied
export function errorBoundary(view, fallback) {
  const build = keepContext(view)
  const recover = keepContext(fallback)
  let initial, failed
  const onServer = (error) => {
    if (stops(error)) throw error
    console.error(error)
    return recover(error, () => {})
  }
  try {
    initial = collect(build)
  } catch (error) {
    failed = true
    if (typeof document === 'undefined') initial = { tree: onServer(error) }
  }
  // When the server failed, the browser builds the view again instead of adopting the fallback.
  const root = h('div', { class: 'contents', 'data-failed': failed ? '' : undefined }, initial?.tree)
  root.recover = (error) => {
    const tree = onServer(error)
    root.attrs['data-failed'] = ''
    return tree
  }
  root.dynamic = (el, first = true) =>
    superviseView(
      build,
      recover,
      (next) => mount(el, next),
      first && !failed && !el.hasAttribute('data-failed') ? () => hydrateItems(el, initial) : undefined,
    )
  return root
}

/**
 * A region drawn by another library, such as React.
 * html(attrs) returns the HTML of the server. Without attrs, the region never runs in the browser.
 * attach(el, first) takes the element over, and returns how to release it.
 */
export function foreign({ html, attach, inner = [], element }) {
  const live = inline || typeof document !== 'undefined'
  const root = live
    ? h('div', { class: 'contents', 'data-foreign': '' })
    : { [marker]: true, items: [] }
  Object.assign(root, { inner: inner.map((part) => part.node), element })
  root.html = () => html(live ? root.attrs : undefined)
  if (root.inner.some(waiting)) root.pending = true
  if (live) root.dynamic = (el, first = true) => attach(el, first)
  return root
}
/** Elements of Tessurix inside a foreign region. The same nodes follow the region when it changes. */
export function embed(value) {
  const node = finish({ [marker]: true, fragment: true, items: normalize([value]) })
  let holder, owner, html, drawn
  let release = () => {}
  return {
    node,
    // key: another one draws it again.
    html(key) {
      if (probing) return ''
      if (html !== undefined && (!key || key === drawn)) return html
      const before = again
      again ||= html !== undefined
      drawn = key
      try {
        return (html = '<span class="contents">' + renderItems(node.items) + '</span>')
      } finally {
        again = before
      }
    },
    adopt(el) {
      holder = el.firstElementChild
      release = hydrateItems(holder, { tree: node, effects: [] })
    },
    attach(el) {
      if (owner && owner !== el) throw Error('Render the same Tessurix children only once')
      owner = el
      if (!holder) {
        holder = document.createElement('span')
        holder.className = 'contents'
        release = mount(holder, () => node)
      }
      if (holder.parentNode !== el) el.replaceChildren(holder)
      return () => {
        owner = undefined
      }
    },
    dispose: () => release(),
  }
}

function rowView(view) {
  return (row, bind) => {
    const node = materialize(view(row, bind))
    if (node?.nodeType !== 1) throw Error('Each list row needs one root element')
    return node
  }
}
export function keyedList(host, key, view, windowing) {
  return domList(host, key, rowView(view), windowing)
}
/** Render every row on the server, then keep those nodes and update them by key. */
export function List({ each, by, as = 'ul', children, ...attrs }) {
  const view = keepContext(listView(children))
  const rows = each.get().map((row) => {
    const state = createSignal(row)
    return { key: by(row), state, ...collect(() => view(row, state.bind)) }
  })
  if (new Set(rows.map((row) => row.key)).size !== rows.length) throw Error('Duplicate list key')
  if (rows.some(({ tree }) => !tree?.tag && !thenable(tree)))
    throw Error('Each list row needs one root element')
  const root = h(as, attrs, ...rows.map((row) => row.tree))
  root.dynamic = (el, first = true) => {
    const adopted = first
      ? rows.map(({ key, state, tree, effects }, i) => {
          const node = el.children[i]
          return [key, { node, update: state.set, dispose: hydrate(node, tree, effects) }]
        })
      : []
    if (first && el.childNodes.length !== rows.length) throw Error('Hydration mismatch: ' + as)
    const list = keyedRows(el, by, rowView(view), undefined, adopted)
    const stop = each.subscribe((next) => list.set(next))
    return () => {
      stop()
      list.dispose()
    }
  }
  return root
}

/** Third-party or inline script. Runs on full page loads; the navigation reloads when it is needed. */
export function Script({ src, children, strategy, ...attrs }) {
  if (inline || typeof document !== 'undefined')
    throw Error('Script only works in .server.tsx pages and layouts')
  const data = /^application\/(ld\+)?json$/.test(attrs.type)
  // The parser of HTML changes the line endings, and the hash is of what it reads.
  const text = [children ?? ''].flat().join('').replace(/\r\n?/g, '\n')
  // In JSON it is the same text, and cannot close the element.
  const code = data ? text.replaceAll('<', '\\u003c') : text
  if (src ? code || !/^(https:\/\/|\/(?!\/))/.test(src) : !code)
    throw Error('Script needs either src (https or local path) or inline code')
  if (/<\/script|<!--/i.test(code)) throw Error('Inline script cannot contain </script or <!--')
  if (strategy !== undefined && !['beforeInteractive', 'afterInteractive', 'lazyOnload'].includes(strategy))
    throw Error('Invalid script strategy: ' + strategy)
  // The navigation creates this script later. It never needs a full load.
  const lazy = strategy === 'lazyOnload'
  if (lazy && attrs.type && attrs.type !== 'module') throw Error('Unsupported type with lazyOnload')
  if (strategy === 'afterInteractive' && src) attrs.async ??= true
  if (src) attrs.crossorigin ??= globalThis[Symbol.for('tessurix.crossorigin')]
  // The policy of a middleware with 'strict-dynamic' only accepts scripts with its nonce.
  if (src && !lazy) attrs.nonce ??= /script-src (?=[^;]*'strict-dynamic')[^;]*'nonce-([\w+/=-]+)'/.exec(String(current()?.res?.getHeader?.('Content-Security-Policy') ?? ''))?.[1]
  let html = lazy ? '<script type="tessurix/lazy"' + (src ? ' data-src="' + escape(withBase(src)) + '"' : ' data-tx-script') : '<script' + (data ? '' : ' data-tx-script')
  if (strategy === 'beforeInteractive') html += ' data-tx-before'
  for (const [name, value] of Object.entries({ src: lazy ? undefined : src && withBase(src), ...attrs, type: lazy ? undefined : attrs.type })) {
    if (value == null || value === false) continue
    if (!/^(src|type|nonce|async|defer|id|crossorigin|integrity|data-[a-z0-9-]+)$/.test(name))
      throw Error('Unsupported script attribute: ' + name)
    html += ' ' + name + (value === true ? '' : '="' + escape(value) + '"')
  }
  // ssr/inline.mjs reads the mark and puts the hash of the code in the policy.
  const mark = !src && !data && !attrs.nonce && globalThis[Symbol.for('tessurix.sign')]?.(code)
  if (mark) html += ' data-tx-code="' + mark + '"'
  return { [marker]: true, raw: html + '>' + code + '</script>', items: [] }
}

/** Google Analytics 4 or Google Tag Manager, without inline code: src/runtime.ts writes the address and the browser fills the queue. */
const google = (kind) => (props) => {
  const { src, tag } = googleTag(kind, props)
  return Script({ src, strategy: 'lazyOnload', nonce: props.nonce, 'data-google': JSON.stringify(tag) })
}
export const GoogleAnalytics = /* @__PURE__ */ google('ga')
export const GoogleTagManager = /* @__PURE__ */ google('gtm')
/** Ends the page with the closest _not-found. Works in any component or function of the server. */
export function notFound() {
  throw Object.assign(Error('not found'), { txNotFound: true, digest: denial(404) })
}
/** An address with another language, such as /en/about, goes at once to the one that visitors see. */
function opened(path) {
  if (!localeOf(path, '') || withoutLocale(path).replace(/[?#].*$/s, '') === '/') return inLanguage(path)
  const address = inLanguage(withoutLocale(path), localeOf(path))
  // Another domain opens by the server, which knows it.
  return address.startsWith('/') ? address : path
}
/** Local path, or an absolute URL whose origin is in redirectOrigins. type: 'replace' keeps the form out of the history. */
export function redirect(path, type) {
  const to = opened(String(path))
  throw Object.assign(Error('redirect'), { txRedirect: to, txReplace: type === 'replace', digest: departure(to, type, 307) })
}
/** 308, which browsers and search engines remember. */
export function permanentRedirect(path) {
  const to = opened(String(path))
  throw Object.assign(Error('redirect'), { txRedirect: to, txPermanent: true, digest: departure(to, 'replace', 308) })
}

/** 403 with the closest _forbidden: the visitor is known, but may not see this page. */
export function forbidden() {
  throw Object.assign(Error('forbidden'), { txDenied: 403, digest: denial(403) })
}
/** 401 with the closest _unauthorized: the visitor has to sign in. */
export function unauthorized() {
  throw Object.assign(Error('unauthorized'), { txDenied: 401, digest: denial(401) })
}
/** The answers of redirect() and notFound() are thrown, so a catch would hide them. */
export function unstable_rethrow(error) {
  if (stops(error)) throw error
  if (error instanceof Error && error.cause) unstable_rethrow(error.cause)
}
// Shared by the bundles of the process. Nothing here keeps an object or its value in memory.
const tainted = () => (globalThis[Symbol.for('tessurix.tainted')] ??= { objects: new WeakMap(), values: new Map() })
const secretKey = (value) => (ArrayBuffer.isView(value) ? 'b' + Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString('base64') : typeof value + value)
export function taintObjectReference(message, object) {
  serverOnly('taintObjectReference()')
  if ((typeof object !== 'object' && typeof object !== 'function') || object === null) throw Error('taintObjectReference() needs an object. For a text, use taintUniqueValue()')
  tainted().objects.set(object, message ?? 'A tainted object cannot be sent to the browser')
}
const expired = /* @__PURE__ */ (() =>
  typeof document === 'undefined' ? new FinalizationRegistry(({ values, key }) => {
    const entry = values.get(key)
    if (entry && !--entry.count) values.delete(key)
  }) : undefined)()
export function taintUniqueValue(message, lifetime, value) {
  serverOnly('taintUniqueValue()')
  if (!['string', 'bigint'].includes(typeof value) && !ArrayBuffer.isView(value)) throw Error('taintUniqueValue() needs a text, a bigint or bytes')
  if ((typeof lifetime !== 'object' && typeof lifetime !== 'function') || lifetime === null) throw Error('taintUniqueValue() needs an object as the lifetime')
  const { values } = tainted()
  const key = secretKey(value)
  const entry = values.get(key) ?? { count: 0 }
  entry.count++
  entry.message = message ?? 'A tainted value cannot be sent to the browser'
  values.set(key, entry)
  expired.register(lifetime, { values, key })
}
/** The whole environment is never a prop, even without a call. */
function checkTaint(value) {
  if (value === process.env) throw Error('process.env cannot be sent to the browser')
  const store = globalThis[Symbol.for('tessurix.tainted')]
  if (!store || value === null) return
  const message = typeof value === 'object' ? store.objects.get(value) ?? (ArrayBuffer.isView(value) ? store.values.get(secretKey(value))?.message : undefined) : ['string', 'bigint'].includes(typeof value) ? store.values.get(secretKey(value))?.message : undefined
  if (message) throw Error(message)
}
const current = () => globalThis[Symbol.for('tessurix.request')]?.get()
/** cacheComponents: leaves the view that is being drawn out of the part shared by the visitors. */
function postpone(name) {
  current().region.dynamic ??= name
  throw Object.assign(Error(name + ' needs a request'), { txDynamic: name })
}
/** For the libraries that read the address by themselves. */
export function asksRequest(name) {
  if (typeof document === 'undefined' && current()?.region) postpone(name)
}
/** A prefetch does not bring what is new on each request. */
function waitForClick(name) {
  throw Object.assign(Error(name + ' waits for the navigation'), { txDynamic: name })
}
/** What comes after it is never part of <Link prefetch="full">. The shared part of the page may have it. */
export async function navigation() {
  serverOnly('navigation()')
  const early = current()?.early
  if (early && early !== 'navigation') waitForClick('navigation()')
}
// use() of React reads a promise with this shape at once.
const arrived = () => Object.assign(Promise.resolve(), { status: 'fulfilled', value: undefined })
/** What comes after it runs on each request, never in the part that cacheComponents prepares. */
export function io() {
  const request = typeof document === 'undefined' ? current() : undefined
  const region = request?.region
  if (request?.fill && request.place !== 'private') request.fill.live = true
  if (request?.early && request.place !== 'cache') waitForClick('io()')
  if (!region || region.whole) return arrived()
  region.dynamic ??= 'io()'
  return new Promise(() => {})
}
/** The same as io(), but only while a request is answered. */
export function connection() {
  serverOnly('connection()')
  const region = current()?.region
  if (region) return region.whole ? postpone('connection()') : io()
  if (visitor('connection()').place === 'private') throw Error('connection() does not work inside privateCache()')
  return io()
}
function visitor(name) {
  serverOnly(name)
  const request = current()
  if (request?.req) return request
  if (request?.region) postpone(name)
  throw Object.assign(Error(
    name +
      (request?.place === 'cache'
        ? ' does not work inside cache(). Read it outside and pass the value as an argument.'
        : ' needs a request. A stored page is the same for everyone: remove prerender and revalidate, or move this part.'),
  ), { txVisitor: request?.place !== 'cache' })
}
/** Headers of the request being answered. They cannot be changed. */
export function headers() {
  const request = visitor('headers()')
  return (request.headers ??= headersOf(request.req))
}
/** The same cookies that pages receive in their props, for any function of the server. */
export const cookies = () => visitor('cookies()').cookies()
/** The request that is being answered, for what changes stored pages and data. */
function changes(name) {
  serverOnly(name)
  const request = current()
  if (!request?.router) throw Error(name + (request?.place === 'cache' ? ' does not work inside cache()' : ' only works while a request is answered'))
  return request
}
/** The answer waits for it, even without await. */
function during(request, job) {
  request.work.push(job)
  job.catch(() => {})
  return job
}
export function revalidatePath(path, type) {
  const request = changes('revalidatePath()')
  return during(request, request.router.revalidatePath(path, type))
}
export function revalidateTag(tag, profile) {
  const request = changes('revalidateTag()')
  return during(request, request.router.revalidateTag(tag, profile))
}
export function updateTag(tag) {
  const request = changes('updateTag()')
  return during(request, request.router.revalidateTag(tag))
}
export function refresh() {
  changes('refresh()').refresh = true
}
/** ssr/form-actions.mjs opens and closes the addresses. */
function serverAction(name, run, { key, authorize, maxBytes } = {}, open) {
  if (typeof run !== 'function' || typeof authorize !== 'function') throw Error(name + '() needs a function and authorize()')
  if (typeof key !== 'string' || !key) throw Error(name + '() needs a key')
  if (maxBytes !== undefined && (!Number.isSafeInteger(maxBytes) || maxBytes < 1)) throw Error('Invalid maxBytes in ' + name + '()')
  // The bundles of pages and of server modules have separate copies of this file.
  const shared = (globalThis[Symbol.for('tessurix.form-actions')] ??= { actions: new Map() })
  shared.actions.set(key, { run, authorize, maxBytes, open, answered })
  return (values) => {
    if (shared.address) return shared.address(key, values)
    throw Error(name + '() needs the Tessurix server')
  }
}
/** Where the page of the visitor is. It arrives from the browser, so anything else than an address becomes the start of the site. */
function placeOf(text) {
  const plain = (value) => value && typeof value === 'object' && !Array.isArray(value)
  try {
    const [path, search, params, below, regions] = JSON.parse(text)
    const names = Object.values(plain(params) ? params : { bad: 0 }).flat()
    if (typeof path === 'string' && path.startsWith('/') && typeof search === 'string' && names.every((name) => typeof name === 'string') && Array.isArray(below) && plain(regions))
      return JSON.stringify([path, search, params, below, regions])
  } catch {}
  return '["/","",{},[],{}]'
}
/** The value that an action returned, ready to send, with its elements as HTML. */
export async function answered(value, place, actionPath) {
  if (value === undefined) return
  const jobs = []
  const draw = async (node, tag) => {
    // Two answers in the same page never have the same identifiers.
    const at = { scope: 'a' + crypto.randomUUID().slice(0, 8), text: placeOf(place), ...(actionPath && { actionPath }) }
    const view = () => settle(h(Fragment, null, node))
    const tree = await (globalThis[rendering] ? globalThis[rendering].run(at, view) : view())
    tag.v = await complete(render(tree, at))
  }
  const packed = pack(value, undefined, (item) => {
    if (item.kept !== undefined && item[marker]) return { $: 'Kept', v: item.kept }
    if (!item[marker] && !made.has(item)) return
    const tag = { $: 'Html', v: '' }
    jobs.push(draw(item, tag))
    return tag
  })
  await Promise.all(jobs)
  return packed
}
export { received } from '../dist/runtime.js'
export function formAction(run, options) {
  const address = serverAction('formAction', run, options)
  const bound = (values) => ({ with: (...more) => bound([...values, ...more]), toString: () => address(values) })
  return bound([])
}
/** On the server it is the function itself. An island receives one that calls it. */
export function clientAction(run, options) {
  const address = serverAction('clientAction', run, options, true)
  const bound = (values) =>
    Object.assign(async (...args) => run(...values, ...args), {
      [Symbol.for('tessurix.action')]: true,
      with: (...more) => bound([...values, ...more]),
      toString: () => address(values),
    })
  return bound([])
}
export const userAgent = (source = headers()) => parseAgent((source.headers ?? source).get('user-agent'))
/** Runs a task when the answer ends. In the build, it runs right after the page. */
export function after(task) {
  serverOnly('after()')
  const request = current()
  if (request?.region && !request.region.whole) postpone('after()')
  if (request?.after) return request.after(task)
  if (typeof task !== 'function') throw Error('after() needs a function')
  // The build waits for them before it ends. The files of the pages have their own copy of this module.
  const tasks = (globalThis[Symbol.for('tessurix.after')] ??= new Set())
  const done = new Promise((next) => setImmediate(next))
    .then(task)
    .catch((error) => console.error('after() failed', error))
    .then(() => tasks.delete(done))
  tasks.add(done)
}
/** A PNG drawn from HTML with CSS. The drawing starts when someone reads the answer. */
export const ImageResponse = /* @__PURE__ */ (() =>
  class ImageResponse extends Response {
    constructor(element, { width, height, fonts, emoji, debug, status, statusText, headers } = {}) {
      serverOnly('ImageResponse')
      const draw = globalThis[Symbol.for('tessurix.image')]
      const body = new ReadableStream({
        async pull(controller) {
          try {
            controller.enqueue(new Uint8Array(await draw(await settle(element), { width, height, fonts, emoji, debug }, render)))
            controller.close()
          } catch (error) {
            console.error('[tessurix] ImageResponse', error)
            controller.error(error)
          }
        },
      }, { highWaterMark: 0 })
      const cache = process.env.TESSURIX_DEV_ID ? 'no-cache, no-store' : 'public, immutable, no-transform, max-age=31536000'
      super(body, { status, statusText, headers: { 'content-type': 'image/png', 'cache-control': cache, ...Object.fromEntries(new Headers(headers)) } })
    }
  })()
/** Shows unpublished content to who has the cookie that enable() sends. */
export function draftMode() {
  serverOnly('draftMode()')
  const refuse = () => {
    throw Error('draftMode() can only change while a request is answered')
  }
  return current()?.draft ?? { isEnabled: false, enable: refuse, disable: refuse }
}

const serverOnly = (name) => {
  if (inline || typeof document !== 'undefined') throw Error(name + ' only works in .server files')
}
/** A region sent after the rest of the page. In stored pages and layouts it is part of the HTML. */
export function Defer({ fallback, children }) {
  serverOnly('Defer')
  const view = [children].flat()[0]
  if (typeof view !== 'function') throw Error('Defer needs a function: <Defer>{() => <View />}</Defer>')
  return { [marker]: true, pending: true, defer: { view, fallback }, items: [] }
}
/** The result of a function for the same arguments, once in each render. */
export function remember(run) {
  if (typeof run !== 'function') throw Error('remember() needs a function')
  return (...args) => {
    const once = typeof document === 'undefined' && globalThis[rendering]?.once
    return once ? once(run, args) : run(...args)
  }
}
/** Stores the result of a function, or the HTML of a component, by its arguments. */
export function cache(run, options) {
  if (typeof run !== 'function' || typeof options?.key !== 'string' || !options.key || options.key.length > 256) throw Error('cache() needs a function and a key')
  return async (...args) => {
    serverOnly('cache()')
    const { seen, places, nodes } = apart(args)
    const settings = places.length ? { ...options, key: options.key + '\n' + JSON.stringify(places) } : options
    return drawn(await globalThis[Symbol.for('tessurix.cache')].read(settings, seen, () => content(run, holding(seen, places))), nodes)
  }
}
/** Adds tags to the cache() function that is running, such as the id of what it read. */
export function cacheTag(...tags) {
  serverOnly('cacheTag()')
  globalThis[Symbol.for('tessurix.cache')].tag(tags)
}
/** Period of the cache() function that is running: a name, or { revalidate, stale } in seconds. */
export function cacheLife(life) {
  serverOnly('cacheLife()')
  globalThis[Symbol.for('tessurix.cache')].life(life)
}
/** Elements, such as children, are not stored: the stored HTML has a mark in the place of each one. */
function apart(args) {
  const places = []
  const nodes = []
  const take = (value, place) => {
    if (!hasElement(value)) return value
    places.push(place)
    nodes.push(value)
    return undefined
  }
  const seen = args.map((arg, i) => {
    if (hasElement(arg)) return take(arg, [i])
    if (!arg || typeof arg !== 'object' || !Object.values(arg).some(hasElement)) return arg
    return Object.fromEntries(Object.entries(arg).map(([name, value]) => [name, take(value, [i, name])]))
  })
  return { seen, places, nodes }
}
// Texts are escaped, so data never has this comment.
const slotMark = /<!--tx-slot:(\d+)-->/
function holding(seen, places) {
  const args = seen.map((arg) => (arg && Object.getPrototypeOf(arg) === Object.prototype ? { ...arg } : arg))
  places.forEach(([i, name], at) => {
    const mark = { [marker]: true, raw: '<!--tx-slot:' + at + '-->', items: [] }
    if (name === undefined) args[i] = mark
    else args[i][name] = mark
  })
  return args
}
const content = async (run, args) => {
  const value = await run(...args)
  return hasElement(value) ? { html: render(h(Fragment, null, await settle(value))) } : { value }
}
const drawn = ({ html, value }, nodes = []) => {
  if (html === undefined) return value
  const raw = (text) => ({ [marker]: true, raw: text, items: [] })
  if (!nodes.length) return raw(html)
  // Even parts are HTML, and odd ones are the numbers of the marks.
  return h(Fragment, null, ...html.split(slotMark).map((part, i) => (i % 2 ? nodes[part] : raw(part))))
}
/** Data or a component of one visitor, read once per request. The browser keeps the <Defer> around it for a while. */
export function privateCache(run, options) {
  if (typeof run !== 'function') throw Error('privateCache() needs a function')
  const read = (places, ...seen) => content(run, holding(seen, places))
  return async (...args) => {
    visitor('privateCache()')
    const { seen, places, nodes } = apart(args)
    return drawn(await globalThis[Symbol.for('tessurix.cache')].mine(read, options, [places, ...seen]), nodes)
  }
}

// Address read by the island that is being rendered, and the region that is starting in the browser.
let asked, region
function starting(el, run) {
  const previous = region
  region = el
  try {
    return run()
  } finally {
    region = previous
  }
}
/** Address of the page as text. In the browser it follows the navigation. */
function usePlace() {
  if (typeof document === 'undefined') {
    const at = globalThis[place] ?? globalThis[rendering]?.at()
    return createSignal((asked = at?.text ?? '["/","",{},[],{}]'))
  }
  const el = region
  const text = createSignal(el?.dataset.at ?? whereabouts(el))
  effect(() => {
    const follow = () => (!el || el.isConnected) && text.set(whereabouts(el))
    follow()
    document.addEventListener('tessurix:navigated', follow)
    return () => document.removeEventListener('tessurix:navigated', follow)
  })
  return text
}
/** Starts as false, the same as the HTML, and follows the connection. */
export function useOffline() {
  const offline = createSignal(false)
  effect(() => {
    const follow = () => offline.set(!!globalThis[Symbol.for('tessurix.connection')]?.offline)
    follow()
    document.addEventListener('tessurix:connection', follow)
    return () => document.removeEventListener('tessurix:connection', follow)
  })
  return offline
}
const fromPlace = (pick) => {
  const text = usePlace()
  return derive(() => pick(JSON.parse(text.get())))
}
export { matchLocale } from './locales.mjs'
export const useLocale = () => fromPlace(localeAt)
export const usePathname = () => fromPlace(([path]) => path)
export const useSearchParams = () => {
  asksRequest('useSearchParams()')
  return searchOf()
}
const searchOf = () => fromPlace(([, search]) => new URLSearchParams(search))
export const useParams = () => fromPlace(([, , params]) => params)
const segmentsOf = ([, , , segments, regions], name) => (name === undefined ? segments : (regions[name] ?? []))
export const useSelectedLayoutSegments = (name) => fromPlace((at) => segmentsOf(at, name))
export const useSelectedLayoutSegment = (name) => fromPlace((at) => segmentsOf(at, name)[0] ?? null)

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
  Array.isArray(value)
    ? value.some(hasElement)
    : typeof value === 'object' && (!!value?.[marker] || thenable(value))
const slotNode = (slot, items) => finish({ [marker]: true, slot, items })
function rooted(tree) {
  return tree?.tag ? tree : h('div', { class: 'contents' }, tree)
}
const onlyBrowser = () => () => {
  throw Error('A component cannot call an action while it is drawn. Call it in an event or in an effect')
}
const drawnLater = (name, value) =>
  Array.isArray(value) ? value.some((item) => drawnLater(name, item)) : thenable(value) ? name === 'children' || made.has(value) : hasElement(value)
/** Values as text: [text, rich]. Dates, actions and the like need more than JSON, and a small file in the browser that reads them. */
function wired(data, late) {
  let rich = false
  const text = JSON.stringify(data, function (key, value) {
    // Before toJSON(), which some objects have.
    const raw = this[key]
    checkTaint(raw)
    if (special(raw)) {
      rich = true
      if (typeof raw === 'function' || thenable(raw)) return null
      if (raw instanceof Map || raw instanceof Set) return [...raw].flat()
      return typeof raw === 'object' && Object.hasOwn(raw, '$') ? value : null
    }
    if (typeof value === 'function' || typeof value === 'symbol' || value?.[marker])
      throw Error('Client props must be JSON or elements passed directly as a prop: ' + key)
    return value
  })
  return [rich || late === undefined ? JSON.stringify(pack(data, undefined, (value) => (late && thenable(value) ? { $: 'Promise', v: late(value) } : undefined))) : text, rich]
}
/** A promise in the props. shown is the one that the component receives while the server draws it. */
function delayed(promise) {
  let arrive, fail
  const shown = new Promise((resolve, reject) => {
    arrive = resolve
    fail = reject
  })
  shown.catch(() => {})
  const job = { shown, done: false }
  job.text = Promise.resolve(promise).then((value) => {
    const [text] = wired(value)
    job.done = true
    // The same names that React uses, so use() has the value at once.
    job.fulfil = () => {
      if (shown.status === 'fulfilled') return
      const value = unpack(JSON.parse(text), undefined, { Action: onlyBrowser })
      Object.assign(shown, { status: 'fulfilled', value })
      // A library may have kept it, such as a cache of queries that another island reads.
      arrive(value)
    }
    return text
  })
  // The page may end without it.
  job.text.catch(fail)
  return job
}
/** The value goes after the island, together with the page or in the same answer, later. */
const delivery = (job) => ({
  [marker]: true,
  pending: true,
  items: [],
  defer: {
    async view() {
      const text = await job.text
      job.fulfil()
      return { [marker]: true, raw: '<i data-tx-value="' + escape(text) + '"></i>', items: [] }
    },
  },
})
/** Without a <Suspense> around use(), the component has nothing to show before its promises. */
const showing = (view, jobs) => async (regions) => {
  if (!regions) return
  // The shared part of a page cannot depend on how long each value takes.
  if (regions !== 'holes') for (const job of jobs) if (job.done) job.fulfil()
  if (jobs.every(({ shown }) => shown.status === 'fulfilled')) return
  if (shows(view)) return
  await Promise.all(jobs.map(({ text }) => text))
  for (const job of jobs) job.fulfil()
}
function shows(view) {
  const before = probing
  probing = true
  try {
    render(view, { ...globalThis[rendering]?.at?.(), wait: undefined })
    return true
  } catch {
    return false
  } finally {
    probing = before
  }
}
/** children:0, children:1… are the items of a component that asked for each child. */
function slotProps(slots) {
  const each = slots.filter(([name]) => name.startsWith('children:')).map(([, node]) => node)
  return Object.assign(Object.fromEntries(slots.filter(([name]) => !name.startsWith('children:'))), each.length && { children: each })
}
export function island(View, id, mode, props, persist) {
  if (inline) return View(props)
  const data = {},
    slots = [],
    jobs = []
  for (const [name, value] of Object.entries(props)) {
    if (name === 'children' && View.eachChild && typeof value !== 'function') {
      for (const item of [value].flat(Infinity)) if (item != null && typeof item !== 'boolean') slots.push(slotNode('children:' + slots.length, normalize([item])))
    } else if (drawnLater(name, value)) {
      if (!/^[a-zA-Z]\w*$/.test(name)) throw Error('Invalid element prop: ' + name)
      slots.push(slotNode(name, normalize([value])))
    } else data[name] = value
  }
  const [json, rich] = wired(data, (promise) => jobs.push(delayed(promise)) - 1)
  const attrs = { 'data-tx-island': id, 'data-hydrate': mode ?? 'eager', 'data-props': json }
  if (rich) attrs['data-rich'] = ''
  if (jobs.length) attrs['data-late'] = ''
  // The next page that has the same island receives it, with its state.
  if (persist === true) attrs['data-persist'] = ''
  if (slots.length) attrs['data-slots'] = slots.map((s) => s.slot).join(' ')
  const before = asked
  asked = undefined
  const view = hydrated(() => {
    const values = JSON.parse(json)
    const tree = View({ ...(rich ? unpack(values, undefined, { Action: onlyBrowser, Promise: (i) => jobs[i].shown }) : values), ...slotProps(slots.map((s) => [s.slot, s])) })
    if (thenable(tree)) throw Error('Async components only work in .server.tsx pages and layouts')
    return rooted(tree)
  })
  // A component of React takes the place of its own elements in a flex or grid parent.
  // One that waits to be visible needs a box to be observed.
  if (view.element && mode !== 'visible') attrs.class = 'contents'
  // The first render of the browser starts from the same address.
  if (asked !== undefined) attrs['data-at'] = asked
  const root = h('div', attrs, view)
  if (asked !== undefined) root.follows = json
  asked = before
  root.unused = slots
  if (slots.some((slot) => slot.pending)) root.pending = true
  if (!jobs.length) return root
  root.pending = true
  root.late = showing(view, jobs)
  root.waiting = () => jobs.some(({ shown }) => shown.status !== 'fulfilled')
  return h(Fragment, null, root, finish({ [marker]: true, tag: 'div', attrs: { hidden: true, 'data-tx-values': '' }, items: jobs.map(delivery) }))
}
function renderItems(items) {
  let html = ''
  let previousText = false
  for (const item of items) {
    if (item[marker]) html += render(item)
    else html += (previousText ? '<!--sep-->' : '') + (escape(read(item) ?? '') || '<!--empty-->')
    previousText = !item[marker]
  }
  return html
}
function waitingFor(next, draw) {
  const at = globalThis[place]
  if (!at) return draw()
  const before = at.wait
  at.wait = next
  try {
    return draw()
  } finally {
    at.wait = before
  }
}
/** A library may draw its part again, with the same children. */
let again = false
function renderSlot(node) {
  if (node.used && !again) throw Error('Render the "' + node.slot + '" prop only once in a client component')
  node.used = true
  node.html = probing ? renderItems(node.items) : waitingFor(wait, () => renderItems(node.items))
  return '<!--tx:' + node.slot + '-->' + node.html + '<!--/tx-->'
}
// Children hidden in the first render still have to reach the browser.
function renderUnused(slots) {
  let html = ''
  for (const node of slots) {
    if (node.used) continue
    const content = (node.html = renderItems(node.items))
    if (/<!--(outlet|tx-region:[\w-]+)-->/.test(content))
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
// ssr/navigation.mjs loads ssr/rich.mjs before the islands that need it.
// place: the island in the page, which has the values of its promises beside it.
const propsOf = ({ dataset }, place) => ('rich' in dataset ? globalThis[Symbol.for('tessurix.props')](dataset.props, place) : JSON.parse(dataset.props))
const viewOf = (root, View, place = root) => {
  const slots = (root.dataset.slots?.split(' ') ?? []).map((name) => {
    const node = slotNode(name, [])
    node.template = [...root.children].find((el) => el.localName === 'template' && el.dataset.slot === name)
    return [name, node]
  })
  return starting(root, () => collect(() => rooted(View({ ...propsOf(root, place), ...slotProps(slots) }))))
}
export function hydrateIsland(root, View) {
  return living((life) => {
    const { tree, effects } = viewOf(root, View)
    const release = withLife(hydrate(root.firstElementChild, tree, effects), life)
    const { element } = tree
    // A component of React takes the props and the children of its next version, and keeps its state.
    if (element?.update)
      release.update = (fresh) => {
        element.update(viewOf(fresh, View, root).tree.element, fresh.firstElementChild, 'late' in fresh.dataset)
        root.dataset.props = fresh.dataset.props
        root.toggleAttribute('data-rich', 'rich' in fresh.dataset)
        root.toggleAttribute('data-late', 'late' in fresh.dataset)
      }
    return release
  })
}
