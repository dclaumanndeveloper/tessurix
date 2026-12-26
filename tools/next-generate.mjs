// velite in migrate-next: the program continues to write the data, now from the package.json, and inside src/.
import { existsSync, readFileSync } from 'node:fs'
import { join, posix, relative, resolve } from 'node:path'

const slash = (path) => path.replaceAll('\\', '/')
const inSrc = (path) => slash(path).replace(/^(\.\/)?(src\/)?/, '')
const given = (text, name, other) => new RegExp('\\b' + name + ':\\s*([\'"`])([^\'"`$]+)\\1').exec(text)?.[2] ?? other

/** undefined: the project does not use velite. */
export function veliteOf(base) {
  const name = ['ts', 'mts', 'js', 'mjs'].map((end) => 'velite.config.' + end).find((path) => existsSync(join(base, path)))
  if (!name) return
  const text = readFileSync(join(base, name), 'utf8')
  const root = given(text, 'root', 'content')
  const data = given(text, 'data', '.velite')
  return { path: join(base, name), root: resolve(base, root), data: resolve(base, data) }
}
/** The addresses of velite.config.ts, which goes to src/. */
export function veliteRules({ file, edit, velite, ts }) {
  if (file.path !== velite?.path) return
  const found = new Set()
  ;(function visit(node) {
    if (ts.isPropertyAssignment(node) && ['root', 'data', 'assets'].includes(node.name.getText()) && ts.isStringLiteralLike(node.initializer)) {
      const name = node.name.getText()
      const inside = name === 'root' ? node.parent.properties.some((item) => item.name?.getText() === 'collections') : node.parent.parent.name?.getText() === 'output'
      if (inside) {
        found.add(name)
        edit.replace(node.initializer, "'" + (name === 'assets' ? '../' + slash(node.initializer.text).replace(/^\.\//, '') : inSrc(node.initializer.text)) + "'")
      }
    }
    ts.forEachChild(node, visit)
  })(file.source)
  if (found.has('assets')) return
  // The folder of the pictures is in the root of the project.
  ;(function visit(node) {
    if (ts.isPropertyAssignment(node) && node.name.getText() === 'output' && ts.isObjectLiteralExpression(node.initializer)) {
      found.add('output')
      edit.add(node.initializer.getStart() + 1, node.initializer.getStart() + 1, " assets: '../public/static',")
    } else if (!found.has('output') && ts.isCallExpression(node) && node.expression.getText() === 'defineConfig' && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0]) && !node.arguments[0].properties.some((item) => item.name?.getText() === 'output')) {
      found.add('output')
      edit.add(node.arguments[0].getStart() + 1, node.arguments[0].getStart() + 1, " output: { assets: '../public/static' },")
    } else ts.forEachChild(node, visit)
  })(file.source)
}
export const veliteCommands = { run: 'velite build --config src/velite.config.ts --clean', watch: 'velite build --config src/velite.config.ts --watch' }
export const placedIn = (base, path) => posix.join('src', inSrc(relative(base, path)))

/** Other programs that the build of the Next.js project runs before next build. */
export function programsOf(scripts = {}) {
  const parts = [scripts.prebuild, scripts.build?.split(/\bnext\s+build\b/)[0]].filter(Boolean).flatMap((text) => text.split(/&&|;/))
  return parts.map((text) => text.trim().replace(/^(npx|pnpm exec|yarn|bunx|cross-env(\s+\w+=\S+)*)\s+/, '')).filter((text) => text && !/^(next|prisma|velite|next-sitemap|eslint|biome|prettier|tsc|vitest|jest|rimraf|rm|cross-env|\w+=)\b/.test(text))
}
