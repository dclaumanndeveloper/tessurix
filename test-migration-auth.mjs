// migrate-next with NextAuth: a project of version 5 and one of version 4, converted, built and used with a password and a provider.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { installedApp } from './tools/installed-app.mjs'

// Made for each run, so the file has no password.
const right = randomUUID()
const common = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@/*': ['./*'] }, strict: true, jsx: 'preserve' } }),
  'app/layout.tsx': `export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }`,
}
const five = {
  ...common,
  'package.json': JSON.stringify({ name: 'cinco', dependencies: { next: '16.5.3', react: '19.2.0', 'react-dom': '19.2.0', 'next-auth': '5.0.0-beta.30' } }),
  'types/next-auth.d.ts': `import { type DefaultSession } from 'next-auth'
declare module 'next-auth' {
  interface User { papel?: string }
  interface Session { user: { papel: string } & DefaultSession['user']; tema?: string }
}
declare module 'next-auth/jwt' { interface JWT { papel?: string } }`,
  'auth.config.ts': `import type { NextAuthConfig } from 'next-auth'
import { NextResponse } from 'next/server'

export const authConfig = {
  trustHost: true,
  pages: { signIn: '/entrar', signOut: '/sair' },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const dentro = !!auth?.user
      if (nextUrl.pathname.startsWith('/painel')) return dentro
      if (nextUrl.pathname === '/fechada') return NextResponse.json({ erro: 'fechada' }, { status: 401 })
      if (dentro && nextUrl.pathname === '/entrar') return Response.redirect(new URL('/painel', nextUrl))
      return true
    },
  },
  providers: [],
} satisfies NextAuthConfig
`,
  'auth.ts': `import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import GitHub from 'next-auth/providers/github'
import Keycloak from 'next-auth/providers/keycloak'
import Google from 'next-auth/providers/google'
import Apple from 'next-auth/providers/apple'
import Mastodon from 'next-auth/providers/mastodon'
import Okta from 'next-auth/providers/okta'
import ClickUp from 'next-auth/providers/click-up'
import WeChat from 'next-auth/providers/wechat'
import Bungie from 'next-auth/providers/bungie'
import { authConfig } from './auth.config'

const contas = [{ id: '1', name: 'Bia', email: 'bia@exemplo.com', senha: '${right}', papel: 'chefe' }]

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  session: { strategy: 'jwt', maxAge: 3600 },
  providers: [
    GitHub,
    Google({ authorization: { params: { prompt: 'consent', scope: 'openid email' } }, allowDangerousEmailAccountLinking: true }),
    Keycloak({ clientId: 'cliente' }),
    Apple,
    Mastodon({ issuer: 'https://mastodon.example' }),
    Okta({ id: 'okta-b', name: 'Filial', clientId: 'b' }),
    ClickUp,
    WeChat({ clientId: process.env.AUTH_WECHAT_ID, clientSecret: 'x', platformType: 'WebsiteApp' }),
    Bungie,
    Credentials({
      async authorize(credentials) {
        const { email, password } = credentials
        const conta = contas.find((item) => item.email === email && item.senha === password)
        return conta ? { id: conta.id, name: conta.name, email: conta.email, papel: conta.papel } : null
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    jwt({ token, user }) {
      if (user) token.papel = user.papel ?? 'pessoa'
      return token
    },
    session({ session, token }) {
      if (token.papel) session.user.papel = token.papel
      session.tema = 'claro'
      return session
    },
    redirect({ url }) { return url },
  },
})
`,
  'proxy.ts': `export { auth as proxy } from '@/auth'
export const config = { matcher: ['/((?!api|_next).*)'] }
`,
  'app/api/auth/[...nextauth]/route.ts': `import { handlers } from '@/auth'\nexport const { GET, POST } = handlers\n`,
  'app/api/eu/route.ts': `import { auth } from '@/auth'
import { NextResponse } from 'next/server'
export const GET = auth(function GET(req) {
  if (!req.auth) return NextResponse.json({ erro: 'ninguém' }, { status: 401 })
  return NextResponse.json({ nome: req.auth.user.name, caminho: req.nextUrl.pathname })
})`,
  'lib/acoes.ts': `'use server'
import { AuthError } from 'next-auth'
import { signIn, signOut } from '@/auth'
export async function autenticar(formData: FormData) {
  try {
    await signIn('credentials', formData)
  } catch (error) {
    if (error instanceof AuthError) return
    throw error
  }
}
export async function sair() { await signOut({ redirectTo: '/entrar' }) }`,
  'app/entrar/page.tsx': `import { autenticar } from '@/lib/acoes'
import { signIn } from '@/auth'
export default function Page() {
  return <main><h1>Entrar</h1>
    <form action={autenticar}><input name="email" /><input name="password" type="password" /><input type="hidden" name="redirectTo" value="/painel" /><button>Com senha</button></form>
    <form action={async () => { 'use server'; await signIn('github', { redirectTo: '/painel' }) }}><button>Com GitHub</button></form></main>
}`,
  'app/painel/page.tsx': `import { SessionProvider } from 'next-auth/react'
import type { Session } from 'next-auth'
import { auth, signOut } from '@/auth'
import { Quem } from '@/components/quem'
const nome = (session: Session | null) => session?.user.name
export default async function Page() {
  const session = await auth()
  return <SessionProvider session={session}><main><h1>Painel de {nome(session)}</h1><p>{session?.user.papel} {session?.tema}</p><Quem />
    <form action={async () => { 'use server'; await signOut({ redirectTo: '/entrar' }) }}><button>Sair</button></form></main></SessionProvider>
}`,
  'components/quem.tsx': `'use client'
import { signIn, signOut, useSession } from 'next-auth/react'
export function Quem() {
  const { data, status } = useSession()
  return <div><b>{status} {data?.user?.name}</b><button onClick={() => signIn('github', { callbackUrl: '/painel' })}>GitHub</button><button onClick={() => signOut({ callbackUrl: '/' })}>Fora</button></div>
}`,
}
const four = {
  ...common,
  'package.json': JSON.stringify({ name: 'quatro', dependencies: { next: '15.0.0', react: '19.2.0', 'react-dom': '19.2.0', 'next-auth': '4.24.11' } }),
  'lib/auth.ts': `import { getServerSession, type NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import GoogleProvider from 'next-auth/providers/google'
export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt' },
  providers: [
    GoogleProvider({ clientId: process.env.GOOGLE_ID!, clientSecret: process.env.GOOGLE_SECRET! }),
    CredentialsProvider({
      name: 'Conta',
      credentials: { email: { label: 'E-mail', type: 'email' }, senha: { label: 'Senha', type: 'password' } },
      async authorize(credentials) {
        if (credentials?.senha !== '${right}') return null
        return { id: '9', name: 'Caio', email: credentials.email }
      },
    }),
  ],
}
export const sessao = () => getServerSession(authOptions)
`,
  'app/api/auth/[...nextauth]/route.ts': `import NextAuth from 'next-auth'
import { authOptions } from '@/lib/auth'
const handler = NextAuth(authOptions)
export { handler as GET, handler as POST }
`,
  'app/page.tsx': `import { getServerSession } from 'next-auth/next'
import { authOptions, sessao } from '@/lib/auth'
export default async function Page() {
  const session = await getServerSession(authOptions)
  return <main><h1>{session?.user?.name ?? 'ninguém'}</h1><p>{(await sessao())?.user.email}</p></main>
}`,
}
async function convert(name, files, shown) {
  const made = await installedApp(name, { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' })
  const next = join(made.root, 'antigo')
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  const done = spawnSync(process.execPath, [made.cli, 'migrate-next', next, '--write', '.'], { cwd: made.app, encoding: 'utf8' })
  assert.equal(done.status, 0, done.stderr)
  const read = (path) => readFile(join(made.app, path), 'utf8')
  if (process.env.VER) for (const path of ['MIGRACAO-NEXT.md', ...shown]) console.log('=====', path + '\n' + (await read(path).catch((error) => error.message)))
  return { ...made, read }
}
const secret = { AUTH_SECRET: randomUUID() + randomUUID(), AUTH_GITHUB_ID: 'git', AUTH_GITHUB_SECRET: 'x', AUTH_GOOGLE_ID: 'g', AUTH_GOOGLE_SECRET: 'x', AUTH_KEYCLOAK_SECRET: 'x', AUTH_KEYCLOAK_ISSUER: 'https://contas.example', GOOGLE_ID: 'g', GOOGLE_SECRET: 'x' }
const cookies = (res) => res.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ')
const plain = async (res) => (await res.text()).replaceAll(/<!--.*?-->/g, '')

{
  const { app, build, serve, read, remove } = await convert('cinco', five, ['src/auth.config.ts', 'src/auth.server.ts', 'src/auth-types.d.ts', 'src/pages/_middleware.server.ts', 'src/pages/api/auth/[...nextauth]/route.server.ts', 'src/pages/api/eu/route.server.ts', 'src/lib/acoes.server.ts', 'src/pages/entrar/index.server.tsx', 'src/pages/painel/index.server.tsx', 'src/components/quem.tsx'])
  const report = await read('MIGRACAO-NEXT.md')
  for (const text of ['pages.signOut não existe', 'callbacks.redirect não existe', 'Provedor bungie', 'Defina AUTH_SECRET', 'Confira fields']) assert(report.includes(text), text)
  const auth = await read('src/auth.server.ts')
  for (const text of ['github()', "google({ scope: 'openid email', params: { prompt: 'consent' }, linkByVerifiedEmail: true })", "keycloak({ clientId: 'cliente' })", 'apple()', "mastodon({ issuer: 'https://mastodon.example' })", "{ ...okta({ clientId: 'b' }), id: 'okta-b', name: 'Filial' }", 'clickup()', "platform: 'website'", "fields: { email: { type: 'email' }, password: { type: 'password' } }", 'updateSession: unstable_update, middleware }']) assert(auth.includes(text), text + '\n' + auth)
  assert.match(await read('src/pages/_middleware.server.ts'), /^export \{ middleware as default \} from '\.\.\/auth\.server\.js'\nexport const matcher = /)
  for (const path of ['src/pages/entrar/index.server.tsx', 'src/pages/painel/index.server.tsx']) await writeFile(join(app, path), (await read(path)).replaceAll('() => false', '() => true'))
  const result = build(secret)
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (base) => {
    const go = (path, cookie = '', init = {}) => fetch(base + path, { redirect: 'manual', ...init, headers: { origin: base, cookie, ...init.headers } })
    const away = await go('/painel?a=1')
    assert.deepEqual([away.status, away.headers.get('location')], [307, '/entrar?callbackUrl=%2Fpainel%3Fa%3D1'])
    assert.equal((await go('/fechada')).status, 401)
    assert.equal((await go('/api/eu')).status, 401)
    const page = await plain(await go('/entrar'))
    const send = async (label, html, at, fields = {}, cookie = '') => {
      const body = new FormData()
      for (const [name, value] of Object.entries(fields)) body.append(name, value)
      return go(at + /action="([^"]+)"/.exec(html.split('<form').find((part) => part.includes('>' + label + '<')))[1], cookie, { method: 'POST', body })
    }
    const wrong = await send('Com senha', page, '/entrar', { email: 'bia@exemplo.com', password: randomUUID() })
    assert.deepEqual([wrong.status, wrong.headers.get('location'), cookies(wrong)], [303, '/entrar', ''])
    const git = await send('Com GitHub', page, '/entrar')
    assert.equal(git.headers.get('location'), '/api/auth/go')
    const entered = await send('Com senha', page, '/entrar', { email: 'bia@exemplo.com', password: right, redirectTo: '/painel' })
    assert.equal(entered.headers.get('location'), '/painel')
    const cookie = cookies(entered)
    const inside = await plain(await go('/painel', cookie))
    assert.match(inside, /Painel de Bia<\/h1><p>chefe claro/)
    assert.equal(new URL((await go('/entrar', cookie)).headers.get('location'), base).pathname, '/painel')
    assert.deepEqual(await (await go('/api/eu', cookie)).json(), { nome: 'Bia', caminho: '/api/eu' })
    const out = await send('Sair', inside, '/painel', {}, cookie)
    assert.equal(out.headers.get('location'), '/entrar')
  }, secret)
  await remove()
}
{
  const { build, serve, remove, read } = await convert('quatro', four, ['src/lib/auth.server.ts', 'src/pages/api/auth/[...nextauth]/route.server.ts', 'src/pages/index.server.tsx'])
  assert.match(await read('src/pages/api/auth/[...nextauth]/route.server.ts'), /^import \{ handlers \} from [^\n]+\n+export const \{ GET, POST \} = handlers\n$/)
  const result = build(secret)
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (base) => {
    assert.match(await plain(await fetch(base + '/')), /<h1>ninguém/)
    const entered = await fetch(base + '/api/auth/signin/credentials', { method: 'POST', redirect: 'manual', headers: { origin: base }, body: new URLSearchParams({ email: 'caio@exemplo.com', senha: right, callbackUrl: '/' }) })
    assert.equal(entered.headers.get('location'), '/')
    assert.match(await plain(await fetch(base + '/', { headers: { cookie: cookies(entered) } })), /<h1>Caio<\/h1><p>caio@exemplo\.com/)
  }, secret)
  await remove()
}
// Links by e-mail, passkeys and the calls of the browser.
const third = {
  'package.json': JSON.stringify({ name: 'correio', dependencies: { next: '16.0.0', react: '19.2.0', 'react-dom': '19.2.0', 'next-auth': '5.0.0-beta.30' } }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./*'] } } }),
  'auth.ts': `import NextAuth from 'next-auth'
import Passkey from 'next-auth/providers/passkey'
import Resend from 'next-auth/providers/resend'
import SendGrid from 'next-auth/providers/sendgrid'
const pessoas = new Map<string, any>()
const chaves = new Map<string, any>()
const links = new Map<string, any>()
const sessoes = new Map<string, any>()
export const enviados: string[] = []
const adapter: any = {
  createUser: (user: any) => (pessoas.set(user.id, user), user),
  getUser: (id: string) => pessoas.get(id),
  getUserByEmail: (email: string) => [...pessoas.values()].find((user) => user.email === email),
  updateUser: (user: any) => user,
  linkAccount: () => {},
  createSession: (item: any) => void sessoes.set(item.sessionToken, item),
  getSessionAndUser: (token: string) => sessoes.has(token) ? { session: sessoes.get(token), user: pessoas.get(sessoes.get(token).userId) } : null,
  updateSession: () => {},
  deleteSession: (token: string) => void sessoes.delete(token),
  createVerificationToken: (item: any) => void links.set(item.token, item),
  useVerificationToken: ({ token }: any) => { const item = links.get(token); links.delete(token); return item },
  getAuthenticator: (id: string) => chaves.get(id),
  createAuthenticator: (item: any) => void chaves.set(item.credentialID, item),
  listAuthenticatorsByUserId: () => [...chaves.values()],
  updateAuthenticatorCounter: () => {},
}
export const { handlers, auth } = NextAuth({
  adapter,
  providers: [
    Passkey,
    SendGrid({ from: process.env.EMAIL_FROM, maxAge: 600 }),
    Resend({
      from: 'site@exemplo.com',
      apiKey: process.env.RESEND_KEY,
      async sendVerificationRequest({ identifier: email, url, provider }) {
        const { host } = new URL(url)
        enviados.push(email + ' ' + provider.from + ' ' + host)
      },
    }),
  ],
  experimental: { enableWebAuthn: true },
})
`,
  'app/api/auth/[...nextauth]/route.ts': `import { handlers } from '@/auth'
export const { GET, POST } = handlers
`,
  'app/api/enviados/route.ts': `import { enviados } from '@/auth'
export const GET = () => Response.json(enviados)
`,
  'components/chave.tsx': `'use client'
import { signIn } from 'next-auth/webauthn'
export default function Chave({ dentro }: { dentro: boolean }) {
  return <p>{dentro
    ? <button onClick={() => signIn('passkey', { action: 'register', callbackUrl: '/conta' })}>Criar</button>
    : <button onClick={() => signIn('passkey')}>Entrar</button>}
    <button onClick={() => signIn('sendgrid', { email: 'a@b.co' })}>Link</button></p>
}
`,
  'app/page.tsx': `import Chave from '@/components/chave'
export default function Page() { return <main><Chave dentro={false} /></main> }
`,
}
{
  const { build, serve, remove, read } = await convert('correio', third, ['src/auth.server.ts', 'src/components/chave.tsx'])
  const auth = await read('src/auth.server.ts')
  for (const text of ['passkey()', 'sendgrid({ from: process.env.EMAIL_FROM, maxAge: 600 })', "id: 'resend'", 'async ({ to: email, url }) => {', "const provider = { apiKey: process.env.RESEND_KEY, from: 'site@exemplo.com' }"]) assert(auth.includes(text), text + '\n' + auth)
  const view = await read('src/components/chave.tsx')
  for (const text of ["import { createPasskey, signIn, signInWithPasskey } from '@tessurix/react/session'", "createPasskey({ redirectTo: '/conta' })", 'signInWithPasskey()', "signIn('sendgrid', { email: 'a@b.co' })"]) assert(view.includes(text), text + '\n' + view)
  const result = build(secret)
  assert.equal(result.status, 0, result.stdout + result.stderr)
  await serve('start', async (base) => {
    const page = await (await fetch(base + '/api/auth/signin')).text()
    assert.match(page, /Entrar com Passkey/)
    const sent = await fetch(base + '/api/auth/signin/resend', { method: 'POST', redirect: 'manual', headers: { origin: base }, body: new URLSearchParams({ email: 'Ana@Exemplo.com' }) })
    assert.equal(sent.status, 303)
    assert.deepEqual(await (await fetch(base + '/api/enviados')).json(), ['ana@exemplo.com site@exemplo.com ' + new URL(base).host])
  }, secret)
  await remove()
}
// The other ways of writing the middleware. Only their text.
const { convertNext } = await import('./tools/migrate-next-write.mjs')
const temporary = await mkdtemp(join(tmpdir(), 'tessurix-formas-'))
let turn = 0
async function middlewareOf(text, more = {}) {
  const at = join(temporary, String(turn++))
  const { 'proxy.ts': _, ...rest } = five
  for (const [path, body] of Object.entries({ ...rest, 'middleware.ts': text, ...more })) {
    await mkdir(dirname(join(at, path)), { recursive: true })
    await writeFile(join(at, path), body)
  }
  const { output, review } = convertNext(at)
  return { text: output.get('src/pages/_middleware.server.ts'), auth: output.get('src/auth.server.ts'), notes: review.filter(({ file }) => file === 'middleware.ts').map(({ text }) => text) }
}
const bodyOf = (text) => text.slice(text.indexOf('\n\n') + 1).trim()
for (const text of ["import NextAuth from 'next-auth'\nimport { authConfig } from './auth.config'\n\nexport default NextAuth(authConfig).auth\n", "import NextAuth from 'next-auth'\nimport { authConfig } from './auth.config'\n\nexport const { auth: middleware } = NextAuth(authConfig)\n"]) {
  const made = await middlewareOf(text)
  assert.equal(bodyOf(made.text), 'export default createAuth(authConfig).middleware')
  assert(made.text.includes("import { createAuth } from '@tessurix/runtime/auth'") && !made.text.includes('runtime/server'), made.text)
  assert.deepEqual(made.notes, [])
}
for (const text of ["import { auth } from '@/auth'\n\nexport default auth\n", "import { auth } from '@/auth'\n\nexport const proxy = auth\n", "import { auth } from '@/auth'\n\nexport { auth as default }\n"]) {
  const made = await middlewareOf(text)
  assert.equal(made.text.trim(), "export { middleware as default } from '../auth.server.js'")
  assert.match(made.auth, /unstable_update, middleware \}/)
}
{
  const made = await middlewareOf("import { auth } from '@/auth'\n\nexport default auth((req) => {\n  if (!req.auth && req.nextUrl.pathname !== '/entrar') return Response.redirect(new URL('/entrar', req.nextUrl.origin))\n})\n\nexport const config = { matcher: ['/a'] }\n")
  assert.equal(made.text.trim(), "import { middleware } from '@tessurix/runtime/server'\nimport { auth } from '../auth.server.js'\n\nexport default middleware(async (req) => {\n  const session = await auth()\n  if (!session && req.address.pathname !== '/entrar') return Response.redirect(new URL('/entrar', req.address.origin))\n})\n\nexport const matcher = ['/a']")
  assert.doesNotMatch(made.auth, /middleware \}/)
  const named = await middlewareOf("import { auth } from '@/auth'\n\nexport const proxy = auth((req) => console.log(req.auth))\n")
  assert.equal(bodyOf(named.text), 'export default middleware(async (req) => console.log((await auth())))')
  const old = await middlewareOf("export { default } from 'next-auth/middleware'\nexport const config = { matcher: ['/a'] }\n")
  assert(old.notes.some((text) => text.includes('callbacks.authorized')), old.notes.join())
}
{
  const made = await middlewareOf('export default () => {}\n', {
    'auth.ts': `import NextAuth from 'next-auth'
import Nodemailer from 'next-auth/providers/nodemailer'
import Postmark from 'next-auth/providers/postmark'
import { enviar } from './enviar'
export const { auth } = NextAuth({ providers: [Nodemailer({ server: process.env.EMAIL_SERVER, from: process.env.EMAIL_FROM }), Postmark({ from: 'a@b.co', sendVerificationRequest: enviar })] })
`,
    'enviar.ts': 'export const enviar = async (mail: { url: string }) => console.log(mail.url)\n',
  })
  for (const text of ["import { createTransport } from 'nodemailer'", "id: 'nodemailer'", 'createTransport(process.env.EMAIL_SERVER).sendMail({ to, from: process.env.EMAIL_FROM,', "' + host + ':\\n' + url", 'send: ({ to, url, expires }) => (enviar)({ identifier: to, url, expires, provider: { apiKey: process.env.AUTH_POSTMARK_KEY']) assert(made.auth.includes(text), text + '\n' + made.auth)
}
await rm(temporary, { recursive: true, force: true })
console.log('OK migration of NextAuth: versions 4 and 5, middleware, forms, types and providers')
