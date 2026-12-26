// The forms that Tessurix has in place of React Hook Form and its resolvers, and the conversion to them.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createFormControl, get, set } from './dist/fields.js'
import { standardSchemaResolver, zodResolver } from './dist/resolvers.js'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

{
  // The rules, without a page: the inputs are plain objects.
  const input = (name, value = '', more = {}) => ({ name, value, type: 'text', focus() {}, ...more })
  const { control, register, handleSubmit, getValues, setValue, getFieldState, subscribe, reset } = createFormControl({ mode: 'onChange', defaultValues: { nome: 'Ana', itens: [{ preco: 1 }] } })
  const seen = []
  const stop = subscribe({ formState: { errors: true, isDirty: true }, callback: ({ isDirty, errors }) => seen.push([isDirty, errors?.nome?.type]) })
  const nome = input('nome')
  const field = register('nome', { required: 'diga', minLength: { value: 3, message: 'curto' } })
  field.ref(nome)
  assert.equal(nome.value, 'Ana')
  const before = getValues()
  nome.value = 'A'
  await field.onChange({ target: nome, type: 'change' })
  assert.deepEqual(seen.at(-1), [true, 'minLength'])
  // A change makes new objects, and what did not change stays the same.
  assert.deepEqual([before.nome, getValues('nome'), before.itens === getValues('itens')], ['Ana', 'A', true])
  let sent
  await handleSubmit((data) => (sent = data), (errors) => (sent = errors.nome.message))()
  assert.equal(sent, 'curto')
  setValue('nome', 'Bia', { shouldValidate: true, shouldDirty: true })
  await new Promise((done) => setTimeout(done, 5))
  assert.deepEqual([nome.value, getFieldState('nome').isDirty, getFieldState('nome').invalid], ['Bia', true, false])
  await handleSubmit((data) => (sent = data))()
  assert.deepEqual(sent, { nome: 'Bia', itens: [{ preco: 1 }] })
  reset()
  assert.deepEqual([getValues('nome'), control._formState.isDirty], ['Ana', false])
  stop()
  const tree = {}
  set(tree, 'a.0.b', 1)
  assert.deepEqual([tree, get(tree, 'a[0].b'), get(tree, 'a.1.b', 'x')], [{ a: [{ b: 1 }] }, 1, 'x'])
  // Names that reach the prototype are not written.
  set({}, '__proto__.sujo', 1)
  set({}, 'constructor.prototype.sujo', 1)
  assert.equal({}.sujo, undefined)
}
{
  const options = (criteriaMode) => ({ criteriaMode, fields: {}, names: ['itens.0.nome', 'itens'], shouldUseNativeValidation: false })
  const schema = { '~standard': { version: 1, vendor: 'x', validate: async (value) => (value.ok ? { value } : { issues: [{ message: 'um', path: ['itens', { key: 0 }, 'nome'] }, { message: 'lista', path: ['itens'] }, { message: 'tudo' }] }) } }
  const { errors } = await standardSchemaResolver(schema)({}, undefined, options('firstError'))
  assert.deepEqual([errors.itens[0].nome.message, errors.itens.root.message, errors.root.message], ['um', 'lista', 'tudo'])
  assert.deepEqual(await standardSchemaResolver(schema)({ ok: 1 }, undefined, options('all')), { values: { ok: 1 }, errors: {} })
  assert.throws(() => zodResolver({}), /schema of Zod/)
}
{
  const convert = (text, kept) => {
    const files = new Map([['a.tsx', text]])
    const gone = ownPackages(files, kept)
    return [files.get('a.tsx'), [...gone].sort()]
  }
  assert.deepEqual(convert("import { useForm, type SubmitHandler } from 'react-hook-form'\nimport { zodResolver } from '@hookform/resolvers/zod'\nimport { ErrorMessage } from '@hookform/error-message'"), [
    "import { useForm } from '@tessurix/react/fields'\nimport type { SubmitHandler } from '@tessurix/react/fields'\nimport { zodResolver } from '@tessurix/react/resolvers'\nimport { ErrorMessage } from '@tessurix/react/fields'",
    ['@hookform/error-message', '@hookform/resolvers', 'react-hook-form'],
  ])
  // A resolver without an equivalent keeps its package, and the form with it.
  const text = "import { useForm } from 'react-hook-form'\nimport { ajvResolver } from '@hookform/resolvers/ajv'"
  assert.deepEqual(convert(text), [text, []])
}

