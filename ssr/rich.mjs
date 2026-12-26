// Loaded only by pages whose islands receive actions, dates and other values that JSON does not have.
import { callServer, unpack } from '../dist/runtime.js'
// The same action is the same function, so React sees that nothing changed.
const known = new Map()
function action(name) {
  if (!known.has(name))
    known.set(name, (...args) =>
      callServer(() => {
        const url = new URL(location.href)
        url.hash = ''
        url.searchParams.set('_action', name)
        return url.href
      }, 'do servidor', args),
    )
  return known.get(name)
}
/** A promise of the server. Its value arrives in the hidden element after the island, sometimes later than the page. */
function later(root, i) {
  const cell = root.nextElementSibling?.children[i]
  // The island is not in its place yet, so nobody reads this one.
  if (!cell) return new Promise(() => {})
  const answer = () => {
    const el = cell.matches('[data-tx-value]') ? cell : cell.querySelector('[data-tx-value]')
    if (el) return Object.assign(Promise.resolve(), { status: 'fulfilled', value: unpack(JSON.parse(el.dataset.txValue), undefined, { Action: action }) })
    if (!cell.hasAttribute('data-tx-defer')) return Object.assign(Promise.reject(Error('The server could not read this promise')), { failed: true })
  }
  const now = answer()
  if (now?.failed) {
    now.catch(() => {})
    return now
  }
  // React reads the value at once, without a fallback.
  if (now) return Object.assign(Promise.resolve(now.value), now)
  const promise = new Promise((resolve, reject) => {
    const watcher = new MutationObserver(() => {
      const found = answer()
      if (!found) return
      watcher.disconnect()
      if (found.failed) found.catch(reject)
      else resolve(found.value)
    })
    watcher.observe(cell, { childList: true, subtree: true, attributes: true })
  })
  // The component may not read it.
  promise.catch(() => {})
  return promise
}
globalThis[Symbol.for('tessurix.props')] = (text, root) => unpack(JSON.parse(text), undefined, { Action: action, Promise: (i) => later(root, i) })
