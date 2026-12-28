// tessurix dev builds each page in its first visit, inside the server that is already running.
import assert from 'node:assert/strict'
import { readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { installedApp } from './tools/installed-app.mjs'

const { app, put, serve, remove } = await installedApp('dev-pages')
const until = async (what, ask) => {
  for (let n = 0; n < 200; n++) {
    if (await ask()) return
    await sleep(100)
  }
  throw Error('It did not happen: ' + what)
}
try {
  await rm(join(app, 'src/pages'), { recursive: true, force: true })
  const page = (text, extra = '', before = '') => `import { h } from '@tessurix/runtime'\n${before}\n${extra}\nexport default function Page() {\n  return <p>${text}</p>\n}\n`
  await put('src/store.server.ts', `export const notes: string[] = []\n`)
  await put('src/pages/_routes.server.ts', `export const site = { origin: 'https://exemplo.com', title: 'Notas' }\n`)
  await put('src/pages/_layout.server.tsx', `import { h, type LayoutProps } from '@tessurix/runtime'\nexport default function Layout({ children }: LayoutProps) {\n  return <main data-site="notas">{children}</main>\n}\n`)
  await put('src/pages/index.server.tsx', page('Início'))
  await put('src/pages/notas.server.tsx', page("{notes.join(', ') || 'vazio'}", '', `import { notes } from '../store.server.js'`))
  await put('src/pages/api/notas.server.ts', `import { notes } from '../../store.server.js'
export async function POST(request: Request) {
  notes.push(((await request.json()) as { texto: string }).texto)
  return Response.json({ total: notes.length })
}
`)
  await put('src/pages/secreta.server.tsx', page('Secreta', `export const metadata = { robots: 'noindex' }`))
  await put('src/pages/blog/[slug].server.tsx', `import { h } from '@tessurix/runtime'
export const generateStaticParams = () => [{ slug: 'um' }, { slug: 'dois' }]
export default function Post({ params }: { params: { slug: string } }) {
  return <p>Texto {params.slug}</p>
}
`)
  await put('src/pages/quebrada.server.tsx', page('Nunca', '', `import { nada } from '../nao-existe.js'\nconsole.log(nada)`))
  await serve('dev', async (base, log) => {
    const get = async (path, options) => {
      const response = await fetch(base + path, options)
      return { status: response.status, text: await response.text() }
    }
    /** The pages that are built in the version in use. */
    const built = async () => {
      const id = /Atualizado (\S+)/.exec(log().split('\n').findLast((line) => line.startsWith('Atualizado ')))[1]
      const folder = join(app, '.tessurix-releases', id, '.tessurix')
      const names = await readdir(folder)
      return JSON.parse(await readFile(join(folder, 'routes.json'), 'utf8')).filter(({ id }) => names.includes(id + '.mjs')).map(({ file }) => file).sort()
    }
    assert.deepEqual(await built(), ['_routes.server.ts'], 'no page is ready before the first visit')
    // Only on the screen, a link builds nothing.
    assert.equal((await get('/notas', { headers: { 'x-tessurix-prefetch': 'full' } })).status, 204)
    assert.deepEqual(await built(), ['_routes.server.ts'])

    assert.match((await get('/')).text, /<main data-site="notas"[^>]*>.*Início/s)
    assert.deepEqual(await built(), ['_routes.server.ts', 'index.server.tsx'])

    // The body arrives at a handler that was not built, and the memory of the server is the same for the pages that open later.
    const sent = await get('/api/notas', { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ texto: 'leite' }) })
    assert.deepEqual([sent.status, sent.text], [200, '{"total":1}'])
    assert.match((await get('/notas')).text, /leite/)
    assert.match((await get('/')).text, /Início/)
    assert.match((await get('/notas')).text, /leite/, 'opening a page restarts nothing')

    // Many visits at once build it one time.
    const many = await Promise.all(Array.from({ length: 8 }, () => get('/blog/um')))
    assert.ok(many.every(({ status, text }) => status === 200 && /Texto\D*um/.test(text)))

    // Only who opens it sees the error of a page.
    const broken = await get('/quebrada')
    assert.equal(broken.status, 500)
    assert.match(broken.text, /A compilação falhou/)
    assert.match(broken.text, /nao-existe/)
    assert.equal((await get('/')).status, 200)
    assert.equal((await get('/quebrada')).status, 500, 'the second visit tells it again')

    const lost = await get('/nada')
    assert.equal(lost.status, 404)
    assert.match(lost.text, /data-site="notas"/, 'the layout stays around the page that says that nothing was found')

    await put('src/pages/quebrada.server.tsx', page('Agora sim'))
    await until('the page works after the edit', async () => /Agora sim/.test((await get('/quebrada')).text))
    // The edit already brought the pages in use, and not the other ones.
    const now = await built()
    assert.ok(now.includes('index.server.tsx') && now.includes('notas.server.tsx'), now.join())
    assert.ok(!now.includes('secreta.server.tsx'))

    // The map of the site needs what each page says, so it opens all of them.
    const map = (await get('/sitemap.xml')).text
    for (const path of ['', 'notas', 'blog/um', 'blog/dois', 'quebrada']) assert.ok(map.includes('<loc>https://exemplo.com/' + path + '</loc>'), path + ' in ' + map)
    assert.ok(!map.includes('secreta'))
  })
  console.log('OK pages of development: first visit, memory, errors, not found and the map of the site')
} finally {
  await remove()
}
