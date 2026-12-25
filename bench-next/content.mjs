// A text page in MDX with a font of Google, an image and one interactive component, inside a basePath.
// Next.js is installed in a temporary folder. The two servers run together and take turns.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { cpus, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'
import { installedApp, launchBrowser } from '../tools/installed-app.mjs'

const rounds = Number(process.env.ROUNDS ?? 10)
const own = JSON.parse(await readFile('package.json', 'utf8'))
const version = own.devDependencies.next.replace(/^\D+/, '')
const env = { ...process.env, NODE_USE_ENV_PROXY: '1', NEXT_TELEMETRY_DISABLED: '1' }
const noise = Buffer.alloc(1600 * 900 * 3)
for (let y = 0; y < 900; y++)
  for (let x = 0; x < 1600; x++) for (let c = 0; c < 3; c++) noise[(y * 1600 + x) * 3 + c] = 128 + 100 * Math.sin((x * (c + 1)) / 90 + y / 70)
const photo = await sharp(noise, { raw: { width: 1600, height: 900, channels: 3 } }).jpeg({ quality: 90 }).toBuffer()
const sections = Array.from(
  { length: 30 },
  (_, i) => `## Parte ${i + 1}\n\nUm texto **comum** com [um endereço](https://site.example/${i}) e \`código\`. ${'Mais palavras para encher o parágrafo da página. '.repeat(4)}\n\n- um\n- dois\n`,
).join('\n')
const css = 'body{font-family:var(--texto),sans-serif;max-width:800px;margin:auto}img{width:100%;height:auto}'

const app = await installedApp('conteudo-bench', { '@mdx-js/mdx': '^3.1.1' })
await rm(join(app.app, 'src/pages'), { recursive: true })
await mkdir(join(app.app, 'public'), { recursive: true })
await writeFile(join(app.app, 'public/foto.jpg'), photo)
await app.put('src/pages/_routes.server.ts', "import {googleFont} from '@tessurix/runtime'\nexport const basePath='/docs'\nexport const site={fonts:[googleFont({family:'Inter',weight:'100..900',variable:'--texto'})]}\n")
await app.put('src/style.css', (await readFile(join(app.app, 'src/style.css'), 'utf8')) + css)
await app.put('src/pages/conta.client.tsx', "import {h,signal} from '@tessurix/runtime'\nexport default function C(){const n=signal(0);return <button id=\"conta\" onClick={()=>n.set(n.get()+1)}>{n}</button>}\n")
await app.put('src/pages/guia.mdx', `import {Image} from '@tessurix/runtime'\nimport Conta from './conta.client.js'\n\n# Guia\n\n<Image src="/foto.jpg" alt="Foto" width={1600} height={900} priority />\n\n<Conta />\n\n${sections}`)
let start = performance.now()
const built = app.build({ NODE_USE_ENV_PROXY: '1' })
const buildTime = { Tessurix: performance.now() - start }
assert.equal(built.status, 0, built.stdout + built.stderr)

