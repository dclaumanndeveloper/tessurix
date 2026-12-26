// The variables of the project: what is told when one is wrong, the conversion from t3-env, and a project that stops in the build.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createEnv, flag, number, oneOf, supabaseVercel, text, url, vercel } from './dist/env.js'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { ownPackages } from './tools/next-own.mjs'

{
  const server = { ADDRESS: url(), PORT: number({ default: 3000, max: 9000 }), ON: flag({ optional: true }), MODE: oneOf(['a', 'b']), LONG: text({ min: 4 }) }
  const right = { ADDRESS: 'postgres://a@b/c', ON: 'yes', MODE: 'a', LONG: 'secret' }
  const env = createEnv({ server, runtimeEnv: right })
  assert.deepEqual({ ...env }, { ADDRESS: 'postgres://a@b/c', PORT: 3000, ON: true, MODE: 'a', LONG: 'secret' })
  // All at once, and never the values.
  assert.throws(() => createEnv({ server, runtimeEnv: { ADDRESS: 'no', PORT: '9001', ON: 'perhaps', LONG: 'abc' } }), {
    message: 'Invalid environment variables:\n  ADDRESS: is not an address\n  PORT: is more than 9000\n  ON: is not true or false\n  MODE: is missing\n  LONG: needs 4 characters or more',
  })
  assert.throws(() => createEnv({ server: { N: number() }, runtimeEnv: { N: ' ' } }), /N: is not a number/)
  assert.throws(() => createEnv({ server, runtimeEnv: {}, onValidationError: (issues) => { throw Error(issues.length + ' ' + issues[0].path) } }), /^Error: 3 ADDRESS$/)
  assert.throws(() => createEnv({ server: { S: { '~standard': { validate: async () => ({ value: 1 }) } } }, runtimeEnv: {} }), /S returned a Promise/)
  assert.deepEqual(createEnv({ server, skipValidation: true, runtimeEnv: { PORT: 'x', MODE: '' }, emptyStringAsUndefined: true }), { PORT: 'x' })

  // The browser has only what it may know.
  const both = { client: { PUBLIC_A: text(), NEXT_PUBLIC_B: text() }, shared: { NODE_ENV: text() }, server, runtimeEnv: { PUBLIC_A: '1', NEXT_PUBLIC_B: '2', NODE_ENV: 'test' }, isServer: false }
  const browser = createEnv(both)
  assert.deepEqual([browser.PUBLIC_A, browser.NEXT_PUBLIC_B, browser.NODE_ENV], ['1', '2', 'test'])
  assert.throws(() => browser.ADDRESS, /ADDRESS is a variable of the server/)
  assert.throws(() => createEnv({ ...both, onInvalidAccess: (name) => { throw Error('no ' + name) } }).PORT, /^Error: no PORT$/)
  const own = createEnv({ clientPrefix: 'VITE_', client: { VITE_A: text() }, runtimeEnv: { VITE_A: '1' }, isServer: false })
  assert.throws(() => own.PUBLIC_A, /PUBLIC_A is a variable/)

  Object.assign(process.env, { VERCEL_ENV: 'preview', POSTGRES_URL: 'postgres://a@b/c', PUBLIC_SUPABASE_URL: 'https://a.test' })
  const services = createEnv({ extends: [vercel(), supabaseVercel()], server: { VERCEL_ENV: oneOf(['preview']) } })
  assert.deepEqual([services.VERCEL_ENV, services.NEXT_PUBLIC_SUPABASE_URL], ['preview', 'https://a.test'])
  for (const name of ['VERCEL_ENV', 'POSTGRES_URL', 'PUBLIC_SUPABASE_URL']) delete process.env[name]
  // Rules between the names.
  const pair = { '~standard': { validate: (value) => (value.A && !value.B ? { issues: [{ message: 'A needs B', path: ['B'] }] } : { value: { ...value, more: 1 } }) } }
  assert.throws(() => createEnv({ server: { A: text() }, runtimeEnv: { A: '1' }, createFinalSchema: () => pair }), /B: A needs B/)
  assert.equal(createEnv({ server: { A: text() }, runtimeEnv: { A: '1', B: '2' }, createFinalSchema: () => pair }).more, 1)
}
{
  const output = new Map([['src/env.ts', "import { createEnv } from '@t3-oss/env-nextjs'\nimport { vercel } from '@t3-oss/env-nextjs/presets-zod'\n"]])
  assert.deepEqual([...ownPackages(output)], ['@t3-oss/env-nextjs'])
  assert.equal(output.get('src/env.ts'), "import { createEnv } from '@tessurix/runtime/env'\nimport { vercel } from '@tessurix/runtime/env'\n")
}

