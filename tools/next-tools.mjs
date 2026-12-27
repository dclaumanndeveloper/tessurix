// What the project has around the site: scripts of package.json, the files that they run, configurations of other tools and tests that Node.js runs.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, posix, relative, resolve } from 'node:path'
import { slash, ts } from './next-source.mjs'

const code = /\.[cm]?[jt]sx?$/
/** Programs that the new project does not have, or that it has in another form. */
const replaced = /^(next|eslint|storybook|build-storybook|test-storybook|next-lint|next-sitemap|vitest|jest|playwright|cypress|velite|contentlayer2?|fumadocs-mdx|sentry-cli|husky|lint-staged|prettier)$/
const runners = /^(npx|bunx|pnpx|pnpm|npm|yarn|bun|exec|run|dlx|--|cross-env|dotenv|-\w|--[\w-]+(=\S*)?|\w+=\S*)$/
/** Commands that Tessurix has with the same name. */
const own = new Set(['dev', 'build', 'start', 'lint', 'format', 'prebuild', 'predev', 'prestart', 'postinstall', 'prepare'])
const otherConfigs = /^(next|tailwind|postcss|eslint|prettier|babel|vitest|vite|jest|playwright|cypress|velite|contentlayer|source|next-sitemap|next-i18next|commitlint|lint-staged|stylelint)\.config\./
const skipped = new Set(['node_modules', '.next', '.git', 'dist', 'out', '.vercel', 'public', 'coverage'])
/** Files that have another form in the new project, or that only make sense in the old one. */
const known = /^(\..*|node_modules|public|out|dist|coverage|package\.json|.*lock.*|pnpm-workspace\.yaml|tsconfig.*\.json|jsconfig\.json|next-env\.d\.ts|.*\.config\.\w+|.*\.tsbuildinfo|vercel\.(json|ts)|middleware\.\w+|proxy\.\w+|instrumentation.*|mdx-components\.\w+|README.*|LICENSE.*|app|pages|src|components\.json|vitest\..*|jest\..*|sentry\..*)$/i

const wordsOf = (text) => text.match(/"[^"]*"|'[^']*'|[^\s"']+/g)?.map((word) => word.replace(/^(["'])(.*)\1$/, '$2')) ?? []
const pattern = (glob) =>
  new RegExp('^' + glob.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\{([^{}]*)\}/g, (_, list) => '(' + list.replaceAll(',', '|') + ')').replace(/\*\*\/?|\*|\?/g, (part) => (part[1] === '*' ? '(.*/)?' : part === '*' ? '[^/]*' : '[^/]')) + '$')

/**
 * placed(path): the address of a converted file in the new project, or undefined.
 * Fills output and copies, and returns the scripts, the files that came and what to say about the others.
 */
