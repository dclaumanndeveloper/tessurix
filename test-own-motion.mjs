// Animations: the curves, the conversion from motion and auto-animate, and the same page in React and with signals.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { animationControls, cubicBezier, drawingOf, easeInOut, interpolate, mix, motionValue, spring, stagger, transform, wrap } from './dist/motion.js'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'

const near = (a, b) => assert(Math.abs(a - b) < 0.01, a + ' ≠ ' + b)
near(cubicBezier(0.42, 0, 0.58, 1)(0.25), easeInOut(0.25))
near(easeInOut(0.5), 0.5)
assert.deepEqual([mix(0, 10)(0.5), mix('#000', '#fff')(1), mix('0px 1px', '10px 3px')(0.5)], [5, 'rgba(255, 255, 255, 1)', '5px 2px'])
assert.deepEqual([interpolate([0, 1, 2], [0, 10, 100])(1.5), transform(5, [0, 10], [0, 1]), wrap(0, 3, 4)], [55, 0.5, 1])
assert.deepEqual([0, 1, 2].map((i) => stagger(0.1, { from: 'last' })(i, 3)), [0.2, 0.1, 0])
{
  const curve = spring({ keyframes: [0, 100], stiffness: 100, damping: 20 })
  near(curve.next(0).value, 0)
  assert(curve.next(200).value > 40 && curve.next(200).value < 70)
  assert.deepEqual(curve.next(3000), { done: true, value: 100 })
  assert.match(String(spring(0.4, 0.2)), /^\d+ms linear\(0, /)
}
assert.deepEqual(drawingOf({ x: 10, scale: 1, rotate: 5, opacity: 0.5, width: 20, originX: 0 }).style, { transform: 'translateX(10px) rotate(5deg)', opacity: '0.5', width: '20px', transformOrigin: '0% 50% 0px' })
assert.deepEqual(drawingOf({ pathLength: 0.25, r: 4 }, true).attrs, { r: '4', pathLength: '1', 'stroke-dashoffset': '0', 'stroke-dasharray': '0.25 0.75' })
{
  const seen = []
  const x = motionValue(1)
  const stop = x.on('change', (value) => seen.push(value))
  x.set(2)
  x.set(2)
  stop()
  x.set(3)
  assert.deepEqual([seen, x.get()], [[2], 3])
  await animationControls().start('nothing')
}
{
  const output = new Map([
    ['src/a.client.tsx', "import { AnimatePresence, motion, type Variants } from 'framer-motion'\nimport * as M from 'motion/react'\nexport const a: M.Transition = { duration: 1 }\nexport const b = <M.motion.i />\nconst later = () => import('framer-motion').then((all) => all.domMax)\n"],
    ['src/b.client.tsx', "import * as motion from 'motion/react-client'\nimport { animate, stagger } from 'motion'\nimport autoAnimate from '@formkit/auto-animate'\nimport { useAutoAnimate } from '@formkit/auto-animate/react'\n"],
  ])
  assert.deepEqual([...ownPackages(output)].sort(), ['@formkit/auto-animate', 'framer-motion', 'motion'])
  assert.equal(output.get('src/a.client.tsx'), "import { AnimatePresence, motion } from '@tessurix/react/motion'\nimport type { Variants } from '@tessurix/react/motion'\nimport * as M from '@tessurix/react/motion'\nexport const a: M.Transition = { duration: 1 }\nexport const b = <M.motion.i />\nconst later = () => import('@tessurix/react/motion').then((all) => all.domMax)\n")
  assert.equal(output.get('src/b.client.tsx'), "import { motion } from '@tessurix/react/motion'\nimport { animate, stagger } from '@tessurix/runtime/motion'\nimport { autoAnimate } from '@tessurix/runtime/motion'\nimport { useAutoAnimate } from '@tessurix/react/motion'\n")
  // What has no equivalent keeps the package.
  const other = new Map([['src/a.client.tsx', "import * as M from 'motion/react'\nexport const a = M.useScopeMotion\n"]])
  assert.deepEqual([...ownPackages(other)], [])
  assert.deepEqual([...sharedPackages('.', { 'framer-motion': '^4.0.0' })], ['framer-motion'])
}

const { app, root, cli, put, build, serve, remove } = await installedApp('animacoes-proprias', { '@tessurix/react': '', react: '19.3.1', 'react-dom': '19.3.1', '@types/react': '19.3.4', '@types/react-dom': '19.3.0' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', 'framer-motion': '^12', motion: '^12', '@formkit/auto-animate': '^0.9' } }),
  'components/tela.tsx': `"use client"
import { useState } from "react"
import { AnimatePresence, motion, MotionConfig, useMotionValue, useScroll, useTransform, type Variants } from "framer-motion"
import { useAutoAnimate } from "@formkit/auto-animate/react"
const lista: Variants = { fora: { opacity: 0 }, dentro: { opacity: 1, transition: { staggerChildren: 0.05 } } }
const item: Variants = { fora: { x: -40 }, dentro: { x: 0 } }
export function Tela() {
  const [aberto, setAberto] = useState(false)
  const [longe, setLonge] = useState(false)
  const [nomes, setNomes] = useState(["ana", "bia"])
  const [saidas, setSaidas] = useState(0)
  const [aviso, setAviso] = useState(true)
  const [pai] = useAutoAnimate<HTMLUListElement>()
  const x = useMotionValue(0)
  const metade = useTransform(x, (v) => Math.round(v / 2))
  const { scrollYProgress } = useScroll()
  return <MotionConfig transition={{ duration: 0.3 }}><button id="abre" onClick={() => setAberto((a) => !a)}>abrir</button>
    <AnimatePresence onExitComplete={() => setSaidas((n) => n + 1)}>{aberto && <motion.p key="p" id="painel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>painel</motion.p>}</AnimatePresence><p id="saidas">{saidas}</p>
    <button id="fecha" onClick={() => setAviso(false)}>fechar</button><AnimatePresence initial={false}>{aviso && <motion.p id="aviso" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>aviso</motion.p>}</AnimatePresence>
    <motion.ul id="lista" initial="fora" animate="dentro" variants={lista}><motion.li id="item" variants={item}>item</motion.li></motion.ul>
    <motion.button id="botao" whileTap={{ scale: 0.5 }} whileHover={{ opacity: 0.5 }}>botão</motion.button>
    <motion.div id="arrasta" drag="x" dragMomentum={false} dragConstraints={{ left: 0, right: 100 }} dragElastic={0} style={{ x, width: 50, height: 50 }} /><motion.p id="metade">{metade}</motion.p>
    <button id="muda" onClick={() => setLonge((l) => !l)}>mudar</button><div style={{ width: 400, display: "flex", justifyContent: longe ? "flex-end" : "flex-start" }}><motion.i layout id="caixa" style={{ display: "block", width: 50, height: 20 }} /></div>
    <button id="mais" onClick={() => setNomes((n) => ["caio", ...n])}>mais</button><button id="menos" onClick={() => setNomes((n) => n.slice(1))}>menos</button><ul ref={pai} id="nomes">{nomes.map((n) => <li key={n}>{n}</li>)}</ul>
    <div style={{ height: 3000 }} /><motion.b id="barra" style={{ position: "fixed", top: 0, right: 0, width: 10, height: 10, opacity: scrollYProgress }} /></MotionConfig>
}`,
  'app/layout.tsx': `export const metadata = { title: "Tela" }
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }`,
  // In a page of the server, as the documentation of the original does.
  'app/page.tsx': `import * as motion from "motion/react-client"
import { Tela } from "@/components/tela"
export default function Home() { return <main><motion.h1 initial={{ opacity: 0 }} animate={{ opacity: 1 }} id="titulo">Tela</motion.h1><Tela /></main> }`,
}
const browser = await launchBrowser()
/** The same visit in React and with signals. */
const visit = async (address, log) => {
  const errors = []
  const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 800, height: 600 } })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => /error|warning/.test(message.type()) && !/favicon\.ico/.test(message.location().url) && errors.push(message.text()))
  const see = (id, what = 'opacity') => page.evaluate(([id, what]) => { const el = document.getElementById(id); return el && (what === 'x' ? el.getBoundingClientRect().left : what === 'text' ? el.textContent : Number(getComputedStyle(el)[what])) }, [id, what])
  const until = async (id, what, wanted) => {
    const end = Date.now() + 8000
    let now
    while (Date.now() < end) if ((now = await see(id, what)) === wanted) return
    assert.fail(`${id} ${what}: ${now} ≠ ${wanted}\n${errors.join('\n')}${log()}`)
  }
  // The server draws the state from which everything starts.
  const html = await (await fetch(address)).text()
  assert.match(html, /<ul(?=[^>]*id="lista")[^>]*style="opacity:\s?0/)
  assert.match(html, /<li(?=[^>]*id="item")[^>]*style="transform:\s?translateX\(-40px\)/)
  // What is there from the start does not enter.
  assert.match(html, /<p(?=[^>]*id="aviso")[^>]*style="opacity:\s?1/)
  await page.goto(address)
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  await until('titulo', 'opacity', 1)
  await until('lista', 'opacity', 1)
  const left = await see('lista', 'x')

  // Enters, and leaves only after the exit.
  await page.click('#abre')
  await page.waitForFunction(() => { const el = document.getElementById('painel'); const now = el && Number(getComputedStyle(el).opacity); return now > 0 && now < 1 }, undefined, { polling: 'raf' })
  // The browser runs it alone: a page that is busy does not stop it.
  assert.deepEqual(await page.evaluate(() => { const [animation] = document.getElementById('painel').getAnimations(); return [document.getElementById('painel').getAnimations().length > 0, animation?.playState] }), [true, 'running'])
  await until('painel', 'opacity', 1)
  assert.equal(await page.evaluate(() => document.getElementById('painel').getAnimations().length), 0)
  await page.click('#abre')
  assert.equal(await see('painel', 'text'), 'painel')
  await until('saidas', 'text', '1')
  assert.equal(await see('painel'), null)
  // Opened again in the middle of the exit, it stays.
  await page.click('#abre')
  await until('painel', 'opacity', 1)
  await page.evaluate(() => { document.getElementById('abre').click(); setTimeout(() => document.getElementById('abre').click(), 80) })
  await page.waitForTimeout(600)
  assert.deepEqual([await see('painel'), await see('saidas', 'text')], [1, '1'])

  assert.equal(await see('aviso'), 1)
  await page.click('#fecha')
  assert.equal(await see('aviso', 'text'), 'aviso')
  await until('aviso', 'opacity', null)

  await page.hover('#botao')
  await until('botao', 'opacity', 0.5)
  await page.mouse.down()
  await page.waitForFunction(() => getComputedStyle(document.getElementById('botao')).transform.startsWith('matrix(0.5,'))
  await page.mouse.up()
  await page.mouse.move(700, 500)
  await until('botao', 'opacity', 1)

  const box = await page.locator('#arrasta').boundingBox()
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + 60, box.y + 10, { steps: 5 })
  await until('metade', 'text', '25')
  await page.mouse.move(box.x + 400, box.y + 10, { steps: 5 })
  await until('metade', 'text', '50')
  await page.mouse.up()
  assert.equal(await see('arrasta', 'x'), box.x + 100)

  // It goes to the new place, and does not jump.
  const start = await see('caixa', 'x')
  const path = await page.evaluate(async () => {
    document.getElementById('muda').click()
    const seen = []
    for (let i = 0; i < 40; i++) {
      await new Promise(requestAnimationFrame)
      seen.push(document.getElementById('caixa').getBoundingClientRect().left)
    }
    return seen
  })
  assert(path[0] < start + 100 && path.some((x) => x > start + 50 && x < start + 300) && path.at(-1) === start + 350, path.join())

  await page.click('#mais')
  await page.waitForFunction(() => document.querySelector('#nomes').textContent === 'caioanabia')
  assert(await page.evaluate(() => document.querySelector('#nomes').lastElementChild.getAnimations().length > 0))
  await page.waitForTimeout(500)
  await page.click('#menos')
  assert.equal(await see('nomes', 'text'), 'caioanabia')
  await until('nomes', 'text', 'anabia')

  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  await until('barra', 'opacity', 1)
  assert.equal(left, await see('lista', 'x'))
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
  assert.deepEqual(Object.keys(dependencies).filter((name) => /motion|animate/.test(name)), [])
  let made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + (await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')))
  await serve('start', visit)
  await serve('dev', visit)

  // The same with signals.
  await empty()
  await put('src/style.css', "@import 'tailwindcss';\n")
  await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import Tela from './tela.client.js'
export default function Home() { return <main><h1 id="titulo">Tela</h1><Tela /></main> }`)
  await put('src/pages/tela.client.tsx', `import { computed, effect, h, List, signal } from '@tessurix/runtime'
import { animateLayout, asSignal, autoAnimate, motionValue, Presence, scroll, useMotion } from '@tessurix/runtime/motion'
export default function Tela() {
  const transition = { duration: 0.3 }
  const aberto = signal(false)
  const saidas = signal(0)
  const aviso = signal(true)
  const longe = signal(false)
  const nomes = signal(['ana', 'bia'])
  const x = motionValue(0)
  const rolado = motionValue(0)
  effect(() => scroll((parte) => rolado.set(parte)))
  const lista = useMotion({ initial: 'fora', animate: 'dentro', variants: { fora: { opacity: 0 }, dentro: { opacity: 1, transition: { ...transition, staggerChildren: 0.05 } } } })
  return <div><button id="abre" onClick={() => aberto.set(!aberto.get())}>abrir</button>
    <Presence of={aberto} onExitComplete={() => saidas.set(saidas.get() + 1)}>{() => <p id="painel" {...useMotion({ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition })}>painel</p>}</Presence><p id="saidas">{saidas}</p>
    <button id="fecha" onClick={() => aviso.set(false)}>fechar</button><Presence of={aviso} initial={false}>{() => <p id="aviso" {...useMotion({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition })}>aviso</p>}</Presence>
    <ul id="lista" {...lista}><li id="item" {...useMotion({ variants: { fora: { x: -40 }, dentro: { x: 0 } } }, { in: lista })}>item</li></ul>
    <button id="botao" {...useMotion({ whileTap: { scale: 0.5 }, whileHover: { opacity: 0.5 }, transition })}>botão</button>
    <div id="arrasta" {...useMotion({ drag: 'x', dragMomentum: false, dragConstraints: { left: 0, right: 100 }, dragElastic: 0, style: { x, width: 50, height: 50 } })} /><p id="metade">{asSignal(x).bind((v) => Math.round(v / 2))}</p>
    <button id="muda" onClick={() => animateLayout(() => longe.set(!longe.get()))}>mudar</button><div style={computed(() => ({ width: '400px', display: 'flex', 'justify-content': longe.get() ? 'flex-end' : 'flex-start' }))}><i id="caixa" {...useMotion({ layout: true, transition, style: { display: 'block', width: 50, height: 20 } })} /></div>
    <button id="mais" onClick={() => nomes.set(['caio', ...nomes.get()])}>mais</button><button id="menos" onClick={() => nomes.set(nomes.get().slice(1))}>menos</button><div ref={(el) => autoAnimate(el.firstElementChild as HTMLElement).destroy}><List as="ul" id="nomes" each={nomes} by={(n) => n}>{(n) => <li>{n}</li>}</List></div>
    <div style="height: 3000px" /><b id="barra" {...useMotion({ style: { position: 'fixed', top: 0, right: 0, width: 10, height: 10, opacity: rolado } })} /></div>
}`)
  made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit)
  await serve('dev', visit)
} finally {
  await browser.close()
  await remove()
}
console.log('Animations, in React and with signals, passed')
