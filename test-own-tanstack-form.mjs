// TanStack Form: @tanstack/react-form, form-core, react-form-nextjs, store and react-store. How a project of Next.js changes to the own code, and a page that uses it, with a form that the server checks.
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'

const load = (path) => import(pathToFileURL(`dist/${path}.js`).href)
{
  const change = (text, dependencies = {}) => {
    const files = new Map([['a.tsx', text]])
    return [[...ownPackages(files, sharedPackages('.', dependencies), dependencies)].sort(), files.get('a.tsx')]
  }
  const inReact = '@tessurix/react/small/'
  for (const [before, after, dependencies] of [
    ["import { useForm, type AnyFieldApi } from '@tanstack/react-form'\nimport { FormApi } from '@tanstack/form-core'", `import { useForm } from '${inReact}form'\nimport type { AnyFieldApi } from '${inReact}form'\nimport { FormApi } from '@tessurix/runtime/small/form'`, { '@tanstack/react-form': '^1.33.0' }],
    ["import { createServerValidate, formOptions } from '@tanstack/react-form-nextjs'", `import { createServerValidate } from '${inReact}form-server'\nimport { formOptions } from '${inReact}form'`],
    // Until 1.20 the server was in the same package.
    ["import { initialFormState } from '@tanstack/react-form/nextjs'\nimport { mergeForm, useTransform } from '@tanstack/react-form'", `import { initialFormState } from '${inReact}form-server'\nimport { mergeForm } from '${inReact}form'\nimport { useTransform } from '${inReact}form-server'`, { '@tanstack/react-form': '^1.11.0' }],
    ["import { Store } from '@tanstack/store'\nimport { useStore } from '@tanstack/react-store'", `import { Store } from '@tessurix/runtime/small/tanstack-store'\nimport { useStore } from '${inReact}tanstack-store'`, { '@tanstack/store': '^0.11.0', '@tanstack/react-store': '^0.9.1' }],
  ])
    assert.equal(change(before, dependencies)[1], after)
  // What stays: older versions, another place, and all of them when one stays.
  for (const [text, dependencies] of [
    ["import { useForm } from '@tanstack/react-form'", { '@tanstack/react-form': '^0.41.0' }],
    ["import { Derived } from '@tanstack/store'\nimport { useStore } from '@tanstack/react-store'", {}],
    ["import { useStore } from '@tanstack/react-store'", { '@tanstack/react-store': '^0.7.3' }],
    ["import { useForm } from '@tanstack/react-form'\nimport { FormApi } from '@tanstack/form-core/dist/esm/FormApi'", {}],
    ["import { useForm } from '@tanstack/react-form'", { '@tanstack/react-form-start': '^1.30.0' }],
  ])
    assert.deepEqual(change(text, dependencies), [[], text])
}
{
  // Without React.
  const { FormApi, FieldApi, FormGroupApi, getBy, setBy, deleteBy, revalidateLogic } = await load('small/form')
  const first = { a: [{ b: 1 }], c: {} }
  const next = setBy(first, 'a[0].b', (b) => b + 1)
  assert.deepEqual([next, next.c === first.c, getBy(next, 'a[0].b'), deleteBy(next, 'a[0]')], [{ a: [{ b: 2 }], c: {} }, true, 2, { a: [], c: {} }])

  const sent = []
  const form = new FormApi({
    defaultValues: { nome: '', itens: [{ q: 1 }, { q: 2 }] },
    validators: { onSubmit: ({ value }) => (value.itens.length > 2 ? { form: 'muitos', fields: { nome: 'curto' } } : undefined) },
    onSubmit: ({ value }) => sent.push(value),
  })
  form.mount()
  const nome = new FieldApi({ form, name: 'nome', validators: { onChange: ({ value }) => (value ? undefined : 'vazio'), onChangeAsyncDebounceMs: 5, onChangeAsync: async ({ value }) => (value === 'ana' ? 'em uso' : undefined) } })
  nome.mount()
  let told = 0
  const { unsubscribe } = form.store.subscribe(() => told++)
  nome.handleChange('x')
  nome.handleChange('')
  assert.deepEqual([nome.state.meta.errors, form.state.canSubmit, form.state.isDirty], [['vazio'], false, true])
  nome.handleChange('an')
  nome.handleChange('ana')
  await new Promise((done) => setTimeout(done, 30))
  assert.deepEqual(nome.state.meta.errors, ['em uso'])
  unsubscribe()
  const before = told
  nome.handleChange('bia')
  assert.ok(before > 3 && told === before)
  await new Promise((done) => setTimeout(done, 30))
  // The state of a line goes with it.
  const second = new FieldApi({ form, name: 'itens[1].q' })
  new FieldApi({ form, name: 'itens[0].q' }).mount()
  second.mount()
  second.setMeta((meta) => ({ ...meta, isBlurred: true }))
  await form.removeFieldValue('itens', 0)
  assert.deepEqual([form.state.values.itens, form.getFieldMeta('itens[0].q').isBlurred], [[{ q: 2 }], true])
  form.pushFieldValue('itens', { q: 3 })
  form.pushFieldValue('itens', { q: 4 })
  await form.handleSubmit()
  assert.deepEqual([sent.length, form.state.errors, form.getFieldMeta('nome').errors], [0, ['muitos'], ['curto']])
  await form.removeFieldValue('itens', 0)
  await form.handleSubmit()
  assert.deepEqual([sent, form.state.isSubmitted, form.state.submissionAttempts], [[{ nome: 'bia', itens: [{ q: 3 }, { q: 4 }] }], true, 2])
  form.reset()
  assert.deepEqual([form.state.values.nome, form.state.isPristine, form.state.submissionAttempts], ['', true, 0])

  // Nothing before the first try to send, and then on each change.
  const late = new FormApi({ defaultValues: { a: '' }, validationLogic: revalidateLogic(), validators: { onDynamic: ({ value }) => (value.a ? undefined : 'falta') } })
  late.mount()
  late.setFieldValue('a', '')
  const quiet = late.state.errors
  await late.handleSubmit()
  const loud = late.state.errors
  late.setFieldValue('a', 'z')
  assert.deepEqual([quiet, loud, late.state.errors], [[], ['falta'], []])

  const steps = new FormApi({ defaultValues: { um: { a: '' }, dois: { b: '' } } })
  steps.mount()
  const done = []
  const step = new FormGroupApi({ form: steps, name: 'um', validators: { onChange: ({ value }) => (value.a ? undefined : { fields: { a: 'sem a' } }) }, onGroupSubmit: ({ value }) => done.push(value) })
  step.mount()
  new FieldApi({ form: steps, name: 'um.a' }).mount()
  await step.handleSubmit()
  assert.deepEqual(done, [])
  steps.setFieldValue('um.a', '1')
  await step.handleSubmit()
  assert.deepEqual([done, step.state.meta.isSubmitted, steps.state.isSubmitted], [[{ a: '1' }], true, false])

  const { createAtom, createStore, batch } = await load('small/tanstack-store')
  const one = createAtom(1)
  let runs = 0
  const twice = createStore(() => (runs++, one.get() * 2))
  const seen = []
  const stop = createStore(() => twice.state + one.get()).subscribe((value) => seen.push(value))
  batch(() => (one.set(2), one.set(3)))
  one.set(3)
  stop.unsubscribe()
  one.set(9)
  assert.deepEqual([seen, runs, twice.state], [[9], 2, 18])

  const { decode } = await load('small/form-data')
  const data = new FormData()
  for (const [name, value] of [['nome', 'Bia'], ['itens.0.q', '2'], ['itens[1].q', '3.5'], ['itens.1.ok', 'on'], ['dia', '2024-05-06'], ['__proto__.x', '1']]) data.append(name, value)
  const read = decode(data, { numbers: ['itens.$.q'], booleans: ['itens.$.ok'], dates: ['dia'], arrays: ['marcas'] })
  assert.deepEqual([read, {}.x], [{ nome: 'Bia', itens: [{ q: 2, ok: false }, { q: 3.5, ok: true }], dia: new Date('2024-05-06T00:00:00.000Z'), marcas: [] }, undefined])
}