const { app, root, cli, put, build, serve, remove } = await installedApp('variaveis', { '@tessurix/react': '', react: '19.3.1', 'react-dom': '19.3.1', '@types/react': '19.3.4', '@types/react-dom': '19.3.0', zod: '^4' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '~/*': ['./src/*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', '@t3-oss/env-nextjs': '^0.13', zod: '^4' } }),
  'next.config.ts': 'import "./src/env"\nexport default { reactStrictMode: true }\n',
  'src/env.ts': `import { createEnv } from "@t3-oss/env-nextjs"
import { vercel } from "@t3-oss/env-nextjs/presets-zod"
import { z } from "zod"
export const env = createEnv({
  extends: [vercel()],
  server: { BANCO: z.string().url(), NODE_ENV: z.enum(["development", "test", "production"]).default("development") },
  client: { NEXT_PUBLIC_NOME: z.string().min(1) },
  runtimeEnv: { BANCO: process.env.BANCO, NODE_ENV: process.env.NODE_ENV, NEXT_PUBLIC_NOME: process.env.NEXT_PUBLIC_NOME },
  emptyStringAsUndefined: true,
})
`,
  'src/components/nome.tsx': `"use client"
import { useState } from "react"
import { env } from "~/env"
export function Nome() {
  const [erro, setErro] = useState("")
  const tenta = () => { try { setErro(env.BANCO) } catch (e) { setErro((e as Error).message) } }
  return <div><p id="nome">{env.NEXT_PUBLIC_NOME}</p><button id="tenta" onClick={tenta}>tentar</button><p id="erro">{erro}</p></div>
}
`,
  'src/app/layout.tsx': 'export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'src/app/page.tsx': 'import { Nome } from "~/components/nome"\nimport { env } from "~/env"\nexport default function Home() { return <main><p id="banco">{new URL(env.BANCO).pathname} {env.VERCEL_ENV ?? "local"}</p><Nome /></main> }',
}
const browser = await launchBrowser()
const visit = async (address, log) => {
  const errors = []
  const page = await browser.newPage({ locale: 'pt-BR' })
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => /error|warning/.test(message.type()) && !/favicon\.ico/.test(message.location().url) && errors.push(message.text()))
  await page.goto(address)
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  assert.deepEqual([await page.textContent('#banco'), await page.textContent('#nome')], ['/loja local', 'Tessurix'], log())
  await page.waitForFunction(() => {
    document.getElementById('tenta').click()
    return document.getElementById('erro').textContent
  })
  assert.match(await page.textContent('#erro'), /BANCO is a variable of the server/)
  assert(!(await page.content()).includes('postgres:'))
  assert.deepEqual(errors, [])
  await page.close()
}
const right = { BANCO: 'postgres://ana@banco/loja', PUBLIC_NOME: 'Tessurix' }
const check = async () => {
  const wrong = build({ PUBLIC_NOME: 'Tessurix', BANCO: 'errado' })
  assert.notEqual(wrong.status, 0)
  assert.match(wrong.stdout + wrong.stderr, /Invalid environment variables:\s+BANCO: /)
  const made = build(right)
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit, right)
  await serve('dev', visit, right)
  // The server does not start without them.
  await assert.rejects(serve('start', async () => {}, { PUBLIC_NOME: 'Tessurix' }), /BANCO: /)
}
try {
  const next = join(root, 'next')
  for (const [path, text] of Object.entries(project)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  const empty = async () => {
    for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  }
  await empty()
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  assert.match(await readFile(join(app, 'src/pages/_routes.server.ts'), 'utf8'), /^import '\.\.\/env\.js'$/m)
  assert(!(await readFile(join(app, 'package.json'), 'utf8')).includes('t3-oss'))
  await check()

  // The same without packages.
  await empty()
  await put('src/style.css', "@import 'tailwindcss';\n")
  await put('src/env.ts', `import { createEnv, text, url, vercel } from '@tessurix/runtime/env'
export const env = createEnv({
  extends: [vercel()],
  server: { BANCO: url() },
  client: { PUBLIC_NOME: text() },
  publicEnv: { PUBLIC_NOME: process.env.PUBLIC_NOME },
})
`)
  await put('src/pages/_routes.server.ts', "import '../env.js'\nexport const accounts = false\n")
  await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import { env } from '../env.js'
import Nome from './nome.client.js'
export default function Home() { return <main><p id="banco">{new URL(env.BANCO).pathname} {env.VERCEL_ENV ?? 'local'}</p><Nome /></main> }`)
  await put('src/pages/nome.client.tsx', `import { h, signal } from '@tessurix/runtime'
import { env } from '../env.js'
export default function Nome() {
  const erro = signal('')
  const tenta = () => { try { erro.set(env.BANCO) } catch (caught) { erro.set((caught as Error).message) } }
  return <div><p id="nome">{env.PUBLIC_NOME}</p><button id="tenta" onClick={tenta}>tentar</button><p id="erro">{erro}</p></div>
}`)
  await check()
} finally {
  await browser.close()
  await remove()
}
console.log('Environment variables passed')
