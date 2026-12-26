// generateStaticParams in layouts, prerender = 'auto' in pages with parameters, and the addresses that nobody listed.
import assert from 'node:assert/strict'
import { rm } from 'node:fs/promises'
import { installedApp } from './tools/installed-app.mjs'
const { app, put, build, serve, remove } = await installedApp('static-params', {})
const rt = (names) => `import { ${names} } from '@tessurix/runtime'\n`
const page = (names, more, body) => rt('h, ' + names) + more + `\nexport default async function Page({ params }: ServerProps) {\n  ${body}\n}\n`
const now = "const vez = String(performance.now())\n  "
try {
  await rm(app + '/src/pages/index.tsx')
  await put('src/pages/_routes.server.ts', "export const site = { origin: 'https://example.com', defaultLocale: 'pt-BR' }\nexport const prerender = 'auto'\nexport const accounts = false\n")
  await put('src/pages/[loja]/_layout.server.tsx', rt('h, type Child') + "export const generateStaticParams = () => [{ loja: 'sul' }, { loja: 'norte' }]\nexport default ({ children }: { children: Child }) => <div>{children}</div>\n")
  // Only the layout lists the addresses.
  await put('src/pages/[loja]/index.server.tsx', page('type ServerProps', '', now + 'return <main id={vez}>Loja {params.loja}</main>'))
  // The page receives the parameters of the layout.
  await put('src/pages/[loja]/item/[id].server.tsx', page('notFound, type ServerProps', "export const generateStaticParams = ({ params }: { params: { loja: string } }) => (params.loja === 'sul' ? [{ id: 'a' }, { id: 'b' }] : [{ id: 'c' }])", now + "if (params.id === 'nada') notFound()\n  return <main id={vez}>{params.loja}/{params.id}</main>"))
  // The layout does not know this parameter.
  await put('src/pages/[loja]/livre/[id].server.tsx', page('type ServerProps', '', 'return <main>{params.id}</main>'))
  await put('src/pages/[loja]/visita.server.tsx', page('cookies, type ServerProps', '', "return <main>{cookies().get('nome') ?? 'sem nome'} {params.loja}</main>"))
  // One address of the list and another one that reads the visitor.
  await put('src/pages/misto/[id].server.tsx', page('cookies, type ServerProps', "export const generateStaticParams = () => [{ id: 'fixo' }]", "return <main>{params.id === 'fixo' ? 'fixo' : cookies().get('nome') ?? 'sem nome'}</main>"))
  await put('src/pages/so/[id].server.tsx', page('type ServerProps', "export const dynamicParams = false\nexport const generateStaticParams = () => [{ id: 'um' }]", 'return <main>{params.id}</main>'))
  await put('src/pages/so-visita/[id].server.tsx', page('cookies, type ServerProps', "export const dynamicParams = false\nexport const generateStaticParams = () => [{ id: 'um' }]", "return <main>{params.id} {cookies().get('nome') ?? 'sem nome'}</main>"))
  await put('src/pages/depois/[id].server.tsx', page('type ServerProps', 'export const generateStaticParams = () => []', now + 'return <main id={vez}>{params.id}</main>'))
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  const shown = Object.fromEntries([...made.stdout.matchAll(/^([○ƒ◐]) (\/\S*)/gm)].map(([, sign, path]) => [path, sign]))
  assert.deepEqual(shown, { '/[loja]': '○', '/[loja]/item/[id]': '○', '/[loja]/livre/[id]': 'ƒ', '/[loja]/visita': 'ƒ', '/misto/[id]': '○', '/so/[id]': '○', '/so-visita/[id]': 'ƒ', '/depois/[id]': '○' }, made.stdout)
  await serve('start', async (base, log) => {
    const get = async (path, cookie) => {
      const answer = await fetch(base + path, { headers: cookie ? { cookie } : {} })
      return [answer.status, /<main[^>]*>(.*?)<\/main>/s.exec((await answer.text()).replaceAll('<!--sep-->', ''))?.[0]]
    }
    const text = async (...args) => (await get(...args)).map((part) => (typeof part === 'string' ? part.replace(/<[^>]*>/g, '') : part))
    // Made in the build, and on the first visit when nobody listed it.
    for (const path of ['/sul', '/norte/item/c', '/leste', '/sul/item/z', '/depois/x']) {
      const first = await get(path)
      assert.equal(first[0], 200, path + log())
      assert.deepEqual(await get(path), first, path)
    }
    assert.deepEqual(await text('/sul/item/b'), [200, 'sul/b'])
    assert.deepEqual(await text('/leste/item/z'), [200, 'leste/z'])
    assert.equal((await get('/sul/item/nada'))[0], 404)
    assert.deepEqual(await text('/sul/livre/7'), [200, '7'])
    assert.deepEqual(await text('/sul/visita', 'nome=Ana'), [200, 'Ana sul'])
    assert.deepEqual(await text('/misto/fixo', 'nome=Ana'), [200, 'fixo'])
    for (const name of ['Ana', 'Bia']) assert.deepEqual(await text('/misto/outro', 'nome=' + name), [200, name])
    assert.deepEqual(await text('/misto/fixo'), [200, 'fixo'])
    assert.deepEqual(await text('/so/um'), [200, 'um'])
    assert.equal((await get('/so/dois'))[0], 404)
    assert.deepEqual(await text('/so-visita/um', 'nome=Ana'), [200, 'um Ana'])
    assert.equal((await get('/so-visita/dois'))[0], 404)
    assert.doesNotMatch(log(), /needs a request/)
  })
  await serve('dev', async (base, log) => {
    const status = async (path) => (await fetch(base + path)).status
    assert.deepEqual([await status('/sul'), await status('/leste'), await status('/misto/outro'), await status('/so/um'), await status('/so/dois')], [200, 200, 200, 200, 404], log())
  })
  console.log('Static parameters passed')
} finally {
  await remove()
}
