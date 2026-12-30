// The packages of fields: react-number-format, react-colorful, imask, react-imask, react-datepicker, react-image-crop, react-easy-crop, formik and TanStack Form. Their names, how a project of Next.js changes to them, and a page that uses them all.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { deflateSync } from 'node:zlib'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'
import { fieldsClassics, fieldsOwn, fieldsSince, sheetsOfFields } from './tools/next-fields.mjs'

const placeOf = (place, kind) => place.replace('@tessurix/runtime/', kind + '/').replace('@tessurix/react/', kind + '/react/')
/** The text of a module, with the ones that it gives whole. */
const textOf = async (file) => {
  const text = await readFile(file, 'utf8')
  const others = [...text.matchAll(/^export (?:type )?\* from '(\.[^']+)\.js'/gm)].map(([, path]) => textOf(join(dirname(file), path) + '.ts'))
  return [text, ...(await Promise.all(others))].join('\n')
}
const load = (place) => import(pathToFileURL(placeOf(place, 'dist') + '.js').href)
{
  // Every name of the table is in its module, as a value or as a type.
  const tables = [...Object.values(fieldsOwn), ...Object.values(fieldsClassics).flatMap((list) => list.map(([, table]) => table))]
  const modules = new Map()
  for (const [name, [place, other]] of tables.flatMap((table) => Object.entries(table)).filter(([name]) => name)) {
    if (!modules.has(place)) modules.set(place, { values: await load(place), text: await textOf(placeOf(place, 'src') + '.ts') })
    const { values, text } = modules.get(place)
    const wanted = other ?? name
    assert.ok(wanted in values || new RegExp(`^export (declare )?(type|interface|class) ${wanted}\\b|^export (type )?\\{[^}]*\\b${wanted}\\b`, 'm').test(text), `${place}: ${wanted}`)
  }
  assert.deepEqual(Object.keys(fieldsOwn).filter((name) => !name.includes('/') && fieldsSince[name] === undefined), [])
  // Every sheet has a file.
  for (const place of new Set(Object.values(sheetsOfFields))) assert.match(await readFile(placeOf(place, 'src'), 'utf8'), /^\/\*/)

  const change = (text, dependencies = {}, path = 'a.tsx') => {
    const files = new Map([[path, text]])
    const gone = ownPackages(files, sharedPackages('.', dependencies), dependencies)
    return [[...gone].sort(), files.get(path)]
  }
  const inReact = '@tessurix/react/small/'
  for (const [before, after, dependencies, path] of [
    ["import { NumericFormat, type NumberFormatValues } from 'react-number-format'\nimport { HexColorPicker } from 'react-colorful'", `import { NumericFormat } from '${inReact}number-format'\nimport type { NumberFormatValues } from '${inReact}number-format'\nimport { HexColorPicker } from '${inReact}colorful'`],
    ["import IMask from 'imask'\nimport { IMaskInput } from 'react-imask'", `import IMask from '@tessurix/runtime/small/imask'\nimport { IMaskInput } from '${inReact}imask'`],
    ["import DatePicker, { registerLocale } from 'react-datepicker'\nimport 'react-datepicker/dist/react-datepicker.css'", `import DatePicker from '${inReact}datepicker'\nimport { registerLocale } from '${inReact}datepicker'\nimport '@tessurix/react/datepicker.css'`, { 'react-datepicker': '^8.3.0' }],
    ["import { ReactCrop, type Crop } from 'react-image-crop'\nimport Cropper from 'react-easy-crop'", `import { ReactCrop } from '${inReact}image-crop'\nimport type { Crop } from '${inReact}image-crop'\nimport Cropper from '${inReact}easy-crop'`],
    // The version 11 gave ReactCrop without a name too.
    ["import ReactCrop, { centerCrop } from 'react-image-crop'", `import { ReactCrop, centerCrop } from '${inReact}image-crop'`, { 'react-image-crop': '^11.0.10' }],
    ["import * as F from 'formik'\nimport { useField } from 'formik'\nF.getIn({}, 'a')", `import * as F from '${inReact}formik'\nimport { useField } from '${inReact}formik'\nF.getIn({}, 'a')`],
    ["@import 'react-datepicker/dist/react-datepicker.min.css';\n@import url(\"~react-image-crop/dist/ReactCrop.css\");\n", "@import '@tessurix/react/datepicker.css';\n@import url(\"@tessurix/react/image-crop.css\");\n", {}, 'style.css'],
  ])
    assert.equal(change(before, dependencies, path)[1], after)
  // What stays: another name, an older version, and both packages of the masks when one of them stays.
  for (const [text, dependencies] of [
    ["import NumberFormat from 'react-number-format'", { 'react-number-format': '^4.9.4' }],
    ["import { Component } from 'react-image-crop'", { 'react-image-crop': '^11.0.0' }],
    ["import DatePicker from 'react-datepicker'", { 'react-datepicker': '^4.25.0' }],
    ["import 'react-image-crop/src/ReactCrop.scss'\nimport { ReactCrop } from 'react-image-crop'", {}],
    ["import IMask from 'imask'\nimport { IMaskMixin } from 'react-imask/esm/mixin'", {}],
  ])
    assert.deepEqual(change(text, dependencies), [[], text])
}
{
  // Some answers that are easy to get wrong.
  const { numericFormatter, patternFormatter, removeNumericFormat } = await load('@tessurix/react/small/number-format')
  const money = { thousandSeparator: '.', decimalSeparator: ',', prefix: 'R$ ', decimalScale: 2, fixedDecimalScale: true }
  assert.deepEqual([numericFormatter('1234567.891', money), numericFormatter('-0.5', money), patternFormatter('11987654321', { format: '(##) #####-####' })], ['R$ 1.234.567,89', '-R$ 0,50', '(11) 98765-4321'])
  assert.equal(removeNumericFormat('R$ 1.234,5', { from: { start: 0, end: 0 }, to: { start: 0, end: 10 }, lastValue: '' }, money), '1234.5')
  const { default: IMask } = await load('@tessurix/runtime/small/imask')
  const phone = IMask.createMask({ mask: [{ mask: '(00) 0000-0000' }, { mask: '(00) 00000-0000' }] })
  const written = (text) => {
    phone.resolve(text)
    return phone.value
  }
  assert.deepEqual([written('1133334444'), written('11987654321'), phone.unmaskedValue], ['(11) 3333-4444', '(11) 98765-4321', '11987654321'])
  const price = IMask.createMask({ mask: Number, scale: 2, thousandsSeparator: '.', radix: ',', padFractionalZeros: true, min: 0 })
  price.typedValue = 1234.5
  assert.deepEqual([price.value, price.typedValue], ['1.234,50', 1234.5])
  const { getIn, setIn, move, yupToFormErrors } = await load('@tessurix/react/small/formik')
  const first = { a: [{ b: 1 }], c: {} }
  const next = setIn(first, 'a[0].b', 2)
  assert.deepEqual([next, next.c === first.c, getIn(next, 'a.0.b'), setIn({}, 'x.0.y', 1), setIn({ a: 1 }, 'a', undefined), move([1, 2, 3], 0, 2)], [{ a: [{ b: 2 }], c: {} }, true, 2, { x: [{ y: 1 }] }, {}, [2, 3, 1]])
  assert.deepEqual(yupToFormErrors({ inner: [{ path: 'a.b', message: 'um' }, { path: 'a.b', message: 'dois' }] }), { a: { b: 'um' } })
  const { convertToPixelCrop, makeAspectCrop } = await load('@tessurix/react/small/image-crop')
  assert.deepEqual([convertToPixelCrop({ unit: '%', x: 10, y: 10, width: 50, height: 50 }, 200, 100), makeAspectCrop({ unit: 'px', width: 90 }, 3, 200, 20)], [{ unit: 'px', x: 20, y: 10, width: 100, height: 50 }, { unit: 'px', x: 0, y: 0, width: 60, height: 20 }])
}

