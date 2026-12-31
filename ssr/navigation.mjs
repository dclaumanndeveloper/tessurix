import { follow as followStyle } from 'tessurix:styles'
import * as hooks from 'tessurix:instrumentation'
import './theme.mjs'
import { vitals } from './vitals.mjs'
import { snapshot, mountDev } from './hot.mjs'
import { match } from './patterns.mjs'
// Keep the initial rules until the full sheet is ready, including on a fast first navigation.
const deferredStyle = document.head.querySelector('link[data-tx-deferred]')
const loadStyles = () => new Promise((resolve) => {
  deferredStyle.onload = () => {
    document.head.querySelector('style[data-tx-critical]')?.remove()
    resolve(true)
  }
  deferredStyle.onerror = () => resolve(false)
  deferredStyle.rel = 'stylesheet'
})
let stylesReady = deferredStyle?.rel === 'preload' ? loadStyles() : undefined
const base = __TX_BASE__
const streamType = 'application/x-tessurix-stream'
const assets = __TX_ASSETS__ + base
/** Path inside the app, or undefined for another app of the same domain. */
const local = (path) => {
  const own = !base ? path : (path + '/').startsWith(base + '/') ? path.slice(base.length) || '/' : undefined
  return __TX_SLASH__ && own?.length > 1 ? own.replace(/\/$/, '') : own
}
/** Addresses that only the server answers. */
const foreign = (url) => url.origin !== location.origin || /^\/(api|auth)\/|^$/.test(local(url.pathname) ?? '')
// @tessurix/react: Strict Mode runs only in development.
if (__TX_DEV__ && __TX_STRICT__) globalThis[Symbol.for('tessurix.strict')] = true
if (hooks.reportWebVitals) vitals(hooks.reportWebVitals)
/** Read by useOffline(). The attribute lets the CSS of the page react without any code. */
const connection = (globalThis[Symbol.for('tessurix.connection')] = { offline: false, online })
function setOffline(value) {
  if (connection.offline === value) return
  connection.offline = value
  document.documentElement.toggleAttribute('data-offline', value)
  document.dispatchEvent(new CustomEvent('tessurix:connection'))
}
const lost = () => navigator.onLine === false
/** Any answer proves that the server is there, even a 404 of a static hosting. */
const reachable = () =>
  !lost() &&
  fetch(base + '/_tessurix/live', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(5000) }).then(
    () => true,
    () => false,
  )
const pause = (ms, signal) =>
  new Promise((resolve, reject) => {
    const done = () => {
      clearTimeout(timer)
      removeEventListener('online', done)
      signal?.removeEventListener('abort', done)
      if (signal?.aborted) reject(signal.reason)
      else resolve()
    }
    const timer = setTimeout(done, ms)
    addEventListener('online', done)
    signal?.addEventListener('abort', done)
  })
let watching
/** One check for everyone that waits. It ends when the server answers again. */
const connected = () =>
  (watching ??= (async () => {
    setOffline(true)
    for (let wait = 1000; !(await reachable()); wait = Math.min(wait * 2, 15000)) await pause(wait)
    setOffline(false)
    watching = undefined
  })())
async function online(signal) {
  const stop = new AbortController()
  const gone = new Promise((_, reject) => {
    if (signal?.aborted) reject(signal.reason)
    signal?.addEventListener('abort', () => reject(signal.reason), { signal: stop.signal })
  })
  try {
    await Promise.race([connected(), gone])
  } finally {
    stop.abort()
  }
}
/** A page asked without a connection arrives when it returns, instead of the error page of the browser. */
async function ask(url, options) {
  for (;;)
    try {
      return await fetch(url, options)
    } catch (error) {
      if (options.signal?.aborted || (await reachable())) throw error
      await online(options.signal)
    }
}
addEventListener('offline', () => void connected())
if (lost()) void connected()
/** staleTimes: pages that were already open, by address, with the time each one arrived. */
const kept = new Map()
const lives = __TX_STALE__
const [param, choice] = __TX_CHOICE__
// After the page, so that its files do not wait for the ones of the cache.
if (__TX_WORKER__ && navigator.serviceWorker) {
  const register = () => navigator.serviceWorker.register(base + '/sw.js', { scope: base + '/' }).catch((error) => console.error(error))
  if (document.readyState === 'complete') register()
  else addEventListener('load', register, { once: true })
}
/** Who changed the language by a link finds it again in the next visit to the start page. */
function choose(lang) {
  if (choice && lang !== document.documentElement.lang && JSON.parse(document.querySelector('#tessurix [data-tx-page]')?.dataset.params ?? '{}')[param] === lang)
    // biome-ignore lint/suspicious/noDocumentCookie: Safari and Firefox do not have cookieStore in every version
    document.cookie = choice + '=' + lang + '; Path=' + (base || '/') + '; Max-Age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '')
}
/** What the links already brought, by address, with the time each one arrived. */
const shells = new Map()
/** privateCache(): the regions of this visitor that can be shown again, by address. */
const mine = new Map()
const forget = () => {
  kept.clear()
  mine.clear()
  for (const { ended } of shells.values()) ended.forEach(queueMicrotask)
  shells.clear()
  // Their state stays, but the data comes again.
  for (const page of parked.values()) page.old = true
}
document.addEventListener('tessurix:changed', forget)
/** Before its islands start, so it can start again later. */
function remember(url, fill) {
  const [seconds, edition] = (fill.dataset.txStale ?? '').split(' ')
  fill.removeAttribute('data-tx-stale')
  // A region inside it would never arrive.
  if (!edition || fill.querySelector('[data-tx-defer]')) return
  const id = fill.dataset.txFill
  mine.delete(url + ' ' + id)
  mine.set(url + ' ' + id, { url, id, edition, html: fill.outerHTML, until: Date.now() + seconds * 1000 })
  if (mine.size > 100) mine.delete(mine.keys().next().value)
}
/** What does not need to come again, for the shared part that came last. */
function owned(url, version) {
  const list = [...mine.values()].filter((item) => item.url === url && item.until > Date.now())
  const edition = version ?? list.at(-1)?.edition
  return new Map(list.filter((item) => item.edition === edition).map((item) => [item.id, item]))
}
/** The copy is complete only when the whole answer arrived. */
function keep(url, response, start = '') {
  if (!lives || !response.ok) return response
  const type = response.headers.get('content-type') ?? ''
  const fixed = !!response.headers.get('cache-control')?.includes('public') || /^(SSG|HIT|STALE)$/.test(response.headers.get('x-tessurix-cache'))
  response
    .clone()
    .text()
    .then((text) => {
      if (type.startsWith(streamType) && !text.endsWith('null\n')) return
      kept.delete(url)
      kept.set(url, { text: start + text, type, fixed, at: Date.now() })
      if (kept.size > 30) kept.delete(kept.keys().next().value)
    })
    .catch(() => {})
  return response
}
/** Back and forward show what was there. The other navigations respect the time. */
function recall(url, pop) {
  const page = kept.get(url)
  if (!page || (pop !== true && Date.now() - page.at >= lives[page.fixed ? 1 : 0] * 1000)) return
  return new Response(page.text, { headers: { 'content-type': page.type } })
}
// A page with deferred regions starts while the document is still arriving.
const arriving = !!document.querySelector('script[data-tx-stream]')
/** Calls check now and after each change of the document, until it returns true or the document ends. */
function whileParsing(check) {
  return new Promise((resolve) => {
    const finish = () => {
      watcher.disconnect()
      document.removeEventListener('DOMContentLoaded', finish)
      check()
      resolve()
    }
    const watcher = new MutationObserver(() => check() && finish())
    if (document.readyState !== 'loading' || check()) return finish()
    watcher.observe(document.documentElement, { childList: true, subtree: true })
    document.addEventListener('DOMContentLoaded', finish)
  })
}
if (arriving) await whileParsing(() => !!document.querySelector('template[data-tx-shell]'))
const container = document.getElementById('tessurix')
/** The small copy behind an image leaves when the image arrives, so transparent parts stay clear. */
function reveal(image) {
  if (!image.matches?.('img[data-blur]')) return
  image.removeAttribute('data-blur')
  image.style.removeProperty('background')
}
document.addEventListener('load', ({ target }) => reveal(target), true)
const loaded = () => container.querySelectorAll('img[data-blur]').forEach((image) => image.complete && reveal(image))
loaded()
/** <GoogleAnalytics> and <GoogleTagManager>: the queue is ready at once, and the file arrives when the browser is free. */
const tagged = new Set()
function googleTags() {
  for (const mark of document.querySelectorAll('script[data-google]')) {
    const { kind, id, layer, debug, data } = JSON.parse(mark.dataset.google)
    mark.removeAttribute('data-google')
    const { src } = mark.dataset
    if (tagged.has(src)) continue
    ;(globalThis[Symbol.for('tessurix.google')] ??= {})[kind] = layer
    window[layer] ??= []
    const first = []
    // The file of Google expects the object arguments, not a list.
    const gtag = function () {
      // biome-ignore lint/complexity/noArguments: see above
      first.push(arguments)
    }
    if (kind === 'ga') {
      gtag('js', new Date())
      debug ? gtag('config', id, { debug_mode: true }) : gtag('config', id)
    } else first.push(...(data ? [data] : []), { 'gtm.start': Date.now(), event: 'gtm.js' })
    // Events sent before this moment come after the configuration.
    window[layer][tagged.has(layer) ? 'push' : 'unshift'](...first)
    tagged.add(src).add(layer)
  }
}
googleTags()
/** <YouTubeEmbed>: the player only loads with the click. Without JavaScript the link opens the video. */
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[data-video]')
  if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  const frame = document.createElement('iframe')
  frame.title = link.getAttribute('aria-label')
  frame.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture'
  frame.allowFullscreen = true
  frame.referrerPolicy = 'strict-origin-when-cross-origin'
  frame.style.cssText = link.style.cssText + ';border:0'
  frame.src = link.dataset.video
  link.replaceWith(frame)
  frame.focus()
})
/** <Script strategy="lazyOnload">: after the page and its images, when the browser is free. */
function lazyScripts() {
  for (const mark of document.querySelectorAll('script[type="tessurix/lazy"]')) {
    const script = document.createElement('script')
    for (const { name, value } of mark.attributes) if (name !== 'type' && name !== 'data-src') script.setAttribute(name, value)
    if (mark.nonce) script.nonce = mark.nonce
    const { src } = mark.dataset
    mark.remove()
    if (src && [...document.scripts].some((el) => el.getAttribute('src') === src)) continue
    if (src) script.src = src
    else script.textContent = mark.textContent
    document.head.append(script)
  }
}
const whenFree = () => (window.requestIdleCallback ? requestIdleCallback(lazyScripts, { timeout: 5000 }) : setTimeout(lazyScripts, 200))
if (document.readyState === 'complete') whenFree()
else addEventListener('load', whenFree, { once: true })
document.addEventListener('tessurix:navigated', () => {
  loaded()
  googleTags()
  whenFree()
})
// What each region of a layout received, to know when it changes.
const received = new WeakMap()
const waitingFor = (id, root = document) => root.querySelector('[data-tx-defer="' + id + '"]')
/** The place of a region: its fallback or, in a layout that stayed, what it showed before. */
const placeOf = (id, root = document) => waitingFor(id, root) ?? root.querySelector('[data-tx-live="' + id + '"]')
/** A region of a layout that stayed and that comes with the same HTML does not start again. */
const repeated = (target, html) => !!target?.dataset.txLive && !target.dataset.txDefer && received.get(target) === html
/** Puts a region in its place. */
function place(fill, root = document) {
  const target = placeOf(fill.dataset.txFill, root)
  if (target?.dataset.txLive) {
    received.set(target, fill.innerHTML)
    // The islands of what was there.
    owners.get(target)?.forEach((release) => release())
    owners.delete(target)
  }
  target?.replaceChildren(...fill.childNodes)
  target?.removeAttribute('aria-busy')
  if (target && !target.dataset.txLive) target.dataset.txAt = fill.dataset.txFill
  target?.removeAttribute('data-tx-defer')
  fill.remove()
  // A promise that a component of a layout already read.
  const values = target?.dataset.txLive && target.parentElement
  if (values && 'txValues' in values.dataset) {
    const island = values.previousElementSibling
    if (!island.dataset.slots) live.get(island)?.update?.(island)
  }
}
/** The metadata that arrived after the page goes to the head. */
function describeLater(part, doc = document) {
  const title = part.querySelector('title')?.textContent
  const viewport = part.querySelector('meta[name=viewport]')
  part.remove()
  doc.head.querySelectorAll('[data-tx-head]').forEach((el) => el.remove())
  doc.head.append(...part.querySelectorAll('[data-tx-head]'))
  if (viewport) doc.querySelector('meta[name=viewport]').content = viewport.content
  if (title === undefined) return
  doc.title = title
  if (doc !== document || !original) return
  original.title = title
  describe()
}
/** A complete document has its regions at the end. */
function placeAll(root) {
  root.querySelectorAll('[data-tx-fill]').forEach((fill) => place(fill, root))
  const later = root.querySelector('[data-tx-late]')
  if (later) describeLater(later)
  root.querySelectorAll('template[data-tx-done],template[data-tx-shell],template[data-tx-again]').forEach((el) => el.remove())
}
// Layouts outlive pages. Their islands are released only when the layout leaves the document.
const owners = new Map()
/** cacheComponents: the shared part of the page is old, so the server draws the whole page. */
let stale = false
/** What hides and shows a page whose component runs whole in the browser. */
let pageLife
/** False while the document or an answer still has something to send. */
let complete = false
let dispose,
  pending,
  version = 0,
  overlay
