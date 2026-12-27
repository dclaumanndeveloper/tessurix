import { createApplication } from './application.mjs'
import { keepAlive } from './ssr/alive.mjs'
process.env.NODE_ENV ||= process.env.TESSURIX_DEV_ID ? 'development' : 'production'
export const server = await createApplication({ waitUntil: globalThis[Symbol.for('tessurix.waitUntil')] })
export function bindShutdown() {
  // An error while it starts, as in a busy port, still ends the process.
  server.once('listening', keepAlive)
  const shutdown = () =>
    server.drain().catch(() => {
      process.exitCode = 1
    })
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)
}
if (import.meta.main) bindShutdown()
if (import.meta.main)
  server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
    const port = server.address().port
    console.log('http://127.0.0.1:' + port)
    process.send?.({ port })
  })

// `tessurix dev` opens this file and may end at any moment, also before the server listens.
if (import.meta.main && process.connected === false) process.exit()
if (process.channel) {
  process.once('disconnect', () => {
    if (server.listening) server.drain().catch(() => { process.exitCode = 1 })
    else if (import.meta.main) process.exit()
  })
  // The parent can still notify us while listening, but IPC must not keep
  // a drained server alive after SIGTERM on POSIX.
  process.channel.unref()
}
