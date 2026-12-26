// The small helpers of the browser and the place for files: the functions, the conversion from the packages of React, and both with signals.
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { acceptText, matchesAccept } from './dist/drop.js'
import { debounce, parseShortcuts, parseStored, throttle } from './dist/helpers.js'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

{
  const got = []
  const late = debounce((n) => (got.push(n), n * 2), 30)
  assert.deepEqual([late(1), late(2), late.isPending(), late.flush(), late.isPending(), late.flush()], [undefined, undefined, true, 4, false, 4])
  late(3)
  late.cancel()
  late(4)
  await sleep(60)
  assert.deepEqual([got, late.isPending()], [[2, 4], false])
  const some = []
  const often = throttle((n) => some.push(n), 40)
  for (const n of [1, 2, 3]) often(n)
  assert.deepEqual(some, [1])
  await sleep(80)
  assert.deepEqual(some, [1, 3])
  const once = []
  const first = debounce((n) => once.push(n), 20, { leading: true, trailing: false })
  for (const n of [1, 2]) first(n)
  await sleep(50)
  assert.deepEqual(once, [1])
}
assert.deepEqual([parseStored(null, 1), parseStored('undefined', 1), parseStored('{"a":2}', 1), parseStored('x', 1, (text) => text + '!')], [1, undefined, { a: 2 }, 'x!'])
assert.deepEqual(
  parseShortcuts('mod+K, g>h, shift+up').map(({ keys, mod, shift, isSequence }) => [keys, mod, shift, isSequence]),
  [[['k'], true, false, false], [['g', 'h'], false, false, true], [['arrowup'], false, true, false]],
)
assert.deepEqual([acceptText({ 'image/*': ['.png'], 'text/plain': [] }), acceptText({ 'image/*': ['.png'], 'text/plain': [] }, true), acceptText([{ accept: { 'a/b': '.x' } }, { accept: { 'a/b': '.y' } }]), acceptText()], ['image/*,.png,text/plain', '.png,text/plain', 'a/b,.x,.y', undefined])
assert.deepEqual([matchesAccept({ name: 'A.PNG', type: '' }, '.png'), matchesAccept({ name: 'a', type: 'image/webp' }, 'image/*'), matchesAccept({ name: 'a', type: 'image/webp' }, 'image/png,text/plain')], [true, true, false])
{
  const output = new Map([
    ['src/a.client.tsx', "import Dropzone, { useDropzone, type FileRejection } from 'react-dropzone'\nimport { useHotkeys, type Options } from 'react-hotkeys-hook'\n"],
    ['src/b.client.tsx', "import { useInView } from 'react-intersection-observer'\nimport { useDebounce, useMediaQuery } from 'usehooks-ts'\n"],
  ])
  // useDebounce is of an older version, so that package stays.
  assert.deepEqual([...ownPackages(output)].sort(), ['react-dropzone', 'react-hotkeys-hook', 'react-intersection-observer'])
  assert.equal(output.get('src/a.client.tsx'), "import { Dropzone, useDropzone } from '@tessurix/react/drop'\nimport type { FileRejection } from '@tessurix/react/drop'\nimport { useHotkeys } from '@tessurix/react/helpers'\nimport type { ShortcutOptions as Options } from '@tessurix/react/helpers'\n".replaceAll('import type {', 'import type {'))
  assert(output.get('src/b.client.tsx').includes("from 'usehooks-ts'"))
  const old = { zustand: '^4.5.0', swr: '^2.2.0', 'usehooks-ts': '~2.9', 'react-dropzone': '>=11 <13', 'react-hook-form': 'latest', '@tanstack/react-query': '4.36.1 || 5' }
  assert.deepEqual([...sharedPackages('.', old)], ['zustand', 'usehooks-ts'])
}