// Regions that show another address above the page: what is in each one, and what the page had there.
const opened = new Map()
const bare = (url) => url.href.split('#')[0]
/** The address without its query. */
const plain = (url) => new URL(url.pathname, url)
/** Address of the page that is in the document. The one in the browser may belong to a region. */
let shown = bare(new URL(location.href))
const current = () => container.querySelector('[data-tx-page]')
/** The region that shows this address without leaving the page. */
function regionFor(url) {
  const { intercepts } = current()?.dataset ?? {}
  const path = local(url.pathname)
  if (!intercepts || path === local(new URL(shown).pathname)) return
  return JSON.parse(intercepts).find(([, segments]) => match(segments, path))?.[0]
}
async function loadRegion(name, href, signal) {
  const url = new URL(href)
  const search = new URLSearchParams({ name, path: local(url.pathname), from: local(new URL(shown).pathname), search: url.search.slice(1) })
  const response = await ask(base + '/_tessurix/region?' + search, { signal, redirect: 'error' })
  if (!response.ok) throw Error('No region')
  const html = await response.text()
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const part = doc.querySelector('[data-intercepted]')
  if (!part || needsLoad(part)) throw Error('No region')
  return { name, href, html, part, title: doc.title }
}
/** The islands start before the part enters the page. */
const wakeRegion = async (view) => ({ ...view, release: await hydrateIslands(view.part) })
/** What the page had stays in the document, hidden, with its state and what still arrives for it. */
function cover(view) {
  const page = current()
  const old = opened.get(view.name)
  if (old?.part.isConnected) {
    old.part.replaceWith(view.part)
    opened.set(view.name, { ...old, ...view })
  } else {
    const el = view.name === 'children' ? page : (region(container, view.name) ?? page.querySelector(':scope > [data-parallel="' + view.name + '"]'))
    const under = document.createElement('div')
    under.hidden = true
    under.append(...el.childNodes)
    el.append(under, view.part)
    opened.set(view.name, { trigger: document.activeElement, ...view, under })
  }
  own(view.part, view.release)
}
function uncover(name) {
  const { part, under, trigger } = opened.get(name)
  opened.delete(name)
  const focus = part.contains(document.activeElement)
  part.remove()
  under.replaceWith(...under.childNodes)
  if (focus || document.activeElement === document.body) trigger?.focus({ preventScroll: true })
}
/** Title, parameters and segments follow the regions that are open. */
let original
function describe() {
  const { dataset } = current()
  original ??= { title: document.title, params: dataset.params, segments: dataset.segments, regions: dataset.regions }
  const params = JSON.parse(original.params)
  const regions = JSON.parse(original.regions ?? '{}')
  let { title, segments } = original
  for (const [name, view] of opened) {
    Object.assign(params, JSON.parse(view.part.dataset.params))
    title = view.title
    if (name === 'children') segments = view.part.dataset.segments
    else regions[name] = [regions[name][0], JSON.parse(view.part.dataset.segments), 0]
  }
  document.title = title
  dataset.params = JSON.stringify(params)
  if (segments) dataset.segments = segments
  else delete dataset.segments
  if (original.regions) dataset.regions = JSON.stringify(regions)
  if (!opened.size) original = undefined
}
/** list: the address that each region shows. The page stays. */
async function showRegions(list, url, pop, seq) {
  const { signal } = pending
  const found = await Promise.all(
    Object.entries(list).filter(([name, href]) => opened.get(name)?.href !== href).map(async ([name, href]) => wakeRegion(await loadRegion(name, href, signal))),
  )
  if (seq !== version) return found.forEach(({ release }) => release())
  const whole = found.some(({ name }) => name === 'children')
  const mark = Object.keys(list).length ? { page: shown, regions: list } : {}
  if (!pop) {
    history.replaceState({ ...regionState(), y: scrollY }, '')
    history.pushState({ y: whole ? 0 : scrollY, ...mark }, '', url)
  } else if (pop === 'replace') history.replaceState({ y: scrollY, ...mark }, '', url)
  const back = opened.has('children') && !list.children
  for (const name of [...opened.keys()]) if (!list[name]) uncover(name)
  found.forEach(cover)
  sweep()
  describe()
  visibleLinks()
  document.dispatchEvent(new CustomEvent('tessurix:navigated', { detail: { url } }))
  if (whole || back) scrollTo(0, pop ? (history.state?.y ?? 0) : 0)
  found.at(-1)?.part.querySelector('[autofocus]')?.focus()
  performance.mark('tessurix:navigation')
}
/** The part of the state of the history that opens the same regions again. */
const regionState = () => ({ ...(history.state?.visit && { visit: history.state.visit }), ...(history.state?.regions && { page: history.state.page, regions: history.state.regions }) })
/** The regions that an address opens in the page that is in the document. {} closes all of them. */
function regionsOf(url, pop) {
  const here = bare(url) === shown
  if (here) return opened.size ? {} : undefined
  if (pop === true) return history.state?.page === shown ? history.state.regions : undefined
  const name = regionFor(url)
  return name && { ...Object.fromEntries([...opened].map(([key, { href }]) => [key, href])), [name]: url.href }
}
/** For how long what a link brought may be shown. */
const minutes = 5 * 60000
/** full: 1 also brings the data of the visitor, and 2 what waits for navigation(). ended: runs once, when the page has to be asked again. */
function store(url, full, ended) {
  const key = bare(url)
  const old = shells.get(key)
  if (key === bare(location) || (old && Date.now() - old.at < minutes && old.full >= full)) return void (ended && old && tell(key, old, ended))
  const entry = { at: Date.now(), full, ended: [] }
  entry.page = bring(url, full).then(
    (page) => page ?? void (shells.get(key) === entry && shells.delete(key)),
    () => void (shells.get(key) === entry && shells.delete(key)),
  )
  shells.delete(key)
  shells.set(key, entry)
  if (shells.size > 60) shells.delete(shells.keys().next().value)
  if (ended) tell(key, entry, ended)
}
/** Runs the function once: when forget() drops this page, or when its time ends. */
function tell(key, entry, ended) {
  if (!entry.ended.push(ended) || entry.ended.length > 1) return
  setTimeout(() => shells.get(key) === entry && entry.ended.splice(0).forEach((run) => run()), entry.at + minutes - Date.now())
}
async function bring(url, full) {
  const response = await fetch(url, {
    redirect: 'error',
    priority: 'low',
    headers: { Accept: window.TextDecoderStream ? streamType : 'text/html', 'X-Tessurix-Prefetch': ['shell', 'full', 'navigation'][full] },
  })
  const type = response.headers.get('content-type')?.split(';')[0]
  if (response.status !== 200 || (type !== 'text/html' && type !== streamType)) return void response.body?.cancel()
  const edition = response.headers.get('x-tessurix-edition')
  // The whole page, which a CDN or the server says that is complete.
  if (!edition || type === 'text/html') {
    const text = await response.text()
    if (type === streamType && !text.endsWith('null\n')) return
    return edition ? { edition, html: text } : { text, type: response.headers.get('content-type') }
  }
  const blocks = fragments(response.body)
  const html = (await blocks.next()).value
  const rest = async () => {
    for await (const block of blocks) {
      const template = document.createElement('template')
      template.innerHTML = block
      for (const fill of template.content.querySelectorAll('[data-tx-fill]')) remember(bare(url), fill)
    }
  }
  rest().catch(() => {})
  return { edition, html }
}
/** The page of a link, and then what the server adds to it. An answer that is not text is a new page. */
async function* follow({ edition, html }, have, url, asked) {
  yield html
  // What this visitor already has does not wait.
  for (const fill of have.values()) yield fill.html
  const response = await asked
  if (response.headers.get('x-tessurix-shell') !== 'same') {
    if (response.headers.get('x-tessurix-edition') === edition && !response.headers.get('content-type')?.startsWith(streamType)) return void response.body?.cancel()
    asked.free()
    yield response
    return
  }
  keep(bare(url), response, JSON.stringify(html) + '\n')
  for await (const block of fragments(response.body)) if (!have.has(/^<template data-tx-mine="([^"]+)"/.exec(block)?.[1])) yield block
}
const hints = new Map()
function hint(link, intent = false) {
  if (!link) return
  // The fields of a form are not known yet: only the part of the page that does not depend on them.
  if (link.localName === 'form') prepare(plain(new URL(link.getAttribute('action'), location.href)))
  else {
    const url = new URL(link.href)
    prepare(url, depths[link.dataset.prefetch])
    // A visible link alone should not cost a stylesheet on a text page.
    if (intent && deferredStyle && !stylesReady && !foreign(url) && !url.hash && url.href !== location.href &&
      !connection.offline && !navigator.connection?.saveData && !navigator.connection?.effectiveType?.includes('2g'))
      stylesReady = loadStyles()
  }
}
const depths = { full: 1, prefetch: 1, navigation: 2 }
function prepare(url, full = 0, ended) {
  if ((__TX_ACTIVITY__ && !__TX_DEV__) || full) {
    if (!connection.offline && !navigator.connection?.saveData && !navigator.connection?.effectiveType?.includes('2g') && url.origin === location.origin && !url.username && !url.password && !regionFor(url)) store(url, full, ended)
    return
  }
  if (
    connection.offline ||
    navigator.connection?.saveData ||
    navigator.connection?.effectiveType?.includes('2g') ||
    document.cookie
  )
    return
  if (
    url.username ||
    url.password ||
    url.origin !== location.origin ||
    url.search ||
    url.hash ||
    url.href === location.href ||
    hints.has(url.href) ||
    regionFor(url) ||
    hints.size >= 8
  )
    return
  const promise = fetch(url, {
    credentials: 'omit',
    redirect: 'error',
    headers: { 'X-Tessurix-Prefetch': '1' },
  })
    .then(async (r) => {
      if (
        r.status !== 200 ||
        !r.headers.get('cache-control')?.includes('public') ||
        !r.headers.get('content-type')?.startsWith('text/html')
      )
        return
      const seconds = Number(/s-maxage=(\d+)/.exec(r.headers.get('cache-control'))?.[1])
      if (!seconds) return
      return {
        expires: performance.now() + seconds * 1000,
        response: new Response(await keep(url.href, r).text(), { headers: r.headers }),
      }
    })
    .catch(() => undefined)
  hints.set(url.href, promise)
  setTimeout(() => {
    if (hints.get(url.href) === promise) hints.delete(url.href)
  }, 5000)
}
for (const name of ['pointerover', 'focusin', 'touchstart'])
  document.addEventListener(name, (e) => hint(e.target.closest?.('a:is([data-prefetch=intent],[data-prefetch=auto])'), true), {
    passive: true,
  })
