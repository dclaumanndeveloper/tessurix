const base = __TX_BASE__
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

export { ask, connection, lost, online }
