let kept = false
/** An error outside a request, as in a promise that no page awaits, appears in the log and the other visitors go on. */
export function keepAlive() {
  if (kept) return
  kept = true
  process.on('unhandledRejection', (error) => {
    // A read of the request in a part that the page left out.
    if (!error?.txDynamic) console.error('[tessurix] unhandledRejection:', error)
  })
  process.on('uncaughtException', (error) => console.error('[tessurix] uncaughtException:', error))
}
/** Ends the process of a build when the tasks of after() end. A connection that a page left open, such as the one of a database, does not hold it. */
export async function finished() {
  const tasks = globalThis[Symbol.for('tessurix.after')] ?? new Set()
  const limit = new Promise((next) => setTimeout(next, 30000).unref())
  // A task may start another one.
  await Promise.race([limit, (async () => {
    while (tasks.size) await Promise.all(tasks)
  })()])
  for (const stream of [process.stdout, process.stderr]) await new Promise((next) => stream.write('', next))
  process.exit()
}
