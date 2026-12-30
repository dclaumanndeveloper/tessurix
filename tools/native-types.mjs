// Loaded before the launcher of TypeScript 7 in tessurix dev. The launcher gives its place to the compiler, or stops until the compiler ends.
// Either way nothing here would see tessurix dev end. So the compiler runs beside this process, which ends it.
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'

process.execve = undefined
childProcess.execFileSync = (file, args, options) => {
  const child = childProcess.spawn(file, args, options)
  child.on('error', (error) => {
    console.error(error.message)
    process.exitCode = 1
  })
  child.on('exit', (code) => (process.exitCode = code ?? 1))
  process.on('exit', () => child.kill())
}
syncBuiltinESMExports()
// Without this, the signal ends the process before the event above.
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit())
