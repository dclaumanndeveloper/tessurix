// The notices of sonner and react-hot-toast: the look, the pile, the time, the drag and the keyboard, in a converted project.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { ownPackages } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

{
  const files = new Map([
    ['a.tsx', "import { Toaster as Sonner, toast, type ToasterProps } from 'sonner'\nimport 'sonner/dist/styles.css'\nconst later = () => import('sonner')"],
    ['b.tsx', "import toast, { Toaster, type Toast } from 'react-hot-toast'\nimport { useToaster } from 'react-hot-toast/headless'"],
    ['style.css', '@import "sonner/dist/styles.css";\n@import "tailwindcss";\n'],
  ])
  const before = new Map(files)
  assert.deepEqual([...ownPackages(files)].sort(), ['react-hot-toast', 'sonner'])
  assert.equal(files.get('a.tsx').replace(/\n+/g, '\n'), "import { Toaster as Sonner, toast } from '@tessurix/react/toaster'\nimport type { ToasterProps } from '@tessurix/react/toaster'\nconst later = () => import('@tessurix/react/toaster')")
  assert.equal(files.get('b.tsx'), "import toast from '@tessurix/react/hot-toast'\nimport { Toaster } from '@tessurix/react/hot-toast'\nimport type { Toast } from '@tessurix/react/hot-toast'\nimport { useToaster } from '@tessurix/react/hot-toast'")
  assert.equal(files.get('style.css'), '@import "tailwindcss";\n')
  // Another package shows its notices with the original.
  const kept = new Map(before)
  assert.deepEqual([...ownPackages(kept, new Set(['sonner', 'react-hot-toast']))], [])
  assert.deepEqual(kept, before)
}

