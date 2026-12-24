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
  async function serve(cmd, fn, env = {}) {
    const child = spawn(process.execPath, [cli, cmd], {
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
  return { app, root, cli, put, build, serve, remove: () => rm(root, { recursive: true, force: true }) }
}
export const launchBrowser = () =>
  chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'),
  })
