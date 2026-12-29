// The small packages that most projects install: identifiers, cookies, text, .env, the field that grows and the classes of animation.
import assert from 'node:assert/strict'
import { access, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import * as id from './dist/id.js'
import * as dotenv from './dist/dotenv.js'
import { ms, slugify } from './dist/text.js'
import { ownAnimations, ownPackages, packagesIn } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

{
  const random = Uint8Array.from({ length: 16 }, (_, at) => at * 7)
  const at = Date.UTC(2026, 0, 2)
  // The examples of RFC 9562.
  assert.deepEqual([id.v3('www.example.com', id.v3.DNS), id.v5('www.example.com', id.v5.DNS)], ['5df41881-3aed-3515-88a7-2f4a814cf09e', '2ed6657d-e927-568b-95e1-2665a8aea6a2'])
  assert.equal(id.v4({ random: random.slice() }), '00070e15-1c23-4a31-b83f-464d545b6269')
  assert.match(id.v7({ random: random.slice(), msecs: at }), new RegExp('^' + at.toString(16).padStart(12, '0').replace(/(.{8})/, '$1-') + '-7'))
  const first = 'c232ab00-9414-11ec-b3c8-9f6bdeced846'
  assert.deepEqual([id.v1ToV6(first), id.v6ToV1('1ec9414c-232a-6b00-b3c8-9f6bdeced846')], ['1ec9414c-232a-6b00-b3c8-9f6bdeced846', first])
  for (const [make, one] of Object.entries({ v1: id.v1, v4: id.v4, v6: id.v6, v7: id.v7 })) {
    const made = Array.from({ length: 5000 }, () => one())
    assert.equal(new Set(made).size, 5000)
    assert.ok(made.every((text) => id.validate(text) && id.version(text) === Number(make[1])))
    // These two are in the order in which they were made.
    if (make === 'v6' || make === 'v7') assert.deepEqual(made, [...made].sort())
  }
  assert.deepEqual([id.validate(id.NIL), id.validate(id.MAX), id.validate('x'), id.validate(undefined)], [true, true, false, false])
  assert.equal(id.stringify(id.parse(first)), first)
  assert.throws(() => id.parse('x'), TypeError)

  assert.match(id.nanoid(), /^[\w-]{21}$/)
  assert.deepEqual([id.nanoid(5).length, id.quickId(5).length, id.urlAlphabet.length, id.random(9).length], [5, 5, 64, 9])
  assert.match(id.customAlphabet('abc', 40)(), /^[abc]{40}$/)
  assert.match(id.quickAlphabet('abc', 40)(), /^[abc]{40}$/)
  // Every letter comes out as often as the others, also when they are not a power of 2.
  const often = Object.values(Object.groupBy(id.customAlphabet('abcde', 50_000)(), (letter) => letter)).map((list) => list.length)
  assert.ok(often.length === 5 && often.every((count) => Math.abs(count - 10_000) < 900), String(often))
}
assert.deepEqual([ms('2 days'), ms('-1.5h'), ms('1y'), ms('100'), ms('x'), ms(60_000), ms(-3 * 3_600_000, { long: true }), ms(500, { long: true })], [172_800_000, -5_400_000, 31_557_600_000, 100, undefined, '1m', '-3 hours', '500 ms'])
assert.deepEqual(
  [slugify('Ação & reação: café!'), slugify('Olá, Mundo', { lower: true, strict: true }), slugify('Über uns', { locale: 'de' }), slugify('a  b', '_'), slugify(' a ', { trim: false }), slugify('a.b.c', { remove: /\./g })],
  ['Acao-and-reacao:-cafe!', 'ola-mundo', 'UEber-uns', 'a_b', '-a-', 'abc'],
)
{
  assert.deepEqual(dotenv.parse('# nada\nA=1\nexport B = "a\\nb" # fim\nC=\'x # y\'\nD=um dois # fim\nE=\nF="duas\nlinhas"\nG: g'), { A: '1', B: 'a\nb', C: 'x # y', D: 'um dois', E: '', F: 'duas\nlinhas', G: 'g' })
  const folder = await mkdtemp(join(tmpdir(), 'tessurix-dotenv-'))
  await writeFile(join(folder, '.env'), 'A=um\nB=dois\n')
  await writeFile(join(folder, '.env.local'), 'B=local\nC=\n')
  const processEnv = { A: 'antes' }
  assert.deepEqual(dotenv.config({ path: ['.env.local', '.env'].map((name) => join(folder, name)), processEnv }).parsed, { A: 'um', B: 'local', C: '' })
  assert.deepEqual(processEnv, { A: 'antes', B: 'local', C: '' })
  assert.equal(dotenv.config({ path: join(folder, 'falta'), processEnv }).error.code, 'ENOENT')
  await writeFile(join(folder, 'a.mjs'), `import ${JSON.stringify(new URL('./dist/dotenv-config.js', import.meta.url).href)}\nconsole.log(process.env.A, process.env.B)`)
  assert.equal(spawnSync(process.execPath, ['a.mjs'], { cwd: folder, env: { ...process.env, A: 'antes' }, encoding: 'utf8' }).stdout.trim(), 'antes dois')
  await rm(folder, { recursive: true, force: true })
}

{
  const files = new Map([
    ['a.ts', "import { v4 as uuid, validate } from 'uuid'\nimport Cookies from 'js-cookie'\nimport { nanoid } from 'nanoid/non-secure'\nimport * as dotenv from 'dotenv'\nimport slug from 'slugify'\nimport ms, { type StringValue } from 'ms'\ndotenv.config()"],
    ['b.mjs', "import 'dotenv/config'\nimport { nanoid } from 'nanoid'"],
    ['c.tsx', "import Area, { type TextareaAutosizeProps } from 'react-textarea-autosize'"],
  ])
  assert.deepEqual([...ownPackages(files)].sort(), ['dotenv', 'js-cookie', 'ms', 'nanoid', 'react-textarea-autosize', 'slugify', 'uuid'])
  assert.equal(
    files.get('a.ts'),
    `import { v4 as uuid, validate } from '@tessurix/runtime/id'
import { Cookies } from '@tessurix/runtime/cookies'
import { quickId as nanoid } from '@tessurix/runtime/id'
import * as dotenv from '@tessurix/runtime/dotenv'
import { slugify as slug } from '@tessurix/runtime/text'
import { ms } from '@tessurix/runtime/text'
import type { StringValue } from '@tessurix/runtime/text'
dotenv.config()`,
  )
  assert.equal(files.get('b.mjs'), "import '@tessurix/runtime/dotenv/config'\nimport { nanoid } from '@tessurix/runtime/id'")
  assert.equal(files.get('c.tsx'), "import { TextareaAutosize as Area } from '@tessurix/react/textarea'\nimport type { TextareaAutosizeProps } from '@tessurix/react/textarea'")
  // An address inside of the package, and require(), keep it in the whole project.
  const left = new Map([['a.ts', "import { v4 } from 'uuid'\nimport ms from 'ms'"], ['b.ts', "import v4 from 'uuid/v4'"], ['c.cjs', "const ms = require('ms')"]])
  assert.deepEqual([[...ownPackages(left)], left.get('a.ts')], [[], "import { v4 } from 'uuid'\nimport ms from 'ms'"])
  assert.deepEqual(packagesIn("import 'dotenv/config'; require(\"uuid\"); import 'forms'"), ['dotenv', 'uuid'])

  const sheet = "@import '@tessurix/runtime/animate.css';"
  const both = sheet + "\n@import '@tessurix/runtime/animate-classic.css';\n"
  assert.deepEqual(ownAnimations('@import "tailwindcss";\n@import "tw-animate-css";'), { css: '@import "tailwindcss";\n' + sheet, config: undefined, gone: ['tw-animate-css'] })
  assert.deepEqual(ownAnimations("@plugin 'tailwindcss-animate';\n.a{}"), { css: both + '.a{}', config: undefined, gone: ['tailwindcss-animate'] })
  for (const [config, wanted] of [
    ['module.exports = { plugins: [require("tailwindcss-animate"), require("outro")] }', 'module.exports = { plugins: [require("outro")] }'],
    ["import anima from 'tailwindcss-animate'\nexport default { plugins: [anima] }", 'export default { plugins: [] }'],
    ['const anima = require("tailwindcss-animate")\nmodule.exports = { plugins: [outro(), anima] }', 'module.exports = { plugins: [outro()] }'],
  ])
    assert.deepEqual(ownAnimations('.a{}', config), { css: both + '.a{}', config: wanted, gone: ['tailwindcss-animate'] })
  // Used in another way, or with a prefix, it stays.
  const other = "import anima from 'tailwindcss-animate'\nconst todos = [anima]\nexport default { plugins: todos }"
  assert.deepEqual(ownAnimations('.a{}', other), { css: '.a{}', config: other, gone: [] })
  assert.deepEqual(ownAnimations('@import "tw-animate-css/prefix";').gone, [])
}

const { app, root, cli, put, build, serve, remove } = await installedApp('pacotes-pequenos', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24', tailwindcss: '^4', '@tailwindcss/cli': '^4' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({
    name: 'recados',
    scripts: { dev: 'next dev', build: 'next build', semear: 'node scripts/semear.mjs' },
    dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', uuid: '^14', nanoid: '^6', 'js-cookie': '^3', ms: '^2', slugify: '^1', dotenv: '^18', 'react-textarea-autosize': '^8', 'tailwindcss-animate': '^1' },
    devDependencies: { tailwindcss: '^3', '@types/js-cookie': '^3', '@types/ms': '^2', '@types/uuid': '^10' },
  }),
  'tailwind.config.ts': `import type { Config } from "tailwindcss"
export default { content: ["./app/**/*.tsx"], theme: { extend: {} }, plugins: [require("tailwindcss-animate")] } satisfies Config`,
  'scripts/semear.mjs': "import 'dotenv/config'\nimport { v5 } from 'uuid'\nconsole.log(process.env.RECADO, v5('a', v5.URL))",
  'app/globals.css': '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n',
  'app/layout.tsx': 'import "./globals.css"\nexport const metadata = { title: "Recados" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': `import { v5 as uuid } from "uuid"
import slugify from "slugify"
import ms from "ms"
import { Recado } from "@/components/recado"
export default function Home() { return <main><h1 id={slugify("Olá, São Paulo", { lower: true, strict: true })}>Recados</h1><p id="dados">{[uuid("a", uuid.URL), ms("2h"), ms(90000, { long: true })].join("|")}</p><Recado /></main> }`,
  'components/recado.tsx': `"use client"
import { useState } from "react"
import Cookies from "js-cookie"
import { nanoid } from "nanoid"
import TextareaAutosize, { type TextareaAutosizeProps } from "react-textarea-autosize"
function Campo(props: TextareaAutosizeProps) { return <TextareaAutosize minRows={2} maxRows={6} {...props} /> }
export function Recado() {
  const [texto, muda] = useState("")
  const [altura, mede] = useState(0)
  const [codigo, cria] = useState("")
  return <form>
    <label htmlFor="recado">Recado</label>
    <Campo id="recado" className="block w-60" value={texto} onChange={(e) => muda(e.target.value)} onHeightChange={(altura) => mede(altura)} aria-describedby="altura" />
    <output id="altura">{altura}</output>
    <button type="button" id="guarda" onClick={() => { Cookies.set("recado", texto, { expires: 7, sameSite: "strict" }); cria(nanoid(10)) }}>Guardar</button>
    <p id="codigo">{codigo}</p>
    {codigo && <p id="aviso" className="animate-in fade-in slide-in-from-top-10 duration-1000 fill-mode-both">Guardado</p>}
  </form>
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
const code = async (folder) => (await Promise.all((await readdir(join(app, folder), { recursive: true, withFileTypes: true })).filter((item) => item.isFile()).map((item) => readFile(join(item.parentPath, item.name), 'utf8')))).join('\n')
const converted = (await code('src')) + (await readFile(join(app, 'scripts/semear.mjs'), 'utf8')) + (await readFile(join(app, 'tailwind.config.ts'), 'utf8'))
assert.doesNotMatch(converted, /['"](uuid|nanoid|js-cookie|ms|slugify|dotenv(\/config)?|react-textarea-autosize|tailwindcss-animate)['"]/)
assert.match(converted, /animate\.css';\n@import '@tessurix\/runtime\/animate-classic\.css';/)
const { dependencies, devDependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
assert.deepEqual(Object.keys({ ...dependencies, ...devDependencies }).filter((name) => /uuid|nanoid|cookie|^ms$|\/ms$|slugify|dotenv|textarea|animate/.test(name)), [])

await put('.env', 'RECADO=oi\n')
const seeded = spawnSync(process.execPath, ['scripts/semear.mjs'], { cwd: app, encoding: 'utf8' })
assert.equal(seeded.stdout.trim(), 'oi ' + id.v5('a', id.v5.URL), seeded.stderr)
const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr)
const browser = await launchBrowser()
try {
  await serve('start', async (address) => {
    const context = await browser.newContext({ reducedMotion: 'no-preference' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
    await page.goto(address)
    assert.equal(await page.textContent('#dados'), id.v5('a', id.v5.URL) + '|7200000|2 minutes')
    assert.equal(await page.locator('#ola-sao-paulo').count(), 1)
    const field = page.getByRole('textbox', { name: 'Recado' })
    const height = (wanted) => page.waitForFunction((wanted) => document.getElementById('altura').textContent === String(wanted) && document.getElementById('recado').offsetHeight === wanted, wanted)
    const row = await field.evaluate((el) => Number.parseFloat(getComputedStyle(el).lineHeight))
    // Two lines at first, then one for each line of the text, and the bar of the browser after the sixth.
    await height(row * 2)
    await field.fill('1\n2\n3\n4')
    await height(row * 4)
    await field.fill('1\n'.repeat(20))
    await height(row * 6)
    assert.equal(await field.evaluate((el) => el.scrollHeight > el.clientHeight), true)
    await field.fill('um texto comprido que passa da largura do campo e ocupa mais linhas do que as que escrevi')
    await page.waitForFunction((row) => document.getElementById('recado').offsetHeight > row * 2, row)
    // The copy that measures is not for who reads the page with a screen reader, nor for the keyboard.
    assert.deepEqual(await page.locator('textarea:not(#recado)').evaluateAll((all) => all.map((el) => [el.ariaHidden, el.tabIndex])), [['true', -1]])
    await field.fill('olá; tudo bem')
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement.id), 'guarda')
    await page.keyboard.press('Enter')
    await page.waitForSelector('#aviso', { state: 'attached' })
    assert.match(await page.textContent('#codigo'), /^[\w-]{10}$/)
    const [cookie] = await context.cookies()
    assert.deepEqual([cookie.name, decodeURIComponent(cookie.value), cookie.sameSite], ['recado', 'olá; tudo bem', 'Strict'])
    assert.ok(Math.abs(cookie.expires - Date.now() / 1000 - 7 * 86400) < 60)
    // 10 is 2.5rem, as in the project before.
    const [name, time, start] = await page.evaluate(() => {
      const el = document.getElementById('aviso')
      const [move] = el.getAnimations()
      move.pause()
      move.currentTime = 0
      const look = getComputedStyle(el)
      return [move.animationName, move.effect.getTiming().duration, look.opacity + look.transform]
    })
    assert.deepEqual([name, time, start], ['enter', 1000, '0matrix(1, 0, 0, 1, 0, -40)'])
    assert.deepEqual(errors, [])
  })
} finally {
  await browser.close()
  await remove()
}
await assert.rejects(access(app))
console.log('Identifiers, cookies, text, .env, the field that grows and the classes of animation passed')
