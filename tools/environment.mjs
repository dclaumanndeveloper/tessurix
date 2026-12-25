// The .env files of the project, for the commands and for tools outside Tessurix, such as the one of the database.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseEnv } from 'node:util'

/** From the strongest to the weakest. The variables of the process win over all of them. */
export const environmentFiles = (mode) => [
  '.env.' + mode + '.local',
  // A test gives the same result on every machine.
  ...(mode === 'test' ? [] : ['.env.local']),
  '.env.' + mode,
  '.env',
]
const reference = /\\\$|\$\{([A-Za-z_]\w*)(?::-([^{}]*))?\}|\$([A-Za-z_]\w*)/g
/** Names written by the last call, so a new call sees what was erased from the files. */
const written = new Set()

/** Fills process.env and returns the files that were read. mode: 'development', 'production' or 'test'. */
export function loadEnvironment(folder = '.', mode = process.env.NODE_ENV || 'production') {
  if (!/^[\w-]+$/.test(mode)) throw Error('Ambiente inválido: ' + mode)
  for (const name of written) delete process.env[name]
  written.clear()
  const found = {}
  const files = []
  for (const file of environmentFiles(mode)) {
    let text
    try {
      text = readFileSync(join(resolve(folder), file), 'utf8')
    } catch (error) {
      if (['ENOENT', 'EISDIR'].includes(error.code)) continue
      throw error
    }
    files.push(file)
    for (const [name, value] of Object.entries(parseEnv(text))) if (!Object.hasOwn(found, name)) found[name] = value
  }
  const outside = { ...process.env }
  const read = (name, open) => {
    if (Object.hasOwn(outside, name)) return outside[name]
    if (!Object.hasOwn(found, name)) return
    if (open.includes(name)) throw Error('Referência circular nos arquivos .env: ' + [...open, name].join(' → '))
    return found[name].replace(reference, (all, braced, other, plain) =>
      all === '\\$' ? '$' : read(braced ?? plain, [...open, name]) || (other ?? ''),
    )
  }
  for (const name of Object.keys(found))
    if (!Object.hasOwn(outside, name)) {
      process.env[name] = read(name, [])
      written.add(name)
    }
  return files
}
