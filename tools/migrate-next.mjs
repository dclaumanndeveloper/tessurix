import { lstat, readdir, readFile } from 'node:fs/promises'
import { resolve, relative, join, sep } from 'node:path'
export async function migrationPlan(root) {
  const base = resolve(root)
  const routes = []
  let app
  for (const folder of ['app', 'src/app']) {
    const dir = join(base, folder)
    const stat = await lstat(dir).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
    if (stat?.isDirectory()) {
      app = dir
      break
    }
  }
  if (!app) throw Error('Expected app/ or src/app/')
  async function scan(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || entry.name.startsWith('_')) continue
      const file = join(dir, entry.name)
      if (entry.isDirectory()) {
        await scan(file)
        continue
      }
      if (
        !entry.isFile() ||
        !/^(page|layout|loading|not-found|error|route)\.(tsx?|jsx?)$/.test(entry.name)
      )
        continue
      const kind = entry.name.split('.')[0]
      const parts = relative(app, dir).split(sep).filter(Boolean)
      const source = await readFile(file, 'utf8')
      const client = /^\s*['"]use client['"]/.test(source)
      const review = []
      if (parts.some((p) => /^[(@]/.test(p))) review.push('segment')
      if (client) review.push('client')
      if (/['"]use server['"]/.test(source)) review.push('action')
      if (/\b(cookies|headers|auth)\s*\(/.test(source)) review.push('identity')
      if (/\brevalidate\b/.test(source)) review.push('cache')
      if (kind === 'route' && parts[0] !== 'api') review.push('api-prefix')
      const target =
        kind === 'page'
          ? client
            ? 'index.tsx'
            : 'index.server.tsx'
          : kind === 'route'
            ? (parts.pop() ?? 'index') + '.server.ts'
            : '_' + kind + '.server.tsx'
      routes.push({
        source: relative(base, file).split(sep).join('/'),
        target: review.includes('segment') ? null : ['src/pages', ...parts, target].join('/'),
        review,
      })
    }
  }
  await scan(app)
  return routes.sort((a, b) => a.source.localeCompare(b.source))
}
