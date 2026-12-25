// Copies the terminal of the development server to a file. Loaded with --import in the process of the pages.
import { appendFileSync, writeFileSync } from 'node:fs'
import { stripVTControlCharacters } from 'node:util'

const limit = 8 * 1024 * 1024
let size = 0
export function note(file, text) {
  try {
    // A log that nobody reads never fills the disk.
    if ((size += text.length) > limit) {
      size = 0
      writeFileSync(file, '')
    }
    appendFileSync(file, stripVTControlCharacters(text))
  } catch {
    // The terminal still has everything.
  }
}
export function copyOutput(file) {
  for (const stream of [process.stdout, process.stderr]) {
    const write = stream.write
    stream.write = function (chunk, ...rest) {
      note(file, typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString())
      return write.call(this, chunk, ...rest)
    }
  }
}
if (process.env.TESSURIX_DEV_LOG) copyOutput(process.env.TESSURIX_DEV_LOG)
