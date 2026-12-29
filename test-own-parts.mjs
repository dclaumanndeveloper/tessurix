// The small components that most projects install: spinners, tooltips, windows, counters, confetti, share buttons and the lists of hooks.
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import ts from 'typescript'
import { IdleTimer } from './dist/small/idle-timer.js'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'
import { partsClassics, partsOwn, partsSince } from './tools/next-parts.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

{
  // Every name of the tables is in the own module.
  const fileOf = (place) => place.replace('@tessurix/runtime/', 'src/').replace('@tessurix/react/', 'src/react/') + '.ts'
  const tables = [...Object.entries(partsOwn), ...Object.entries(partsClassics).flatMap(([spec, list]) => list.map(([, table]) => [spec, table]))].filter(([spec]) => !spec.endsWith('.css'))
  const files = [...new Set(tables.flatMap(([, table]) => Object.values(table).map(([place]) => fileOf(place))))]
  const program = ts.createProgram(files, { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ESNext, skipLibCheck: true })
  const checker = program.getTypeChecker()
  const names = new Map(files.map((file) => [file, new Set(checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(file))).map((item) => item.name))]))
  const missing = tables.flatMap(([spec, table]) => Object.entries(table).filter(([name, [place, other]]) => !names.get(fileOf(place)).has(other ?? name)).map(([name]) => spec + ' ' + name))
  assert.deepEqual(missing, [])
  assert.deepEqual(Object.keys(partsSince).filter((name) => !partsOwn[name]), [])
  // The styles that go in by themselves are the ones of the file.
  const [, core, looks] = /const core = `(.*)`\nconst looks = `(.*)`/.exec(await readFile('src/react/small/tooltip.ts', 'utf8'))
  const rules = (text) => text.replace(/\/\*.*?\*\//g, '').replace(/\n/g, '').split('}').filter(Boolean).sort()
  assert.deepEqual(rules(await readFile('src/react/tooltip.css', 'utf8')), rules(core + looks))
}
{
  const files = new Map([
    ['a.tsx', "import Skeleton, { SkeletonTheme } from 'react-loading-skeleton'\nimport 'react-loading-skeleton/dist/skeleton.css'\nimport Beat from 'react-spinners/BeatLoader'\nimport { FacebookIcon, TwitterShareButton as T } from 'react-share'\nimport useMount from 'react-use/lib/useMount'\nimport ReCAPTCHA from 'react-google-recaptcha'\nimport confetti, { type Options } from 'canvas-confetti'\nimport * as Scroll from 'react-scroll'\nconst List = dynamic(() => import('react-infinite-scroll-component'))\nconst Party = dynamic(() => import('react-confetti'))\nScroll.animateScroll.scrollToTop()"],
    ['b.css', '@import "react-loading-skeleton/dist/skeleton.css";\n@import url("react-tooltip/dist/react-tooltip.min.css") layer(base);'],
  ])
  ownPackages(files, new Set(), { 'react-share': '^5.1.0', 'react-infinite-scroll-component': '^6.1.0' })
  assert.equal(
    files.get('a.tsx'),
    `import Skeleton from '@tessurix/react/small/loading-skeleton'
import { SkeletonTheme } from '@tessurix/react/small/loading-skeleton'
import '@tessurix/react/skeleton.css'
import { BeatLoader as Beat } from '@tessurix/react/small/spinners'
import { FacebookLegacyIcon as FacebookIcon, TwitterShareButton as T } from '@tessurix/react/small/share'
import { useMount } from '@tessurix/react/small/react-use'
import ReCAPTCHA from '@tessurix/react/small/recaptcha'
import confetti from '@tessurix/runtime/small/confetti'
import type { Options } from '@tessurix/runtime/small/confetti'
import * as Scroll from '@tessurix/react/small/scroll'
const List = dynamic(() => import('@tessurix/react/small/infinite-scroll-classic'))
const Party = dynamic(() => import('@tessurix/react/small/confetti'))
Scroll.animateScroll.scrollToTop()`,
  )
  assert.equal(files.get('b.css'), '@import "@tessurix/react/skeleton.css";\n@import url("@tessurix/react/tooltip.css") layer(base);')
  // The hooks that are not here keep their package, in the whole project.
  const left = new Map([['a.ts', "import { useDebounce } from 'react-use'\nimport { useMount } from 'ahooks'"], ['b.ts', "import { useAudio } from 'react-use'"]])
  assert.deepEqual([[...ownPackages(left)], left.get('a.ts')], [['ahooks'], "import { useDebounce } from 'react-use'\nimport { useMount } from '@tessurix/react/small/ahooks'"])
  assert.deepEqual([...sharedPackages('.', { 'react-spinners': '^0.10.4', 'react-share': '^3.0.0', 'react-tooltip': '^4.5.1', ahooks: '^3' })], ['react-spinners', 'react-share', 'react-tooltip'])
}
{
  // Out of a browser, it only waits to begin.
  const timer = new IdleTimer({ timeout: 1000, startManually: true })
  assert.equal(timer.isIdle?.() ?? false, false)
}

