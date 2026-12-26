// Prisma in migrate-next. The client that it generates is copied as it is, and the schema continues to say where it goes.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join, posix, relative, resolve } from 'node:path'

const slash = (path) => path.replaceAll('\\', '/')
const list = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.name === 'node_modules' || entry.isSymbolicLink() ? [] : entry.isDirectory() ? list(join(dir, entry.name)) : [join(dir, entry.name)]))
const placed = (base, path) => posix.join('src', slash(relative(base, path)).replace(/^src\//, ''))
const provider = /^\s*provider\s*=\s*"prisma-client(-js)?"/m

/** Where the schema is, and the folders with generated code. undefined: the project does not use Prisma. */
export function prismaOf(base) {
  const read = (name) => (existsSync(join(base, name)) ? readFileSync(join(base, name), 'utf8') : '')
  const config = ['prisma.config.ts', 'prisma.config.js', 'prisma.config.mjs', '.config/prisma.ts'].find((name) => existsSync(join(base, name)))
  let own
  try {
    own = JSON.parse(read('package.json') || '{}').prisma?.schema
  } catch {}
  const given = (config && /\bschema:\s*['"]([^'"]+)['"]/.exec(read(config))?.[1]) || own
  const place = [given, 'prisma/schema.prisma', 'prisma/schema', 'schema.prisma'].map((name) => name && resolve(base, name)).find((path) => path && existsSync(path) && !relative(base, path).startsWith('..'))
  if (!place) return
  const schemas = statSync(place).isDirectory() ? list(place).filter((path) => path.endsWith('.prisma')) : [place]
  const folders = []
  for (const path of schemas)
    for (const [, block] of readFileSync(path, 'utf8').matchAll(/^generator\s+\w+\s*\{([^}]*)\}/gm)) {
      const output = provider.test(block) && /^\s*output\s*=\s*"([^"]+)"/m.exec(block)?.[1]
      const target = output && resolve(dirname(path), output)
      if (target && !slash(relative(base, target)).startsWith('..') && !slash(relative(base, target)).startsWith('node_modules')) folders.push(target)
    }
  return { config, place, schemas, folders }
}
/** Puts the files in output (text) and copies (path in the project). */
export function writePrisma(base, { config, place, schemas, folders }, output, copies) {
  if (config) copies.set(config, join(base, config))
  // The migrations and the seed are beside the schema.
  const top = slash(relative(base, place)).split('/')[0]
  const whole = existsSync(join(base, top)) && statSync(join(base, top)).isDirectory() && top !== 'src' ? list(join(base, top)) : schemas
  for (const path of whole) {
    const name = slash(relative(base, path))
    if (folders.some((folder) => inside(folder, path)) || /\.(db|sqlite)(-\w+)?$/.test(basename(path))) continue
    if (!path.endsWith('.prisma')) copies.set(name, path)
    else
      output.set(name, readFileSync(path, 'utf8').replace(/^(generator\s+\w+\s*\{)([^}]*)\}/gm, (all, start, block) =>
        !provider.test(block) ? all : start + block.replace(/^(\s*output\s*=\s*")([^"]+)"/m, (line, before, to) => {
          const target = resolve(dirname(path), to)
          return folders.includes(target) ? before + posix.relative(posix.dirname(name), placed(base, target)) + '"' : line
        }) + '}'))
  }
  for (const folder of folders) if (existsSync(folder)) for (const path of list(folder)) copies.set(placed(base, path), path)
}
export const inside = (folder, path) => !!relative(folder, path) && !relative(folder, path).startsWith('..')
