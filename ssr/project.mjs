import { build, transform } from 'esbuild'
import { readdir, readFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { compileSass, sassFile } from './sass.mjs'

// Build-time checks and transformations of the project files.
const source = async (pattern) =>
  (await readdir('src', { recursive: true }))
    .map((file) => file.split(sep).join('/'))
    .filter((file) => pattern.test(file))
    .sort()

/** Only names with the PUBLIC_ prefix reach the browser, with the value they had in the build. */
export async function publicVariables() {
  const names = new Set()
  for (const file of await source(/(?<!\.d)\.(tsx?|mdx?)$/))
    for (const [, name] of (await readFile('src/' + file, 'utf8')).matchAll(/process\.env\.(PUBLIC_\w+)/g))
      names.add(name)
  const define = {}
  for (const name of names) {
    const value = process.env[name]
    if (value === undefined) console.warn('[tessurix] ' + name + ' não está definida neste build')
    define['process.env.' + name] = value === undefined ? 'undefined' : JSON.stringify(value)
  }
  return define
}
/** Private variables in browser code are refused. Packages see an empty environment. */
export async function checkEnvironment(path) {
  const contents = await readFile(path, 'utf8')
  if (!contents.includes('process')) return
  const { code } = await transform(contents, {
    define: { 'process.env': '__TX_ENV__' },
    minifyWhitespace: true,
  })
  for (const [, name] of code.matchAll(/\b__TX_ENV__\b(?:\??\.(\w+))?/g)) {
    if (name === 'NODE_ENV' || name?.startsWith('PUBLIC_')) continue
    throw Error(
      name
        ? name + ' is not available in the browser. Read it in a .server file, or rename it to PUBLIC_' + name
        : 'Use process.env.PUBLIC_NAME directly in browser code',
    )
  }
}
/** All modules in one pass, so names never collide and are the same on the server and in the browser. */
export async function cssModules() {
  const files = await source(/\.module\.(css|s[ac]ss)$/)
  if (!files.length) return { names: {}, css: '' }
  const { outputFiles } = await build({
    stdin: {
      contents:
        files.map((file, i) => 'import m' + i + ' from ' + JSON.stringify('./dist/' + file)).join('\n') +
        '\nexport default [' +
        files.map((_, i) => 'm' + i) +
        ']',
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'esm',
    write: false,
    outdir: 'modules',
    plugins: [
      {
        name: 'sass',
        setup: (b) =>
          b.onLoad({ filter: sassFile }, async ({ path }) => ({
            contents: await compileSass(resolve('src', path.slice(resolve('dist').length + 1))),
            loader: 'local-css',
          })),
      },
      {
        // Files used by the styles come from public/, so the address stays as written.
        name: 'public-urls',
        setup: (b) => b.onResolve({ filter: /.*/ }, ({ kind, path }) =>
          kind === 'url-token' ? { path, external: true } : undefined,
        ),
      },
    ],
    minifyWhitespace: true,
    minifySyntax: true,
  })
  const text = (type) => outputFiles.find((file) => file.path.endsWith(type))?.text ?? ''
  const { default: maps } = await import(
    'data:text/javascript;base64,' + Buffer.from(text('.js')).toString('base64')
  )
  return {
    names: Object.fromEntries(files.map((file, i) => [resolve('dist', file), maps[i]])),
    css: text('.css'),
  }
}