const observer =
  typeof IntersectionObserver === 'function' &&
  new IntersectionObserver((entries) => {
    for (const entry of entries)
      if (entry.isIntersecting) {
        observer.unobserve(entry.target)
        hint(entry.target)
      }
  })
function visibleLinks() {
  if (!observer) return
  observer.disconnect()
  for (const link of container.querySelectorAll((__TX_ACTIVITY__ ? 'form[data-navigate][action]:not([data-prefetch=none]),' : '') + 'a:is([data-prefetch=visible],[data-prefetch=full],[data-prefetch=navigation]' + (__TX_EAGER__ ? ',[data-prefetch=auto]' : '') + ')')) observer.observe(link)
}
visibleLinks()
// Islands of React that pass to the next version of the same page, with their state.
const live = new Map()
const moving = new Map()
const islandsOf = (root) => {
  const around = root.closest?.('[data-tx-island]') ?? null
  return [...root.querySelectorAll('[data-tx-island]')].filter((el) => (el.parentElement?.closest('[data-tx-island]') ?? null) === around)
}
/** The same page again: what is in the place that changes, except in the regions that wait for their own answer. */
function keepIslands(next, waiting) {
  const [old, fresh] = outlets(next)
  const inPage = (root) => islandsOf(root).filter((el) => !el.closest(boundary)?.matches('[data-tx-region]') && !waiting.some(([, region]) => region.contains(el)))
  pair(inPage(old), inPage(fresh))
}
const updates = (el) => !!live.get(el)?.update
const propsOf = (el) => ('rich' in el.dataset ? globalThis[Symbol.for('tessurix.props')](el.dataset.props, el) : JSON.parse(el.dataset.props))
const keyOf = (el) => JSON.parse(el.dataset.props).key
/** Pairs each new island with the one it repeats: the same component with the same props or, in React, with others. */
function repeat(before, fresh) {
  const old = before.filter((el) => live.has(el))
  const take = (test) => {
    for (const el of fresh) {
      const i = moving.has(el) ? -1 : old.findIndex((other) => other.dataset.txIsland === el.dataset.txIsland && test(other, el))
      if (i >= 0) moving.set(el, old.splice(i, 1)[0])
    }
  }
  take((a, b) => a.dataset.props === b.dataset.props && (updates(a) || (!a.dataset.slots && !b.dataset.slots && !('late' in b.dataset))))
  take((a, b) => updates(a) && keyOf(a) === keyOf(b))
  // The children that came from the server may have islands too.
  for (const el of fresh) if (el.dataset.slots && moving.has(el)) repeat(islandsOf(moving.get(el)), islandsOf(el))
}
function pair(before, fresh) {
  moving.clear()
  repeat(before, fresh)
  const all = fresh.flatMap((el) => [el, ...el.querySelectorAll('[data-tx-island]')])
  // Two regions with the same prefix would repeat the ids of React.
  const prefix = (el) => el.firstElementChild?.dataset.foreign ?? el
  for (let changed = true; changed; ) {
    changed = false
    const taken = new Set(all.filter((el) => !moving.has(el)).map(prefix))
    for (const [el, other] of moving) {
      const parent = el.parentElement?.closest('[data-tx-island]')
      // A provider in a layout is around the whole page, and stays where it is.
      if (taken.has(prefix(other)) || (all.includes(parent) && !moving.has(parent))) changed = moving.delete(el)
    }
  }
}
/** The regions of the page that wait for their data, each one with what it shows now. */
function waitingRegions(next) {
  const list = []
  for (const hole of next.querySelectorAll('[data-tx-defer]:not([data-tx-live])')) {
    // The old value of a promise is not something to show.
    const old = !hole.closest('[data-tx-values]') && container.querySelector('[data-tx-at="' + hole.dataset.txDefer + '"]')
    if (old && !list.some(([, other]) => other.contains(old))) list.push([hole, old])
  }
  return list
}
/** cacheComponents: the last pages that were left, out of the document, with their elements and state. */
const parked = new Map()
const limit = 3
/** Elements with their own scroll, which the browser forgets when they leave. */
const scrolled = new Map()
if (__TX_ACTIVITY__)
  document.addEventListener(
    'scroll',
    ({ target }) => target.nodeType === 1 && scrolled.set(target, [target.scrollLeft, target.scrollTop]),
    { capture: true, passive: true },
  )
