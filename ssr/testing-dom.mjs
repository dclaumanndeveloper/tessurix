// The page of a *.client.test.tsx: a document of jsdom, from the project. It loads before the runtime and React.
import { createRequire } from 'node:module'
import { join } from 'node:path'

let jsdom
try {
  jsdom = createRequire(join(process.cwd(), 'package.json'))('jsdom')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
  throw Error('Os arquivos .client.test.tsx abrem componentes em um navegador simulado. Instale: pnpm add -D jsdom')
}
const { window } = new jsdom.JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true })
/** What only works with the objects of the same document. The rest that Node has, such as fetch and setTimeout, stays the one of Node. */
const replaced = new Set('EventTarget Event CustomEvent MessageEvent Blob File FormData navigator Navigator localStorage sessionStorage Storage'.split(' '))
const NodeForm = FormData
const NodeSignal = AbortSignal
const given = fetch
for (const name of Object.getOwnPropertyNames(window)) {
  if ((name in globalThis && !replaced.has(name)) || name.startsWith('_')) continue
  const value = Object.getOwnPropertyDescriptor(window, name)
  // The functions of the window need it as this. The classes do not.
  const bound = typeof value.value === 'function' && !/^[A-Z]/.test(name) ? value.value.bind(window) : undefined
  Object.defineProperty(globalThis, name, {
    configurable: true,
    enumerable: false,
    get: () => bound ?? window[name],
    // window.onresize = … and a test that puts something else in the place.
    set: (next) => (name.startsWith('on') ? (window[name] = next) : Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: next })),
  })
}
for (const name of ['window', 'self', 'top', 'parent']) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: globalThis })

// A signal of Node in addEventListener, which jsdom only takes from its own AbortController.
const { addEventListener } = window.EventTarget.prototype
window.EventTarget.prototype.addEventListener = function (type, listener, options) {
  const signal = options && typeof options === 'object' ? options.signal : undefined
  if (!(signal instanceof NodeSignal)) return addEventListener.call(this, type, listener, options)
  if (signal.aborted) return
  const { signal: _, ...others } = options
  addEventListener.call(this, type, listener, others)
  signal.addEventListener('abort', () => this.removeEventListener(type, listener, others), { once: true })
}
// The window has them from its prototype.
for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent']) globalThis[name] = window[name].bind(window)
globalThis.fetch = async (input, init) => {
  let { body } = init ?? {}
  if (body instanceof window.FormData) {
    const form = new NodeForm()
    for (const [name, value] of body) {
      if (typeof value === 'string') form.append(name, value)
      else form.append(name, new globalThis.process.getBuiltinModule('node:buffer').File([await value.arrayBuffer()], value.name, { type: value.type }))
    }
    body = form
  }
  // An address of the site.
  const address = typeof input === 'string' ? new URL(input, window.location.href) : input
  return given(address, body === undefined ? init : { ...init, body })
}

// Nothing has a size here, so these only exist.
class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}
globalThis.ResizeObserver ??= Observer
globalThis.IntersectionObserver ??= Observer
for (const name of ['scrollTo', 'scrollBy', 'scroll']) {
  globalThis[name] = () => {}
  window.Element.prototype[name] ??= () => {}
}
window.Element.prototype.scrollIntoView ??= () => {}
globalThis.matchMedia ??= (media) => Object.assign(new window.EventTarget(), { media, matches: false, onchange: null, addListener() {}, removeListener() {} })
