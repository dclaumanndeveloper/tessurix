import { createApplication } from './application.mjs'
export const server = await createApplication()
export function bindShutdown() {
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

if (process.send) process.on('disconnect', () => process.exit(0))