/** The layouts around the place that changes. */
function around(outlet) {
  const list = []
  for (let el = outlet; el !== container; el = el.parentElement.closest('[data-tx-outlet],#tessurix')) list.unshift(el.closest('[data-tx-layout]').dataset.txLayout + ' ' + el.closest('[data-tx-layout]').dataset.key)
  return list
}
function outletOf(list) {
  let el = container
  for (const item of list) {
    const layout = el.firstElementChild
    if (!layout?.dataset.txLayout || layout.dataset.txLayout + ' ' + layout.dataset.key !== item) return
    el = layout.querySelector('[data-tx-outlet]')
  }
  return el
}
const pathOf = (address) => local(new URL(address).pathname)
/** Keeps the page that leaves. Without an answer, it has to be released. */
function park(outlet) {
  const page = current()
  // What did not arrive yet would never arrive. A region that goes on in the next page takes a part of this one.
  if (!complete || page.hasAttribute('aria-busy') || outlet.querySelector('[data-tx-defer]') || staying.size || [...moving.values()].some((el) => container.contains(el))) return
  const nodes = [...outlet.childNodes]
  const inside = (el) => el !== outlet && outlet.contains(el)
  const entry = {
    url: shown,
    list: around(outlet),
    nodes,
    page,
    release: dispose,
    life: pageLife,
    owned: [...owners].filter(([el]) => inside(el)),
    islands: [...live.keys()].filter(inside),
    scrolled: [...scrolled].filter(([el]) => inside(el)),
    // The regions of a layout that stays belong to the address too.
    alone: ![...container.querySelectorAll('[data-tx-region]')].some((el) => !inside(el)),
    head: [...document.head.querySelectorAll('[data-tx-head]')],
    title: document.title,
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    viewport: document.querySelector('meta[name=viewport]').content,
  }
  for (const [el] of entry.owned) owners.delete(el)
  const path = pathOf(shown)
  drop(path)
  parked.set(path, entry)
  while (parked.size > limit) drop(parked.keys().next().value)
  return () => activity(entry, 'hide')
}
/** The effects stop when the page leaves, and run again when it returns. */
function activity(entry, name) {
  for (const part of [entry.life, ...entry.islands.map((el) => live.get(el))])
    try {
      part?.[name]?.()
    } catch (error) {
      console.error('A component failed', error)
    }
}
function drop(path) {
  const entry = parked.get(path)
  parked.delete(path)
  if (entry) discard(entry)
}
function discard({ release, owned }) {
  release?.()
  for (const [, releases] of owned) releases.forEach((stop) => stop())
}
/** Back or forward: the page returns as it was, without asking the server. */
function revive(entry, url) {
  const outlet = entry.alone && !entry.old && entry.url === bare(url) && outletOf(entry.list)
  if (!outlet || [...container.querySelectorAll('[data-tx-region]')].some((el) => !outlet.contains(el))) return false
  parked.delete(pathOf(entry.url))
  if (opened.size) {
    for (const name of [...opened.keys()]) uncover(name)
    sweep()
    describe()
  }
  staying.clear()
  moving.clear()
  const hide = park(outlet)
  hide ? hide() : dispose?.()
  outlet.replaceChildren(...entry.nodes)
  sweep()
  for (const [el, releases] of entry.owned) owners.set(el, releases)
  for (const [el, [left, top]] of entry.scrolled) el.scrollTo({ left, top, behavior: 'instant' })
  dispose = entry.release
  pageLife = entry.life
  complete = true
  shown = entry.url
  Object.assign(document.documentElement, { lang: entry.lang, dir: entry.dir })
  document.head.querySelectorAll('[data-tx-head]').forEach((el) => el.remove())
  document.head.append(...entry.head)
  document.title = entry.title
  document.querySelector('meta[name=viewport]').content = entry.viewport
  activity(entry, 'show')
  visibleLinks()
  document.dispatchEvent(new CustomEvent('tessurix:navigated', { detail: { url } }))
  const heading = container.querySelector('h1')
  heading?.setAttribute('tabindex', '-1')
  heading?.focus({ preventScroll: true })
  scrollTo(0, history.state?.y ?? 0)
  performance.mark('tessurix:navigation')
  return true
}
const fieldKey = (el) => [el.localName, el.type, el.name, el.id, el.type === 'radio' ? el.value : '', el.localName === 'details' ? el.querySelector('summary')?.textContent : '', el.getAttribute('src')].join('|')
const fieldsOf = (root) => [...root.querySelectorAll('input,textarea,select,details,video,audio')].filter((el) => !el.closest('[data-tx-island]'))
/** What the visitor typed, opened or played outside the islands goes to the new version of the page. Each one is used once. */
function carry(fields, next) {
  for (const el of next.querySelectorAll('input,textarea,select,details,video,audio')) {
    if (el.closest('[data-tx-island]')) continue
    const i = fields.findIndex((old) => fieldKey(old) === fieldKey(el))
    if (i < 0) continue
    const [old] = fields.splice(i, 1)
    if (el.localName === 'details') el.open = old.open
    else if (/^(video|audio)$/.test(el.localName)) el.replaceWith(old)
    else if (el.localName === 'select') {
      if ([...old.options].some((option) => option.selected !== option.defaultSelected))
        for (const option of el.options) option.selected = [...old.selectedOptions].some(({ value }) => value === option.value)
    } else if (/^(checkbox|radio)$/.test(el.type)) {
      if (old.checked !== old.defaultChecked) el.checked = old.checked
    } else if (!/^(file|hidden|submit|button|image|reset)$/.test(el.type) && old.value !== old.defaultValue) el.value = old.value
  }
}
/** The parts of a page that was left, for its new version. */
function returning(url) {
  const path = pathOf(url)
  const entry = parked.get(path)
  parked.delete(path)
  if (!entry) return
  const box = document.createDocumentFragment()
  box.append(...entry.nodes)
  return { ...entry, box, fields: fieldsOf(box) }
}
/** Regions that a layout places. They outlive pages, and change inside the layouts that stay. */
const staying = new Set()
const region = (root, name) => root.querySelector('[data-tx-region="' + name + '"]')
/** A region without a page for the new address keeps the one it shows, as long as both addresses have the region. */
function keepRegions(next) {
  const now = container.querySelector('[data-tx-page]')
  const page = next.querySelector('[data-tx-page]')
  if (!now?.dataset.regions || !page.dataset.regions) return
  const before = JSON.parse(now.dataset.regions)
  const after = JSON.parse(page.dataset.regions)
  const find = (root, name) => root.querySelector(':scope > [data-parallel="' + name + '"]')
  for (const [name, [from, , missed]] of Object.entries(after)) {
    const inside = region(container, name)
    // What did not arrive yet would never arrive after this navigation.
    if (missed && inside && before[name]?.[0] === from && !inside.querySelector('[data-tx-defer]') && region(next, name)) {
      staying.add(name)
      region(next, name).replaceChildren()
      after[name] = [from, before[name][1], 1]
      continue
    }
    const old = find(now, name)
    if (!missed || !old || before[name]?.[0] !== from) continue
    // The copy marks the place. The islands that already run move to it.
    const copy = old.cloneNode(true)
    const fresh = copy.querySelectorAll('[data-tx-island]')
    old.querySelectorAll('[data-tx-island]').forEach((el, i) => live.has(el) && moving.set(fresh[i], el))
    const place = find(page, name)
    if (place) place.replaceWith(copy)
    else page.append(copy)
    copy.setAttribute('data-kept', '')
    after[name] = [from, before[name][1], 1]
  }
  page.dataset.regions = JSON.stringify(after)
}
const hydrateIslands = (root, saved) => {
  adoptStyles(root)
  return hydrateAll(root.querySelectorAll('[data-tx-island]'), saved)
}
const adopted = new Set()
/** The CSS of useServerInsertedHTML(). The policy of the first page does not know the CSS of the next ones. */
function adoptStyles(root) {
  if (followStyle) for (const style of root.querySelectorAll('style[data-tx-code]:not([data-tx-code=""],[data-tx-style])')) followStyle(style)
  for (const style of root.querySelectorAll('style[data-tx-style]')) {
    if (style.sheet?.cssRules.length) continue
    const css = style.textContent
    style.remove()
    if (adopted.has(css)) continue
    adopted.add(css)
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(css)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  }
}
/** Keeps a click that arrives before the code of a region, and repeats it when the code runs or fails. */
function holdClicks(el, wake, links) {
  let settled = false
  const click = async (event) => {
    // A link works without the code. It only waits when the region loads on demand.
    if (settled || (!links && event.target.closest('a[href]'))) return
    event.preventDefault()
    event.stopImmediatePropagation()
    // The browser first undoes what the held click did, as in a checkbox.
    await Promise.all([wake(), new Promise((done) => setTimeout(done))])
    settled = true
    if (!event.target.isConnected) return
    // React only hears a change in a field that it already took over, and it takes over the place of an event like this one.
    event.target.dispatchEvent(new Event('compositionend'))
    event.target.dispatchEvent(new MouseEvent('click', event))
  }
  el.addEventListener('click', click, true)
  return () => {
    settled = true
    el.removeEventListener('click', click, true)
  }
}
const claims = new WeakMap()
/** How to release an island. Only its last owner does it. */
function claim(el) {
  const mark = {}
  claims.set(el, mark)
  return () => {
    if (claims.get(el) !== mark || [...moving.values()].includes(el)) return
    const stop = live.get(el)
    live.delete(el)
    stop?.()
  }
}
/** Puts the islands that go on in their new places. */
function settle(releases, layouts = []) {
  const pairs = [...moving].map(([el, old]) => [el, old, el.closest(boundary)])
  for (const [el, old, holder] of pairs) {
    el.replaceWith(old)
    if (holder?.matches('[data-tx-layout],[data-tx-region]')) layouts.push([holder, claim(old)])
    else releases.push(claim(old))
  }
  // The ones inside others are already in the new children.
  for (const [el, old] of pairs.reverse())
    if (el.dataset.slots || 'late' in el.dataset || el.dataset.props !== old.dataset.props)
      try {
        live.get(old).update?.(el)
      } catch (error) {
        console.error('A component failed', error)
      }
}
async function hydrateAll(islands, saved) {
  let active = true
  const stops = [
    () => {
      active = false
    },
  ]
  const hold = (el, stop) => {
    live.set(el, stop)
    stops.push(claim(el))
  }
  try {
    // How to read actions, dates and the like.
    const reader = [...islands].some((el) => 'rich' in el.dataset) && import(assets + __TX_RICH__)
    if (reader) await reader
    const parts = []
    const waits = []
    for (const el of islands) {
      if (moving.has(el)) {
        waits.push(live.get(moving.get(el)).prepare?.(propsOf(el)))
        continue
      }
      const id = el.dataset.txIsland
      if (!/^[a-f0-9]{24}$/.test(id)) throw Error('Invalid client boundary')
      const mode = el.dataset.hydrate
      const lazy = ['visible', 'idle', 'interaction'].includes(mode)
      const load = () => import(assets + '/_tessurix/' + id + '.js')
      let task
      const start = () =>
        (task ??= load().then(async (mod) => {
          await mod.prepare?.(propsOf(el))
          if (!active) return
          const stop = __TX_DEV__ ? mountDev(mod, el, undefined, saved) : mod.start(el)
          if (mod.prepare) stop.prepare = mod.prepare
          hold(el, stop)
          // From here the clicks go straight to the component.
          release()
        }))
      const wake = () => start().catch((err) => console.error('Hydration failed', err))
      const release = holdClicks(el, wake, lazy)
      stops.push(release)
      // The files arrive together. The loop below still starts each island after the one around it.
      if (!lazy) load().catch(() => {})
      parts.push({ el, mode, lazy, start, wake })
    }
    await Promise.all(waits)
    for (const { el, mode, lazy, start, wake } of parts) {
      if (!lazy) {
        await start()
        continue
      }
      el.addEventListener('focusin', wake)
      stops.push(() => el.removeEventListener('focusin', wake))
      if (mode === 'visible' && typeof IntersectionObserver === 'function') {
        const io = new IntersectionObserver((entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io.disconnect()
            wake()
          }
        })
        io.observe(el)
        stops.push(() => io.disconnect())
      } else if (mode !== 'interaction') {
        const handle = window.requestIdleCallback
          ? requestIdleCallback(wake, { timeout: 2000 })
          : setTimeout(wake, 100)
        stops.push(() => (window.cancelIdleCallback ? cancelIdleCallback(handle) : clearTimeout(handle)))
      }
    }
    return () => stops.splice(0).forEach((stop) => stop())
  } catch (error) {
    stops.forEach((stop) => stop())
    throw error
  }
}
const boundary = '[data-tx-layout],[data-tx-region],[data-tx-page],dialog'
/** Who releases the islands of a region that arrived. Without an answer, it is the page. */
function holderOf(target) {
  if (target?.dataset.txLive) return target
  const holder = target?.closest(boundary)
  return holder?.matches('[data-tx-region]') ? holder : undefined
}
/** The regions of the layouts that stay, when the whole page came at once. */
async function renew(next) {
  for (const fresh of next.querySelectorAll('[data-tx-live]')) {
    const target = placeOf(fresh.dataset.txLive, container)
    const html = fresh.innerHTML
    if (!target || fresh.dataset.txDefer || repeated(target, html)) continue
    fresh.dataset.txFill = fresh.dataset.txLive
    const release = await hydrateIslands(fresh)
    place(fresh, container)
    received.set(target, html)
    own(target, release)
  }
}
function own(el, release) {
  owners.set(el, [...(owners.get(el) ?? []), release])
}
function sweep(all = false) {
  for (const [el, releases] of [...owners])
    if (all || !el.isConnected) {
      owners.delete(el)
      releases.forEach((release) => release())
    }
}
async function hydrateLayouts(root, saved, others = []) {
  const ready = []
  try {
    for (const layout of new Set([...root.querySelectorAll('[data-tx-layout],[data-tx-region]'), ...others])) {
      const islands = [...layout.querySelectorAll('[data-tx-island]')].filter(
        (el) => el.closest(boundary) === layout,
      )
      if (islands.length) ready.push([layout, await hydrateAll(islands, saved)])
    }
    return ready
  } catch (error) {
    ready.forEach(([, release]) => release())
    throw error
  }
}
document.addEventListener('tessurix:slot', ({ detail: nodes }) => {
  const elements = nodes.filter((node) => node.nodeType === 1)
  for (const el of elements) if (el.parentElement) adoptStyles(el.parentElement)
  const owner = elements[0]?.closest(boundary) ?? document.body
  const islands = elements.flatMap((el) => [
    ...(el.matches('[data-tx-island]') ? [el] : []),
    ...el.querySelectorAll('[data-tx-island]'),
  ])
  if (islands.length)
    hydrateAll(islands)
      .then((release) => own(owner, release))
      .catch((error) => console.error('Hydration failed', error))
})
// What an action drew left the page.
document.addEventListener('tessurix:gone', ({ detail }) => {
  for (const el of detail.querySelectorAll('[data-tx-island]')) {
    const stop = live.get(el)
    live.delete(el)
    stop?.()
  }
})
function dismiss() {
  if (!overlay) return
  const { dialog, release, trigger } = overlay
  overlay = undefined
  release?.()
  dialog.close()
  dialog.remove()
  trigger?.focus()
}
function canIntercept(page, path) {
  if (page.dataset.intercept === path) return true
  if (!page.dataset.interceptPatterns) return false
  return JSON.parse(page.dataset.interceptPatterns).some((pattern) =>
    typeof pattern === 'string' ? pattern === path : match(pattern, path),
  )
}
function intercept(next, doc, url, release, pop, from) {
  const dialog = document.createElement('dialog')
  dialog.className = 'tx-dialog'
  dialog.setAttribute('aria-label', doc.title)
  const close = document.createElement('button')
  close.type = 'button'
  close.textContent = 'Fechar'
  close.onclick = () => history.back()
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    history.back()
  })
  dialog.append(close, ...next.childNodes)
  overlay = { dialog, from, release, trigger: document.activeElement }
  if (!pop) history.pushState({ from }, '', url)
  document.body.append(dialog)
  dialog.showModal()
}
async function activate(root, url, saved) {
  if (!arriving || root !== container) placeAll(root)
  const page = root.querySelector('[data-tx-page]')
  const src = page.dataset.txPage
  page.querySelector('[data-tx-loading]')?.remove()
  if (!src) return hydrateIslands(page, saved)
  if (!src.startsWith(assets) || !/^\/_tessurix\/[a-f0-9]{24}\.js$/.test(src.slice(assets.length))) throw Error('Invalid page bundle')
  const started = import(src).then((mod) => (__TX_DEV__ ? mountDev(mod, page, url, saved) : mod.start(page, url)))
  const release = holdClicks(page, () => started.catch(() => {}))
  try {
    return await started
  } finally {
    release()
  }
}
/** The innermost outlet whose surrounding layouts did not change. */
function outlets(next) {
  let old = container
  for (;;) {
    const a = old.firstElementChild?.dataset,
      b = next.firstElementChild?.dataset
    if (!a?.txLayout || a.txLayout !== b?.txLayout || a.key !== b.key) return [old, next]
    old = old.querySelector('[data-tx-outlet]')
    next = next.querySelector('[data-tx-outlet]')
  }
}
/** Scripts only run on a full load, so a page with new ones needs it. */
function needsLoad(root) {
  return [...root.querySelectorAll('script[data-tx-script]')].some((script) => {
    const src = script.getAttribute('src')
    return !src || ![...document.scripts].some((el) => el.getAttribute('src') === src)
  })
}
function swap(next) {
  const [old, fresh] = outlets(next)
  for (const el of next.querySelectorAll('[data-tx-region]')) {
    const current = region(container, el.dataset.txRegion)
    if (!staying.has(el.dataset.txRegion)) {
      if (!fresh.contains(el)) current?.replaceWith(el)
    } else if (fresh.contains(el)) el.replaceWith(current)
  }
  old.replaceChildren(...fresh.childNodes)
}
// One JSON string per complete HTML fragment. Network reads may split UTF-8 or join frames.
async function* fragments(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) throw Error('Incomplete navigation')
      buffer += value
      let end
      while ((end = buffer.indexOf('\n')) >= 0) {
        const frame = JSON.parse(buffer.slice(0, end))
        buffer = buffer.slice(end + 1)
        if (frame === null) return
        if (typeof frame !== 'string') throw Error('Invalid navigation')
        yield frame
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
/** After a form, go to the field that needs attention. */
function focusInvalid(root) {
  const field = root.querySelector('[aria-invalid=true]')
  field?.focus()
  return !!field
}
/** Fields replaced by a new version of the same page keep the focus and what was typed meanwhile. */
function keepField() {
  const fields = 'input,textarea,select,button,a[href]'
  const active = document.activeElement
  const index = [...container.querySelectorAll(fields)].indexOf(active)
  if (index < 0) return () => false
  const { localName, type, name, value, selectionStart, selectionEnd } = active
  return () => {
    if (active.isConnected) {
      // An island that moved to the new page keeps its fields, but not the focus.
      if (document.activeElement !== active) active.focus({ preventScroll: true })
      return true
    }
    const next = container.querySelectorAll(fields)[index]
    if (next?.localName !== localName || next.type !== type || next.name !== name) return false
    if (/^(input|textarea)$/.test(localName) && !/^(checkbox|radio|file|hidden|submit|button)$/.test(type)) {
      if (next.value !== value) {
        next.value = value
        next.dispatchEvent(new Event('input', { bubbles: true }))
      }
      if (selectionStart != null) next.setSelectionRange(selectionStart, selectionEnd)
    }
    next.focus({ preventScroll: true })
    return true
  }
}
/** pop: the address is already in the history. 'replace' puts it in place of the current one.
 * still: keeps the scroll and the focus.
 * submitted: the page is the answer to a form. It replaces the current one and keeps the scroll. */
async function navigate(url, ...rest) {
  // An empty query, as in `/clientes?`, is the same page without it.
  if (!url.search && rest[0] !== true) url.search = ''
  const refresh = rest[2]
  if (refresh) return openPage(url, ...rest)
  if (running) tellRoute('error', running, { cancelled: true })
  const mine = (running = url)
  looked = true
  // The answer of a form is already new.
  restart = rest[1] || rest[3] ? undefined : () => navigate(url, ...rest)
  tellRoute('start', url)
  try {
    return await openPage(url, ...rest)
  } finally {
    if (running === mine) {
      running = undefined
      tellRoute('end', url)
    }
  }
}
/** The page that the browser is opening. */
let running
/** Opens it again from the start. */
let restart
/** The page being opened that must not use what the browser holds. */
let newest
/** router.push('/a') and then router.refresh(): the page that is coming needs new data, and not the one that leaves. */
function renewComing() {
  if (!running || bare(running) === bare(location)) return false
  forget()
  // Before it looks for what the browser holds, there is nothing to ask twice.
  if (!looked) newest = running
  else restart?.()
  return true
}
/** False while the page being opened did not look yet for what the browser holds. */
let looked = true
/** For what follows the navigation from outside, such as the router of @tessurix/react. */
function tellRoute(phase, url, more) {
  document.dispatchEvent(new CustomEvent('tessurix:route', { detail: { phase, url, ...more } }))
}
/** Changes only the address. The page stays, and its components see the new query. */
function relabel(url, replace, still) {
  version++
  pending?.abort()
  tellRoute('start', url, { shallow: true })
  tellRoute('history', url, { shallow: true })
  const { visit } = current().dataset
  if (replace) history.replaceState({ ...history.state, y: scrollY }, '', url)
  else {
    history.replaceState({ ...regionState(), y: scrollY }, '')
    history.pushState({ y: still ? scrollY : 0, visit }, '', url)
  }
  shown = bare(url)
  document.dispatchEvent(new CustomEvent('tessurix:navigated', { detail: { url, shallow: true } }))
  if (!still) scrollTo(0, 0)
}
async function openPage(url, pop = false, provided, refresh = false, submitted = false, still = false, types) {
  if (!refresh) {
    const type = submitted ? 'submit' : pop === true ? 'traverse' : pop === 'replace' ? 'replace' : 'push'
    try {
      hooks.onNavigationStart?.(url.href, type)
    } catch (error) {
      console.error('onNavigationStart failed', error)
    }
  }
  const top = scrollY
  pending?.abort()
  pending = new AbortController()
  const seq = ++version
  // Fetch in parallel with the next document, once even for competing navigations.
  if (deferredStyle) stylesReady ??= loadStyles()
  if (overlay) {
    const restore = overlay.from === url.href
    dismiss()
    // The page under the modal is still valid, except after a form changed the data.
    if (restore && !submitted) {
      if (!pop || pop === 'replace') history.replaceState({}, '', url)
      return
    }
  }
  // A form or a new version of the page may have changed the others too.
  if (provided || submitted || refresh || (pop === 'replace' && bare(url) === bare(location))) forget()
  // The same address again: the page under the regions, and each region, get new data.
  const again = !provided && !submitted && opened.size > 0 && (refresh || (pop === 'replace' && bare(url) === bare(location)))
  if (!provided && !submitted && !again && !refresh) {
    const list = regionsOf(url, pop)
    if (list)
      try {
        return await showRegions(list, url, pop, seq)
      } catch {
        if (seq !== version) return
        // The whole page answers instead.
      }
  }
  const same = pathOf(shown) === pathOf(url)
  if (__TX_ACTIVITY__ && pop === true && !same && !provided && !submitted && !refresh) {
    const entry = parked.get(pathOf(url))
    if (entry && revive(entry, url)) return
  }
  // What the visitor left in this page before.
  let back
  looked = false
  try {
    const hintResponse = !again && !provided && !submitted && !document.cookie ? hints.get(url.href) : undefined
    hints.clear()
    const recalled = lives && !again && !provided && !submitted && !refresh ? recall(bare(url), pop) : undefined
    const found = recalled ? undefined : await hintResponse
    if (seq !== version) return
    looked = true
    const renewed = !!running && newest === running
    newest = undefined
    const memory = renewed ? undefined : recalled
    const saved = renewed ? undefined : found
    const usable = !memory && !saved && !renewed && !stale && !again && !provided && !submitted && !refresh && pop !== true
    const exact = usable ? shells.get(bare(url)) : undefined
    // The shared part does not depend on the query. The server confirms its edition, which a page without one does not have.
    const ready = exact ?? (usable ? shells.get(bare(plain(url))) : undefined)
    const brought = ready && Date.now() - ready.at < minutes ? await ready.page : undefined
    const early = exact || brought?.edition ? brought : undefined
    if (seq !== version) return
    const have = window.TextDecoderStream && !renewed && !stale && !again && !provided && !submitted && !refresh ? owned(bare(url), early?.edition) : new Map()
    const { signal } = pending
    const headers = { Accept: window.TextDecoderStream ? streamType : 'text/html', ...(stale && { 'X-Tessurix-Fresh': '1' }), ...(__TX_DEV__ && refresh && { 'X-Tessurix-Refresh': '1' }), ...(have.size && { 'X-Tessurix-Have': [...have.values()][0].edition + ':' + [...have.keys()] }) }
    let asked
    if (early?.edition && window.TextDecoderStream) {
      const link = new AbortController()
      const cut = () => link.abort()
      signal.addEventListener('abort', cut)
      asked = ask(url, { signal: link.signal, redirect: 'error', headers: { ...headers, 'X-Tessurix-Shell': early.edition } })
      asked.catch(() => {})
      // A new page goes on after the one that asked for it leaves.
      asked.free = () => signal.removeEventListener('abort', cut)
    }
    const response =
      provided ??
      memory ??
      (saved?.expires > performance.now() ? saved.response : undefined) ??
      (asked ? new Response(null, { headers: { 'Content-Type': streamType } }) : early?.text ? new Response(early.text, { headers: { 'Content-Type': early.type } }) : undefined) ??
      // An answer without those regions is not complete.
      (have.size ? (_, response) => response : keep)(again ? shown : bare(url), await ask(again ? shown : url, { signal, redirect: 'error', headers }))
    const type = response.headers.get('content-type')?.split(';')[0]
    // An error page of the project comes with its document, so the shared parts stay. Any other error needs a full load.
    if (type !== 'text/html' && type !== streamType && (response.ok || !stale)) throw Error()
    const blocks = asked ? follow(early, have, url, asked) : type === streamType ? fragments(response.body) : null
    const html = blocks ? (await blocks.next()).value : await response.text()
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const next = doc.getElementById('tessurix')
    // The page is not there after all, and the project has no view for it.
    if (stale && seq === version && !next && !response.ok) return void (container.textContent = html || 'Erro interno')
    const later = next?.querySelector('[data-tx-late]')
    if (later) describeLater(later, doc)
    // Another application of the same domain needs its own document.
    if (!next || seq !== version || (next.dataset.base ?? '') !== base) throw Error()
    // The scripts of a page that answers its own form already ran.
    if (!(submitted && provided) && (needsLoad(outlets(next)[1]) || [...next.querySelectorAll('[data-tx-region]')].some(needsLoad))) throw Error('Scripts need a full load')
    // A page without project styles needs only the fonts. Load the other sheet
    // before the swap and keep both in the document for the return trip.
    const bundle = 'link[data-tx-combined]'
    const incoming = doc.head.querySelector(bundle)
    const switching = incoming || document.head.querySelector(bundle)
    const wanted = incoming ? bundle : 'link[data-tx-fonts]'
    if (switching && !document.head.querySelector(wanted)) {
      const link = doc.head.querySelector(wanted)
      if (link) {
        link.media = 'not all'
        await new Promise((resolve, reject) => {
          link.onload = resolve
          link.onerror = () => {
            link.remove()
            reject(Error('Stylesheet failed to load'))
          }
          document.head.append(link)
        })
        if (seq !== version) return
      }
    }
    if (stylesReady) {
      if (!(await stylesReady)) throw Error('Stylesheet failed to load')
      if (seq !== version) return
    }
    const state = __TX_DEV__ && refresh ? snapshot(container) : undefined
    if (__TX_ACTIVITY__ && !same) back = returning(url)
    const waiting = same && !refresh ? waitingRegions(next) : []
    if ((pop === 'replace' || same) && !refresh) keepIslands(next, waiting)
    else if (back) pair(islandsOf(back.box), islandsOf(outlets(next)[1]))
    else moving.clear()
    const page = next.querySelector('[data-tx-page]')
    const origin = pop === 'replace' ? undefined : pop ? history.state?.from : location.href
    const above = origin && canIntercept(page, local(new URL(origin).pathname))
    if (!refresh && !same && !back && !above) {
      const [old, fresh] = outlets(next).map((root) => islandsOf(root).filter((el) => 'persist' in el.dataset))
      pair(old, fresh)
    }
    // useRouter().bfcacheId: another one for each visit, and the same one in the history.
    const visit = same ? (current().dataset.visit ?? '0') : pop === true ? (history.state?.visit ?? '0') : Math.random().toString(36).slice(2, 10)
    page.dataset.visit = visit
    staying.clear()
    const views = again ? await Promise.all([...opened].map(([name, { href }]) => loadRegion(name, href, pending.signal))) : []
    const fresh = await Promise.all(views.filter((view) => view.html !== opened.get(view.name).html).map(wakeRegion))
    if (seq !== version) return fresh.forEach(({ release }) => release())
    if (again) {
      // The regions of the layouts keep what they show. The others enter the new page after it.
      Object.assign(current().dataset, { params: original.params, ...(original.regions && { regions: original.regions }) })
      for (const name of opened.keys())
        if (region(container, name) && region(next, name)) {
          staying.add(name)
          region(next, name).replaceChildren()
        }
      original = undefined
    } else if (opened.size) {
      for (const name of [...opened.keys()]) uncover(name)
      sweep()
      describe()
    }
    if (!canIntercept(next.querySelector('[data-tx-page]'), local(location.pathname))) keepRegions(next)
    // A page that runs whole in the browser draws the same thing for the same address.
    const whole = back?.page.dataset.txPage && back.url === bare(url) && ['txPage', 'params', 'identity', 'locale'].every((name) => back.page.dataset[name] === page.dataset[name])
    if (whole) {
      back.page.dataset.visit = visit
      page.replaceWith(back.page)
    }
    const cleanup = whole ? back.release : await activate(next, url, state)
    if (whole) back.release = undefined
    if (seq !== version) {
      cleanup?.()
      return
    }
    const from = above && origin
    if (from) {
      intercept(next, doc, url, cleanup, pop, from)
      if (submitted) focusInvalid(overlay.dialog)
      return
    }
    const layouts = await hydrateLayouts(outlets(next)[1], state, next.querySelectorAll('[data-tx-region]'))
    if (seq !== version) {
      cleanup?.()
      layouts.forEach(([, release]) => release())
      return
    }
    // A page without its island could not return.
    const hide = __TX_ACTIVITY__ && !same && !refresh && !moving.size ? park(outlets(next)[0]) : undefined
    if (hide && (submitted || provided)) parked.get(pathOf(shown)).old = true
    if (pop !== true) tellRoute('history', url)
    if (!pop) {
      history.replaceState({ ...regionState(), y: scrollY }, '')
      history.pushState({ y: still ? scrollY : 0, visit }, '', url)
    } else if (pop === 'replace') history.replaceState({ ...history.state, visit, ...(!again && { page: undefined, regions: undefined }), y: scrollY }, '', url)
    if (!again) shown = bare(url)
    const refocus = pop === 'replace' || still ? keepField() : undefined
    // What a region shows stays until the new data arrives.
    const held = [...live.keys()].filter((el) => waiting.some(([, old]) => old.contains(el))).map(claim)
    const typed = same && !refresh && !submitted && !provided ? fieldsOf(outlets(next)[0]).filter((el) => !waiting.some(([, old]) => old.contains(el))) : []
    if (!hide) dispose?.()
    complete = false
    pageLife = whole ? back.life : cleanup
    const releases = [cleanup, ...held]
    // Once mounted, the stream belongs to the page. A modal may open above it.
    const controller = pending
    pending = undefined
    dispose = () => {
      controller.abort()
      releases.splice(0).forEach((release) => release?.())
    }
    settle(releases, layouts)
    const awake = [...moving.values()]
    moving.clear()
    carry(back?.fields ?? typed, next)
    const change = () => {
      if (switching)
        for (const link of document.head.querySelectorAll('link[data-tx-combined],link[data-tx-fonts]')) {
          const media = link.matches(wanted) ? '' : 'not all'
          if (link.media !== media) link.media = media
        }
      hide?.()
      for (const [hole, old] of waiting) hole.replaceChildren(...old.childNodes)
      swap(next)
    }
    if (__TX_TRANSITIONS__ && !refresh && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const update = change
      // The CSS chooses the animation with :active-view-transition-type(name).
      const transition = document.startViewTransition(types?.length && window.ViewTransitionTypeSet ? { update, types } : update)
      // Another navigation or a hidden tab skips the animation, never the change.
      transition.ready.catch(() => {})
      transition.finished.catch(() => {})
      await transition.updateCallbackDone
    } else change()
    sweep()
    if (whole) pageLife.show?.()
    for (const el of awake) live.get(el)?.show?.()
    if (!blocks) await renew(next)
    layouts.forEach(([layout, release]) => own(layout, release))
    visibleLinks()
    choose(doc.documentElement.lang)
    document.documentElement.lang = doc.documentElement.lang
    document.documentElement.dir = doc.documentElement.dir
    document.head.querySelectorAll('[data-tx-head]').forEach((el) => el.remove())
    document.head.append(...doc.head.querySelectorAll('[data-tx-head]'))
    // Without a title yet, the last one stays.
    if (doc.querySelector('title')) document.title = doc.title
    const view = 'meta[name=viewport]'
    const nextView = doc.querySelector(view).content
    if (document.querySelector(view).content !== nextView) document.querySelector(view).content = nextView
    if (again) {
      for (const view of await Promise.all(views.map((view) => fresh.find(({ name }) => name === view.name) ?? (opened.get(view.name).part.isConnected ? undefined : wakeRegion(view)))))
        if (view) cover(view)
      sweep()
      describe()
    }
    document.dispatchEvent(new CustomEvent('tessurix:navigated', { detail: { url } }))
    const kept = refocus?.()
    // The CSS may be a link or be written in the document. It is the same in every page, so the current one stays.
    if (!switching) for (const sheet of ['link[rel=stylesheet]:not([data-tx-head],[data-tx-fonts]),style[data-tx-css]', '[data-tx-fonts]']) {
      const next = doc.querySelector(sheet)
      const current = document.querySelector(sheet)
      if (next && !current) document.head.append(next)
      if (!next) current?.remove()
    }
    if (blocks) {
      if (!asked || page.querySelector('[data-tx-defer]')) page.setAttribute('aria-busy', 'true')
      if ((!submitted || !pop) && !still) scrollTo(0, 0)
      try {
        for await (const html of blocks) {
          if (controller.signal.aborted) return
          if (typeof html !== 'string') {
            page.removeAttribute('aria-busy')
            shells.delete(bare(url))
            return void redraw(html)
          }
          const template = document.createElement('template')
          template.innerHTML = html
          const saved = template.content.querySelector('template[data-tx-mine]')
          if (saved) template.innerHTML = have.get(saved.dataset.txMine).html
          else if (response !== memory) for (const fill of template.content.querySelectorAll('[data-tx-fill]')) remember(bare(url), fill)
          for (const region of template.content.querySelectorAll(':scope > [data-parallel]'))
            if (page.querySelector(':scope > [data-kept][data-parallel="' + region.dataset.parallel + '"]')) region.remove()
          if (!(submitted && provided) && needsLoad(template.content)) {
            location.assign(url)
            return
          }
          if (template.content.querySelector('template[data-tx-again]')) {
            page.removeAttribute('aria-busy')
            return void redraw()
          }
          const later = template.content.querySelector('[data-tx-late]')
          if (later) {
            describeLater(later)
            continue
          }
          for (const fill of template.content.querySelectorAll('[data-tx-fill]')) if (repeated(placeOf(fill.dataset.txFill), fill.innerHTML)) fill.remove()
          const fills = [...template.content.querySelectorAll('[data-tx-fill]')]
          // The same region of the page before, or what it showed until now.
          const before = fills.map((fill) => placeOf(fill.dataset.txFill)).filter(Boolean)
          pair([...(back ? islandsOf(back.box) : []), ...before.flatMap(islandsOf)], islandsOf(template.content))
          const release = await hydrateIslands(template.content, state)
          if (controller.signal.aborted) {
            release()
            return
          }
          const more = [release]
          const awake = back ? [...moving.values()] : []
          settle(more)
          moving.clear()
          carry(back?.fields ?? before.filter((target) => !target.dataset.txLive).flatMap(fieldsOf), template.content)
          const left = [...live.keys()].filter((el) => before.some((target) => target.contains(el))).map(claim)
          const focused = before.some((target) => target.contains(document.activeElement)) ? keepField() : undefined
          const holder = fills[0] && holderOf(placeOf(fills[0].dataset.txFill))
          // A region may hold the place of another one that comes later.
          if (fills.length) fills.forEach((fill) => place(fill))
          else page.append(template.content)
          left.forEach((stop) => stop())
          focused?.()
          for (const release of more)
            if (holder) own(holder, release)
            else releases.push(release)
          for (const el of awake) live.get(el)?.show?.()
          visibleLinks()
        }
      } finally {
        page.querySelector('[data-tx-loading]')?.remove()
        page.removeAttribute('aria-busy')
      }
      if (seq !== version) return
    }
    complete = true
    if (kept) return performance.mark('tessurix:navigation')
    if (submitted && focusInvalid(container)) return
    if (!blocks || !page.contains(document.activeElement)) focusHeading(container.querySelector('h1'), () => seq === version)
    if (submitted && pop) scrollTo(0, top)
    else if ((!blocks || pop) && !still) scrollTo(0, pop ? (history.state?.y ?? 0) : 0)
    if (url.hash) document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView()
    performance.mark('tessurix:navigation')
  } catch (error) {
    if (seq !== version) return
    tellRoute('error', url, { cancelled: false, error })
    location.assign(url)
  } finally {
    if (back) discard(back)
  }
}
function focusHeading(heading, current) {
  const focus = () => {
    heading?.setAttribute('tabindex', '-1')
    heading?.focus({ preventScroll: true })
  }
  // In development, React compares the attributes of the server with its own, a moment later.
  if (__TX_DEV__ && heading?.closest('[data-foreign]')) setTimeout(() => current() && focus(), 50)
  else focus()
}
async function redraw(answer) {
  stale = true
  try {
    await navigate(new URL(location.href), 'replace', answer, false, false, true)
  } finally {
    stale = false
  }
}
// In a document that already ended.
const missing = !arriving && document.querySelector('template[data-tx-again]')
dispose = await activate(container, new URL(location.href))
pageLife = dispose
for (const [layout, release] of await hydrateLayouts(container)) own(layout, release)
if (arriving) {
  // After a navigation, what still arrives belongs to a page that already left.
  let live = true
  const releases = [dispose]
  dispose = () => {
    live = false
    releases.splice(0).forEach((release) => release?.())
  }
  whileParsing(() => {
    const old = document.querySelector('template[data-tx-again]')
    if (old) {
      old.remove()
      if (live) void redraw()
    }
    for (const done of document.querySelectorAll('template[data-tx-done]')) {
      const fill = done.previousElementSibling
      done.remove()
      if (live && fill?.matches('[data-tx-late]')) describeLater(fill)
      if (!fill?.matches('[data-tx-fill]')) continue
      if (!live) {
        fill.remove()
        continue
      }
      const target = placeOf(fill.dataset.txFill, container)
      remember(shown, fill)
      place(fill)
      if (target)
        hydrateIslands(target)
          .then((release) => {
            const holder = holderOf(target)
            if (holder) own(holder, release)
            else if (live) releases.push(release)
            else release()
          })
          .catch((error) => console.error('Hydration failed', error))
    }
  }).then(() => {
    if (live) complete = true
    visibleLinks()
  })
} else complete = true
if (missing) void redraw()
history.scrollRestoration = 'manual'
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href]')
  if (
    !link ||
    event.defaultPrevented ||
    event.button ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    link.target ||
    link.hasAttribute('download')
  )
    return
  const url = new URL(link.href)
  if (
    foreign(url) ||
    (url.pathname === location.pathname && url.search === location.search && url.hash)
  )
    return
  event.preventDefault()
  // onNavigate of Link, which may keep the visitor in the page.
  if (!link.dispatchEvent(new CustomEvent('navigate', { detail: { url }, cancelable: true }))) return
  // For the style of the link that was followed: a[data-pending].
  document.querySelectorAll('a[data-pending]').forEach((el) => el.removeAttribute('data-pending'))
  link.setAttribute('data-pending', '')
  if (link.hasAttribute('data-shallow') && pathOf(url) === pathOf(location)) {
    link.removeAttribute('data-pending')
    return relabel(url, link.hasAttribute('data-replace'), link.dataset.scroll === 'false')
  }
  const start = version
  navigate(url, link.hasAttribute('data-replace') && 'replace', undefined, false, false, link.dataset.scroll === 'false', link.dataset.transition?.split(' ')).finally(() => {
    if (version <= start + 1) link.removeAttribute('data-pending')
  })
})
document.addEventListener('tessurix:navigate', (event) => {
  const { url, replace, scroll, types, shallow, refresh } = event.detail
  if (foreign(url)) return
  event.preventDefault()
  if (refresh && renewComing()) return
  if (shallow) return relabel(url, replace, scroll === false)
  navigate(url, replace && 'replace', undefined, false, false, scroll === false, types)
})
document.addEventListener('tessurix:prefetch', ({ detail: { url, kind, ended } }) => !foreign(url) && prepare(url, depths[kind], ended))
/** A search form opens the page of its address, with the fields in the query. */
document.addEventListener('submit', (event) => {
  const form = event.target
  const button = event.submitter
  if (event.defaultPrevented || !(form instanceof HTMLFormElement) || !form.hasAttribute('data-navigate')) return
  const own = (name) => button?.getAttribute('form' + name) ?? form.getAttribute(name)
  if ((own('method') ?? 'get').toLowerCase() !== 'get' || own('target')) return
  const url = new URL(own('action') || location.href, location.href)
  // The browser also sends only the name of a file.
  url.search = new URLSearchParams([...new FormData(form, button)].map(([name, value]) => [name, typeof value === 'string' ? value : value.name]))
  url.hash = ''
  if (foreign(url)) return
  event.preventDefault()
  form.setAttribute('data-pending', '')
  navigate(url, form.hasAttribute('data-replace') && 'replace', undefined, false, false, form.dataset.scroll === 'false').finally(() => form.removeAttribute('data-pending'))
})
document.addEventListener('submit', async (event) => {
  const form = event.target
  if (
    event.defaultPrevented ||
    !(form instanceof HTMLFormElement) ||
    !form.hasAttribute('data-enhance') ||
    form.method !== 'post' ||
    form.target
  )
    return
  // A button may have its own action.
  const action = event.submitter?.getAttribute('formaction') ?? form.getAttribute('action') ?? ''
  const page = /^\?_action=([\w-]+)$/.exec(action)?.[1]
  if (!page && !/^\/_actions\/[\w-]+$/.test(local(action))) return
  const data = new FormData(form, event.submitter)
  if (!page && [...data.values()].some((v) => typeof v !== 'string')) return
  event.preventDefault()
  if (form.getAttribute('aria-busy') === 'true') return
  const start = version
  form.setAttribute('aria-busy', 'true')
  const status = form.querySelector('[role=status]')
  if (status) status.textContent = 'Enviando…'
  let code
  try {
    // It waits before sending. After that nobody knows if the server received it, so it is not repeated.
    if (connection.offline || lost()) {
      if (status) status.textContent = 'Sem conexão. O envio continua quando ela voltar.'
      await online()
      if (!form.isConnected || version !== start) return
      if (status) status.textContent = 'Enviando…'
    }
    if (page) {
      const target = new URL(location.href)
      target.hash = ''
      target.searchParams.set('_action', page)
      const res = await fetch(target, {
        method: 'POST',
        body: data,
        mode: 'same-origin',
        headers: {
          'X-Tessurix-Action': '1',
          Accept: window.TextDecoderStream ? streamType : 'text/html',
        },
      })
      if (!form.isConnected || version !== start) return
      code = res.status
      const next = res.headers.get('x-tessurix-location')
      if (next) {
        const to = new URL(next, location.href)
        if (foreign(to)) return location.assign(to)
        const same = to.pathname + to.search === location.pathname + location.search
        return await navigate(to, same || (res.headers.has('x-tessurix-replace') && 'replace'), undefined, false, true)
      }
      if (![200, 422].includes(code)) throw Error('Submission failed')
      return await navigate(new URL(location.href), true, res, false, true)
    }
    const res = await fetch(new URL(action, document.baseURI), {
      method: 'POST',
      body: new URLSearchParams(data),
      mode: 'same-origin',
    })
    if (!form.isConnected || version !== start) return
    code = res.status
    if (!res.ok || !res.redirected || !res.headers.get('content-type')?.startsWith('text/html'))
      throw Error('Submission failed')
    await navigate(new URL(res.url), false, res)
  } catch {
    if (status)
      status.textContent =
        code === 413
          ? 'O envio é maior que o permitido.'
          : 'Não foi possível enviar. Confira os dados.'
    form.dispatchEvent(new CustomEvent('tessurix:form-error', { bubbles: true, detail: { status: code } }))
  } finally {
    form.removeAttribute('aria-busy')
  }
})
window.addEventListener('popstate', () => {
  const url = new URL(location.href)
  // Who listens may take care of it.
  if (document.dispatchEvent(new CustomEvent('tessurix:pop', { detail: { url }, cancelable: true }))) navigate(url, true)
})
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) {
    version++
    pending?.abort()
    dismiss()
    dispose?.()
    sweep(true)
  }
})
performance.mark('tessurix:boot')

