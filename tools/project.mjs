#!/usr/bin/env node
import { mkdir, cp, writeFile, readFile, rename, mkdtemp, lstat, realpath } from 'node:fs/promises'
import { existsSync, watch } from 'node:fs'
import { resolve, join, basename } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { fork, spawn } from 'node:child_process'
import { createServer, request } from 'node:http'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
const root = process.cwd(),
  repo = fileURLToPath(new URL('../', import.meta.url))
const local = existsSync(join(repo, 'compiler/Cargo.toml')) && root === resolve(repo)
const base = resolve('.tessurix-releases'),
  current = join(base, 'current.json')
const cmd = process.argv[2]
if (cmd === 'migrate-next') {
  const { migrationPlan } = await import('./migrate-next.mjs')
  console.log(JSON.stringify(await migrationPlan(process.argv[3] ?? '.'), null, 2))
} else if (!['dev', 'build', 'start', 'rollback'].includes(cmd)) {
  console.log('tessurix dev | build | start | rollback | migrate-next [path]')
  if (cmd && !['help', '--help'].includes(cmd)) process.exitCode = 1
} else await main()
async function read() {
  try {
    return JSON.parse(await readFile(current, 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return {}
    throw e
  }
}
function dir(id) {
  if (!/^release-[a-zA-Z0-9]+$/.test(id)) throw Error('Execute pnpm build primeiro')
  return join(base, id)
}
async function publish(id, previous) {
  const file = current + '.' + randomUUID()
  await writeFile(file, JSON.stringify({ id, previous }))
  await rename(file, current)
}
async function run(cwd, args, env) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit', windowsHide: true })
  if ((await once(child, 'exit'))[0] !== 0) throw Error('Falha na compilação')
}
async function compile() {
  const stage = await mkdtemp(join(base, 'release-')),
    id = basename(stage)
  const source = (name) => (local ? repo : join(root, 'node_modules/@tessurix', name))
  const copy = (from, file) =>
    cp(join(from, file), join(stage, file), {
      recursive: true,
      filter: async (path) => {
        if ((await lstat(path)).isSymbolicLink()) throw Error('Link simbólico em ' + path)
        return true
      },
    })
  if (existsSync('public')) await copy(root, 'public')
  for (const path of ['src', 'package.json', 'tsconfig.json']) await copy(root, path)
  for (const path of ['ssr', 'tessurix-server.mjs']) await copy(source('server'), path)
  for (const path of ['ssr/build.mjs', 'tools/build-vercel.mjs']) await copy(source('compiler'), path)
  if(process.argv.includes('--vercel'))await copy(source('compiler'),'tools/package-vercel.mjs')
  if (local && existsSync('orders.txt')) await copy(root, 'orders.txt')
  if (existsSync('application.mjs')) await copy(root, 'application.mjs')
  else await copy(source('server'), 'application.mjs')
  if (existsSync('actions.server.mjs')) await copy(root, 'actions.server.mjs')
  await copy(source('server'), 'server.mjs')
  await run(stage, [resolve('node_modules/typescript/bin/tsc'), '--noEmit'], process.env)
  if (!local) await copy(source('runtime'), 'src/runtime.ts')
  await run(stage, ['tools/build-vercel.mjs', '--portable', '--project'], {
    ...process.env,
    TESSURIX_DEV_ID: cmd === 'dev' ? id : '',
  })
  return id
}
async function launch(id, previous) {
  const cwd = dir(id)
  const child = fork(join(cwd, 'server.mjs'), [], {
    cwd,
    windowsHide: true,
    env: {
      ...process.env,
      PORT: '0',
      TESSURIX_ORIGIN: process.env.TESSURIX_ORIGIN || 'http://127.0.0.1:' + (process.env.PORT ?? 4173),
      TESSURIX_USERS_DIR: resolve('.tessurix/users'),
      TESSURIX_PREVIOUS: previous ? dir(previous) : '',
    },
  })
  const port = await new Promise((ok, fail) => {
    child.once('message', (m) => ok(m.port))
    child.once('exit', () => fail(Error('Servidor encerrou na inicialização')))
    child.once('error', fail)
  })
  return { port, child, id }
}
async function main() {
  await mkdir(base, { recursive: true })
  if ((await lstat(base)).isSymbolicLink()) throw Error('Diretório de releases inválido')
  const old = await read()
  if (cmd === 'rollback') {
    await lstat(join(dir(old.previous), '.tessurix/routes.json'))
    return publish(old.previous, old.id)
  }
  if (cmd === 'build') {
    const id = await compile()
    if (process.argv.includes('--vercel')) {
      // Windows runners can expose the project through an 8.3 alias in TEMP.
      // Canonicalize only the root, then check each output directory before descending.
      const vercel = join(await realpath(root), '.vercel')
      const output = join(vercel, 'output')
      for (const path of [vercel, output]) {
        await mkdir(path, { recursive: true })
        if ((await realpath(path)) !== path) throw Error('Invalid Vercel output path')
      }
      await run(dir(id), ['tools/package-vercel.mjs', '--project', output], process.env)
    }
    await publish(id, old.id)
    console.log('Build', id)
    return
  }
  if (cmd === 'start') {
    process.env.TESSURIX_USERS_DIR = resolve('.tessurix/users')
    if (old.previous) process.env.TESSURIX_PREVIOUS = dir(old.previous)
    process.chdir(dir(old.id))
    const { server, bindShutdown } = await import(pathToFileURL(join(dir(old.id), 'server.mjs')))
    bindShutdown()
    server.listen(Number(process.env.PORT ?? 4173), process.env.HOST || '127.0.0.1', () =>
      console.log('Tessurix', server.address().port),
    )
    return
  }
  let active = await launch(await compile()),
    cssOnly = null,
    dirty = false,
    busy = false,
    timer,
    css = true
  const proxy = createServer((req, res) => {
    if (req.url === '/_tessurix/dev') {
      res.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ id: active.id, cssOnly }))
    }
    const upstream = request(
      { host: '127.0.0.1', port: active.port, path: req.url, headers: req.headers, method: req.method },
      (out) => {
        res.writeHead(out.statusCode, out.headers)
        out.pipe(res)
      },
    )
    upstream.on('error', () => {
      res.statusCode = 502
      res.end()
    })
    req.pipe(upstream)
  })
  async function refresh() {
    if (busy) return
    busy = true
    while (dirty) {
      dirty = false
      const only = css
      css = true
      try {
        const old = active
        active = await launch(await compile(), old.id)
        cssOnly = only ? old.id : null
        setTimeout(() => old.child.kill(), 2000).unref()
        console.log('Atualizado', active.id)
      } catch (e) {
        console.error(e.message)
      }
    }
    busy = false
  }
  const onChange = (_, name) => {
    dirty = true
    css = css && !!name?.endsWith('.css')
    clearTimeout(timer)
    timer = setTimeout(refresh, 150)
  }
  const watcher = watch(resolve('src'), { recursive: true }, onChange)
  if (existsSync('public')) watch(resolve('public'), { recursive: true }, onChange)
  process.on('exit', () => active.child.kill())
  for (const sig of ['SIGINT', 'SIGTERM'])
    process.once(sig, () => {
      watcher.close()
      process.exit(0)
    })
  proxy.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () =>
    console.log('Tessurix dev', proxy.address().port),
  )
}
