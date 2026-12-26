// tessurix build --export: the whole site as files, for any static host.
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { dirname, join, resolve, sep } from 'node:path'
import { createApplication } from '../application.mjs'
import { pathname } from './patterns.mjs'
import { shown, siteOf } from './i18n.mjs'
import { basePath, trailingSlash } from './base.mjs'

const target = resolve(process.argv[2])
const mark = join(target, '.tessurix-export')
const exists = (path) => stat(path).then(() => true, () => false)
if ((await exists(target)) && !(await exists(mark)))
  throw Error('A pasta ' + target + ' já existe e não foi criada por --export. Escolha outra ou apague-a.')

const manifest = JSON.parse(await readFile('.tessurix/routes.json', 'utf8'))
const problems = []
const pages = new Map()
const files = new Map([['/style.css', 'style.css']])
for (const route of manifest) {
  const address = '/' + route.segments.join('/').replace(/:[?*]*([\w-]+)/g, '[$1]')
  if (route.kind === 'middleware') problems.push('_middleware.server.ts precisa de um servidor')
  if (!['page', 'api', 'config'].includes(route.kind)) continue
  const { page } = await import('../.tessurix/' + route.id + '.mjs')
  const open = route.segments.some((part) => part.startsWith(':'))
  if (route.kind === 'config') {
    siteOf(page)
    if (page.i18n?.domains?.length) problems.push('i18n.domains precisa de um servidor')
    if (page.i18n?.prefix === 'never') problems.push("i18n.prefix: 'never' precisa de um servidor")
    if (page.i18n && page.i18n.detect !== false) console.warn('A escolha do idioma na primeira visita precisa de um servidor: a página inicial abre no idioma padrão.')
    if (page.images?.remote?.length) problems.push('images.remote precisa de um servidor')
    if (page.protectedPaths?.length) problems.push('protectedPaths precisa de um servidor')
    for (const name of ['redirects', 'rewrites', 'headers'])
      if (page[name]) console.warn('Configure ' + name + ' na hospedagem: arquivos estáticos não têm essas regras.')
  } else if (route.kind === 'api') {
    if (route.entries) for (const { path } of route.entries) files.set(path, decodeURIComponent(path.slice(1)))
    if (!route.entries?.length) problems.push(address + ': um handler só é exportado com GET e prerender = true ou generateStaticParams')
  } else {
    if (page.actions) problems.push(address + ': ações precisam de um servidor')
    if (route.static || route.entries) for (const path of route.entries?.map((entry) => entry.path) ?? [pathname(route.segments, {})]) pages.set(path, route)
    else if (!route.serverOnly && !open && !page.identity && !page.exists) pages.set(pathname(route.segments, {}), route)
    else problems.push(address + (open ? ': exporte generateStaticParams' : ': exporte prerender = true'))
  }
}
if (problems.length) throw Error('Não é possível exportar:\n- ' + [...new Set(problems)].join('\n- '))

const server = await createApplication()
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port + basePath()
const read = async (path, expected = 200) => {
  const answer = await fetch(base + path, { redirect: 'manual' })
  if (answer.status !== expected) throw Error(path + ' respondeu ' + answer.status)
  const body = Buffer.from(await answer.arrayBuffer())
  if (body.includes('action="?_action=tx-') || body.includes('{&quot;$&quot;:&quot;Action&quot;')) throw Error(path + ': formAction() e clientAction() precisam de um servidor')
  return { body, policy: answer.headers.get('content-security-policy') }
}
if (await exists(target)) await rm(target, { recursive: true })
async function put(name, body) {
  const path = resolve(target, name)
  if (!path.startsWith(target + sep)) throw Error('Endereço inválido: ' + name)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, body)
}
await put('.tessurix-export', '')
/** A static host does not send the headers of Tessurix, so the policy goes in the document. */
const document = ({ body, policy }) =>
  body
    .toString()
    .replace(
      '<meta charset="utf-8">',
      () =>
        '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
        policy.replace(/;? ?frame-ancestors[^;]*/, '').replaceAll('"', '&quot;') +
        '">',
    )
try {
  for (const path of [...pages.keys()].map(shown))
    await put(
      path === '/' ? 'index.html' : decodeURIComponent(path.slice(1)) + (trailingSlash() ? '/index.html' : '.html'),
      document(await read(trailingSlash() && path !== '/' ? path + '/' : path)),
    )
  const missing = await fetch(base + '/tessurix-pagina-inexistente')
  if (missing.status === 404)
    await put(
      '404.html',
      document({ body: Buffer.from(await missing.arrayBuffer()), policy: missing.headers.get('content-security-policy') }),
    )
  for (const [path, name] of files) await put(name, (await read(path)).body)
  for (const path of server.publicFiles()) await put(decodeURIComponent(path.slice(1)), (await read(path)).body)
} finally {
  await server.drain()
}
console.log(pages.size + ' páginas exportadas para ' + target)
