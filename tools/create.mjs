#!/usr/bin/env node
import { mkdir, rm, writeFile, copyFile, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, join } from 'node:path'
const [name, ...options] = process.argv.slice(2)
if (!name || name === '--help' || name === '-h') {
  console.log(`pnpm create tessurix@alpha meu-app [opções]

  --api              Só endereços de API, sem páginas
  --react            Com @tessurix/react, para componentes React
  --react-compiler   Com React e o React Compiler
  --no-linter        Sem o Biome
  --no-agents-md     Sem as regras para agentes em AGENTS.md`)
  process.exit(0)
}
const unknown = options.find((text) => !['--api', '--react', '--react-compiler', '--no-linter', '--no-agents-md'].includes(text))
if (unknown) {
  console.error('Opção desconhecida: ' + unknown)
  process.exit(1)
}
const has = (text) => options.includes(text)
if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw Error('Nome de projeto inválido')
const root = resolve(name),
  template = fileURLToPath(new URL('./template/', import.meta.url))
const pkg = JSON.parse(await readFile(join(template, 'app.json'), 'utf8'))
pkg.name = name
if (has('--no-agents-md')) pkg.tessurix = { ...pkg.tessurix, agentRules: false }
if (has('--react') || has('--react-compiler')) {
  const { react, compiler } = JSON.parse(await readFile(join(template, 'react.json'), 'utf8'))
  Object.assign(pkg.dependencies, react.dependencies)
  Object.assign(pkg.devDependencies, react.devDependencies)
  if (has('--react-compiler')) {
    Object.assign(pkg.devDependencies, compiler)
    pkg.tessurix = { ...pkg.tessurix, reactCompiler: true }
  }
}
if (has('--no-linter')) {
  delete pkg.devDependencies['@biomejs/biome']
  for (const name of ['lint', 'format']) delete pkg.scripts[name]
}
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
if (has('--no-linter')) await rm(join(root, 'biome.json'))
if (has('--api')) {
  await rm(join(root, 'src/pages/index.tsx'))
  await mkdir(join(root, 'src/pages/api'))
  await writeFile(join(root, 'src/pages/api/ola.server.ts'), "export const GET = () => Response.json({ mensagem: 'Olá' })\n")
}
console.log('cd ' + name + ' && pnpm install && pnpm dev')