const other = await mkdtemp(join(tmpdir(), 'tessurix-next-'))
for (const [path, text] of Object.entries({
  'package.json': JSON.stringify({ private: true, dependencies: { next: version, react: own.devDependencies.react, 'react-dom': own.devDependencies['react-dom'], '@next/mdx': version, '@mdx-js/loader': '^3.1.1', '@mdx-js/react': '^3.1.1', sharp: own.dependencies.sharp } }),
  'next.config.mjs': "import mdx from '@next/mdx'\nexport default mdx()({pageExtensions:['js','jsx','mdx'],basePath:'/docs',poweredByHeader:false})\n",
  'mdx-components.js': 'export const useMDXComponents=()=>({})\n',
  'app/layout.js': `import {Inter} from 'next/font/google'\nimport './site.css'\nconst inter=Inter({subsets:['latin'],variable:'--texto'})\nexport default function L({children}){return <html lang="pt-BR" className={inter.variable}><body>{children}</body></html>}\n`,
  'app/site.css': css,
  'app/guia/conta.js': "'use client'\nimport {useState} from 'react'\nexport default function C(){const [n,set]=useState(0);return <button id=\"conta\" onClick={()=>set(n+1)}>{n}</button>}\n",
  'app/guia/page.mdx': `import Image from 'next/image'\nimport Conta from './conta'\n\n# Guia\n\n<Image src="/docs/foto.jpg" alt="Foto" width={1600} height={900} preload />\n\n<Conta />\n\n${sections}`,
})) {
  await mkdir(dirname(join(other, path)), { recursive: true })
  await writeFile(join(other, path), text)
}
await mkdir(join(other, 'public'))
await writeFile(join(other, 'public/foto.jpg'), photo)
execFileSync(process.execPath, [process.env.npm_execpath, 'install', '--ignore-scripts', '--reporter=silent', '--prefer-offline'], { cwd: other, stdio: 'inherit' })
const cli = join(other, 'node_modules/next/dist/bin/next')
start = performance.now()
execFileSync(process.execPath, [cli, 'build'], { cwd: other, env, stdio: ['ignore', 'ignore', 'inherit'] })
buildTime['Next.js'] = performance.now() - start
const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const { port } = probe.address()
await new Promise((done) => probe.close(done))
const child = spawn(process.execPath, [cli, 'start', '-H', '127.0.0.1', '-p', String(port)], { cwd: other, env: { ...env, NODE_ENV: 'production' }, stdio: ['ignore', 'ignore', 'inherit'] })
const browser = await launchBrowser()
try {
  await app.serve('start', async (url) => {
    const servers = { Tessurix: url + '/docs/guia', 'Next.js': 'http://127.0.0.1:' + port + '/docs/guia' }
    for (let i = 0; i < 100 && !(await fetch(servers['Next.js']).then((r) => r.ok, () => false)); i++) await sleep(100)
    const samples = { Tessurix: [], 'Next.js': [] }
    async function visit(address) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
      const page = await context.newPage()
      const cdp = await context.newCDPSession(page)
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 })
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      const kinds = new Map()
      const bytes = { total: 0, script: 0, requests: 0 }
      cdp.on('Network.responseReceived', ({ requestId, type }) => kinds.set(requestId, type))
      cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
        bytes.requests++
        bytes.total += encodedDataLength
        if (kinds.get(requestId) === 'Script') bytes.script += encodedDataLength
      })
      await page.addInitScript(() => {
        globalThis.seen = { lcp: 0, cls: 0 }
        new PerformanceObserver((list) => list.getEntries().forEach((entry) => (seen.lcp = entry.startTime))).observe({ type: 'largest-contentful-paint', buffered: true })
        new PerformanceObserver((list) => list.getEntries().forEach((entry) => (seen.cls += entry.value))).observe({ type: 'layout-shift', buffered: true })
        // The first moment when a click changes the number.
        const timer = setInterval(() => {
          const button = document.querySelector('#conta')
          if (!button) return
          if (button.textContent !== '0') {
            seen.ready = performance.now()
            clearInterval(timer)
          } else button.click()
        }, 20)
      })
      await page.goto(address, { waitUntil: 'networkidle' })
      await page.waitForFunction(() => seen.ready)
      const seen = await page.evaluate(() => ({ ...globalThis.seen, fcp: performance.getEntriesByName('first-contentful-paint')[0].startTime, font: document.fonts.check('16px Inter') }))
      await context.close()
      return { ...seen, ...bytes }
    }
    for (const address of Object.values(servers)) await visit(address)
    for (let round = 0; round < rounds; round++)
      for (const name of round % 2 ? Object.keys(servers) : Object.keys(servers).toReversed()) samples[name].push(await visit(servers[name]))
    const middle = (list) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)]
    const rows = Object.fromEntries(
      Object.entries({ 'primeiro conteúdo, ms': 'fcp', 'maior conteúdo, ms': 'lcp', 'botão responde, ms': 'ready', 'movimento da página': 'cls', 'JavaScript, bytes': 'script', 'total, bytes': 'total', pedidos: 'requests' }).map(([label, key]) => [
        label,
        Object.fromEntries(Object.keys(servers).map((name) => [name, Math.round(middle(samples[name].map((sample) => sample[key])) * (key === 'cls' ? 10000 : 1)) / (key === 'cls' ? 10000 : 1)])),
      ]),
    )
    rows['build, ms'] = { Tessurix: Math.round(buildTime.Tessurix), 'Next.js': Math.round(buildTime['Next.js']) }
    for (const name of Object.keys(servers)) assert(samples[name].every((sample) => sample.font), name + ' font')
    console.table(rows)
    await writeFile('content-results.json', JSON.stringify({ at: new Date(), node: process.version, cpu: cpus()[0].model, next: version, rounds, network: '1,6 Mbit/s, 150 ms, CPU 4x', rows }, null, 2) + '\n')
  })
} finally {
  await browser.close()
  child.kill()
  await rm(other, { recursive: true, force: true })
  await app.remove()
}
