// The packages with one function each: classes, events, limits, cookies, sizes, dates, colors. In a converted project, with the versions of today and with older ones.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'
import { smallClassics, smallOwn, smallSince } from './tools/next-small.mjs'

const placeOf = (place, kind) => place.replace('@tessurix/runtime/', kind + '/').replace('@tessurix/react/', kind + '/react/')
{
  // Every name of the table is in its module, as a value or as a type.
  const tables = [...Object.values(smallOwn), ...Object.values(smallClassics).flatMap((list) => list.map(([, table]) => table))]
  const modules = new Map()
  for (const [name, [place, other]] of tables.flatMap((table) => Object.entries(table))) {
    if (!modules.has(place)) {
      const values = await import(pathToFileURL(placeOf(place, 'dist') + '.js').href)
      let text = await readFile(placeOf(place, 'src') + '.ts', 'utf8')
      const all = /^export (?:type )?\* from '(.*)\.js'/m.exec(text)?.[1]
      if (all) text += await readFile(join(dirname(placeOf(place, 'src')), all + '.ts'), 'utf8')
      modules.set(place, { values, text })
    }
    const { values, text } = modules.get(place)
    const wanted = other ?? name
    assert.ok(wanted in values || new RegExp(`^export (declare )?(type|interface|namespace|class) ${wanted}\\b|^export type \\{[^}]*\\b${wanted}\\b`, 'm').test(text), `${place}: ${wanted}`)
  }
  assert.deepEqual(Object.keys(smallOwn).filter((name) => !name.includes('/') && smallSince[name] === undefined && name !== 'cookie'), [])

  const change = (text, dependencies = {}) => {
    const files = new Map([['a.tsx', text]])
    const gone = ownPackages(files, sharedPackages('.', dependencies), dependencies)
    return [[...gone].sort(), files.get('a.tsx')]
  }
  assert.deepEqual(change("import cn, { type Argument } from 'classnames'\nimport { getCookie, useGetCookie } from 'cookies-next'\nimport * as qs from 'qs'\nimport pt from 'react-timeago/lib/language-strings/pt-br'\nimport { LRUCache } from 'lru-cache'\nqs.parse('')"), [
    ['classnames', 'cookies-next', 'lru-cache', 'qs', 'react-timeago'],
    `import cn from '@tessurix/runtime/small/classnames'
import type { Argument } from '@tessurix/runtime/small/classnames'
import { getCookie } from '@tessurix/runtime/small/cookies-next'
import { useGetCookie } from '@tessurix/react/small/cookies-next'
import * as qs from '@tessurix/runtime/small/qs'
import { pt_br as pt } from '@tessurix/react/small/timeago-strings'
import { LRUCache } from '@tessurix/runtime/small/lru-cache'
qs.parse('')`,
  ])
  const to = (name, version) => /from '(?:@tessurix\/\w+\/small\/)?([^']+)'/.exec(change(`import it from '${name}'`, { [name]: version })[1])[1]
  for (const [name, wanted] of Object.entries({
    'lru-cache': { '^5.1.1': 'lru-cache-classic', '^7.18.3': 'lru-cache-7', '^10.4.3': 'lru-cache', latest: 'lru-cache' },
    'p-retry': { '^4.6.2': 'p-retry-classic', '^7.1.0': 'p-retry' },
    'copy-to-clipboard': { '^3.3.3': 'copy-to-clipboard-classic', '^4.0.0': 'copy-to-clipboard' },
    cookie: { '~0.7.2': 'cookie-classic', '^1.1.1': 'cookie' },
    'query-string': { '^6.0.0': 'query-string', '^7.1.3': 'query-string-classic', '^9.0.0': 'query-string-classic', '^10.0.0': 'query-string' },
    'pretty-bytes': { '^5.6.0': 'pretty-bytes-classic', '^6.1.1': 'pretty-bytes-classic', '^7.0.0': 'pretty-bytes' },
  }))
    for (const [version, file] of Object.entries(wanted)) assert.equal(to(name, version), file, name + ' ' + version)
  // A version with other names, a name that is not here, and require() stay.
  for (const [text, dependencies] of [
    ["import { camelCase } from 'change-case'", { 'change-case': '^4.1.2' }],
    ["import { query } from 'query-string'", {}],
    ["const mitt = require('mitt')", {}],
    ["import * as cn from 'classnames'\ncn('a')", {}],
  ])
    assert.deepEqual(change(text, dependencies), [[], text])
}