if (__TX_DEV__) {
  // The errors always go to the server, for the tools of the agents. The terminal shows what the project asked.
  const levels = { true: ['log', 'info', 'warn', 'error'], warn: ['warn', 'error'], error: ['error'] }[__TX_BROWSER_LOG__] ?? ['error']
  const text = (value) => {
    if (value instanceof Error) return value.stack ?? String(value)
    try {
      return typeof value === 'object' ? JSON.stringify(value) : String(value)
    } catch {
      return String(value)
    }
  }
  const send = (level, values, at) => {
    const body = JSON.stringify({ level, text: values.map(text).join(' ').slice(0, 4000), at, path: location.pathname, quiet: !__TX_BROWSER_LOG__ })
    fetch(base + '/_tessurix/dev', { method: 'POST', body, keepalive: true }).catch(() => {})
  }
  for (const level of levels) {
    const original = console[level]
    console[level] = (...values) => {
      original.apply(console, values)
      // The line of the caller, after this one. Its place in src/ is found by the server.
      const [at] = Error().stack?.match(/https?:\/\/\S+:\d+:\d+/g)?.slice(1) ?? []
      send(level, values, at)
    }
  }
  addEventListener('error', (event) => send('error', [event.error ?? event.message]))
  addEventListener('unhandledrejection', (event) => send('error', [event.reason]))
}
if (__TX_DEV__) {
  let version = __TX_DEV__,
    busy = false,
    panel
  const showError = (failure, types) => {
    if (!failure && !types) {
      panel?.remove()
      panel = undefined
      return
    }
    if (!panel) {
      panel = document.createElement('pre')
      panel.setAttribute('role', 'alert')
      panel.style.cssText =
        'position:fixed;inset:auto 0 0 0;z-index:2147483647;margin:0;max-height:60vh;overflow:auto;padding:16px;white-space:pre-wrap;font:14px/1.5 ui-monospace,monospace;background:#1c1917;color:#fecaca;border-top:4px solid #dc2626'
      document.body.append(panel)
    }
    const message = failure
      ? 'A compilação falhou. Esta página ainda mostra a última versão válida.\n\n' + failure
      : 'Erro de tipos. A página já mostra a edição, mas o build será recusado.\n\n' + types
    if (panel.textContent !== message) panel.textContent = message
  }
  let mark, look, told
  /** The badge in the corner. Its closed root keeps it out of the CSS and of the tests of the project. */
  const showRoute = (route, building) => {
    if (!mark) {
      mark = document.createElement('tessurix-dev')
      const [y, x] = __TX_INDICATOR__.split('-')
      mark.style.cssText = 'position:fixed;z-index:2147483646;' + y + ':12px;' + x + ':12px'
      const button = document.createElement('button')
      button.type = 'button'
      button.style.cssText = 'all:unset;cursor:pointer;padding:4px 10px;border-radius:999px;font:12px/1.5 ui-sans-serif,system-ui,sans-serif;background:#1c1917;color:#fafaf9;box-shadow:0 1px 4px #0006'
      button.onclick = () => (mark.hidden = true)
      mark.attachShadow({ mode: 'closed' }).append(button)
      look = button
    }
    if (!mark.isConnected) document.body.append(mark)
    const kind = { static: 'Estática', partial: 'Parte estática', dynamic: 'Dinâmica' }[route?.kind]
    const text = building ? 'Compilando…' : kind ? kind + ' · ' + route.path : 'Tessurix'
    if (look.textContent !== text) look.textContent = text
    const wait = route?.why && !building ? route.path + ' não mostra nada antes dos dados: ' + route.why + ' fora de <Defer>. Se é o esperado, exporte instant = false na página.' : ''
    look.title = wait || 'Esconder até recarregar'
    look.style.borderLeft = wait ? '4px solid #f59e0b' : ''
    if (wait && told !== wait) console.info('[tessurix] ' + wait)
    told = wait || told
    mark.toggleAttribute('data-waits', !!wait)
    mark.dataset.state = building ? 'building' : (route?.kind ?? 'unknown')
  }
  setInterval(async () => {
    if (busy || document.hidden) return
    busy = true
    try {
      const res = await fetch(base + '/_tessurix/dev?path=' + encodeURIComponent(location.pathname.slice(base.length) || '/'), { cache: 'no-store' })
      if (!res.ok) return
      const { id, cssOnly, error, types, busy: building, route } = await res.json()
      if (__TX_INDICATOR__) showRoute(route, building)
      showError(error, types)
      if (version === id) return
      const style = document.querySelector('link[rel=stylesheet]:not([data-tx-fonts],[data-tx-head])')
      if (style) {
        const next = style.cloneNode()
        next.href = base + '/style.css?v=' + encodeURIComponent(id)
        next.onload = () => style.remove()
        next.onerror = () => next.remove()
        document.head.append(next)
      }
      if (cssOnly !== version) {
        const y = scrollY
        await navigate(new URL(location.href), true, undefined, true)
        scrollTo(0, y)
      }
      version = id
      window.dispatchEvent(new CustomEvent('tessurix:hot', { detail: id }))
    } catch {
    } finally {
      busy = false
    }
  }, 300)
}
