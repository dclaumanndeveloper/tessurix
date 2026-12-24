// Everyday HTML, layouts, redirects, lists, composition and error messages,
// checked in an independent app that installs the generated packages.
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from 'playwright'

const pnpm = process.env.npm_execpath
const packs = JSON.parse(await readFile('.tessurix/packs.json', 'utf8'))
const root = await mkdtemp(join(tmpdir(), 'tessurix-foundations-'))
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
for (const name of Object.keys(pkg.dependencies)) if (packs[name]) pkg.dependencies[name] = file(name)
await put('package.json', JSON.stringify(pkg))
install(app)

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const page = (body, imports = '', names = 'h') =>
  rt(names) + imports + `export default function Page(){return <main>${body}</main>}\n`
const pages = {
  '_routes.server.ts': `export const redirectOrigins=['https://pay.example']
export const redirects={'/docs':'https://pay.example/docs'}
export const csp={'img-src':['https://cdn.example'],'frame-src':['https://video.example']}\n`,
  // HTML and SVG
  'html.server.tsx': page(`<p>a<br/>b</p>
    <a id="ext" href="https://example.com/x" target="_blank" rel="noopener">x</a>
    <a href="mailto:a@b.co">m</a><a id="hash" href="#fim">f</a>
    <iframe src="https://video.example/1" title="v"/>
    <img src="https://cdn.example/a.png" alt="a"/>
    <p id="fim" style="color: rgb(1, 2, 3)">fim</p>
    <table><tbody><tr><td colspan={2}>x</td></tr></tbody></table>
    <dl><dt>t</dt><dd>d</dd></dl>
    <form action="/html" method="get"><input name="q"/></form>
    <svg viewBox="0 0 10 10" width={20} height={20}><title>Ícone</title><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient><path d="M0 0L10 10" stroke-width={2}/></svg>`),
  'svg.tsx':
    rt('h,signal,controlled') +
    `export default function Page(){const n=signal(1)
      return <main><button onClick={()=>n.set(n.get()+1)}>maior</button>
      {controlled(n,(v)=><svg viewBox="0 0 10 10"><title>Nível</title><circle cx={5} cy={5} r={v}/></svg>)}</main>}\n`,
  // Layouts
  'nav.client.tsx':
    rt('h,signal') +
    `export default function Nav(){const n=signal(0);return <button id="nav" onClick={()=>n.set(n.get()+1)}>{n.bind(String)}</button>}\n`,
  'shell.client.tsx':
    rt('h,signal,type Child') +
    `export default function Shell({children}:{children?:Child}){const n=signal(0)
      return <div id="shell"><button id="menu" onClick={()=>n.set(n.get()+1)}>{n.bind(String)}</button>{children}</div>}\n`,
  'org/[id]/_layout.server.tsx':
    rt('h,type LayoutProps') +
    `import Nav from '../../nav.client.js'
    import Shell from '../../shell.client.js'
    export default async function Layout({children,params,cookies,redirect}:LayoutProps){
      await null
      if(params.id==='privado'&&!cookies?.get('sessao'))redirect?.('/entrar?next=/org/privado')
      return <section><h2>Org {String(params.id)}</h2><Nav/><Shell>{children}</Shell></section>}\n`,
  'org/[id]/index.server.tsx':
    rt('h,type ServerProps') +
    `import Nav from '../../nav.client.js'
    export default function Page({params}:ServerProps){
      if(params.id==='privado')throw Error('page ran without a session')
      return <main><h1>Início</h1><Nav/><a href={'/org/'+params.id+'/b'}>b</a><a href="/org/2">org 2</a></main>}\n`,
  'org/[id]/b.tsx':
    rt('h,signal') +
    `import Nav from '../../nav.client.js'
    export default function Page(){const s=signal('x');return <main><h1>Página B</h1><i>{s.bind(String)}</i><Nav/><a href="/org/1">a</a></main>}\n`,
  // Redirects
  'pagar.server.tsx':
    rt('h,type ServerProps') +
    `export default function Page({redirect}:ServerProps):HTMLElement{return redirect('https://pay.example/c?id=1')}\n`,
  'bloqueado.server.tsx':
    rt('h,type ServerProps') +
    `export default function Page({redirect}:ServerProps):HTMLElement{return redirect('https://evil.example/')}\n`,
  'api/pagar.server.ts': `export function GET(){return Response.redirect('https://pay.example/api',303)}\n`,
  'api/bloqueado.server.ts': `export function GET(){return Response.redirect('https://evil.example/',303)}\n`,
  // Lists
  'lista.tsx':
    rt('h,signal,List,keyedList') +
    `type Row={id:number,name:string}
    export default function Page(){
      const rows=signal<readonly Row[]>([{id:1,name:'um'},{id:2,name:'dois'}])
      return <main>
        <button id="inverter" onClick={()=>rows.set([...rows.get()].reverse())}>inverter</button>
        <button id="somar" onClick={()=>rows.set([...rows.get().map(r=>({...r,name:r.name+'!'})),{id:3,name:'três'}])}>somar</button>
        <button id="remover" onClick={()=>rows.set(rows.get().filter(r=>r.id!==1))}>remover</button>
        <List each={rows} by={(r)=>r.id} class="linhas">{(row,bind)=>{const n=signal(0)
          return <li data-id={row.id}><b>{bind(r=>r.name)}</b><button onClick={()=>n.set(n.get()+1)}>{n.bind(String)}</button></li>}}</List>
        <ol ref={(el)=>{const l=keyedList(el,(r:Row)=>r.id,(r)=><li>{r.name}</li>);l.set([{id:9,name:'nove'}]);return l.dispose}}></ol>
      </main>}\n`,
  // Composition
  'dentro.client.tsx':
    rt('h,signal') +
    `export default function Inner(){const n=signal(0);return <button class="inner" onClick={()=>n.set(n.get()+1)}>{n.bind(String)}</button>}\n`,
  'fora.client.tsx':
    rt('h,signal,controlled,type Child') +
    `import Inner from './dentro.client.js'
    export default function Outer({children,icon}:{children?:Child,icon?:Child}){
      const open=signal(true)
      return <div><Inner/><span class="icon">{icon}</span><button class="toggle" onClick={()=>open.set(!open.get())}>alternar</button>
        {controlled(open,(v)=>v?<div class="body">{children}</div>:<p>fechado</p>)}</div>}\n`,
  'fechado.client.tsx':
    rt('h,signal,controlled,type Child') +
    `export default function Closed({children}:{children?:Child}){
      const open=signal(false)
      return <div><button class="toggle" onClick={()=>open.set(!open.get())}>alternar</button>
        {controlled(open,(v)=>v?<div class="body">{children}</div>:<p>fechado</p>)}</div>}\n`,
  'composto.server.tsx': page(
    `<Outer icon={<em>★</em>}><p>do <b>servidor</b></p>texto<Inner/></Outer>`,
    "import Outer from './fora.client.js'\nimport Inner from './dentro.client.js'\n",
  ),
  'oculto.server.tsx': page(
    `<Closed><p>segredo</p><Inner/></Closed>`,
    "import Closed from './fechado.client.js'\nimport Inner from './dentro.client.js'\n",
  ),
  // Errors
  'falha.server.tsx':
    rt('h') +
    `function load():string{throw Error('banco indisponível')}\nexport default function Page(){\n  return <main>{load()}</main>\n}\n`,
}
for (const [path, text] of Object.entries(pages)) await put('src/pages/' + path, text)