const libraries = { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24', zod: '^4' }
const { app, root, cli, put, build, serve, remove } = await installedApp('formularios-proprios', libraries)
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'loja', dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', zod: '^4', 'react-hook-form': '^7', '@hookform/resolvers': '^5' } }),
  'lib/pedido.ts': `import { z } from "zod"
export const pedido = z.object({ email: z.email("e-mail inválido"), forma: z.enum(["pix", "cartao"]), aceito: z.literal(true, "aceite os termos"), itens: z.array(z.object({ nome: z.string().min(1, "dê um nome"), quanto: z.number("diga quanto").min(1, "ao menos 1") })).min(1, "ponha um item") })
export type Pedido = z.infer<typeof pedido>
export type Rascunho = z.input<typeof pedido>`,
  // The form of shadcn/ui.
  'components/ui/form.tsx': `"use client"
import * as React from "react"
import { Controller, FormProvider, useFormContext, useFormState, type ControllerProps, type FieldPath, type FieldValues } from "react-hook-form"
const Form = FormProvider
const FormFieldContext = React.createContext<{ name: string }>({ name: "" })
const FormField = <V extends FieldValues = FieldValues, N extends FieldPath<V> = FieldPath<V>>({ ...props }: ControllerProps<V, N>) => <FormFieldContext.Provider value={{ name: props.name }}><Controller {...props} /></FormFieldContext.Provider>
const useFormField = () => { const field = React.useContext(FormFieldContext); const { getFieldState } = useFormContext(); const formState = useFormState({ name: field.name }); return { ...field, ...getFieldState(field.name, formState) } }
function FormControl({ children }: { children: React.ReactElement<Record<string, unknown>> }) { const { error, name } = useFormField(); return React.cloneElement(children, { id: name, "aria-invalid": !!error }) }
function FormMessage() { const { error, name } = useFormField(); return error ? <p id={"erro-" + name}>{String(error.message)}</p> : null }
export { Form, FormControl, FormField, FormMessage }`,
  'components/pedido.tsx': `"use client"
import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useFieldArray, useForm, useWatch, type Control, type SubmitHandler } from "react-hook-form"
import { Form, FormControl, FormField, FormMessage } from "@/components/ui/form"
import { pedido, type Pedido, type Rascunho } from "@/lib/pedido"
function Total({ control }: { control: Control<Rascunho, unknown, Pedido> }) { const itens = useWatch({ control, name: "itens" }); return <output id="total">{itens.reduce((soma, item) => soma + (item.quanto || 0), 0)}</output> }
export function Formulario() {
  const form = useForm<Rascunho, unknown, Pedido>({ resolver: zodResolver(pedido), defaultValues: { email: "", forma: "pix", itens: [{ nome: "caneta", quanto: 2 }] } })
  const { fields, append, remove, swap } = useFieldArray({ control: form.control, name: "itens" })
  const { errors, isDirty, isSubmitting } = form.formState
  const [enviado, setEnviado] = useState("")
  const envia: SubmitHandler<Pedido> = async (dados) => { const r = await fetch("/api/pedido", { method: "POST", body: JSON.stringify(dados) }); if (!r.ok) form.setError("email", { type: "servidor", message: await r.text() }); else setEnviado(await r.text()) }
  return <Form {...form}><form noValidate onSubmit={form.handleSubmit(envia)}>
    <FormField control={form.control} name="email" render={({ field }) => <><FormControl><input {...field} /></FormControl><FormMessage /></>} />
    <select id="forma" {...form.register("forma")}><option value="pix">Pix</option><option value="cartao">Cartão</option></select>
    <input id="aceito" type="checkbox" {...form.register("aceito")} />{errors.aceito && <p id="erro-aceito">{errors.aceito.message}</p>}
    {fields.map((item, i) => <fieldset key={item.id}><input id={"nome" + i} {...form.register(\`itens.\${i}.nome\`)} /><input id={"quanto" + i} type="number" {...form.register(\`itens.\${i}.quanto\`, { valueAsNumber: true })} /><button id={"tira" + i} type="button" onClick={() => remove(i)}>tirar</button><p id={"erro" + i}>{errors.itens?.[i]?.nome?.message ?? errors.itens?.[i]?.quanto?.message}</p></fieldset>)}
    <p id="erro-itens">{errors.itens?.root?.message ?? errors.itens?.message}</p><Total control={form.control} />
    <button id="mais" type="button" onClick={() => append({ nome: "", quanto: 1 })}>mais</button><button id="troca" type="button" onClick={() => swap(0, 1)}>trocar</button><button id="limpa" type="button" onClick={() => form.reset()}>limpar</button>
    <button id="envia" disabled={isSubmitting}>enviar</button><output id="estado">{isDirty ? "mudou" : "igual"}</output><output id="enviado">{enviado}</output>
  </form></Form>
}`,
  'app/api/pedido/route.ts': `import { pedido } from "@/lib/pedido"
export async function POST(request: Request) { const dados = pedido.parse(await request.json()); return dados.email.startsWith("nao") ? new Response("recusado", { status: 400 }) : new Response(dados.forma + ":" + dados.itens.map((item) => item.nome + item.quanto).join()) }`,
  'app/layout.tsx': `export const metadata = { title: "Pedido" }
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }`,
  'app/page.tsx': `import { Formulario } from "@/components/pedido"
export default function Home() { return <main><h1>Pedido</h1><Formulario /></main> }`,
}
const browser = await launchBrowser()
/** The same visit in React and with signals. */
const visit = async (address, log) => {
  const errors = []
  const context = await browser.newContext({ locale: 'pt-BR' })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => /error|warning/.test(message.type()) && !/favicon\.ico|\/api\/pedido/.test(message.location().url) && errors.push(message.text()))
  const text = (id, wanted) => page.waitForFunction(([id, wanted]) => (document.getElementById(id)?.textContent ?? '') === wanted, [id, wanted]).catch(async () => assert.fail(id + ': ' + wanted + ' ≠ ' + (await page.locator('#' + id).textContent({ timeout: 100 }).catch(() => 'nothing')) + '\n' + errors.join('\n') + log()))
  const focused = () => page.evaluate(() => document.activeElement.id)
  await page.goto(address)
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  assert.deepEqual([await page.inputValue('#nome0'), await page.inputValue('#quanto0')], ['caneta', '2'])
  await text('estado', 'igual')
  await page.click('#envia')
  await text('erro-email', 'e-mail inválido')
  await text('erro-aceito', 'aceite os termos')
  // The first wrong field in the order in which they were registered: a Controller comes after its form.
  assert.match(await focused(), /^(email|aceito)$/)
  await page.fill('#email', 'nao@x.co')
  await text('erro-email', '')
  await text('estado', 'mudou')
  await page.check('#aceito')
  await text('erro-aceito', '')
  await page.selectOption('#forma', 'cartao')
  await page.click('#mais')
  await page.waitForFunction(() => document.activeElement.id === 'nome1')
  await page.click('#envia')
  await text('erro1', 'dê um nome')
  await page.fill('#nome1', 'lápis')
  await text('erro1', '')
  await page.fill('#quanto1', '5')
  await text('total', '7')
  await page.click('#troca')
  await page.waitForFunction(() => document.querySelector('#nome0').value === 'lápis' && document.querySelector('#nome1').value === 'caneta')
  // What is typed after the change goes to the right row.
  await page.fill('#quanto0', '6')
  await text('total', '8')
  await page.click('#envia')
  await text('erro-email', 'recusado')
  await page.fill('#email', 'sim@x.co')
  await page.click('#envia')
  await text('enviado', 'cartao:lápis6,caneta2')
  await page.click('#tira0')
  await page.waitForFunction(() => document.querySelector('#nome0').value === 'caneta')
  await page.click('#tira0')
  await text('erro-itens', 'ponha um item')
  await page.click('#limpa')
  await text('estado', 'igual')
  await text('total', '2')
  assert.deepEqual([await page.inputValue('#email'), await page.inputValue('#nome0'), await page.inputValue('#forma'), await page.isChecked('#aceito')], ['', 'caneta', 'pix', false])
  assert.deepEqual(errors, [], log())
  await context.close()
}
try {
  const next = join(root, 'next')
  for (const [path, text] of Object.entries(project)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  for (const [name, more] of [['react-hook-form', {}], ['@hookform/resolvers', { peerDependencies: { 'react-hook-form': '^7' } }], ['outra', { peerDependencies: { 'react-hook-form': '^7' } }]]) {
    await mkdir(join(next, 'node_modules', name), { recursive: true })
    await writeFile(join(next, 'node_modules', name, 'package.json'), JSON.stringify({ name, version: '1.0.0', ...more }))
  }
  // Its own resolvers do not keep the package. Another library does.
  assert.deepEqual([...sharedPackages(next, { 'react-hook-form': '', '@hookform/resolvers': '' })], [])
  assert.deepEqual([...sharedPackages(next, { 'react-hook-form': '', outra: '' })], ['react-hook-form'])
  const empty = async () => {
    for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  }
  await empty()
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  assert(!('react-hook-form' in dependencies) && !('@hookform/resolvers' in dependencies) && 'zod' in dependencies, JSON.stringify(dependencies))
  let made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr + (await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8')))
  await serve('start', visit)
  await serve('dev', visit)

  // The same with signals.
  await empty()
  await put('src/style.css', "@import 'tailwindcss';\n")
  await put('src/pedido.ts', project['lib/pedido.ts'])
  await put('src/pages/api/pedido.server.ts', project['app/api/pedido/route.ts'].replace('@/lib/pedido', '../../pedido.js'))
  await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import Formulario from './pedido.client.js'
export default function Home() { return <main><h1>Pedido</h1><Formulario /></main> }`)
  await put('src/pages/pedido.client.tsx', `import { h, List, signal } from '@tessurix/runtime'
import { useFieldArray, useForm } from '@tessurix/runtime/fields'
import { zodResolver } from '@tessurix/runtime/resolvers'
import { pedido, type Pedido, type Rascunho } from '../pedido.js'
export default function Formulario() {
  const form = useForm<Rascunho, unknown, Pedido>({ resolver: zodResolver(pedido), defaultValues: { email: '', forma: 'pix', itens: [{ nome: 'caneta', quanto: 2 }] } })
  const itens = useFieldArray({ control: form.control, name: 'itens' })
  const enviado = signal('')
  const envia = form.handleSubmit(async (dados) => { const r = await fetch('/api/pedido', { method: 'POST', body: JSON.stringify(dados) }); if (!r.ok) form.setError('email', { type: 'servidor', message: await r.text() }); else enviado.set(await r.text()) })
  const lugar = (item: { id: string }, nome: string) => itens.fields.bind((todos) => nome + todos.findIndex(({ id }) => id === item.id))
  return <form novalidate onSubmit={envia}>
    <input id="email" {...form.register('email')} /><p id="erro-email">{form.error('email')}</p>
    <select id="forma" {...form.register('forma')}><option value="pix">Pix</option><option value="cartao">Cartão</option></select>
    <input id="aceito" type="checkbox" {...form.register('aceito')} /><p id="erro-aceito">{form.error('aceito')}</p>
    <List each={itens.fields} by={(item) => item.id} as="div">{(item) => <fieldset><input id={lugar(item, 'nome')} {...itens.register(item, 'nome')} /><input id={lugar(item, 'quanto')} type="number" {...itens.register(item, 'quanto', { valueAsNumber: true })} /><button id={lugar(item, 'tira')} type="button" onClick={() => itens.remove(itens.fields.get().findIndex(({ id }) => id === item.id))}>tirar</button><p id={lugar(item, 'erro')}>{itens.error(item, 'nome')}</p></fieldset>}</List>
    <p id="erro-itens">{itens.error()}</p><output id="total">{form.watch('itens').bind((todos) => todos.reduce((soma, item) => soma + (item.quanto || 0), 0))}</output>
    <button id="mais" type="button" onClick={() => itens.append({ nome: '', quanto: 1 })}>mais</button><button id="troca" type="button" onClick={() => itens.swap(0, 1)}>trocar</button><button id="limpa" type="button" onClick={() => form.reset()}>limpar</button>
    <button id="envia">enviar</button><output id="estado">{form.state.bind(({ isDirty }) => (isDirty ? 'mudou' : 'igual'))}</output><output id="enviado">{enviado}</output>
  </form>
}`)
  made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit)
} finally {
  await browser.close()
  await remove()
}
console.log('Forms with rules, resolvers and lists, in React and with signals, passed')
