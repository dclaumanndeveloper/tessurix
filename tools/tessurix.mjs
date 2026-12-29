#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { readdir, readFile, writeFile, mkdir, lstat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const kit = fileURLToPath(new URL('../src/ui-kit/', import.meta.url))
const components = (await readdir(kit))
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => f.slice(0, -4))
  .sort()
const help = `Tessurix UI
  pnpm exec tessurix-ui list [--json]
  pnpm exec tessurix-ui init [--dry-run]
  pnpm exec tessurix-ui add button dialog [--dry-run] [--force]
  pnpm exec tessurix-ui add --all
  pnpm exec tessurix-ui theme system|light|dark|contrast [--dry-run]
  pnpm exec tessurix-ui doctor
Use --cwd para indicar a raiz de outro projeto Tessurix.`
const stat = async (file) =>
  lstat(file).catch((err) => {
    if (err.code !== 'ENOENT') throw err
  })
async function run() {
  const {
    positionals: [cmd, ...args],
    values: v,
  } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      json: { type: 'boolean' },
      force: { type: 'boolean' },
      all: { type: 'boolean' },
      cwd: { type: 'string' },
      'dry-run': { type: 'boolean' },
    },
  })
  if (!cmd || cmd === 'help' || v.help) return console.log(help)
  const print = (data) =>
    console.log(v.json ? JSON.stringify(data) : Array.isArray(data) ? data.join('\n') : data)
  if (cmd === 'list') return print(components)
  if (!['init', 'add', 'theme', 'doctor'].includes(cmd)) throw Error('Comando desconhecido. Use --help.')
  const root = resolve(v.cwd ?? '.')
  const check = async (path) => {
    const s = await stat(resolve(root, path))
    if (s?.isSymbolicLink()) throw Error('Link simbólico recusado em ' + path)
    return s
  }
  for (const dir of ['src', 'src/components', 'src/components/ui']) await check(dir)
  for (const path of ['src/runtime.ts', 'src/style.css', 'package.json'])
    if (!(await check(path))?.isFile()) throw Error('Projeto Tessurix incompleto. Falta ' + path)
  const css = await readFile(resolve(root, 'src/style.css'), 'utf8')
  if (!css.includes('tailwindcss/') || !css.includes('.tx-btn'))
    throw Error('A folha padrão do Tessurix UI é necessária')
  if (cmd === 'doctor') return print({ runtime: true, tailwind: true, components: components.length })
  const files = new Map()
  if (cmd === 'theme') {
    if (args.length !== 1 || !['system', 'light', 'dark', 'contrast'].includes(args[0]))
      throw Error('Tema inválido')
    const next = css.replace(/\n?\/\* tessurix-default \*\/[^\n]*/g, '').trimEnd()
    const value = {
      system: '',
      light: 'color-scheme:light',
      dark: 'color-scheme:dark',
      contrast:
        'color-scheme:dark;--paper:#000;--canvas:#000;--ink:#fff;--muted:#fff;--line:#fff;--edge:#fff;--accent:#ffec50;--action:#ffec50;--on-action:#000',
    }[args[0]]
    files.set(
      'src/style.css',
      next + '\n' + (value ? '/* tessurix-default */ :root:not([data-theme]){' + value + '}\n' : ''),
    )
  } else if (cmd === 'init') {
    files.set(
      'tessurix-ui.json',
      JSON.stringify(
        { version: 1, components: 'src/components/ui', stylesheet: 'src/style.css' },
        null,
        2,
      ) + '\n',
    )
  } else {
    if ((!args.length && !v.all) || (args.length && v.all)) throw Error('Indique componentes ou --all')
    const requested = new Set(v.all ? components : args)
    for (const name of requested) {
      if (!components.includes(name)) throw Error('Componente desconhecido: ' + name)
      const src = await readFile(resolve(kit, name + '.tsx'), 'utf8')
      for (const match of src.matchAll(/from ['"]\.\/([a-z0-9-]+)\.js['"]/g)) requested.add(match[1])
      files.set(
        'src/components/ui/' + name + '.tsx',
        src.replaceAll('../runtime.js', '../../runtime.js').replaceAll('../table-classic.js', '../../table-classic.js'),
      )
      // From the source of the framework. In the package, the component imports @tessurix/runtime/table-classic.
      if (src.includes("'../table-classic.js'"))
        for (const file of ['table-classic.ts', 'table-classic-types.ts']) files.set('src/' + file, await readFile(resolve(kit, '..', file), 'utf8'))
    }
  }
  const changes = []
  for (const [path, data] of files) {
    const s = await check(path)
    if (s) {
      if ((await readFile(resolve(root, path), 'utf8')) === data) continue
      if (!v.force && cmd !== 'theme')
        throw Error('Arquivo modificado. Use --force para substituir ' + path)
    }
    changes.push({ path, action: s ? 'update' : 'create' })
  }
  if (!v['dry-run'])
    for (const { path, action } of changes) {
      const file = resolve(root, path)
      await mkdir(resolve(file, '..'), { recursive: true })
      await writeFile(file, files.get(path), { flag: action === 'create' ? 'wx' : 'w' })
    }
  print({ dryRun: !!v['dry-run'], changes })
}
run().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
