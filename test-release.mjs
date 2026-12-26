import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from 'playwright'
const pnpm = process.env.npm_execpath
const packs = JSON.parse(await readFile('.tessurix/packs.json', 'utf8'))
const root = await mkdtemp(join(tmpdir(), 'tessurix-test-'))
const app = join(root, 'starter')
const json = (path, obj) => writeFile(path, JSON.stringify(obj, null, 2))
const run = (cwd, ...args) =>
  execFileSync(process.execPath, [pnpm, ...args], { cwd, stdio: 'inherit', windowsHide: true })
const install = (cwd) =>
  run(cwd, 'install', '--ignore-scripts', '--reporter=append-only', '--prefer-offline')
const file = (name) => 'file:' + packs[name].replaceAll('\\', '/')
console.log(root)
await json(join(root, 'package.json'), {
  private: true,
  dependencies: { 'create-tessurix': file('create-tessurix') },
})
install(root)
execFileSync(process.execPath, ['node_modules/create-tessurix/create.mjs', 'starter'], { cwd: root })
const manifest = join(app, 'package.json')
const pkg = JSON.parse(await readFile(manifest, 'utf8'))
const workspace = await readFile(join(app, 'pnpm-workspace.yaml'), 'utf8')
assert.match(pkg.devDependencies.esbuild, /^\d+\.\d+\.\d+$/)
assert(workspace.includes(`'esbuild@${pkg.devDependencies.esbuild}': true`))
for (const name of Object.keys(pkg.dependencies)) if (packs[name]) pkg.dependencies[name] = file(name)
await json(manifest, pkg)
install(app)
const cli = join(app, 'node_modules/@tessurix/cli/tools/project.mjs')
const runApp = (cmd) => execFileSync(process.execPath, [cli, cmd], { cwd: app, stdio: 'inherit' })
const counter = join(app, 'src/pages/total.client.tsx')
await writeFile(
  counter,
  `import {h, signal} from '@tessurix/runtime'
export default function Total({label}: {label: string}){
  const count = signal(0)
  return <button onClick={()=>count.set(count.get()+1)}>{label} total {count.bind(String)}</button>
}`,
)
await writeFile(
  join(app, 'src/pages/resumo.server.tsx'),
  "import {h} from '@tessurix/runtime';import Total from './total.client.js';export default function Resumo(){return <main><Total label='A'/><Total label='B'/></main>}",
)
const home = join(app, 'src/pages/index.tsx')
const edit = async (a, b) => writeFile(home, (await readFile(home, 'utf8')).replace(a, b))
const state = async () =>
  JSON.parse(await readFile(join(app, '.tessurix-releases/current.json'), 'utf8'))
