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
globalThis[Symbol.for('tessurix.props')] = (text) => unpack(JSON.parse(text), undefined, action)
