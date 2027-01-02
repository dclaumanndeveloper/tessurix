let kept = false
let activeServer
let crashing = false
/** An error outside a request, as in a promise that no page awaits, appears in the log and the other visitors go on. */
export function keepAlive() {
  if (kept) return
  kept = true
  process.on('unhandledRejection', (error) => {
    // A read of the request in a part that the page left out.
    if (!error?.txDynamic) console.error('[tessurix] unhandledRejection:', error)
  })
  process.on('uncaughtException', async (error) => {
    console.error('[tessurix] uncaughtException:', error)
    if (process.env.TESSURIX_EXIT_ON_UNCAUGHT !== '1' || crashing) return
    crashing = true
    process.exitCode = 1
    const cap = new Promise((done) => setTimeout(done, 5000).unref())
    if (activeServer) await Promise.race([activeServer.drain().catch(() => {}), cap])
    process.exit(1)
  })
}
/** Ends the process of a build when the tasks of after() end. A connection that a page left open, such as the one of a database, does not hold it. */
export async function finished() {
  const tasks = globalThis[Symbol.for('tessurix.after')] ?? new Set()
  const limit = new Promise((next) => setTimeout(next, 30000).unref())
  // A task may start another one.
  await Promise.race([limit, (async () => {
    while (tasks.size) await Promise.all(tasks)
  })()])
  await leave()
}
/** Ends the process after what it wrote in the log arrives there. */
async function leave() {
  for (const stream of [process.stdout, process.stderr]) await new Promise((next) => stream.write('', next))
  process.exit()
}
/**
 * SIGTERM and SIGINT: the server answers what it has, waits for the tasks of after() and ends, as in Next.js.
 * An open connection of a database would hold the process until it expires.
 */
export function closeOn(signals, server) {
  activeServer = server
  for (const signal of signals)
    // Once, so Ctrl+C twice ends it at once.
    process.once(signal, async () => {
      // When the project closes its own things with this signal, nothing cuts that. The process ends after them.
      const others = process.listenerCount(signal)
      await server.drain().catch(() => {
        process.exitCode = 1
      })
      if (!others) await leave()
    })
}