const { app, root, cli, put, build, serve, remove } = await installedApp('ajudantes-proprios', { '@tessurix/react': '', react: '19.3.1', 'react-dom': '19.3.1', '@types/react': '19.3.4', '@types/react-dom': '19.3.0' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', 'usehooks-ts': '^3', 'use-debounce': '^10', 'react-intersection-observer': '^10', 'react-hotkeys-hook': '^5', 'react-dropzone': '^14' } }),
  'components/tela.tsx': `"use client"
import { useRef, useState } from "react"
import { useDropzone, type FileRejection } from "react-dropzone"
import { useHotkeys } from "react-hotkeys-hook"
import { useInView } from "react-intersection-observer"
import { useDebouncedCallback } from "use-debounce"
import { useLocalStorage, useMediaQuery, useOnClickOutside, useWindowSize } from "usehooks-ts"
export function Tela() {
  const [cor, setCor, tira] = useLocalStorage("cor", "azul")
  const larga = useMediaQuery("(min-width: 600px)")
  const { width } = useWindowSize()
  const [busca, setBusca] = useState("")
  const [vezes, setVezes] = useState(0)
  const procura = useDebouncedCallback((texto: string) => { setBusca(texto); setVezes((n) => n + 1) }, 150)
  const [aberto, setAberto] = useState(false)
  useHotkeys("mod+k", () => setAberto(true), { preventDefault: true })
  const caixa = useRef<HTMLDivElement>(null)
  useOnClickOutside(caixa, () => setAberto(false))
  const { ref, inView } = useInView({ triggerOnce: true })
  const [erros, setErros] = useState("")
  const { getRootProps, getInputProps, acceptedFiles, isDragActive } = useDropzone({ accept: { "text/*": [".txt"] }, onDropRejected: (ruins: FileRejection[]) => setErros(ruins.map(({ file, errors }) => file.name + " " + errors[0]!.code).join()) })
  return <><p id="cor">{cor}</p><button id="verde" onClick={() => setCor("verde")}>verde</button><button id="tira" onClick={tira}>tirar</button>
    <p id="larga">{larga ? "larga" : "estreita"} {width}</p><input id="busca" onChange={(e) => procura(e.target.value)} /><p id="achado">{busca} {vezes}</p>
    <div id="caixa" ref={caixa}>{aberto ? "aberto" : "fechado"}</div>
    <div {...getRootProps({ id: "solta" })}><input {...getInputProps({ id: "arquivo" })} /><p id="arquivos">{isDragActive ? "solte" : acceptedFiles.map((f) => f.name).join()}</p></div><p id="erros">{erros}</p>
    <div style={{ height: 3000 }} /><p id="vista" ref={ref}>{inView ? "visto" : "escondido"}</p></>
}`,
  'app/layout.tsx': `export const metadata = { title: "Tela" }
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }`,
  'app/page.tsx': `import { Tela } from "@/components/tela"
export default function Home() { return <main><h1>Tela</h1><Tela /></main> }`,
}
const browser = await launchBrowser()
/** The same visit in React and with signals. */
const visit = async (address, log) => {
  const errors = []
  const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 800, height: 600 } })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => /error|warning/.test(message.type()) && !/favicon\.ico/.test(message.location().url) && errors.push(message.text()))
  const text = (id, wanted) => page.waitForFunction(([id, wanted]) => (document.getElementById(id)?.textContent ?? '').trim() === wanted, [id, wanted]).catch(async () => assert.fail(id + ': ' + wanted + ' ≠ ' + (await page.locator('#' + id).textContent({ timeout: 100 }).catch(() => 'nothing')) + '\n' + errors.join('\n') + log()))
  const open = async () => {
    await page.goto(address)
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  }
  // The server does not know the browser, so it draws the first values.
  const html = await (await fetch(address)).text()
  assert.match(html.replaceAll('<!-- -->', ''), /id="cor">azul<.*id="larga">estreita/s)
  await open()
  await text('cor', 'azul')
  await text('larga', 'larga 800')
  await page.click('#verde')
  await text('cor', 'verde')
  await open()
  await text('cor', 'verde')
  await page.setViewportSize({ width: 500, height: 600 })
  await text('larga', 'estreita 500')
  await page.click('#tira')
  await text('cor', 'azul')

  await page.locator('#busca').pressSequentially('mesa', { delay: 10 })
  await text('achado', 'mesa 1')
  // Not while the visitor writes.
  await page.keyboard.press('ControlOrMeta+k')
  await text('caixa', 'fechado')
  await page.click('h1')
  await page.keyboard.press('ControlOrMeta+k')
  await text('caixa', 'aberto')
  await page.click('#caixa')
  await text('caixa', 'aberto')
  await page.click('h1')
  await text('caixa', 'fechado')

  const drag = (type, ...names) =>
    page.evaluate(
      ([type, names]) => {
        const data = new DataTransfer()
        for (const name of names) data.items.add(new File(['oi'], name, { type: name.endsWith('txt') ? 'text/plain' : 'image/png' }))
        document.querySelector('#solta').dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }))
      },
      [type, names],
    )
  await drag('dragenter', 'a.txt')
  await text('arquivos', 'solte')
  await drag('drop', 'a.txt', 'b.png')
  await text('arquivos', 'a.txt')
  await text('erros', 'b.png file-invalid-type')
  await page.setInputFiles('#arquivo', { name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from('oi') })
  await text('arquivos', 'c.txt')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#solta')])
  assert.equal(chooser.isMultiple(), true)
  await chooser.setFiles({ name: 'd.txt', mimeType: 'text/plain', buffer: Buffer.from('oi') })
  await text('arquivos', 'd.txt')

  await text('vista', 'escondido')
  await page.locator('#vista').scrollIntoViewIfNeeded()
  await text('vista', 'visto')
  await page.evaluate(() => scrollTo(0, 0))
  await text('vista', 'visto')
  assert.deepEqual(errors, [], log())
  await context.close()
}
try {
  const next = join(root, 'next')
  for (const [path, text] of Object.entries(project)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  const empty = async () => {
    for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  }
  await empty()
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  assert.deepEqual(Object.keys(dependencies).filter((name) => /hook|debounce|observer|dropzone/.test(name)), [])
  let made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + (await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')))
  await serve('start', visit)
  await serve('dev', visit)

  // The same with signals.
  await empty()
  await put('src/style.css', "@import 'tailwindcss';\n")
  await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import Tela from './tela.client.js'
export default function Home() { return <main><h1>Tela</h1><Tela /></main> }`)
  await put('src/pages/tela.client.tsx', `import { effect, h, signal } from '@tessurix/runtime'
import { useDrop } from '@tessurix/runtime/drop'
import { useClickOutside, useDebounced, useInView, useMedia, useShortcut, useStored, useWindowSize } from '@tessurix/runtime/helpers'
export default function Tela() {
  const cor = useStored('cor', 'azul')
  const larga = useMedia('(min-width: 600px)')
  const janela = useWindowSize()
  const digitado = signal('')
  const busca = useDebounced(digitado, 150)
  const vezes = signal(0)
  effect(() => void busca.subscribe((texto) => texto && vezes.set(vezes.get() + 1)))
  const aberto = signal(false)
  useShortcut('mod+k', () => aberto.set(true), { preventDefault: true })
  const { ref, inView } = useInView({ once: true })
  const erros = signal('')
  const { state, root, input } = useDrop({ accept: { 'text/*': ['.txt'] }, onDropRejected: (ruins) => erros.set(ruins.map(({ file, errors }) => file.name + ' ' + errors[0]!.code).join()) })
  return <div><p id="cor">{cor}</p><button id="verde" onClick={() => cor.set('verde')}>verde</button><button id="tira" onClick={cor.remove}>tirar</button>
    <p id="larga">{larga.bind((sim) => (sim ? 'larga' : 'estreita'))} {janela.bind(({ width }) => width)}</p><input id="busca" onInput={(e) => digitado.set((e.currentTarget as HTMLInputElement).value)} /><p id="achado">{busca} {vezes}</p>
    <div id="caixa" ref={useClickOutside(() => aberto.set(false))}>{aberto.bind((sim) => (sim ? 'aberto' : 'fechado'))}</div>
    <div {...root} id="solta"><input {...input} id="arquivo" /><p id="arquivos">{state.bind(({ isDragActive, acceptedFiles }) => (isDragActive ? 'solte' : acceptedFiles.map((f) => f.name).join()))}</p></div><p id="erros">{erros}</p>
    <div style="height: 3000px" /><p id="vista" ref={ref}>{inView.bind((sim) => (sim ? 'visto' : 'escondido'))}</p></div>
}`)
  made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit)
  await serve('dev', visit)
} finally {
  await browser.close()
  await remove()
}
console.log('Small helpers and the place for files, in React and with signals, passed')