const { app, root, cli, build, serve, remove } = await installedApp('avisos', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'pedidos', scripts: { dev: 'next dev', build: 'next build' }, dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', 'next-themes': '^0.4', sonner: '^2', 'react-hot-toast': '^2' } }),
  // The file of shadcn/ui.
  'components/ui/sonner.tsx': `"use client"
import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()
  return <Sonner theme={theme as ToasterProps["theme"]} className="toaster group" style={{ "--normal-bg": "rgb(250, 250, 240)" } as React.CSSProperties} {...props} />
}
export { Toaster }`,
  'components/quente.tsx': '"use client"\nimport { Toaster } from "react-hot-toast"\nexport function Quente() { return <Toaster position="bottom-left" toastOptions={{ success: { duration: 1500 } }} /> }',
  'components/botoes.tsx': `"use client"
import { useState } from "react"
import { toast, useSonner } from "sonner"
import quente from "react-hot-toast"
export function Botoes() {
  const [conta, soma] = useState(0)
  const { toasts } = useSonner()
  const envia = (certo: boolean) => new Promise<{ nome: string }>((sim, nao) => setTimeout(() => (certo ? sim({ nome: "Ana" }) : nao(new Error("sem rede"))), 300))
  return <div>
    <input id="campo" aria-label="Campo" />
    <button id="abre" onClick={() => { soma(conta + 1); toast.success("Pedido " + conta, { description: "Chega amanhã", duration: 60_000 }) }}>Abrir</button>
    <button id="desfaz" onClick={() => toast("Apagado", { id: "apagado", duration: 60_000, action: { label: "Desfazer", onClick: () => soma(100) }, cancel: { label: "Fechar", onClick: () => {} } })}>Apagar</button>
    <button id="curto" onClick={() => toast.info("Some logo", { duration: 1800 })}>Curto</button>
    <button id="certo" onClick={() => toast.promise(envia(true), { loading: "Enviando", success: (dados) => "Oi, " + dados.nome, error: "Falhou" })}>Certo</button>
    <button id="errado" onClick={() => toast.promise(envia(false), { loading: "Enviando", success: "Foi", error: (erro: Error) => ({ message: "Falhou: " + erro.message, duration: 60_000 }) })}>Errado</button>
    <button id="quente" onClick={() => quente.success("Salvo")}>Quente</button>
    <button id="espera" onClick={() => void quente.promise(envia(true), { loading: "Salvando", success: <b>Tudo salvo</b>, error: "Erro" })}>Espera</button>
    <button id="limpa" onClick={() => toast.dismiss()}>Limpar</button>
    <output id="conta">{conta}/{toasts.length}</output>
  </div>
}`,
  'app/layout.tsx':
    'import { Toaster } from "@/components/ui/sonner"\nimport { Quente } from "@/components/quente"\nexport const metadata = { title: "Pedidos" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}<Toaster closeButton richColors toastOptions={{ closeButtonAriaLabel: "Fechar aviso" }} containerAriaLabel="Avisos" /><Quente /></body></html> }',
  'app/page.tsx': 'import { Botoes } from "@/components/botoes"\nexport default function Home() { return <main><h1>Pedidos</h1><Botoes /></main> }',
}
const old = join(root, 'antigo')
for (const [path, text] of Object.entries(project)) {
  await mkdir(dirname(join(old, path)), { recursive: true })
  await writeFile(join(old, path), text)
}
for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
const said = spawnSync(process.execPath, [cli, 'migrate-next', old, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
assert.equal(said.status, 0, said.stdout + said.stderr)
for (const item of await readdir(join(app, 'src'), { recursive: true, withFileTypes: true })) if (item.isFile()) assert.doesNotMatch(await readFile(join(item.parentPath, item.name), 'utf8'), /['"](sonner|react-hot-toast)/, item.name)
const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
assert.deepEqual([dependencies.sonner, dependencies['react-hot-toast']], [undefined, undefined])
const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr)

const browser = await launchBrowser()
try {
  await serve('start', async (address) => {
    const errors = []
    const open = async (options) => {
      const page = await (await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: 'no-preference', ...options })).newPage()
      page.on('pageerror', (error) => errors.push(String(error)))
      page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
      await page.goto(address)
      // The press only counts after the island is ready.
      await page.waitForFunction(() => document.querySelector('[data-rht-toaster]'))
      return page
    }
    const page = await open()
    const notices = page.locator('[data-sonner-toast]')
    const count = (wanted) => page.waitForFunction((wanted) => document.querySelectorAll('[data-sonner-toast]').length === wanted, wanted)
    /** After the movement, the boxes in the order of the pile. */
    const boxes = () => page.evaluate(async () => {
      const all = [...document.querySelectorAll('[data-sonner-toast]')]
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      await Promise.all(all.flatMap((el) => el.getAnimations().map((move) => move.finished.catch(() => {}))))
      return all.map((el) => [el.getBoundingClientRect(), getComputedStyle(el)]).map(([{ top, bottom, width }, { opacity }]) => ({ top, bottom, width: Math.round(width), opacity: Number(opacity) }))
    })
    const region = page.getByRole('region', { name: 'Avisos alt+T' })
    await region.waitFor({ state: 'attached' })
    assert.deepEqual(await region.evaluate((el) => [el.ariaLive, el.getAttribute('aria-relevant'), el.ariaAtomic, el.tabIndex]), ['polite', 'additions text', 'false', -1])

    // Three on the screen, one over the other, and the fourth hidden.
    for (let i = 0; i < 4; i++) await page.click('#abre')
    await count(4)
    assert.equal(await page.textContent('#conta'), '4/4')
    const pile = await boxes()
    assert.deepEqual(pile.map(({ width, opacity }) => [width, opacity]), [[356, 1], [338, 1], [320, 1], [303, 0]])
    assert.equal(Math.round(700 - pile[0].bottom), 24)
    assert.ok(pile[1].top < pile[0].top && pile[0].top - pile[1].top < 20)
    assert.deepEqual(await notices.first().evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color, el.dataset.type, el.textContent]), ['rgb(236, 253, 243)', 'rgb(0, 138, 46)', 'success', 'Pedido 3Chega amanhã'])
    assert.equal(await notices.first().locator('svg').first().getAttribute('aria-hidden'), 'true')
    // Under the pointer they open, 14 pixels apart.
    await notices.first().hover()
    await page.waitForSelector('[data-expanded=true]')
    const apart = await boxes()
    assert.ok(apart.slice(1, 3).every((box, at) => Math.abs(apart[at].top - box.bottom - 14) < 1), JSON.stringify(apart))
    await page.mouse.move(5, 300)
    await page.waitForSelector('[data-expanded=false]')

    // The keyboard: Alt+T, Tab, and Enter in the button that closes. The focus goes on in the list, and back to the field at the end.
    await page.focus('#campo')
    await page.keyboard.press('Alt+t')
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'OL')
    await page.waitForSelector('[data-expanded=true]')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'Fechar aviso')
    await page.keyboard.press('Enter')
    await count(3)
    await page.waitForFunction(() => document.activeElement.tagName === 'OL')
    await page.keyboard.press('Escape')
    await page.waitForSelector('[data-expanded=false]')
    await page.evaluate(() => document.getElementById('limpa').click())
    await count(0)
    await page.waitForFunction(() => document.activeElement.id === 'campo')

    // The same id is one notice, and the buttons close it.
    await page.click('#desfaz')
    await page.click('#desfaz')
    await count(1)
    await boxes()
    await page.getByRole('button', { name: 'Desfazer' }).click()
    await count(0)
    assert.equal(await page.textContent('#conta'), '100/0')

    // The time stops under the pointer.
    await page.mouse.move(5, 300)
    await page.click('#curto')
    await count(1)
    await notices.hover()
    await page.waitForTimeout(2200)
    assert.equal(await notices.count(), 1)
    await page.mouse.move(5, 300)
    await count(0)

    // A drag to the right takes it out, and one to the left holds.
    await page.click('#desfaz')
    await count(1)
    await boxes()
    const drag = async (by) => {
      const { x, y, width, height } = await notices.boundingBox()
      await page.mouse.move(x + width / 4, y + height / 2)
      await page.mouse.down()
      for (let i = 1; i <= 4; i++) await page.mouse.move(x + width / 4 + (by * i) / 4, y + height / 2)
      const moved = await notices.evaluate((el) => Number.parseFloat(el.style.getPropertyValue('--swipe-amount-x')))
      await page.mouse.up()
      return moved
    }
    assert.ok(Math.abs(await drag(-120)) < 20)
    await page.waitForFunction(() => document.querySelector('[data-sonner-toast]').dataset.swiping === 'false')
    await boxes()
    assert.equal(await drag(120), 120)
    await count(0)

    // A promise changes its own notice, and tells the error.
    await page.click('#certo')
    await page.waitForSelector('[data-type=loading] .sonner-loading-wrapper')
    await page.waitForSelector('[data-type=success]:has-text("Oi, Ana")')
    await page.click('#errado')
    await page.waitForSelector('[data-type=error]:has-text("Falhou: sem rede")')
    assert.equal(await notices.count(), 2)
    await page.click('#limpa')
    await count(0)

    // react-hot-toast, with its icon and its time.
    await page.click('#quente')
    const saved = page.getByRole('status').filter({ hasText: 'Salvo' })
    await saved.waitFor()
    assert.equal(await saved.getAttribute('aria-live'), 'polite')
    const bar = saved.locator('..')
    await page.waitForFunction((el) => el.getAnimations({ subtree: true }).every((move) => move.playState === 'finished' || move.effect.getTiming().iterations === Number.POSITIVE_INFINITY), await bar.elementHandle())
    assert.deepEqual(await bar.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el.querySelector('.tx-hot-check')).backgroundColor, Math.round(el.getBoundingClientRect().left), Math.round(innerHeight - el.getBoundingClientRect().bottom)]), ['rgb(255, 255, 255)', 'rgb(97, 211, 69)', 16, 16])
    await saved.waitFor({ state: 'detached' })
    await page.click('#espera')
    await page.waitForSelector('text=Salvando')
    await page.waitForSelector('b:has-text("Tudo salvo")')
    assert.equal(await page.getByText('Salvando').count(), 0)

    // On a phone they take the width, and without movement nothing slides.
    const phone = await open({ viewport: { width: 400, height: 700 }, reducedMotion: 'reduce', colorScheme: 'dark' })
    await phone.click('#desfaz')
    const box = await phone.locator('[data-sonner-toast][data-mounted=true]').boundingBox()
    assert.deepEqual([box.x, box.width], [16, 368])
    assert.deepEqual(await phone.locator('[data-sonner-toast]').evaluate((el) => [getComputedStyle(el).transitionDuration, el.parentElement.dataset.sonnerTheme]), ['0s', 'dark'])
    await phone.click('#quente')
    await phone.waitForSelector('.tx-hot-bar[style*="tx-hot-show"]')
    assert.deepEqual(errors, [])
  })
} finally {
  await browser.close()
  await remove()
}
console.log('The notices of sonner and react-hot-toast passed')