/** A picture of 100 x 100: red, green, blue and white, one in each corner. */
function picture() {
  const rows = Buffer.concat(Array.from({ length: 100 }, (_, y) => Buffer.from([0, ...Array.from({ length: 100 }, (_, x) => (y < 50 ? (x < 50 ? [255, 0, 0] : [0, 255, 0]) : x < 50 ? [0, 0, 255] : [255, 255, 255])).flat()])))
  const crc = (data) => ~data.reduce((all, byte) => { let one = (all ^ byte) & 255; for (let n = 0; n < 8; n++) one = one & 1 ? (one >>> 1) ^ 0xedb88320 : one >>> 1; return (all >>> 8) ^ one }, -1) >>> 0
  const part = (name, data) => { const body = Buffer.concat([Buffer.from(name), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(data.length); sum.writeUInt32BE(crc(body)); return Buffer.concat([size, body, sum]) }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', Buffer.from([0, 0, 0, 100, 0, 0, 0, 100, 8, 2, 0, 0, 0])), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))])
}

const versions = { 'react-number-format': '^5.4.5', 'react-colorful': '^5.9.0', imask: '^7.6.1', 'react-imask': '^7.6.1', 'react-datepicker': '^9.1.0', 'react-image-crop': '^12.0.1', 'react-easy-crop': '^6.3.0', formik: '^2.4.9', 'date-fns': '^4.1.0' }
const { app, root, cli, build, serve, remove } = await installedApp('campos', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', strict: true, paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'ateliê', scripts: { dev: 'next dev', build: 'next build' }, dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', ...versions }, devDependencies: { typescript: '^5' } }),
  'public/foto.png': picture(),
  'app/globals.css': 'body { margin: 10px }\n.recorte { position: relative; width: 200px; height: 200px }',
  'app/layout.tsx': 'import "./globals.css"\nimport "react-datepicker/dist/react-datepicker.css"\nimport "react-image-crop/dist/ReactCrop.css"\nexport const metadata = { title: "Ateliê" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'import { Pedido } from "@/components/pedido"\nimport { Imagens } from "@/components/imagens"\nexport default function Home() { return <main><Pedido /><Imagens /></main> }',
  'components/pedido.tsx': `"use client"
import { useEffect, useState } from "react"
import { ErrorMessage, Field, FieldArray, Form, Formik, type FormikHelpers, useField } from "formik"
import { NumericFormat, PatternFormat } from "react-number-format"
import { HexColorInput, HexColorPicker } from "react-colorful"
import { IMaskInput, useIMask } from "react-imask"
import DatePicker, { registerLocale, setDefaultLocale } from "react-datepicker"
import { ptBR } from "date-fns/locale"
registerLocale("pt-BR", ptBR)
setDefaultLocale("pt-BR")
type Pedido = { nome: string; valor: number | undefined; itens: string[]; cor: string }
function Valor() {
  const [campo, estado, ajuda] = useField<number | undefined>("valor")
  return <><NumericFormat id="valor" value={campo.value ?? ""} thousandSeparator="." decimalSeparator="," prefix="R$ " decimalScale={2} onValueChange={({ floatValue }) => ajuda.setValue(floatValue)} onBlur={() => ajuda.setTouched(true)} />{estado.touched && estado.error && <i id="erro-valor">{estado.error}</i>}</>
}
function Placa() { const { ref, value, unmaskedValue } = useIMask<HTMLInputElement>({ mask: "aaa-0*00", prepareChar: (letra: string) => letra.toUpperCase() }); return <p><input id="placa" ref={ref} /><b id="placa-valor">{value}|{unmaskedValue}</b></p> }
export function Pedido() {
  const [cor, pinta] = useState("#aabbcc"), [telefone, liga] = useState(""), [dia, marca] = useState<Date | null>(new Date(2024, 1, 10)), [faixa, escolhe] = useState<[Date | null, Date | null]>([null, null]), [feito, faz] = useState(""), [pronta, avisa] = useState(false)
  useEffect(() => avisa(true), [])
  const envia = async (valores: Pedido, { resetForm, setStatus }: FormikHelpers<Pedido>) => { await new Promise((r) => setTimeout(r, 20)); faz(JSON.stringify(valores)); resetForm(); setStatus("enviado") }
  return <section data-pronta={pronta}>
    <Formik<Pedido> initialValues={{ nome: "", valor: undefined, itens: ["fio"], cor: "" }} validate={(v) => ({ ...(!v.nome && { nome: "sem nome" }), ...(!v.valor && { valor: "sem valor" }) })} onSubmit={envia}>
      {({ values, isSubmitting, status, dirty }) => <Form id="pedido">
        <Field name="nome" id="nome" /><ErrorMessage name="nome" component="i" /><Valor />
        <Field as="select" name="cor" id="cor-campo"><option value="">?</option><option value="azul">azul</option></Field>
        <FieldArray name="itens">{({ push, remove }) => <div>{values.itens.map((_, i) => <p key={i}><Field name={\`itens.\${i}\`} className="item" /><button type="button" className="tira" onClick={() => remove(i)}>x</button></p>)}<button type="button" id="mais" onClick={() => push("lã")}>mais</button></div>}</FieldArray>
        <button id="envia" disabled={isSubmitting}>envia</button><b id="estado">{String(dirty)} {status}</b>
      </Form>}
    </Formik>
    <p id="feito">{feito}</p>
    <PatternFormat id="cep" format="#####-###" mask="_" onValueChange={({ value }) => { document.title = value }} />
    <IMaskInput id="telefone" mask={[{ mask: "(00) 0000-0000" }, { mask: "(00) 00000-0000" }]} unmask onAccept={(valor: string) => liga(valor)} /><b id="telefone-valor">{telefone}</b><Placa />
    <HexColorPicker color={cor} onChange={pinta} /><HexColorInput id="cor" color={cor} onChange={pinta} prefixed /><b id="cor-valor">{cor}</b>
    <DatePicker id="dia" selected={dia} onChange={marca} dateFormat="dd/MM/yyyy" minDate={new Date(2024, 1, 5)} /><b id="dia-valor">{dia?.toDateString()}</b>
    <DatePicker inline selectsRange startDate={faixa[0]} endDate={faixa[1]} openToDate={new Date(2024, 4, 1)} onChange={escolhe} calendarClassName="faixa" /><b id="faixa">{faixa.map((d) => d?.getDate()).join()}</b>
  </section>
}`,
  'components/imagens.tsx': `"use client"
import { useRef, useState } from "react"
import { cropToCanvas, type PixelCrop, ReactCrop } from "react-image-crop"
import Cropper, { type Area } from "react-easy-crop"
export function Imagens() {
  const [corte, corta] = useState<PixelCrop>(), [ponto, leva] = useState({ x: 0, y: 0 }), [zoom, aproxima] = useState(1), [area, guarda] = useState<Area>(), [canto, le] = useState("")
  const foto = useRef<HTMLImageElement>(null), tela = useRef<HTMLCanvasElement>(null)
  const pinta = async (feito: PixelCrop) => { if (!foto.current || !tela.current || !feito.width) return; await cropToCanvas(foto.current, tela.current, feito); const { width, height } = tela.current; le([width, height, ...tela.current.getContext("2d")!.getImageData(width - 2, height - 2, 1, 1).data].join()) }
  return <section><ReactCrop {...(corte && { crop: corte })} onChange={corta} onComplete={pinta} aspect={1}><img id="foto" ref={foto} src="/foto.png" width={200} height={200} alt="" style={{ display: "block" }} /></ReactCrop><canvas ref={tela} hidden /><b id="canto">{canto}</b>
    <div className="recorte"><Cropper image="/foto.png" crop={ponto} zoom={zoom} aspect={1} onCropChange={leva} onZoomChange={aproxima} onCropComplete={(_, pontos) => guarda(pontos)} /></div><b id="area">{JSON.stringify(area)}</b><b id="zoom">{zoom > 1 ? "perto" : "longe"}</b></section>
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
assert.deepEqual(Object.keys({ ...dependencies, ...devDependencies }).filter((name) => name in versions), [])
const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr)

const browser = await launchBrowser()
try {
  await serve('start', async (address) => {
    const page = await (await browser.newContext({ timezoneId: 'America/Sao_Paulo', viewport: { width: 1000, height: 1800 } })).newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !/favicon\.ico/.test(message.location().url) && errors.push(message.text()))
    const shows = (id, text) => page.waitForFunction(([id, text]) => document.getElementById(id)?.textContent === text, [id, text], { timeout: 10_000 }).catch(async () => assert.equal(await page.textContent('#' + id), text))
    const html = await (await fetch(address)).text()
    assert.match(html, /<input[^>]*id="nome"/)
    assert.match(html, /maio 2024/)
    await page.goto(address)
    await page.locator('[data-pronta=true]').waitFor()

    // Formik with a masked number: first the errors, then what it sends.
    await page.click('#envia')
    await page.locator('#pedido i').first().waitFor()
    assert.deepEqual(await page.locator('#pedido i').allTextContents(), ['sem nome', 'sem valor'])
    await page.fill('#nome', 'Bia')
    await page.locator('#valor').pressSequentially('1234,5')
    assert.equal(await page.inputValue('#valor'), 'R$ 1.234,5')
    // The cursor stays where the person was, after a separator came in before it.
    await page.locator('#valor').evaluate((input) => input.setSelectionRange(4, 4))
    await page.keyboard.type('9')
    assert.deepEqual(await page.locator('#valor').evaluate((input) => [input.value, input.selectionStart]), ['R$ 19.234,5', 5])
    await page.selectOption('#cor-campo', 'azul')
    await page.click('#mais')
    await page.locator('.item').nth(1).fill('lã crua')
    await page.locator('.tira').first().click()
    await shows('estado', 'true ')
    await page.click('#envia')
    await shows('feito', '{"nome":"Bia","valor":19234.5,"itens":["lã crua"],"cor":"azul"}')
    await shows('estado', 'false enviado')
    assert.deepEqual([await page.inputValue('#nome'), await page.inputValue('#valor')], ['', ''])

    // The masks
    await page.locator('#cep').pressSequentially('01310100')
    assert.deepEqual([await page.inputValue('#cep'), await page.title()], ['01310-100', '01310100'])
    await page.locator('#telefone').pressSequentially('1133334444')
    assert.equal(await page.inputValue('#telefone'), '(11) 3333-4444')
    await page.locator('#telefone').pressSequentially('5')
    assert.equal(await page.inputValue('#telefone'), '(11) 33334-4445')
    await shows('telefone-valor', '11333344445')
    await page.locator('#placa').pressSequentially('bra2e19')
    await shows('placa-valor', 'BRA-2E19|BRA2E19')

    // The color
    await page.fill('#cor', '#FF0000')
    await shows('cor-valor', '#FF0000')
    const { x, y, width, height } = await page.locator('.react-colorful__saturation').boundingBox()
    await page.mouse.click(x + width - 0.5, y + height / 2)
    assert.match(await page.textContent('#cor-valor'), /^#[78][\da-f]0[01]0[01]$/)
    await page.locator('.react-colorful__hue [role=slider]').focus()
    await page.keyboard.press('End')
    await page.keyboard.press('Home')
    await page.waitForFunction(() => /^#[78][\da-f]0[01]0[01]$/.test(document.getElementById('cor-valor').textContent))

    // The dates, in Portuguese and with the look of the package
    await page.click('#dia')
    await page.locator('.react-datepicker-popper .react-datepicker__current-month').waitFor()
    assert.equal(await page.textContent('.react-datepicker-popper .react-datepicker__current-month'), 'fevereiro 2024')
    assert.equal(await page.locator('.react-datepicker-popper .react-datepicker__day--010').evaluate((day) => getComputedStyle(day).backgroundColor), 'rgb(33, 107, 165)')
    await page.locator('.react-datepicker-popper .react-datepicker__day--003').click({ force: true })
    await shows('dia-valor', 'Sat Feb 10 2024')
    await page.locator('.react-datepicker-popper .react-datepicker__navigation--next').click()
    await page.locator('.react-datepicker-popper .react-datepicker__day--015').click()
    await shows('dia-valor', 'Fri Mar 15 2024')
    assert.equal(await page.locator('.react-datepicker-popper').count(), 0)
    await page.fill('#dia', '20/06/2024')
    await shows('dia-valor', 'Thu Jun 20 2024')
    await page.keyboard.press('Escape')
    await page.locator('.react-datepicker-popper').waitFor({ state: 'detached' })
    await page.locator('.faixa .react-datepicker__day--008').click()
    await page.locator('.faixa .react-datepicker__day--012').click()
    await shows('faixa', '8,12')
    assert.equal(await page.locator('.faixa .react-datepicker__day--in-range').count(), 5)

    // A cut that is dragged, and what it draws: the picture shows at the double of its size, and the last point is white.
    const foto = await page.locator('#foto').boundingBox()
    await page.mouse.move(foto.x + 40, foto.y + 40)
    await page.mouse.down()
    await page.mouse.move(foto.x + 100, foto.y + 100, { steps: 4 })
    await page.mouse.move(foto.x + 160, foto.y + 160, { steps: 4 })
    await page.mouse.up()
    await page.waitForFunction(() => /,255,255,255,255$/.test(document.getElementById('canto').textContent), undefined, { timeout: 10_000 }).catch(async () => assert.fail(await page.textContent('#canto')))
    await shows('area', '{"width":100,"height":100,"x":0,"y":0}')
    const cut = await page.locator('.recorte').boundingBox()
    await page.mouse.move(cut.x + 100, cut.y + 100)
    await page.mouse.wheel(0, -200)
    await shows('zoom', 'perto')
    await page.waitForFunction(() => JSON.parse(document.getElementById('area').textContent).width < 100)
    assert.deepEqual(errors, [])
  })
} finally {
  await browser.close()
  await remove()
}
console.log('The packages of fields passed')
