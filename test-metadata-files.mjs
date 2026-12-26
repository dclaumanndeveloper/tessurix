// _sitemap.server.ts, _robots.server.ts and _manifest.server.ts, written by hand and by migrate-next.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { installedApp } from './tools/installed-app.mjs'

const rt = (names) => `import { ${names} } from '@tessurix/runtime'\n`
const page = rt('h') + 'export const prerender = true\nexport default () => <h1>Início</h1>\n'
const has = (text, ...parts) => parts.forEach((part) => assert(text.includes(part), part + '\n' + text))
const read = async (base, path, status = 200) => {
  const answer = await fetch(base + path)
  assert.equal(answer.status, status, path)
  return { text: await answer.text(), type: answer.headers.get('content-type'), cache: answer.headers.get('x-tessurix-cache') }
}

// ---------- Written by hand ----------
const site = await installedApp('arquivos', {})
try {
  const { put, build, serve } = site
  await rm(join(site.app, 'src/pages/index.tsx'), { force: true })
  const config = (more = '') => put('src/pages/_routes.server.ts', `export const basePath = '/loja'\nexport const site = { origin: 'https://site.example', ${more} }\n`)
  await config()
  await put('src/pages/index.server.tsx', page)
  await put('src/pages/fixa.server.tsx', page)
  await put('src/pages/(app)/_sitemap.server.ts', rt('type Sitemap') + `export default async function sitemap(): Promise<Sitemap> {
  return [{ path: '/fixa', lastModified: new Date(0), alternates: { languages: { en: 'https://site.example/en' } } }, { url: 'https://outro.example/a?b=1&c=2', images: ['https://cdn.example/1.png', '/2.png'] }]
}
`)
  await put('src/pages/produtos/_sitemap.server.ts', rt('type Sitemap') + `export const revalidate = 60
export const generateSitemaps = async () => [{ id: 0 }, { id: 1 }]
export default ({ id }: { id: number }): Sitemap => (id === 0 ? [{ path: '/produtos/zero' }] : [{ path: '/produtos/' + (id + 1) }])
`)
  await put('src/pages/agora/_sitemap.server.ts', rt('type Sitemap, headers') + `export const prerender = false
export default (): Sitemap => [{ path: '/agora/' + headers().get('x-parte') }]
`)
  await put('src/pages/_robots.server.ts', rt('type Robots') + `export default (): Robots => ({ rules: { userAgent: '*', allow: '/', disallow: '/fechado' }, sitemap: 'https://site.example/loja/sitemap.xml' })\n`)
  await put('src/pages/_manifest.server.ts', rt('type WebManifest') + `export default (): WebManifest => ({ name: 'Loja', start_url: '/', display: 'standalone', icons: [{ src: '/i.png', sizes: '192x192', type: 'image/png' }] })\n`)
  let done = build()
  assert.equal(done.status, 0, done.stdout + done.stderr)
  await serve('start', async (base) => {
    const map = await read(base, '/loja/sitemap.xml')
    assert.match(map.type, /^application\/xml/)
    assert.equal(map.cache, 'SSG')
    has(map.text, '<loc>https://site.example/loja/fixa</loc><lastmod>1970-01-01T00:00:00.000Z</lastmod>', 'hreflang="en" href="https://site.example/en"', '<loc>https://outro.example/a?b=1&amp;c=2</loc>', '<image:loc>https://cdn.example/1.png</image:loc>', '<image:loc>https://site.example/loja/2.png</image:loc>')
    // Only what the file says.
    assert.equal(map.text.match(/<url>/g).length, 2)
    has((await read(base, '/loja/produtos/sitemap/0.xml')).text, '/loja/produtos/zero</loc>')
    has((await read(base, '/loja/produtos/sitemap/1.xml')).text, '/loja/produtos/2</loc>')
    await read(base, '/loja/produtos/sitemap/2.xml', 404)
    await read(base, '/loja/produtos/sitemap/1', 404)
    await read(base, '/loja/produtos/sitemap.xml', 404)
    for (const part of ['a', 'b']) has(await (await fetch(base + '/loja/agora/sitemap.xml', { headers: { 'x-parte': part } })).text(), '/loja/agora/' + part + '</loc>')
    const robots = await read(base, '/loja/robots.txt')
    assert.match(robots.type, /^text\/plain/)
    assert.equal(robots.text, 'User-agent: *\nAllow: /\nDisallow: /fechado\nSitemap: https://site.example/loja/sitemap.xml\n')
    const manifest = await read(base, '/loja/manifest.webmanifest')
    assert.match(manifest.type, /^application\/manifest\+json/)
    assert.deepEqual(JSON.parse(manifest.text), { name: 'Loja', start_url: '/loja', display: 'standalone', icons: [{ src: '/loja/i.png', sizes: '192x192', type: 'image/png' }] })
    has((await read(base, '/loja')).text, '<link data-tx-head rel="manifest" href="/loja/manifest.webmanifest">')
  })
  // Two places for the same thing.
  await config("robots: { host: 'x' }")
  done = build()
  if (done.status === 0) await assert.rejects(serve('start', async () => {}), /not both/)
  else assert.match(done.stdout + done.stderr, /not both/)
  await config()
  // Files of public/ take the place of the generated ones.
  for (const path of ['(app)/_sitemap', '_robots', '_manifest', 'produtos/_sitemap', 'agora/_sitemap']) await rm(join(site.app, 'src/pages', path + '.server.ts'))
  await put('public/robots.txt', 'User-agent: *\nDisallow: /tudo\n')
  await put('public/sitemap.xml', '<urlset/>')
  done = build()
  assert.equal(done.status, 0, done.stdout + done.stderr)
  await serve('start', async (base) => {
    assert.equal((await read(base, '/loja/robots.txt')).text, 'User-agent: *\nDisallow: /tudo\n')
    assert.equal((await read(base, '/loja/sitemap.xml')).text, '<urlset/>')
  })
  await put('src/pages/blog/_robots.server.ts', 'export default () => ({})\n')
  done = build()
  assert.match(done.stdout + done.stderr, /só vale na raiz/)
} finally {
  await site.remove()
}

