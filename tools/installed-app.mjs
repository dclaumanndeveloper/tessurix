// An independent app that installs the generated packages, as a user would.
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from 'playwright'

/** extra: optional packages of Tessurix, and packages of npm with their versions. */
export async function installedApp(name, extra = {}) {
  const pnpm = process.env.npm_execpath
  const packs = JSON.parse(await readFile('.tessurix/packs.json', 'utf8'))
  const root = await mkdtemp(join(tmpdir(), 'tessurix-' + name + '-'))
  const app = join(root, 'app')
  const file = (name) => 'file:' + packs[name].replaceAll('\\', '/')
  const put = async (path, text) => {
    await mkdir(dirname(join(app, path)), { recursive: true })
    await writeFile(join(app, path), text)
  }
  const install = (cwd) =>
    execFileSync(
      process.execPath,
      [pnpm, 'install', '--ignore-scripts', '--reporter=append-only', '--prefer-offline'],
      { cwd, stdio: 'inherit', windowsHide: true },
    )
  await writeFile(
    join(root, 'package.json'),
    JSON.stringify({ private: true, dependencies: { 'create-tessurix': file('create-tessurix') } }),
  )
  install(root)
  execFileSync(process.execPath, ['node_modules/create-tessurix/create.mjs', 'app'], { cwd: root })
  const pkg = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  Object.assign(pkg.dependencies, extra)
  for (const name of Object.keys(pkg.dependencies)) if (packs[name]) pkg.dependencies[name] = file(name)
  await put('package.json', JSON.stringify(pkg))
  install(app)

  const cli = join(app, 'node_modules/@tessurix/cli/tools/project.mjs')
  const build = (env = {}, ...args) =>
    spawnSync(process.execPath, [cli, 'build', ...args], {
      cwd: app,
      env: { ...process.env, ...env },
      encoding: 'utf8',
      windowsHide: true,
    })
  async function serve(cmd, fn, env = {}, ...args) {
    const child = spawn(process.execPath, [cli, cmd, ...args], {
      cwd: app,
      env: { ...process.env, PORT: '0', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    let log = ''
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (log += data))
    try {
      for (let n = 0; n < 300; n++) {
        const found = /Tessurix(?: dev)? (\d{2,5})/.exec(log)
        if (found) return await fn('http://127.0.0.1:' + found[1], () => log)
        if (child.exitCode !== null) break
        await sleep(100)
      }
      throw Error('Startup failed ' + log.slice(-1500))
    } finally {
      if (child.exitCode === null) {
        child.kill()
        await once(child, 'exit')
      }
    }
  }
  // On Windows, kill() ends only the first process. The others end by themselves a moment later, and hold their folder until then.
  const remove = () => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  return { app, root, cli, put, build, serve, remove }
}
export const launchBrowser = () =>
  chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'),
  })

/** A local copy of the addresses of Google Fonts that the build uses. It answers every family with one file. */
export async function fontMirror() {
  const code = `const {createServer}=require('node:http');const {readFileSync}=require('node:fs')
    const file=readFileSync('public/fonts/inter.woff2')
    const server=createServer((req,res)=>{
      const url=new URL(req.url,'http://127.0.0.1:'+server.address().port)
      if(url.pathname.endsWith('.woff2'))return res.end(file)
      if(!/Chrome/.test(req.headers['user-agent']))return res.writeHead(400).end()
      const [family]=url.searchParams.get('family').split(':')
      if(family==='Falta')return res.writeHead(400).end()
      res.end(['latin-ext','latin'].map((name)=>'/* '+name+' */\\n@font-face {\\n  font-family: \\''+family+'\\';\\n  font-style: normal;\\n  font-weight: 100 900;\\n  src: url('+url.origin+'/'+(name==='latin'?'a':'b')+'.woff2) format(\\'woff2\\');\\n  unicode-range: U+0000-00FF, U+0131;\\n}').join('\\n'))
    }).listen(0,'127.0.0.1',()=>console.log(server.address().port))`
  const child = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true })
  const [port] = await once(child.stdout, 'data')
  return { url: 'http://127.0.0.1:' + String(port).trim(), stop: () => child.kill() }
}