const versions = { classnames: '^2', 'tiny-invariant': '^1', 'fast-deep-equal': '^3', 'react-fast-compare': '^3', mitt: '^3', eventemitter3: '^5', 'p-limit': '^7', 'p-retry': '^7', 'change-case': '^5', 'pretty-bytes': '^7', filesize: '^11', 'idb-keyval': '^6', ulid: '^3', '@paralleldrive/cuid2': '^3', cookie: '^1', nookies: '^2', 'cookies-next': '^6', 'universal-cookie': '^8', 'react-cookie': '^8', 'query-string': '^9', qs: '^6', 'copy-to-clipboard': '^3', 'react-copy-to-clipboard': '^5', 'file-saver': '^2', 'reading-time': '^1', 'timeago.js': '^4', 'react-timeago': '^8', 'currency.js': '^2', 'lru-cache': '^11', 'node-cache': '^5', tinycolor2: '^1' }
const { app, root, cli, build, serve, remove } = await installedApp('pacotes', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', strict: true, paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({
    name: 'papelaria',
    scripts: { dev: 'next dev', build: 'next build' },
    dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', ...versions },
    devDependencies: { '@types/qs': '^6', '@types/file-saver': '^2', '@types/tinycolor2': '^1', '@types/react-copy-to-clipboard': '^5' },
  }),
  'lib/contas.ts': `import cx, { type Argument } from "classnames"
import classNames from "classnames/bind"
import invariant from "tiny-invariant"
import isEqual from "fast-deep-equal"
import pLimit from "p-limit"
import pRetry, { AbortError } from "p-retry"
import { camelCase, kebabCase, sentenceCase } from "change-case"
import prettyBytes from "pretty-bytes"
import { filesize } from "filesize"
import { decodeTime, ulid } from "ulid"
import { createId, isCuid } from "@paralleldrive/cuid2"
import { parse as parseCookie } from "cookie"
import queryString from "query-string"
import qs, { type ParsedQs } from "qs"
import readingTime from "reading-time"
import currency from "currency.js"
import { LRUCache } from "lru-cache"
import NodeCache from "node-cache"
import tinycolor from "tinycolor2"
const memoria = new LRUCache<string, number>({ max: 2 }), guardado = new NodeCache({ stdTTL: 60, checkperiod: 0 })
const estilos = classNames.bind({ alto: "a_1", largo: "l_2" }), extra: Argument = { ativo: true, fora: false }
export async function contas(): Promise<string[]> {
  invariant(isEqual({ a: [1] }, { a: [1] }), "iguais")
  const limite = pLimit(2); let juntos = 0, mais = 0, vezes = 0
  await Promise.all([1, 2, 3, 4].map((n) => limite(async () => { mais = Math.max(mais, ++juntos); await new Promise((r) => setTimeout(r, 5)); juntos--; return n })))
  const certo = await pRetry(async () => { if (++vezes < 3) throw new Error("de novo"); return "ok" + vezes }, { retries: 3, minTimeout: 1 })
  const parado = await pRetry(async () => { throw new AbortError("chega") }, { retries: 3 }).catch((e: Error) => e.message)
  for (const nome of ["a", "b", "c"]) memoria.set(nome, 1)
  guardado.set("x", { y: 1 })
  const lido: ParsedQs = qs.parse("a[b]=1&c[]=2&c[]=3")
  return [cx("p", extra, ["q"]), estilos("alto", { largo: true }), String(mais), certo, parado, camelCase("olá mundo-novo"), kebabCase("papelCartao"), sentenceCase("vinte_folhas"), prettyBytes(1337), String(filesize(265318)), String(decodeTime(ulid(1000))), String(isCuid(createId())), parseCookie("a=1; b=%20x").b + "|", queryString.stringify({ b: [1, 2], a: "ç" }), JSON.stringify(lido), qs.stringify({ a: { b: 1 } }, { encode: false }), readingTime("um dois ".repeat(300)).text, currency("1.234,50", { decimal: ",", separator: "." }).add(0.1).format({ symbol: "R$ ", decimal: ",", separator: "." }), [...memoria.keys()].join(), JSON.stringify(guardado.get("x")), tinycolor("red").darken(10).toHexString()]
}`,
  'app/layout.tsx': 'export const metadata = { title: "Papelaria" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': `import { cookies } from "next/headers"
import { getCookie, hasCookie } from "cookies-next/server"
import { contas } from "@/lib/contas"
import { Tela } from "@/components/tela"
export default async function Home() {
  const linhas = await contas()
  return <main><ol>{linhas.map((linha, i) => <li key={i}>{linha}</li>)}</ol><p id="servidor">{String(await getCookie("visita", { cookies }))} {String(await hasCookie("nada", { cookies }))}</p><Tela /></main>
}`,
  'app/acoes.ts': `"use server"
import { cookies } from "next/headers"
import { deleteCookie, setCookie } from "cookies-next/server"
export async function marca(valor: string) { await setCookie("marca", { valor }, { cookies, maxAge: 60 }); await deleteCookie("visita", { cookies }); return valor.length }`,
  'components/tela.tsx': `"use client"
import { memo, useEffect, useState } from "react"
import mitt from "mitt"
import EventEmitter from "eventemitter3"
import igual from "react-fast-compare"
import { get, set, update } from "idb-keyval"
import { parseCookies, setCookie as poe } from "nookies"
import { CookiesNextProvider, useReactiveGetCookie, useSetCookie } from "cookies-next/client"
import Cookies from "universal-cookie"
import { CookiesProvider, useCookies } from "react-cookie"
import copy from "copy-to-clipboard"
import { CopyToClipboard } from "react-copy-to-clipboard"
import { saveAs } from "file-saver"
import { format, register } from "timeago.js"
import ptBR from "timeago.js/lib/lang/pt_BR"
import TimeAgo from "react-timeago"
import textos from "react-timeago/lib/language-strings/pt-br"
import buildFormatter from "react-timeago/lib/formatters/buildFormatter"
import { marca } from "@/app/acoes"
register("pt_BR", ptBR)
const formata = buildFormatter(textos)
type Avisos = { novo: number }
const avisos = mitt<Avisos>(), outros = new EventEmitter<{ fim: [string] }>()
let desenhos = 0
const Cartao = memo(function Cartao({ dado }: { dado: { n: number } }) { desenhos++; return <b id="cartao">{dado.n}</b> }, igual)
function Reativo() { const le = useReactiveGetCookie(), poeNext = useSetCookie(); return <p><button id="next" onClick={() => poeNext("next", "é 1")}>next</button><i id="valor-next">{String(le("next"))}</i></p> }
function Preferido() { const [{ tema }, muda] = useCookies(["tema"]); return <p><button id="tema" onClick={() => muda("tema", { cor: "azul" }, { path: "/" })}>tema</button><i id="valor-tema">{JSON.stringify(tema ?? null)}</i></p> }
export function Tela() {
  const [linhas, muda] = useState<string[]>([]), [quando, marcaHora] = useState<number>()
  const junta = (linha: string) => muda((antes) => [...antes, linha])
  useEffect(() => { avisos.on("novo", (n) => junta("mitt " + n)); outros.on("fim", (t) => junta("ee " + t)); marcaHora(Date.now() - 3 * 60000); return () => { avisos.all.clear(); outros.removeAllListeners() } }, [])
  return <CookiesProvider><CookiesNextProvider>
    <button id="tudo" onClick={async () => { avisos.emit("novo", 7); outros.emit("fim", "x"); await set("n", 1); await update<number>("n", (n) => (n ?? 0) + 1); junta("idb " + (await get("n"))); poe(null, "nook", "a b", { path: "/" }); junta("nookies " + parseCookies().nook); const c = new Cookies(null, { path: "/" }); c.set("uni", [1]); junta("uni " + JSON.stringify(c.get("uni"))); junta("acao " + (await marca("quatro"))) }}>tudo</button>
    <button id="copia" onClick={() => junta("copy " + copy("texto copiado"))}>copia</button>
    <CopyToClipboard text="pelo react" onCopy={(texto, deu) => junta("cópia " + texto + " " + deu)}><button id="copia-react">copia</button></CopyToClipboard>
    <button id="salva" onClick={() => saveAs(new Blob(["olá"], { type: "text/plain;charset=utf-8" }), "nota.txt")}>salva</button>
    <Cartao dado={{ n: 1 }} /><i id="desenhos">{desenhos}</i><Reativo /><Preferido />
    <ul>{linhas.map((linha) => <li key={linha}>{linha}</li>)}</ul>
    {quando && <p id="quando">{format(quando, "pt_BR")} · <TimeAgo date={quando} formatter={formata} /></p>}
  </CookiesNextProvider></CookiesProvider>
}`,
}
const old = join(root, 'antigo')
for (const [path, text] of Object.entries(project)) {
  await mkdir(dirname(join(old, path)), { recursive: true })
  await writeFile(join(old, path), text)
}
for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
const said = spawnSync(process.execPath, [cli, 'migrate-next', old, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
assert.equal(said.status, 0, said.stdout + said.stderr)
const { dependencies, devDependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
const left = Object.keys({ ...dependencies, ...devDependencies })
assert.deepEqual(left.filter((name) => name in versions || name.replace('@types/', '') in versions), [])
// An action is closed until the owner of the project says who may call it.
const action = join(app, 'src/pages/api/actions/acoes.server.ts')
const closed = await readFile(action, 'utf8')
assert.match(closed, /authorize: \(\) => false/)
await writeFile(action, closed.replace('authorize: () => false', 'authorize: () => true'))
const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr)

const browser = await launchBrowser()
try {
  await serve('start', async (address) => {
    const context = await browser.newContext()
    await context.addCookies([{ name: 'visita', value: 'sim%20senhor', url: address }])
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
    await page.goto(address)
    assert.deepEqual(await page.locator('ol li').allTextContents(), ['p ativo q', 'a_1 l_2', '2', 'ok3', 'chega', 'oláMundoNovo', 'papel-cartao', 'Vinte folhas', '1.34 kB', '265.32 kB', '1000', 'true', ' x|', 'a=%C3%A7&b=1&b=2', '{"a":{"b":"1"},"c":["2","3"]}', 'a[b]=1', '3 min read', 'R$ 1.234,60', 'c,b', '{"y":1}', '#cc0000'])
    assert.equal(await page.textContent('#servidor'), 'sim senhor false')
    assert.equal(await page.textContent('#quando'), 'há 3 minutos · há 3 minutos')
    const lines = page.locator('ul li')
    const shows = (text) => lines.getByText(text, { exact: true }).waitFor()
    await page.click('#tudo')
    for (const text of ['mitt 7', 'ee x', 'idb 2', 'nookies a b', 'uni [1]', 'acao 6']) await shows(text)
    const cookies = Object.fromEntries((await context.cookies()).map(({ name, value }) => [name, decodeURIComponent(value)]))
    assert.deepEqual([cookies.marca, cookies.nook, cookies.uni, cookies.visita], ['{"valor":"quatro"}', 'a b', '[1]', undefined])
    // The same data in another object does not draw the card again.
    assert.equal(await page.textContent('#desenhos'), '1')
    await page.click('#next')
    await page.click('#tema')
    await page.waitForFunction(() => document.getElementById('valor-tema').textContent === '{"cor":"azul"}')
    assert.match(await page.evaluate(() => document.cookie), /next=%C3%A9%201/)
    await page.click('#copia')
    await shows('copy true')
    await page.click('#copia-react')
    await shows('cópia pelo react true')
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#salva')])
    assert.deepEqual([file.suggestedFilename(), await readFile(await file.path(), 'utf8')], ['nota.txt', 'olá'])
    assert.deepEqual(errors, [])
  })
} finally {
  await browser.close()
  await remove()
}
console.log('The packages with one function each passed')
