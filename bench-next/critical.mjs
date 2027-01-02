// Same text and CSS in four production pages. Lighthouse runs outside the project.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { installedApp } from '../tools/installed-app.mjs'

const rounds = Number(process.env.ROUNDS ?? 7)
assert(Number.isSafeInteger(rounds) && rounds >= 3)
const lighthouse = process.env.LIGHTHOUSE ?? 'lighthouse'
const version = execFileSync(lighthouse, ['--version'], { encoding: 'utf8' }).trim()
const critical = 'body{margin:0;color:#182238;font:18px/1.5 system-ui}main{max-width:38rem;margin:auto;padding:24px}h1{font-size:32px}'
const css = critical + Array.from({ length: 2500 }, (_, i) => '.item' + i + '{margin:' + i + 'px}').join('')
const text = '<main><h1>Guia de leitura</h1>' + '<p>Na biblioteca, cada sala tem uma seleção de livros e uma mesa para leitura.</p>'.repeat(18) + '</main>'
const app = await installedApp('critical')
const other = await mkdtemp(resolve('.tessurix/next-critical-'))
const cli = resolve('node_modules/next/dist/bin/next')
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NODE_ENV: 'production' }
const samples = []
let child
try {
  await rm(join(app.app, 'src/pages'), { recursive: true })
  await app.put('src/style.css', css)
  for (const name of ['normal', 'critical', 'automatic']) {
    const option = name === 'critical' ? 'export const criticalCss=' + JSON.stringify(critical) + '\n' : name === 'normal' ? 'export const criticalCss=false\n' : ''
    await app.put('src/pages/' + name + '.server.tsx', "import {h} from '@tessurix/runtime'\n" + option + 'export default function Page(){return ' + text + '}')
  }
  const result = app.build()
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await mkdir(join(other, 'app'))
  await writeFile(join(other, 'package.json'), '{"private":true}')
  await writeFile(join(other, 'app/site.css'), css)
  await writeFile(join(other, 'app/layout.js'), "import './site.css';export default function Layout({children}){return <html lang='pt-BR'><body>{children}</body></html>}")
  await writeFile(join(other, 'app/page.js'), 'export default function Page(){return ' + text + '}')
  execFileSync(process.execPath, [cli, 'build'], { cwd: other, env, stdio: 'inherit' })
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  await new Promise((done) => probe.close(done))
  child = spawn(process.execPath, [cli, 'start', '-H', '127.0.0.1', '-p', String(port)], { cwd: other, env, stdio: 'inherit' })
  await app.serve('start', async (base) => {
    const pages = { normal: base + '/normal', critical: base + '/critical', automatic: base + '/automatic', next: 'http://127.0.0.1:' + port }
    for (let i = 0; i < 100 && !(await fetch(pages.next).then((r) => r.ok, () => false)); i++) await sleep(100)
    assert((await (await fetch(base + '/style.css')).text()).length > 40 * 1024)
    for (const [name, url] of Object.entries(pages)) {
      const html = await (await fetch(url)).text()
      assert(html.includes('Guia de leitura'))
      assert.equal(html.includes('<style data-tx-critical>'), name === 'critical' || name === 'automatic')
    }
    const order = Object.keys(pages)
    for (let i = 0; i < rounds; i++) {
      for (const name of order) {
        const { audits, runtimeError } = JSON.parse(execFileSync(lighthouse, [
          pages[name], '--only-categories=performance', '--output=json', '--output-path=stdout', '--quiet',
          '--chrome-flags=' + (process.env.CHROME_FLAGS ?? '--headless'),
        ], { maxBuffer: 16 * 1024 * 1024 }))
        assert(!runtimeError, runtimeError?.message)
        const [LCP, FCP, TBT, CLS] = ['largest-contentful-paint', 'first-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift'].map((key) => audits[key].numericValue)
        assert([LCP, FCP, TBT, CLS].every(Number.isFinite))
        const requests = audits['network-requests'].details.items
        const jsBytes = requests.filter((item) => item.resourceType === 'Script').reduce((sum, item) => sum + item.transferSize, 0)
        const totalBytes = requests.reduce((sum, item) => sum + item.transferSize, 0)
        const sheets = requests.filter((item) => item.resourceType === 'Stylesheet' || item.mimeType === 'text/css')
        const cssBytes = sheets.reduce((sum, item) => sum + item.transferSize, 0)
        if (name === 'automatic') {
          assert.equal(sheets.length, 0)
          assert.equal(jsBytes, 0)
        }
        const row = { name, round: i + 1, LCP, FCP, TBT, CLS, cssBytes, jsBytes, totalBytes }
        console.log(row)
        samples.push(row)
      }
      order.push(order.shift())
    }
    const median = (name, key) => {
      const values = samples.filter((sample) => sample.name === name).map((sample) => sample[key]).sort((a, b) => a - b)
      return (values[Math.floor(rounds / 2)] + values[Math.floor((rounds - 1) / 2)]) / 2
    }
    console.table(order.map((name) => ({ name, LCP: median(name, 'LCP'), FCP: median(name, 'FCP'), TBT: median(name, 'TBT'), CLS: median(name, 'CLS'), cssBytes: median(name, 'cssBytes'), jsBytes: median(name, 'jsBytes'), totalBytes: median(name, 'totalBytes') })))
    await writeFile('critical-results.json', JSON.stringify({ version, node: process.version, rounds, samples }, null, 2) + '\n')
  })
} finally {
  child?.kill()
  await rm(other, { recursive: true, force: true })
  await app.remove()
}