// ---------- From Next.js ----------
const layout = `export const metadata = { title: 'Loja' }
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }
`
const base = { 'package.json': '{"name":"x","dependencies":{"next":"16.0.0","react":"19.0.0","react-dom":"19.0.0"}}', 'tsconfig.json': '{"compilerOptions":{"paths":{"@/*":["./*"]}}}', 'app/layout.tsx': layout, 'app/page.tsx': 'export default function Page() { return <h1>Oi</h1> }\n' }
async function migrated(name, files, check) {
  const next = await mkdtemp(join(tmpdir(), 'tessurix-next-arquivos-'))
  const made = await installedApp(name, {})
  try {
    for (const [path, text] of Object.entries({ ...base, ...files })) {
      await mkdir(dirname(join(next, path)), { recursive: true })
      await writeFile(join(next, path), text)
    }
    await rm(join(made.app, 'src/pages/index.tsx'), { force: true })
    const done = spawnSync(process.execPath, [made.cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: made.app, encoding: 'utf8' })
    assert.equal(done.status, 0, done.stderr)
    const file = (path) => readFile(join(made.app, path), 'utf8')
    if (process.env.SHOW) for (const path of process.env.SHOW.split(',')) console.log('=== ' + path + '\n' + (await file(path).catch(() => '-')))
    const report = await file('MIGRACAO-NEXT.md')
    assert.doesNotMatch(report, /sitemap|robots|manifest/)
    const built = made.build()
    assert.equal(built.status, 0, built.stdout + built.stderr + report)
    await made.serve('start', (address) => check(address, file))
  } finally {
    await made.remove()
    await rm(next, { recursive: true, force: true })
  }
}
await migrated('next-codigo', {
  'lib/produtos.ts': `export const produtos = async () => [{ id: 'a', em: new Date(0) }, { id: 'b', em: new Date(0) }]\n`,
  'app/sitemap.ts': `import type { MetadataRoute } from 'next'
import { produtos } from '@/lib/produtos'
const base = process.env.NEXT_PUBLIC_URL ?? 'https://site.example'
export const revalidate = 3600
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const itens = (await produtos()).map(({ id, em }) => ({ url: \`\${base}/p/\${id}\`, lastModified: em, changeFrequency: 'weekly' as const, priority: 0.8 }))
  return [{ url: base, lastModified: '2026-01-02', alternates: { languages: { en: base + '/en' } } }, ...itens]
}
`,
  'app/loja/sitemap.ts': `import type { MetadataRoute } from 'next'
export async function generateSitemaps() { return [{ id: 0 }, { id: 1 }] }
export default async function sitemap({ id }: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const numero = Number(await id)
  return [{ url: 'https://site.example/loja/' + numero * 10 }]
}
`,
  'app/vivo/sitemap.ts': `import { headers } from 'next/headers'
export default async function sitemap() { return [{ url: 'https://' + (await headers()).get('x-parte') + '.example/' }] }
`,
  'app/robots.ts': `import { type MetadataRoute } from 'next'
export default function robots(): MetadataRoute.Robots { return { rules: [{ userAgent: 'Googlebot', allow: ['/'] }, { userAgent: ['A', 'B'], disallow: '/x' }], sitemap: 'https://site.example/sitemap.xml', host: 'https://site.example' } }
`,
  'app/manifest.ts': `import type { MetadataRoute } from 'next'
export default function manifest(): MetadataRoute.Manifest { return { name: 'Loja', short_name: 'L', start_url: '/', display: 'standalone', icons: [{ src: '/icone.png', sizes: 'any', type: 'image/png', purpose: 'maskable' }] } }
`,
}, async (address, file) => {
  has(await file('src/pages/_sitemap.server.ts'), "import { type Sitemap } from '@tessurix/runtime'", 'Promise<Sitemap>', 'export const revalidate = 3600')
  has(await file('src/pages/loja/_sitemap.server.ts'), '{ id: string }')
  has((await read(address, '/sitemap.xml')).text, '<loc>https://site.example/</loc><lastmod>2026-01-02T00:00:00.000Z</lastmod>', '<loc>https://site.example/p/b</loc>', '<changefreq>weekly</changefreq><priority>0.8</priority>')
  has((await read(address, '/loja/sitemap/1.xml')).text, '<loc>https://site.example/loja/10</loc>')
  has(await (await fetch(address + '/vivo/sitemap.xml', { headers: { 'x-parte': 'zona' } })).text(), '<loc>https://zona.example/</loc>')
  assert.equal((await read(address, '/robots.txt')).text, 'User-agent: Googlebot\nAllow: /\n\nUser-agent: A\nDisallow: /x\n\nUser-agent: B\nDisallow: /x\nHost: https://site.example\nSitemap: https://site.example/sitemap.xml\n')
  assert.equal(JSON.parse((await read(address, '/manifest.webmanifest')).text).short_name, 'L')
  has((await read(address, '/')).text, 'rel="manifest" href="/manifest.webmanifest"')
})
await migrated('next-fixos', { 'app/robots.txt': 'User-agent: *\nAllow: /\n', 'app/(site)/blog/sitemap.xml': '<urlset/>', 'app/manifest.json': '{"name":"Fixo"}' }, async (address) => {
  assert.equal((await read(address, '/robots.txt')).text, 'User-agent: *\nAllow: /\n')
  assert.equal((await read(address, '/blog/sitemap.xml')).text, '<urlset/>')
  assert.equal(JSON.parse((await read(address, '/manifest.json')).text).name, 'Fixo')
  has((await read(address, '/')).text, 'rel="manifest" href="/manifest.json"')
})
console.log('OK sitemap, robots and manifest as files, by hand and from Next.js')
