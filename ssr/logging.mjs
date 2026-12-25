import { AsyncLocalStorage } from 'node:async_hooks'

// What the development server prints about its own work. Production has TESSURIX_LOG and the metrics.
// biome-ignore lint/suspicious/noControlCharactersInRegex: nothing in an address may change the terminal
const clean = (text) => text.replace(/[\0-\x1f\x7f-\x9f]+/g, ' ').slice(0, 500)
/** The requests and the errors of this process, sent to `tessurix dev` for its tools. Nothing exists in production. */
export function watching() {
  if (!process.env.TESSURIX_DEV || !process.send) return
  const current = new AsyncLocalStorage()
  const send = (message) => process.connected && process.send(message, () => {})
  globalThis[Symbol.for('tessurix.watch')] = {
    run: (view) => current.run({ started: performance.now(), fetches: [] }, view),
    /** A fetch() that started now. Returns what records its end. */
    fetch(method, url) {
      const request = current.getStore()
      if (!request || request.fetches.length >= 100) return
      const item = { at: Math.round(performance.now() - request.started), method, url: clean(url) }
      request.fetches.push(item)
      const started = performance.now()
      return (status, cached) => Object.assign(item, { status, ms: Math.round(performance.now() - started), cached })
    },
    end({ id, route, method, status, ms, cache }, url) {
      if (!/\/_tessurix\//.test(url)) send({ request: { id, time: new Date().toISOString(), route, url: clean(url), method, status, ms: Math.round(ms), cache, fetches: current.getStore()?.fetches ?? [] } })
    },
    error: (id, route, text) => send({ failure: { id, route, text: String(text).slice(0, 6000) } }),
  }
  return globalThis[Symbol.for('tessurix.watch')]
}
const levels = [true, false, 'warn', 'error']
/** Checked `logging` of _routes.server.ts: { requests: true | { ignore: [/^\/api/] }, fetches: true, browser: 'warn' }. */
export function development(logging = {}) {
  const { requests, fetches = false, browser = false, ...rest } = logging || {}
  const ignore = requests?.ignore ?? []
  if (
    Object.keys(rest).length ||
    typeof fetches !== 'boolean' ||
    !levels.includes(browser) ||
    !Array.isArray(ignore) ||
    ignore.some((item) => !(item instanceof RegExp))
  )
    throw Error('Invalid logging. Use { requests: true, fetches: true, browser: \'warn\' }')
  if (!process.env.TESSURIX_DEV) return
  globalThis[Symbol.for('tessurix.fetches')] = fetches
  if (!requests) return
  return (method, url, status, ms) => {
    if (/\/_tessurix\//.test(url) || ignore.some((item) => new RegExp(item.source, item.flags.replace(/[gy]/g, '')).test(url))) return
    console.log(method + ' ' + clean(url) + ' ' + status + ' em ' + Math.round(ms) + ' ms')
  }
}
const corners = ['bottom-left', 'bottom-right', 'top-left', 'top-right']
/** Corner of the indicator of development, or false. */
export function indicator(value = {}) {
  if (value === false) return false
  const { position = corners[0], ...rest } = value ?? {}
  if (value === true || Object.keys(rest).length || !corners.includes(position)) throw Error("Invalid devIndicators. Use false or { position: 'bottom-right' }")
  return position
}
export const browserLevel = ({ browser } = {}) => browser ?? false