const cli = join(app, 'node_modules/@tessurix/cli/tools/project.mjs')
const build = () => spawnSync(process.execPath, [cli, 'build'], { cwd: app, encoding: 'utf8', windowsHide: true })
const first = build()
assert.equal(first.status, 0, first.stdout + first.stderr)

async function serve(cmd, fn) {
  const child = spawn(process.execPath, [cli, cmd], {
    cwd: app,
    env: { ...process.env, PORT: '0' },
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
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'),
})
try {
  await serve('start', async (base, log) => {
    const get = (path, init) => fetch(base + path, { redirect: 'manual', ...init })
    const html = await get('/html')
    assert.equal(html.status, 200)
    const csp = html.headers.get('content-security-policy')
    assert.match(csp, /img-src 'self' https:\/\/cdn\.example;/)
    assert.match(csp, /frame-src https:\/\/video\.example;/)
    assert.match(csp, /form-action 'self' https:\/\/pay\.example$/)
    assert.match(csp, /script-src 'self';/)

    for (const [path, status, location] of [
      ['/pagar', 303, 'https://pay.example/c?id=1'],
      ['/docs', 307, 'https://pay.example/docs'],
      ['/api/pagar', 303, 'https://pay.example/api'],
      ['/org/privado', 303, '/entrar?next=/org/privado'],
      ['/bloqueado', 500, null],
      ['/api/bloqueado', 500, null],
    ]) {
      const res = await get(path)
      assert.equal(res.status, status, path)
      assert.equal(res.headers.get('location'), location, path)
    }
    const failed = await get('/falha')
    assert.equal(failed.status, 500)
    assert.equal(await failed.text(), '')
    assert.match(log(), /banco indisponível[\s\S]*src\/pages\/falha\.server\.tsx:2:/)
    assert.match(log(), /https:\/\/evil\.example is not in redirectOrigins/)

    const tab = await browser.newPage()
    tab.setDefaultTimeout(8000)
    const errors = []
    tab.on('pageerror', (e) => errors.push(e.message))
    tab.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push(m.text())
    })
    await tab.route(/^https:/, (route) => route.abort())
    const open = async (path) => {
      await tab.goto(base + path)
      await tab.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    }
    const text = (selector) => tab.locator(selector).innerText()

    await open('/html')
    assert.deepEqual(
      await tab.evaluate(() => [
        getComputedStyle(document.querySelector('#fim')).color,
        document.querySelector('#ext').getAttribute('href'),
        document.querySelector('td').colSpan,
        document.querySelector('linearGradient') instanceof SVGElement,
        document.querySelector('svg').viewBox.baseVal.width,
      ]),
      ['rgb(1, 2, 3)', 'https://example.com/x', 2, true, 10],
    )
    await open('/svg')
    await tab.getByText('maior').click()
    assert(
      await tab.evaluate(() => {
        const c = document.querySelector('circle')
        return c instanceof SVGCircleElement && c.r.baseVal.value === 2
      }),
    )

    // Layout state survives navigation and is replaced when the layout data changes.
    await open('/org/1')
    await tab.locator('section > div > #nav').click()
    await tab.locator('#menu').click()
    await tab.locator('main #nav').click()
    assert.equal(await text('main #nav'), '1')
    await tab.getByRole('link', { name: 'b', exact: true }).click()
    await tab.getByRole('heading', { name: 'Página B' }).waitFor()
    assert.equal(await text('section > div > #nav'), '1')
    assert.equal(await text('#menu'), '1')
    await tab.locator('main #nav').click()
    assert.equal(await text('main #nav'), '1')
    await tab.locator('#menu').click()
    assert.equal(await text('#menu'), '2')
    await tab.getByRole('link', { name: 'a', exact: true }).click()
    await tab.getByRole('link', { name: 'org 2' }).click()
    await tab.getByRole('heading', { name: 'Org 2' }).waitFor()
    assert.equal(await text('section > div > #nav'), '0')
    await tab.locator('section > div > #nav').click()
    assert.equal(await text('section > div > #nav'), '1')

    // Rows keep their nodes and local state.
    assert.match(await (await get('/lista')).text(), /<ul class="linhas"><li data-id="1"><b>um<\/b>/)
    await open('/lista')
    const rows = () => tab.locator('.linhas li').allInnerTexts()
    await tab.locator('[data-id="1"] button').click()
    await tab.evaluate(() => (window.row = document.querySelector('[data-id="1"]')))
    await tab.locator('#inverter').click()
    assert.deepEqual((await rows()).map((t) => t.replace(/\s+/g, '')), ['dois0', 'um1'])
    await tab.locator('#somar').click()
    assert.deepEqual((await rows()).map((t) => t.replace(/\s+/g, '')), ['dois!0', 'um!1', 'três0'])
    assert(await tab.evaluate(() => window.row === document.querySelector('[data-id="1"]')))
    await tab.locator('#remover').click()
    assert.deepEqual((await rows()).map((t) => t.replace(/\s+/g, '')), ['dois!0', 'três0'])
    assert.equal(await text('ol'), 'nove')

    await open('/composto')
    const inner = tab.locator('.inner')
    assert.equal(await inner.count(), 2)
    await inner.nth(0).click()
    await inner.nth(1).click()
    assert.deepEqual(await inner.allInnerTexts(), ['1', '1'])
    assert.equal(await text('.icon'), '★')
    await tab.locator('.toggle').click()
    await tab.getByText('fechado').waitFor()
    await tab.locator('.toggle').click()
    assert.equal((await text('.body p')).trim(), 'do servidor')
    await inner.nth(1).click()
    assert.deepEqual(await inner.allInnerTexts(), ['1', '2'])

    await open('/oculto')
    assert.equal(await tab.getByText('segredo').count(), 0)
    await tab.locator('.toggle').click()
    await tab.getByText('segredo').waitFor()
    await tab.waitForFunction(() => {
      const el = document.querySelector('.inner')
      el.click()
      return el.innerText !== '0'
    })
    assert.deepEqual(errors, [])
    await tab.close()
  })
  console.log('OK · HTML, SVG, CSP, redirects, layouts, lists and composition')

  await serve('dev', async (base) => {
    const res = await fetch(base + '/falha')
    assert.equal(res.status, 500)
    assert.match(await res.text(), /banco indisponível[\s\S]*src\/pages\/falha\.server\.tsx:2:/)
    const tab = await browser.newPage()
    tab.setDefaultTimeout(20000)
    await tab.goto(base + '/falha')
    await put('src/pages/falha.server.tsx', page('<h1>corrigida</h1>'))
    await tab.getByRole('heading', { name: 'corrigida' }).waitFor()
    await tab.goto(base + '/lista')
    await tab.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    await put('src/pages/falha.server.tsx', page('<h1>x</h1>{n}', 'const n:string=1\n'))
    await tab.getByRole('alert').waitFor()
    assert.match(await tab.getByRole('alert').innerText(), /src\/pages\/falha\.server\.tsx\(2,7\): error TS2322/)
    await put('src/pages/falha.server.tsx', page('<h1>ok</h1>'))
    await tab.getByRole('alert').waitFor({ state: 'detached' })
  })
  // The first build may fail too. The server stays up and explains why.
  await put('src/pages/falha.server.tsx', page('<h1>x</h1>', 'const n:string=1\n'))
  await serve('dev', async (base) => {
    const res = await fetch(base + '/')
    assert.equal(res.status, 500)
    assert.match(await res.text(), /falha\.server\.tsx\(2,7\)/)
    await put('src/pages/falha.server.tsx', page('<h1>ok</h1>'))
    const tab = await browser.newPage()
    tab.setDefaultTimeout(20000)
    await tab.goto(base + '/falha')
    await tab.getByRole('heading', { name: 'ok' }).waitFor()
  })
  console.log('OK · error page, build message in the browser and automatic recovery')
} finally {
  await browser.close()
}
// Unsupported elements stop at the type check, with file and line.
await put('src/pages/falha.server.tsx', page('<script src="/x.js"></script>'))
const rejected = build()
assert.notEqual(rejected.status, 0)
assert.match(rejected.stdout + rejected.stderr, /falha\.server\.tsx\(2,\d+\): error/)
await rm(root, { recursive: true, force: true })
console.log('OK · foundations in an independent app')
