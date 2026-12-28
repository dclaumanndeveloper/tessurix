import { writeSync } from 'node:fs'
import { isMainThread } from 'node:worker_threads'
// Loaded before a program of the build. process.exit() of Node may never end: it waits for a thread of V8 that waits for this one.
// Its work is done here, so project.mjs reads the code and ends the process if it stays.
// The threads and the processes that the program starts also load this file, and are not what project.mjs waits for.
if (isMainThread && process.env.TESSURIX_WAITED_BY === String(process.ppid))
  process.on('exit', (code) => {
    try {
      writeSync(3, code + '\n')
    } catch {}
  })