const { app, root, cli, build, serve, remove } = await installedApp('pecas', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' })
const packages = { ...Object.fromEntries(Object.keys(partsSince).map((name) => [name, '^' + partsSince[name]])), 'react-spinners': '^0.17.0', '@marsidev/react-turnstile': '^1.8.0', 'react-signature-canvas': '^1.0.0', 'react-infinite-scroll-component': '^7.0.0', 'react-share': '^6.0.0' }
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'pecas', scripts: { dev: 'next dev', build: 'next build' }, dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', ...packages }, devDependencies: { '@types/react-modal': '^3', '@types/canvas-confetti': '^1', '@types/react-scroll': '^1' } }),
  'app/globals.css': 'body { margin: 0 } .abre-enter { opacity: 0 }',
  'app/layout.tsx': 'import "./globals.css"\nexport const metadata = { title: "Peças" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'import { Mostra } from "@/components/mostra"\nimport { Horas } from "@/components/horas"\nimport Link from "next/link"\nexport default function Home() { return <main><h1>Peças</h1><Link href="/outra" id="outra">outra</Link><Mostra /><Horas /></main> }',
  'app/outra/page.tsx': 'import Link from "next/link"\nimport { Gira } from "@/components/gira"\nexport default function Outra() { return <main><Gira /><Link href="/" id="inicio">início</Link></main> }',
  'components/gira.tsx': '"use client"\nimport { ClipLoader, DotLoader } from "react-spinners"\nexport const Gira = () => <><ClipLoader aria-label="carregando" /><DotLoader aria-label="pontos" /></>',
  'components/horas.tsx': `"use client"
import { useRef, useState } from "react"
import { useDebounce } from "@uidotdev/usehooks"
import { useToggle, useLocalStorage } from "react-use"
import { useRequest } from "ahooks"
import { useIdleTimer } from "react-idle-timer"
import { useMediaQuery } from "react-responsive"
import useMeasure from "react-use-measure"
import { useReactToPrint } from "react-to-print"
import { Helmet, HelmetProvider } from "react-helmet-async"
import { Turnstile } from "@marsidev/react-turnstile"
import ReCAPTCHA from "react-google-recaptcha"
export function Horas() {
  const [texto, muda] = useState("")
  const tarde = useDebounce(texto, 100)
  const [ligado, troca] = useToggle(false)
  const [guardado, guarda] = useLocalStorage("guardado", 1)
  const { data, run } = useRequest(async (nome: string) => "oi " + nome, { manual: true })
  const [parado, para] = useState(false)
  useIdleTimer({ timeout: 300, onIdle: () => para(true) })
  const larga = useMediaQuery({ minWidth: 500 })
  const [ref, { width }] = useMeasure()
  const folha = useRef<HTMLDivElement>(null)
  const imprime = useReactToPrint({ contentRef: folha, print: async (quadro) => { document.body.dataset.impresso = quadro.contentDocument!.body.textContent!.trim() + quadro.contentWindow!.getComputedStyle(quadro.contentDocument!.body).margin } })
  const robo = useRef<ReCAPTCHA>(null)
  const [ficha, dá] = useState("")
  return <HelmetProvider>
    <Helmet><meta name="peca" content={tarde || "vazio"} /></Helmet>
    <input aria-label="texto" value={texto} onChange={(e) => muda(e.target.value)} />
    <button id="tudo" onClick={() => { troca(); guarda((guardado ?? 0) + 1); run("ana"); imprime() }}>tudo</button>
    <div ref={ref} style={{ width: 120 }} /><div ref={folha}>folha</div>
    <p id="horas">{JSON.stringify([tarde, ligado, guardado, data, larga, width, parado, ficha])}</p>
    <Turnstile siteKey="chave" onSuccess={dá} />
    <ReCAPTCHA ref={robo} sitekey="chave" size="invisible" onChange={(v) => dá("g:" + v)} />
    <button id="robo" onClick={() => robo.current!.execute()}>robô</button>
  </HelmetProvider>
}`,
  'components/mostra.tsx': `"use client"
import { useRef, useState } from "react"
import dynamic from "next/dynamic"
import { ErrorBoundary } from "react-error-boundary"
import Skeleton from "react-loading-skeleton"
import "react-loading-skeleton/dist/skeleton.css"
import { ClipLoader } from "react-spinners"
import CountUp from "react-countup"
import { TypeAnimation } from "react-type-animation"
import Marquee from "react-fast-marquee"
import InfiniteScroll from "react-infinite-scroll-component"
import OtpInput from "react-otp-input"
import Balancer from "react-wrap-balancer"
import { RemoveScroll } from "react-remove-scroll"
import FocusTrap from "focus-trap-react"
import Modal from "react-modal"
import { Tooltip } from "react-tooltip"
import { CSSTransition } from "react-transition-group"
import { Link, Element } from "react-scroll"
import { WhatsappShareButton, WhatsappIcon } from "react-share"
import confetti from "canvas-confetti"
import SignatureCanvas from "react-signature-canvas"
const Confetti = dynamic(() => import("react-confetti"), { ssr: false })
Modal.setAppElement("#__next")
const estilos: Modal.Styles = { content: { inset: "20%" } }
const festa: confetti.Options = { particleCount: 40, ticks: 30 }
function Quebra(): React.ReactNode { throw new Error("quebrou") }
export function Mostra() {
  const [erro, falha] = useState(false)
  const [janela, abre] = useState(false)
  const [preso, prende] = useState(false)
  const [codigo, escreve] = useState("")
  const [itens, mais] = useState(20)
  const [mostra, some] = useState(false)
  const [fim, acaba] = useState("")
  const caixa = useRef<HTMLParagraphElement>(null)
  const nome = useRef<SignatureCanvas>(null)
  const quadro = useRef<HTMLCanvasElement>(null)
  return <section>
    <ErrorBoundary fallbackRender={({ error, resetErrorBoundary }) => <button id="volta" onClick={() => { falha(false); resetErrorBoundary() }}>{(error as Error).message}</button>}>{erro ? <Quebra /> : <button id="erro" onClick={() => falha(true)}>erro</button>}</ErrorBoundary>
    <div id="vazio"><Skeleton count={2} width={80} /></div>
    <ClipLoader color="#f00" aria-label="carregando" />
    <p id="conta"><CountUp end={1500} duration={0.3} separator="." /></p>
    <TypeAnimation sequence={["digitado"]} speed={99} wrapper="p" />
    <Marquee speed={40}><span>passa</span></Marquee>
    <Balancer><span>um título</span></Balancer>
    <OtpInput value={codigo} onChange={escreve} numInputs={3} renderInput={(props) => <input {...props} aria-label="código" />} />
    <output id="codigo">{codigo}</output>
    <button data-tooltip-id="dica" data-tooltip-content="uma dica" id="com-dica">?</button><Tooltip id="dica" />
    <button id="abre" onClick={() => abre(true)}>abrir</button>
    <Modal isOpen={janela} onRequestClose={() => abre(false)} style={estilos} contentLabel="Janela"><button>dentro</button></Modal>
    <button id="prende" onClick={() => prende(true)}>prender</button>
    {preso && <RemoveScroll><FocusTrap focusTrapOptions={{ onDeactivate: () => prende(false) }}><div id="preso"><button>1</button><button>2</button></div></FocusTrap></RemoveScroll>}
    <button id="some" onClick={() => some(!mostra)}>mostrar</button>
    <CSSTransition in={mostra} nodeRef={caixa} timeout={100} classNames="abre" unmountOnExit><p ref={caixa} id="caixa">caixa</p></CSSTransition>
    <WhatsappShareButton url="https://exemplo.dev/a" title="veja"><WhatsappIcon size={24} /></WhatsappShareButton>
    <canvas ref={quadro} id="quadro" width={200} height={100} />
    <button id="festa" onClick={async () => { await Promise.all([confetti(festa), confetti.create(quadro.current!, { useWorker: true })({ ...festa, origin: { x: 0.5, y: 0.5 }, shapes: ["star", "circle"] })]); acaba("acabou") }}>festa</button><output id="fim">{fim}</output>
    <Confetti width={100} height={50} numberOfPieces={5} className="papel" />
    <SignatureCanvas ref={nome} canvasProps={{ id: "nome", width: 200, height: 80 }} /><button id="limpa" onClick={() => { document.body.dataset.nome = String(nome.current!.isEmpty()); nome.current!.clear(); document.body.dataset.limpo = String(nome.current!.isEmpty()) }}>limpar</button>
    <Link to="longe" smooth duration={100} href="#longe">descer</Link>
    <InfiniteScroll next={() => mais(itens + 20)} hasMore={itens < 60} dataLength={itens} loader={<i>mais</i>} height={100} endMessage={<b id="fim-da-lista">fim</b>}>{Array.from({ length: itens }, (_, n) => <p key={n}>{n}</p>)}</InfiniteScroll>
    <div style={{ height: 1500 }} /><Element name="longe">longe</Element><div style={{ height: 1500 }} />
  </section>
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
const listed = Object.keys({ ...dependencies, ...devDependencies })
assert.deepEqual(listed.filter((name) => packages[name] || /modal|canvas-confetti|react-scroll/.test(name)), [])
const checked = spawnSync(process.execPath, [join(process.cwd(), 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', '.'], { cwd: app, encoding: 'utf8' })
assert.equal(checked.status, 0, checked.stdout)

const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr)
const browser = await launchBrowser()
try {
  await serve('start', async (address) => {
    const html = await (await fetch(address)).text()
    // Already in the HTML of the server, before the code of the browser.
    for (const part of ['react-loading-skeleton', 'aria-label="carregando"', 'passa', 'um título', 'código', 'data-tooltip-content="uma dica"', 'Janela']) assert.equal(html.includes(part), part !== 'Janela', part)
    const context = await browser.newContext({ reducedMotion: 'no-preference', viewport: { width: 900, height: 700 } })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
    const api = "{ ready: (run) => run(), render: (box, options) => { window.robos = [...(window.robos ?? []), options]; return window.robos.length - 1 }, reset() {}, remove() {}, getResponse: () => '', execute: () => window.robos.find((one) => one.size === 'invisible').callback('ok') }"
    const script = (name) => (route) => {
      const { searchParams } = new URL(route.request().url())
      return route.fulfill({ contentType: 'text/javascript', body: `window.${name} = ${api}; window[${JSON.stringify(searchParams.get('onload'))}]?.()` })
    }
    await page.route('https://challenges.cloudflare.com/**', script('turnstile'))
    await page.route(/^https:\/\/www\.(google|recaptcha)\.(com|net)\//, script('grecaptcha'))
    await page.addInitScript(() => {
      window.open = (url) => {
        document.body.dataset.aberto = url
        return null
      }
    })
    await page.goto(address)
    const text = (selector, wanted) => page.waitForFunction(([selector, wanted]) => document.querySelector(selector)?.textContent === wanted, [selector, wanted])
    const said = (name, wanted) => page.waitForFunction(([name, wanted]) => document.body.dataset[name] === wanted, [name, wanted])

    await page.click('#erro')
    await text('#volta', 'quebrou')
    await page.click('#volta')
    await page.waitForSelector('#erro')
    // React writes the error in the console before the boundary draws it.
    assert.deepEqual(errors.splice(0).filter((line) => !line.includes('quebrou')), [])
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('#vazio .react-loading-skeleton'), '::after').animationName), 'none')
    assert.equal(await page.evaluate(() => document.querySelector('[aria-label=carregando]').getAnimations().length), 1)
    await text('#conta', '1.500')
    await page.waitForFunction(() => [...document.querySelectorAll('p')].some((el) => el.textContent === 'digitado'))
    await page.getByLabel('código').first().click()
    await page.keyboard.type('123')
    await text('#codigo', '123')
    await page.hover('#com-dica')
    await page.getByRole('tooltip').waitFor()
    assert.equal(await page.getByRole('tooltip').textContent(), 'uma dica')
    const place = await page.evaluate(() => [document.querySelector('#com-dica'), document.querySelector('[role=tooltip]')].map((el) => el.getBoundingClientRect()).map(({ top, right }) => ({ top, right })))
    // Over it there is no room on the left of the page, so it goes to the side.
    assert.ok((await page.getByRole('tooltip').boundingBox()).x >= place[0].right, JSON.stringify(place))
    await page.mouse.move(0, 0)

    // The box of Next.js does not exist here: the whole page is what stays behind.
    await page.click('#abre')
    await page.getByRole('dialog', { name: 'Janela' }).waitFor()
    assert.deepEqual(await page.evaluate(() => [document.querySelector('h1').closest('[aria-hidden=true]') !== null, document.querySelector('[role=dialog]').closest('[aria-hidden=true]')]), [true, null])
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    assert.deepEqual(await page.evaluate(() => [document.activeElement.id, document.querySelector('h1').closest('[aria-hidden=true]')]), ['abre', null])

    await page.click('#prende')
    const where = () => page.evaluate(() => document.activeElement.textContent)
    await page.waitForFunction(() => document.activeElement.textContent === '1')
    await page.keyboard.press('Shift+Tab')
    assert.equal(await where(), '2')
    await page.keyboard.press('Tab')
    assert.equal(await where(), '1')
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflow), 'hidden')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#preso', { state: 'detached' })
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).overflow), 'hidden')

    await page.click('#some')
    await page.waitForSelector('#caixa.abre-enter-done')
    await page.click('#some')
    await page.waitForSelector('#caixa', { state: 'detached' })
    await page.getByRole('button', { name: 'WhatsApp' }).click()
    assert.match(await page.evaluate(() => document.body.dataset.aberto), /whatsapp.*exemplo\.dev/)

    // The canvas of the page and the worker both end by themselves.
    await page.click('#festa')
    const paint = () => page.evaluate(() => {
      const copy = new OffscreenCanvas(200, 100).getContext('2d')
      copy.drawImage(document.querySelector('#quadro'), 0, 0)
      return copy.getImageData(0, 0, 200, 100).data.some(Boolean)
    })
    for (let turn = 0; !(await paint()); turn++) assert.ok(turn < 200, 'the worker did not draw')
    await text('#fim', 'acabou')
    assert.equal(await paint(), false)
    await page.waitForSelector('canvas.papel')

    const box = await page.locator('#nome').boundingBox()
    await page.locator('#nome').scrollIntoViewIfNeeded()
    const { x, y } = (await page.locator('#nome').boundingBox()) ?? box
    await page.mouse.move(x + 20, y + 20)
    await page.mouse.down()
    await page.mouse.move(x + 90, y + 50, { steps: 6 })
    await page.mouse.up()
    await page.click('#limpa')
    assert.deepEqual(await page.evaluate(() => [document.body.dataset.nome, document.body.dataset.limpo]), ['false', 'true'])

    for (let turn = 0; !(await page.locator('#fim-da-lista').count()); turn++) {
      assert.ok(turn < 50, 'the list did not end')
      await page.evaluate(() => (document.querySelector('.infinite-scroll-component').scrollTop = 1e6))
      await page.waitForTimeout(50)
    }
    await page.getByText('descer').click()
    await page.waitForFunction(() => scrollY > 1000)

    // The hooks.
    const now = async () => JSON.parse(await page.textContent('#horas'))
    await page.waitForFunction(() => window.robos?.length === 2)
    await page.evaluate(() => window.robos.find((one) => one.size !== 'invisible').callback('t'))
    await page.getByLabel('texto').fill('ola')
    await page.waitForFunction(() => document.querySelector('meta[name=peca]')?.content === 'ola')
    await page.click('#tudo')
    await said('impresso', 'folha0px')
    await page.waitForFunction(() => JSON.parse(document.querySelector('#horas').textContent)[6])
    assert.deepEqual(await now(), ['ola', true, 2, 'oi ana', true, 120, true, 't'])
    assert.equal(await page.evaluate(() => localStorage.guardado), '2')
    await page.click('#robo')
    await page.waitForFunction(() => JSON.parse(document.querySelector('#horas').textContent)[7] === 'g:ok')
    // React keeps the styles that have a name for the whole visit, so they stay when the page that brought them goes.
    const turns = (name) => page.evaluate((name) => [...document.querySelectorAll(`[aria-label=${name}], [aria-label=${name}] *`)].some((el) => el.getAnimations().length > 0), name)
    await page.click('#outra')
    await page.waitForSelector('#inicio')
    assert.deepEqual([await turns('carregando'), await turns('pontos')], [true, true])
    await page.click('#inicio')
    await page.waitForSelector('#outra')
    assert.equal(await turns('carregando'), true)
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.rfm-marquee')).animationName), 'rfm-scroll')
    // What the page kept is not what the server knows. React takes the page with the value of the server, and then shows it.
    await page.waitForFunction(() => JSON.parse(document.querySelector('#horas').textContent)[2] === 2)
    assert.deepEqual(errors, [])

    // A policy that refuses the worker: the page draws by itself.
    const strict = await context.newPage()
    await strict.route(address + '/', async (route) => {
      const answer = await route.fetch()
      const headers = answer.headers()
      assert.match(headers['content-security-policy'], /worker-src [^;]*blob:/)
      return route.fulfill({ response: answer, headers: { ...headers, 'content-security-policy': headers['content-security-policy'].replace(' blob:', '') } })
    })
    await strict.goto(address)
    await strict.click('#festa')
    await strict.waitForFunction(() => document.querySelector('#fim').textContent === 'acabou')
  })
} finally {
  await browser.close()
  await remove()
}
console.log('own parts ok')