const versions = { '@tanstack/react-form': '^1.33.6', '@tanstack/react-form-nextjs': '^1.33.6', '@tanstack/react-store': '^0.11.0' }
const { app, root, cli, build, serve, remove } = await installedApp('etapas', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', strict: true, paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'oficina', scripts: { dev: 'next dev', build: 'next build' }, dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', ...versions }, devDependencies: { typescript: '^5' } }),
  'app/layout.tsx': 'export const metadata = { title: "Oficina" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'import { Pedido } from "@/components/pedido"\nimport { Contato } from "@/components/contato"\nexport default function Home() { return <main><Pedido /><Contato /></main> }',
  'lib/contato.ts': `import { formOptions } from "@tanstack/react-form-nextjs"
export const contato = formOptions({ defaultValues: { apelido: "", idade: 0 } })`,
  'app/actions.ts': `"use server"
import { createServerValidate, ServerValidateError } from "@tanstack/react-form-nextjs"
import { contato } from "@/lib/contato"
const confere = createServerValidate({ ...contato, onServerValidate: ({ value }) => (value.idade < 12 ? "O servidor pede 12 anos" : undefined) })
export async function envia(_: unknown, dados: FormData) {
  try {
    const { idade } = await confere(dados, { numbers: ["idade"] })
    return { values: undefined, errors: [], errorMap: { onServer: undefined }, recebido: idade + 1 }
  } catch (erro) {
    if (erro instanceof ServerValidateError) return erro.formState
    throw erro
  }
}`,
  'components/contato.tsx': `"use client"
import { useActionState } from "react"
import { initialFormState, mergeForm, useForm, useTransform } from "@tanstack/react-form-nextjs"
import { useStore } from "@tanstack/react-store"
import { envia } from "@/app/actions"
import { contato } from "@/lib/contato"
export function Contato() {
  const [estado, acao] = useActionState(envia, initialFormState)
  const form = useForm({ ...contato, transform: useTransform((base) => mergeForm(base, estado ?? {}), [estado]) })
  const erros = useStore(form.store, (s) => s.errors)
  return <form id="contato" action={acao as never} onSubmit={() => form.handleSubmit()}>
    {erros.map((erro) => <i key={String(erro)}>{String(erro)}</i>)}
    <form.Field name="idade" validators={{ onChange: ({ value }) => (value < 8 ? "Menos de 8" : undefined) }}>{(campo) => <p><input id="idade" name="idade" type="number" value={campo.state.value} onChange={(e) => campo.handleChange(e.target.valueAsNumber)} />{campo.state.meta.errors.map((erro) => <em key={erro}>{erro}</em>)}</p>}</form.Field>
    <button id="manda">manda</button><b id="recebido">{String((estado as { recebido?: number })?.recebido)}</b>
  </form>
}`,
  'components/campos.tsx': `"use client"
import { createFormHook, createFormHookContexts } from "@tanstack/react-form"
const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()
function Texto({ rotulo }: { rotulo: string }) {
  const campo = useFieldContext<string>()
  return <label>{rotulo}<input id={campo.name} value={campo.state.value} onChange={(e) => campo.handleChange(e.target.value)} onBlur={campo.handleBlur} />{!campo.state.meta.isValid && <i>{campo.state.meta.errors.join()}</i>}</label>
}
function Envia() { const form = useFormContext(); return <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>{([pode, indo]) => <button id="envia" disabled={!pode}>{indo ? "..." : "envia"}</button>}</form.Subscribe> }
export const { useAppForm, withFieldGroup } = createFormHook({ fieldComponents: { Texto }, formComponents: { Envia }, fieldContext, formContext })
export const Senhas = withFieldGroup({
  defaultValues: { senha: "", repete: "" },
  render: ({ group }) => <fieldset>
    <group.AppField name="senha">{(campo) => <campo.Texto rotulo="Senha" />}</group.AppField>
    <group.AppField name="repete" validators={{ onChangeListenTo: ["senha"], onChange: ({ value }) => (value === group.getFieldValue("senha") ? undefined : "diferente") }}>{(campo) => <campo.Texto rotulo="Repete" />}</group.AppField>
  </fieldset>,
})`,
  'components/pedido.tsx': `"use client"
import { useEffect, useState } from "react"
import { useStore } from "@tanstack/react-store"
import { Senhas, useAppForm } from "@/components/campos"
export function Pedido() {
  const [feito, faz] = useState(""), [pronta, avisa] = useState(false)
  useEffect(() => avisa(true), [])
  const form = useAppForm({
    defaultValues: { nome: "", itens: [] as { nome: string }[], conta: { senha: "", repete: "" } },
    validators: { onSubmit: ({ value }) => (value.itens.length ? undefined : { form: "sem itens", fields: { nome: "confira" } }) },
    onSubmit: async ({ value }) => { await new Promise((r) => setTimeout(r, 30)); faz(JSON.stringify(value)) },
  })
  const erros = useStore(form.store, (s) => s.errors)
  return <form id="pedido" data-pronta={pronta} onSubmit={(e) => { e.preventDefault(); void form.handleSubmit() }}>
    <form.AppField name="nome" validators={{ onBlur: ({ value }) => (value ? undefined : "obrigatório"), onChangeAsyncDebounceMs: 20, onChangeAsync: async ({ value }) => (value === "ana" ? "em uso" : undefined) }}>{(campo) => <campo.Texto rotulo="Nome" />}</form.AppField>
    <form.Field name="itens" mode="array">{(itens) => <div>
      {itens.state.value.map((_, i) => <p key={i}><form.Field name={\`itens[\${i}].nome\`}>{(campo) => <input className="item" value={campo.state.value} onChange={(e) => campo.handleChange(e.target.value)} />}</form.Field><button type="button" className="tira" onClick={() => itens.removeValue(i)}>x</button></p>)}
      <button type="button" id="mais" onClick={() => itens.pushValue({ nome: "" })}>+</button><button type="button" id="troca" onClick={() => itens.swapValues(0, 1)}>troca</button>
    </div>}</form.Field>
    <Senhas form={form} fields="conta" />
    <form.AppForm><form.Envia /></form.AppForm><b id="erros">{erros.map(String).join()}</b><b id="feito">{feito}</b>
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
const { dependencies, devDependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
assert.deepEqual(Object.keys({ ...dependencies, ...devDependencies }).filter((name) => name.startsWith('@tanstack/')), [])
// The actions of a converted project say no to everyone until one writes who may call them.
const route = join(app, 'src/pages/api/actions/actions.server.ts')
const closed = await readFile(route, 'utf8')
assert.match(closed, /authorize: \(\) => false/)
await writeFile(route, closed.replace('authorize: () => false', 'authorize: () => true'))
const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr)

const browser = await launchBrowser()
try {
  await serve('start', async (address) => {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !/favicon\.ico/.test(message.location().url) && errors.push(message.text()))
    const shows = (at, text) => page.waitForFunction(([at, text]) => document.querySelector(at)?.textContent === text, [at, text], { timeout: 10_000 }).catch(async () => assert.equal(await page.textContent(at), text))
    assert.match(await (await fetch(address)).text(), /<input[^>]*id="conta\.repete"/)
    await page.goto(address)
    await page.locator('#pedido[data-pronta=true]').waitFor()

    // The rules of a field: when one leaves it, and an answer that takes some time.
    await page.focus('#nome')
    await page.focus('#mais')
    await shows('label:has(#nome) i', 'obrigatório')
    assert.equal(await page.isDisabled('#envia'), true)
    await page.locator('#nome').pressSequentially('ana')
    await shows('label:has(#nome) i', 'obrigatório,em uso')
    await page.fill('#nome', 'bia')
    await page.focus('#mais')
    await page.locator('label:has(#nome) i').waitFor({ state: 'detached' })
    // The rule of a field that looks at another one.
    await page.fill('#conta\\.senha', 'a1')
    await shows('label:has(#conta\\.repete) i', 'diferente')
    await page.fill('#conta\\.repete', 'a1')
    await page.locator('label:has(#conta\\.repete) i').waitFor({ state: 'detached' })
    await page.click('#envia')
    await shows('#erros', 'sem itens')
    await shows('label:has(#nome) i', 'confira')
    // The lines
    for (const text of ['lixa', 'cola', 'pino']) {
      await page.click('#mais')
      await page.locator('.item').last().fill(text)
    }
    await page.click('#troca')
    await page.locator('.tira').nth(1).click()
    assert.deepEqual(await page.locator('.item').evaluateAll((all) => all.map((one) => one.value)), ['cola', 'pino'])
    // What the try to send said of a field goes away when that field changes.
    await page.fill('#nome', 'bia l')
    await page.locator('#envia:enabled').waitFor()
    await page.click('#envia')
    await shows('#feito', '{"nome":"bia l","itens":[{"nome":"cola"},{"nome":"pino"}],"conta":{"senha":"a1","repete":"a1"}}')

    // The server says no, and its answer is in the form.
    await page.fill('#idade', '5')
    await shows('#contato em', 'Menos de 8')
    await page.fill('#idade', '10')
    await page.locator('#contato em').waitFor({ state: 'detached' })
    await page.click('#manda')
    await shows('#contato > i', 'O servidor pede 12 anos')
    await page.fill('#idade', '20')
    await page.click('#manda')
    await shows('#recebido', '21')
    assert.deepEqual(errors, [])
  })
} finally {
  await browser.close()
  await remove()
}
console.log('TanStack Form passed')
