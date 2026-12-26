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
