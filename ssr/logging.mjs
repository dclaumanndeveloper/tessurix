// What the development server prints about its own work. Production has TESSURIX_LOG and the metrics.
// biome-ignore lint/suspicious/noControlCharactersInRegex: nothing in an address may change the terminal
const clean = (text) => text.replace(/[\0-\x1f\x7f-\x9f]+/g, ' ').slice(0, 500)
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
