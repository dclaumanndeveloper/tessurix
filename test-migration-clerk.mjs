// migrate-next: Clerk, with a package that has its shape. The middleware gives the session to the page in the headers, protect() stops with an error of
// Next.js, <Show> is drawn in the server, a "use server" file of the package answers the browser, and the policy accepts the instance of the key.
import assert from 'node:assert/strict'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { app, root, cli, put, build, serve, remove } = await installedApp('migracao-clerk', {
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19',
})
const next = join(root, 'next-clerk')
const files = {
  'package.json': JSON.stringify({ name: 'clerk', dependencies: { next: '16.0.0', react: '^19', 'react-dom': '^19', '@clerk/nextjs': '7' } }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'proxy.ts': `import { clerkMiddleware } from "@clerk/nextjs/server"
export default clerkMiddleware(async (auth, req) => { if (req.nextUrl.pathname.startsWith("/painel")) await auth.protect() })
export const config = { matcher: ["/((?!_next|[^?]*\\\\.(?:js|css|ico)).*)", "/(api|trpc)(.*)"] }`,
  'app/layout.tsx': `import Link from "next/link"
import { ClerkProvider, Show, SignInButton, SignUpButton } from "@clerk/nextjs"
export const metadata = { title: "Clerk" }
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body><ClerkProvider dynamic>
    <header><Link href="/">Início</Link> <Link href="/entrar">Entrada</Link>
      <Show when="signed-out"><SignInButton /><SignUpButton><button className="cadastro">Cadastrar</button></SignUpButton></Show>
      <Show when={{ role: "chefe" }} fallback={<i id="papel">comum</i>}><i id="papel">chefe</i></Show>
    </header>{children}</ClerkProvider></body></html>
}`,
  'app/page.tsx': `import { auth } from "@clerk/nextjs/server"
export default async function Home() { const { userId } = await auth(); return <main><h1>Início</h1><p id="quem">{userId ?? "ninguém"}</p></main> }`,
  'app/painel/page.tsx': `import { auth } from "@clerk/nextjs/server"
export default async function Painel() { const { userId } = await auth.protect(); return <main><h1>Painel</h1><p id="quem">{userId}</p></main> }`,
  'app/entrar/[[...sign-in]]/page.tsx': `export default async function Entrar({ params }: { params: Promise<{ "sign-in"?: string[] }> }) { const p = await params; return <main><h1>Entrar</h1><p id="partes">{(p["sign-in"] ?? []).join("+")}</p></main> }`,
  'app/api/eu/route.ts': `import { auth } from "@clerk/nextjs/server"
export async function GET(request: Request) { const { userId } = await auth(); return Response.json({ userId, url: request.url, host: request.headers.get("host") }) }`,
  'public/clerk.js': 'window.carregado = (window.carregado ?? 0) + 1',
}
const conditions = (name) => ({ types: `./${name}.d.ts`, default: `./${name}.js` })
const library = {
  'package.json': JSON.stringify({
    name: '@clerk/nextjs', version: '7.0.0', type: 'module', exports: { '.': conditions('index'), './server': conditions('server') },
    imports: { '#components': { 'react-server': './components.server.js', default: './components.client.js' } }, peerDependencies: { next: '*', react: '*' },
  }),
  // A name of a namespace, which has no "use client" of its own.
  'index.js': `import * as Components from '#components'
export const ClerkProvider = Components.ClerkProvider
export const Show = Components.Show
export { SignInButton, SignUpButton } from './buttons.js'`,
  'index.d.ts': `import type { ReactNode } from 'react'
type Has = (input: { role: string }) => boolean
export declare function ClerkProvider(props: { children?: ReactNode; dynamic?: boolean; initialState?: unknown }): any
export declare function Show(props: { children?: ReactNode; fallback?: ReactNode; treatPendingAsSignedOut?: boolean; when: 'signed-in' | 'signed-out' | { role: string } | ((has: Has) => boolean) }): any
export declare function SignInButton(props: { children?: ReactNode }): any
export declare function SignUpButton(props: { children?: ReactNode }): any`,
  'components.server.js': `import 'server-only'
export function ClerkProvider() { throw Error('the version of the server') }
export function Show() { throw Error('the version of the server') }`,
  'components.client.js': `"use client"
import { createElement, Fragment, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Session } from './session.js'
import { invalidate } from './actions.js'
export function ClerkProvider({ children, initialState }) {
  const router = useRouter()
  useEffect(() => { window.sair = async () => { const text = await invalidate('a'); router.refresh(); return text } }, [])
  // React puts this script before everything that it draws.
  return createElement(Session, { value: initialState?.userId ?? '' }, createElement('script', { async: true, src: '/clerk.js', 'data-key': process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY }), createElement(Fragment, null, children))
}
export function Show() { throw Error('drawn in the server') }`,
  'session.js': `import { createContext } from 'react'
export const Session = createContext('')`,
  'buttons.js': `"use client"
import { Children, cloneElement, createElement, use, useState } from 'react'
import { Session } from './session.js'
const button = (text) => function Button({ children }) {
  const [n, setN] = useState(0)
  const child = children ? Children.only(children) : createElement('button', null, text)
  return createElement('span', { 'data-session': use(Session), 'data-n': n }, cloneElement(child, { onClick: () => setN(n + 1) }))
}
export const SignInButton = button('Entrar')
export const SignUpButton = button('Criar')`,
  'actions.js': `"use server"
import { cookies } from 'next/headers'
export async function invalidate(name) { (await cookies()).delete('__session'); return name + ' feito' }
export async function never() { throw Error('nobody calls it') }`,
  'server.d.ts': `import type { NextRequest, NextMiddleware } from 'next/server'
type Found = { userId: string | null; has: (input: { role: string }) => boolean }
export declare const auth: ((options?: { treatPendingAsSignedOut?: boolean }) => Promise<Found>) & { protect(): Promise<Found & { userId: string }> }
export declare function clerkMiddleware(run?: (auth: { protect(): Promise<unknown> }, request: NextRequest) => unknown): NextMiddleware
export declare function buildClerkProps(request: Request): { __clerk_ssr_state: { userId: string | null } }`,
  'server.js': `import 'server-only'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
const read = (text) => { const [userId, role] = (text ?? '').split('.'); return { userId: userId || null, has: (input) => input.role === role } }
const stop = (digest) => Object.assign(new Error(digest), { digest })
const auth = async () => read((await headers()).get('x-clerk-user'))
auth.protect = async () => { const found = await auth(); if (!found.userId) throw stop('NEXT_HTTP_ERROR_FALLBACK;404'); return found }
export { auth }
export const buildClerkProps = (request) => ({ __clerk_ssr_state: { userId: read(request.headers.get('x-clerk-user')).userId } })
export const clerkMiddleware = (run) => async (request) => {
  // Before the change, and the page still has to see it.
  await headers()
  const session = request.cookies.get('__session')?.value ?? ''
  const protect = async () => { if (!session) throw stop('NEXT_REDIRECT;replace;' + new URL('/entrar?volta=' + encodeURIComponent(request.url), request.url) + ';307;') }
  let response
  try { response = (await run?.({ protect }, request)) ?? NextResponse.next() } catch (error) {
    const [name, , url, status] = String(error.digest).split(';')
    if (name !== 'NEXT_REDIRECT') throw error
    response = NextResponse.redirect(url, Number(status))
  }
  if (response.headers.get('x-middleware-next')) {
    const names = [...request.headers.keys()]
    for (const name of names) response.headers.set('x-middleware-request-' + name, request.headers.get(name))
    response.headers.set('x-middleware-request-x-clerk-user', session)
    response.headers.set('x-middleware-override-headers', [...names, 'x-clerk-user'].join(','))
  }
  return response
}`,
}
const write = async (folder, list) => {
  for (const [name, text] of Object.entries(list)) {
    await mkdir(dirname(join(folder, name)), { recursive: true })
    await writeFile(join(folder, name), text)
  }
}
const instance = 'https://clerk.exemplo.com'
const env = { PUBLIC_CLERK_PUBLISHABLE_KEY: ['pk', 'live', Buffer.from('clerk.exemplo.com$').toString('base64')].join('_') }
const browser = await launchBrowser()
try {
  await write(next, files)
  for (const [name, text] of Object.entries(library)) await put('node_modules/@clerk/nextjs/' + name, text)
  await write(join(next, 'node_modules/@clerk/nextjs'), library)
  await rm(join(app, 'src/pages/index.tsx'), { force: true })
  const wrote = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', '.', '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(wrote.status, 0, wrote.stdout + wrote.stderr)
  assert.doesNotMatch(await readFile(join(app, 'MIGRACAO-NEXT.md'), 'utf8'), /cloneElement|componente/)
  const text = (path) => readFile(join(app, path), 'utf8')
  assert.match(await text('src/clerk.server.tsx'), /export async function Show\(/)
  assert.doesNotMatch(await text('src/clerk.server.tsx'), /SignedIn|Protect\(/)

  const visit = (mode) => async (base, log) => {
    const page = await browser.newPage({ locale: 'pt-BR' })
    const problems = []
    page.on('pageerror', (error) => problems.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && problems.push(message.text()))
    const open = async (path) => {
      await page.goto(base + path)
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    }
    const shown = () => page.evaluate(() => [document.querySelector('#quem').textContent, document.querySelector('#papel').textContent, document.querySelectorAll('.cadastro').length])
    try {
      const closed = await fetch(base + '/painel', { redirect: 'manual' })
      assert.deepEqual([closed.status, closed.headers.get('location')], [307, '/entrar?volta=' + encodeURIComponent(base + '/painel')])
      const first = await fetch(base + '/')
      assert.ok([...first.headers.keys()].every((name) => !name.startsWith('x-middleware')), String([...first.headers.keys()]))
      assert.match(first.headers.get('content-security-policy'), new RegExp(`script-src [^;]*${instance}.*connect-src [^;]*https://\\*\\.protect\\.clerk\\.com:\\* [^;]*${instance}`))
      assert.match(await first.text(), new RegExp('data-key="' + env.PUBLIC_CLERK_PUBLISHABLE_KEY.replace('$', '\\$')))
      assert.match(await (await fetch(base + '/entrar/a/b')).text(), /id="partes">a\+b</)
      const asked = await (await fetch(base + '/api/eu', { headers: { cookie: '__session=ana.chefe' } })).json()
      assert.deepEqual(asked, { userId: 'ana', url: base + '/api/eu', host: new URL(base).host })
      if (mode === 'dev') {
        // The address where the page is open, and not the one of the server.
        const local = base.replace('127.0.0.1', 'localhost')
        const other = await (await fetch(local + '/api/eu')).json()
        assert.deepEqual([other.url, other.host], [local + '/api/eu', new URL(local).host])
      }

      await open('/')
      assert.deepEqual(await shown(), ['ninguém', 'comum', 1])
      await page.locator('.cadastro').click()
      await page.locator('[data-n="1"] .cadastro').waitFor()
      await page.waitForFunction(() => window.carregado === 1)
      await page.context().addCookies([{ name: '__session', value: 'ana.chefe', url: base }])
      await open('/painel')
      assert.deepEqual(await shown(), ['ana', 'chefe', 0])
      // The function of the package takes the session away, and the page is drawn again.
      await page.getByRole('link', { name: 'Início' }).click()
      await page.getByRole('heading', { name: 'Início' }).waitFor()
      assert.equal(await page.evaluate(() => window.sair()), 'a feito')
      await page.locator('#quem', { hasText: 'ninguém' }).waitFor()
      await page.locator('.cadastro').waitFor()
    } catch (error) {
      error.message += '\n' + problems.join('\n') + log()
      throw error
    }
    assert.deepEqual(problems, [])
    // Only what the browser has can be called.
    const answer = await fetch(base + '/api/_tessurix', { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: '[]' })
    assert.ok(answer.status >= 400, String(answer.status))
    await page.close()
  }
  const made = build(env)
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit('start'), env)
  await serve('dev', visit('dev'), env)
  console.log('PASS the package of Clerk: middleware, session, protected pages, parts of the page, buttons, policy and functions of the package')
} finally {
  await browser.close()
  await remove()
}