run(app, 'exec', 'tessurix-ui', 'doctor')
run(app,'run','build:vercel')
const output=join(app,'.vercel/output')
assert.equal(JSON.parse(await readFile(join(app,'vercel.json'))).buildCommand,'pnpm run build:vercel')
assert.equal(JSON.parse(await readFile(join(output,'config.json'))).version,3)
execFileSync(process.execPath,['--input-type=module','-e',`
 import {createServer} from 'node:http'
 import {once} from 'node:events'
 import assert from 'node:assert/strict'
 const {default:handler}=await import('./ssr/handler.mjs')
 const server=createServer(handler).listen(0,'127.0.0.1')
 await once(server,'listening')
 try{
 const base='http://127.0.0.1:'+server.address().port
 const res=await fetch(base+'/')
 assert.equal(res.status,200)
 assert.match(await res.text(),/Meu projeto/)
 assert.equal((await fetch(base+'/style.css')).status,200)
 assert.match(await(await fetch(base+'/resumo')).text(),/total/)
 }finally{server.closeAllConnections();server.close()}
`],{cwd:join(output,'functions/tessurix.func'),env:{...process.env,VERCEL_URL:'starter.example',TESSURIX_ORIGIN:'https://starter.example',TESSURIX_ACCOUNT:'',TESSURIX_ACCOUNTS:'',TESSURIX_REDIS_URL:'',TESSURIX_SSO:''},windowsHide:true,stdio:'inherit'})
console.log('OK generated Vercel application, styles and islands')
const first = await state()
await appendFile(home, "\nimport './missing-module.js'\n")
assert.throws(() => execFileSync(process.execPath, [cli, 'build'], { cwd: app, stdio: 'pipe' }))
assert.deepEqual(await state(), first)
await edit("import './missing-module.js'", '')
await edit('Meu projeto', 'Segundo projeto')
runApp('build')
const second = await state()
assert.equal(second.previous, first.id)
const prev = JSON.parse(
  await readFile(join(app, '.tessurix-releases', first.id, '.tessurix/routes.json'), 'utf8'),
).find((r) => r.kind === 'page' && !r.segments.length)
async function serve(cmd, fn) {
  const child = spawn(process.execPath, [cli, cmd], {
    cwd: app,
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  })
  let log = ''
  try {
    for (let n = 0; n < 300; n++) {
      log += child.stdout.read()?.toString() ?? ''
      const found = /Tessurix(?: dev)? (\d{2,5})/.exec(log)
      if (found) return await fn('http://127.0.0.1:' + found[1])
      if (child.exitCode !== null) break
      await sleep(150)
    }
    throw Error('Startup failed ' + log.slice(-500))
  } finally {
    if (child.exitCode === null) {
      child.kill()
      await once(child, 'exit')
    }
  }
}
await serve('start', async (base) => {
  assert.match(await (await fetch(base)).text(), /Segundo projeto/)
  assert.equal((await fetch(base + '/api/pedidos')).status, 404)
  assert.match(await (await fetch(base + '/resumo')).text(), /data-tx-island=/)
  const old = await fetch(base + '/_tessurix/' + prev.asset + '.js')
  assert.equal(old.status, 200)
  assert.doesNotMatch(await old.text(), /__txSignals|\bcapture as capture\b/)
  assert.doesNotMatch(await (await fetch(base + '/_tessurix/navigation.js')).text(), /__txSignals/)
  assert.match(old.headers.get('cache-control'), /immutable/)
})
runApp('rollback')
assert.equal((await state()).id, first.id)
await serve('start', async (base) => assert.match(await (await fetch(base)).text(), /Meu projeto/))
await serve('dev', async (base) => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'),
  })
  try {
    const page = await browser.newPage()
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base)
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    await page.evaluate(() => {
      window.txTest = true
      window.addEventListener('tessurix:hot', () => (window.hot = true))
    })
    await page.getByRole('button').click()
    await page.getByText('Contador 1').waitFor()
    await appendFile(join(app, 'src/style.css'), '\nh1{letter-spacing:2px}\n')
    await page.waitForFunction(
      () => window.hot && getComputedStyle(document.querySelector('h1')).letterSpacing === '2px',
    )
    await page.getByText('Contador 1').waitFor()
    await edit('Segundo projeto', 'Terceiro projeto')
    await page.getByText('Terceiro projeto').waitFor()
    assert.equal(await page.getByRole('button').textContent(), 'Contador 1')
    await page.getByRole('button').click()
    await page.getByText('Contador 2').waitFor()
    await edit('signal(0)', 'signal(5)')
    await page.getByText('Contador 5').waitFor()
    assert(await page.evaluate(() => window.txTest))
    await page.getByRole('button').click()
    await page.getByText('Contador 6').waitFor()
    await page.reload()
    await page.getByText('Contador 5').waitFor()
    await page.goto(base + '/resumo')
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    await page.getByText('A total 0').click()
    await page.getByText('A total 1').waitFor()
    await writeFile(counter, (await readFile(counter, 'utf8')).replace(' total ', ' soma '))
    await page.getByText('A soma 1').waitFor()
    await page.getByText('B soma 0').click()
    await page.getByText('B soma 1').waitFor()
  } finally {
    await browser.close()
  }
})
const local = fileURLToPath(new URL('./tools/local-app.mjs', import.meta.url))
const localApp = join(root, 'offline')
const localPage = join(localApp, 'src/pages/index.tsx')
for (const args of [[], ['--update']]) {
  execFileSync(process.execPath, [local, 'offline', ...args], { cwd: root, stdio: 'inherit' })
  if (!args.length) await appendFile(localPage, '\n// local edit\n')
}
assert.match(await readFile(localPage, 'utf8'), /local edit/)
run(localApp, 'run', 'build')
console.log('OK · install, independent app, versioned assets, rollback, CSS and TSX hot updates')
