#!/usr/bin/env node
import { mkdir, writeFile, copyFile, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, join } from 'node:path'
const name = process.argv[2]
if (!name || name === '--help') {
  console.log('pnpm create tessurix@alpha meu-app [--no-agents-md]')
  process.exit(0)
}
if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw Error('Nome de projeto inválido')
const root = resolve(name),
  template = fileURLToPath(new URL('./template/', import.meta.url))
const pkg = JSON.parse(await readFile(join(template, 'app.json'), 'utf8'))
pkg.name = name
if (process.argv.includes('--no-agents-md')) pkg.tessurix = { ...pkg.tessurix, agentRules: false }
await mkdir(root)
await mkdir(join(root, 'src/pages'), { recursive: true })
for (const path of [
  'tsconfig.json',
  'biome.json',
  'pnpm-workspace.yaml',
  'vercel.json',
  'src/style.css',
  'src/base.css',
  'src/pages/index.tsx',
  'src/runtime.ts',
  'src/tessurix.d.ts',
  '.gitignore',
])
  await copyFile(join(template, path === '.gitignore' ? 'ignore' : path), join(root, path))
await writeFile(join(root, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
console.log('cd ' + name + ' && pnpm install && pnpm dev')