export function carryTools({ base, pkg, placed, find, output, copies, files }) {
  const notes = []
  const came = new Set()
  const done = new Map()
  const note = (file, kind, text) => notes.push({ file, kind, text })
  const nameOf = (path) => slash(relative(base, path))
  const isFile = (path) => existsSync(path) && statSync(path).isFile()
  const isFolder = (path) => existsSync(path) && statSync(path).isDirectory()
  const listed = (folder) =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
      skipped.has(entry.name) || entry.isSymbolicLink() ? [] : entry.isDirectory() ? listed(join(folder, entry.name)) : [join(folder, entry.name)],
    )
  // A folder with converted files is in src/ now, and the others of the same folder go with them.
  const moved = new Set([...files].filter((path) => placed(path)?.startsWith('src/')).map((path) => nameOf(path)).filter((name) => name.includes('/') && !name.startsWith('src/')).map((name) => name.split('/')[0]))
  const home = (name) => (moved.has(name.split('/')[0]) && name.includes('/') ? 'src/' + name : name)
  const outside = (path) => nameOf(path).startsWith('..') || nameOf(path).split('/').some((part) => skipped.has(part))

  /** Brings a file and the ones that it imports. Returns its new address. */
  function carry(path) {
    const given = placed(path) ?? done.get(path)
    if (given) return given
    const name = nameOf(path)
    let to = home(name)
    if (!code.test(name)) {
      done.set(path, to)
      copies.set(to, path)
      came.add(name)
      return to
    }
    let text = readFileSync(path, 'utf8')
    // The new project has "type": "module".
    if (/\.js$/.test(to) && pkg.type !== 'module' && /\brequire\(|\bmodule\.exports\b/.test(text) && !/^\s*(import|export)\s/m.test(text)) to = to.replace(/js$/, 'cjs')
    done.set(path, to)
    came.add(name)
    const edits = []
    for (const { fileName, pos, end } of ts.preProcessFile(text, true, true).importedFiles) {
      if (/^(next|next-auth|next-intl)(\/|$)/.test(fileName)) note(name, 'conferir', 'Este arquivo veio junto e usa ' + fileName + '. Troque pelo equivalente do Tessurix.')
      const target = find(path, fileName)
      if (!target || outside(target)) continue
      const address = posix.relative(posix.dirname(to), carry(target))
      // pos and end may include the quotes.
      const quoted = /["']/.test(text[pos])
      edits.push([pos + (quoted ? 1 : 0), pos + (quoted ? 1 : 0) + fileName.length, address.startsWith('.') ? address : './' + address, end])
    }
    for (const [from, until, value] of edits.sort((a, b) => b[0] - a[0])) text = text.slice(0, from) + value + text.slice(until)
    // Data that it opens by its address, from the root of the project or from its own folder.
    for (const [, , address] of text.matchAll(/(["'`])((?:\.{0,2}\/?)[\w@-][\w@./-]*\.\w+)\1/g)) {
      if (code.test(address)) continue
      for (const [folder, start] of [[base, ''], [dirname(path), posix.dirname(to)]]) {
        const from = resolve(folder, address)
        if (!isFile(from) || outside(from) || /(^|\/)\.env|^(package|tsconfig)\.json$/.test(nameOf(from))) continue
        copies.set(posix.join(start, address), from)
        came.add(nameOf(from))
      }
    }
    if (/\.[jt]sx$/.test(to) && !/@jsx/.test(text)) text = '/** @jsxRuntime automatic */\n/** @jsxImportSource react */\n' + text
    output.set(to, text)
    return to
  }
  /** The new form of an address that a script or a configuration writes. It may be a file, a folder or a pattern. */
  function address(text, { folders = true } = {}) {
    const [, start, name] = /^(\.\/)?(.*)$/s.exec(text)
    if (!name || name.startsWith('/') || name.startsWith('..') || /[\n:<>]/.test(name) || /^\.env/.test(name)) return text
    const fixed = name.split('/').filter((_, i, all) => !all.slice(0, i + 1).some((item) => /[*{}?]/.test(item))).join('/')
    const path = resolve(base, fixed)
    if (!fixed || path === base || outside(path)) return text
    if (fixed === name && isFile(path)) return (start ?? '') + carry(path)
    if (!isFolder(path) || (!folders && fixed === name)) return text
    const inside = listed(path)
    const wanted = fixed === name.replace(/\/$/, '') ? inside : inside.filter((item) => pattern(name).test(nameOf(item)))
    if (!wanted.length) return text
    const places = wanted.map(carry)
    const next = home(fixed + '/').replace(/\/$/, '')
    return places.some((place) => place.startsWith(next + '/')) ? (start ?? '') + next + name.slice(fixed.length) : text
  }

  // The configurations go first: a script such as drizzle-kit push does not name its own.
  for (const name of readdirSync(base)) {
    const path = join(base, name)
    if (!isFile(path)) continue
    if (/^(docker-)?compose[\w.-]*\.ya?ml$/.test(name)) {
      if (/^\s*build:/m.test(readFileSync(path, 'utf8'))) note(name, 'conferir', 'Não foi copiado: ele monta a imagem do projeto Next.js. Veja a imagem do Tessurix em APLICACOES.md.')
      else copies.set(name, path)
      came.add(name)
      continue
    }
    if (placed(path) || output.has(name) || !(/^[\w-]+\.config\.[cm]?[jt]s$/.test(name) || /^(knexfile|codegen|sanity\.cli)\.[cm]?[jt]s$/.test(name)) || otherConfigs.test(name)) continue
    const to = carry(path)
    const source = ts.createSourceFile(name, output.get(to), ts.ScriptTarget.Latest, true)
    const edits = []
    ;(function visit(node) {
      if (ts.isStringLiteralLike(node) && !ts.isImportDeclaration(node.parent) && !ts.isExportDeclaration(node.parent)) {
        const next = address(node.text)
        if (next !== node.text) edits.push([node.getStart(source) + 1, node.end - 1, next])
      }
      ts.forEachChild(node, visit)
    })(source)
    let text = output.get(to)
    for (const [from, until, value] of edits.reverse()) text = text.slice(0, from) + value + text.slice(until)
    output.set(to, text)
  }

  const all = pkg.scripts ?? {}
  /** The programs of a command, without what only starts them. */
  const programs = (text) => text.split(/&&|\|\||;|\|/).map((part) => wordsOf(part).find((word) => !runners.test(word)) ?? '')
  /** Other scripts that a command runs. */
  const calls = (text) => [...text.matchAll(/\b(?:npm run|pnpm(?: run)?|yarn(?: run)?|bun run)\s+([\w:.-]+)/g)].map(([, name]) => name).filter((name) => all[name])
  const testing = /(^|&&\s*)(npx |pnpm exec )?(tsx|node)\b[^&|;]*\s--test\b/
  const left = new Set(Object.keys(all).filter((name) => own.has(name) || (name === 'test' && !testing.test(all[name])) || programs(all[name]).some((program) => replaced.test(program))))
  for (let size = -1; size !== left.size; ) {
    size = left.size
    for (const name of Object.keys(all)) if (calls(all[name]).some((other) => left.has(other) && !own.has(other))) left.add(name)
  }
  const scripts = {}
  for (const [name, text] of Object.entries(all)) {
    if (left.has(name)) continue
    // Without a file, node --test looks for the tests in the whole project.
    if (testing.test(text) && !/--test\b.*[\w*]\.?[cm]?[jt]sx?\b|--test\s+[\w./*-]*\//.test(text))
      for (const path of listed(base)) if (/(\.|-|_)test\.[cm]?[jt]s$|(^|\/)test\/.*\.[cm]?[jt]s$/.test(nameOf(path))) carry(path)
    scripts[name] = text.replace(/"[^"]*"|'[^']*'|[^\s"'=]+/g, (word) => {
      const quote = /^["']/.exec(word)?.[0] ?? ''
      const inside = quote ? word.slice(1, -1) : word
      // A word without a dot or a slash is probably the name of a command.
      if (/\s/.test(inside) || !/[./]/.test(inside)) return word
      return quote + address(inside) + quote
    })
  }
  const lost = [...left].filter((name) => !own.has(name))
  if (lost.length) note('package.json', 'conferir', 'Estes comandos não vieram, porque usam programas que o projeto novo não tem ou tem com outro nome: ' + lost.join(', ') + '.')
  return {
    scripts,
    came,
    notes,
    /** Files and folders of the root that stayed behind. reported: the ones that the report already names. */
    behind(reported) {
      const gone = readdirSync(base).filter((name) => {
        if (known.test(name) || moved.has(name) || came.has(name) || placed(join(base, name))) return false
        const mine = (path) => path === name || path.startsWith(name + '/')
        return ![...came, ...reported].some(mine) && ![...copies.values()].some((path) => mine(nameOf(path)))
      })
      if (gone.length) note('package.json', 'conferir', 'O site não usa estes arquivos e pastas da raiz, e eles não foram copiados: ' + gone.join(', ') + '.')
    },
  }
}
