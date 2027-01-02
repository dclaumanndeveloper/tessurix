// @tessurix/runtime/auth: sign in with providers, passwords and links, in an app that installs the packages.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

// ---- a provider with OpenID Connect and one with OAuth only, in one server
const { publicKey, privateKey } = await generateKeyPair('ES256')
const stranger = await generateKeyPair('ES256')
const person = { sub: '7', name: 'Ana', email: 'Ana@Exemplo.com', email_verified: true }
let trick, member = person, verified = true, asked
const codes = new Map()
const provider = createServer(async (req, res) => {
  const url = new URL(req.url, issuer)
  const json = (data, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data))
  if (url.pathname === '/.well-known/openid-configuration')
    return json({ issuer, authorization_endpoint: issuer + '/entrar', token_endpoint: issuer + '/token', jwks_uri: issuer + '/chaves', userinfo_endpoint: issuer + '/pessoa' })
  if (url.pathname === '/chaves') return json({ keys: [{ ...(await exportJWK(publicKey)), kid: 'a', use: 'sig', alg: 'ES256' }] })
  if (url.pathname === '/entrar' || url.pathname === '/login/oauth/authorize') {
    asked = Object.fromEntries(url.searchParams)
    const code = 'c' + codes.size
    codes.set(code, asked)
    const back = new URL(asked.redirect_uri)
    if (trick === 'denied') back.searchParams.set('error', 'access_denied')
    else back.searchParams.set('code', code)
    back.searchParams.set('state', trick === 'state' ? 'outro' : asked.state)
    if (trick === 'issuer-param') back.searchParams.set('iss', 'https://outro.example')
    return res.writeHead(302, { location: back.href }).end()
  }
  if (url.pathname === '/token' || url.pathname === '/login/oauth/access_token') {
    let text = ''
    for await (const part of req) text += part
    const body = new URLSearchParams(text)
    const saved = codes.get(body.get('code'))
    codes.delete(body.get('code'))
    const { createHash } = await import('node:crypto')
    const basic = req.headers.authorization === 'Basic ' + Buffer.from('cliente:se%3Agredo').toString('base64')
    const posted = body.get('client_id') === 'git' && body.get('client_secret') === 'git-segredo'
    if (!saved || !(url.pathname === '/token' ? basic : posted) || createHash('sha256').update(body.get('code_verifier')).digest('base64url') !== saved.code_challenge || body.get('redirect_uri') !== saved.redirect_uri)
      return json({ error: 'invalid_grant' }, 400)
    if (url.pathname !== '/token') return json({ access_token: 'token-git', token_type: 'bearer', scope: 'user:email' })
    const now = Math.floor(Date.now() / 1000)
    const claims = { ...member, nonce: trick === 'nonce' ? 'outro' : saved.nonce, iss: trick === 'issuer' ? 'https://outro.example' : issuer, aud: trick === 'audience' ? 'outro' : 'cliente', iat: now, exp: trick === 'expired' ? now - 600 : now + 600 }
    const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const token =
      trick === 'none' ? b64({ alg: 'none' }) + '.' + b64(claims) + '.'
      : trick === 'hmac' ? await new SignJWT(claims).setProtectedHeader({ alg: 'HS256', kid: 'a' }).sign(new TextEncoder().encode(JSON.stringify(await exportJWK(publicKey))))
      : await new SignJWT(claims).setProtectedHeader({ alg: 'ES256', kid: trick === 'unknown-key' ? 'z' : 'a' }).sign(trick === 'signature' ? stranger.privateKey : privateKey)
    return json({ access_token: 'token-oidc', refresh_token: 'renova', id_token: token, token_type: 'Bearer', expires_in: 60, estranho: 'x' })
  }
  if (url.pathname === '/api/v3/user') return json({ id: 7, login: 'ana', name: null, email: null, avatar_url: 'https://fotos.example/7' })
  if (url.pathname === '/api/v3/user/emails') return json([{ email: 'publico@exemplo.com', primary: false, verified: true }, { email: 'ana@exemplo.com', primary: true, verified }])
  json({}, 404)
}).listen(0, '127.0.0.1')
await once(provider, 'listening')
const issuer = 'http://127.0.0.1:' + provider.address().port

const { app, root, put, build, serve } = await installedApp('login', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' })
await rm(join(app, 'src/pages/index.tsx'))
const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const options = `
declare const process:{env:Record<string,string|undefined>}
declare module '@tessurix/runtime/auth' { interface AuthUser { papel?: string } }
const providers = [
  oidc({ id: 'empresa', name: 'Empresa', issuer: process.env.ISSUER!, linkByVerifiedEmail: true }),
  github({ baseUrl: process.env.ISSUER! }),
  credentials({ fields: { email: { label: 'E-mail', type: 'email' }, senha: { label: 'Senha', type: 'password' } }, authorize({ email, senha }) {
    if (email === 'bloqueada@exemplo.com') throw new AuthError('CredentialsSignin', 'bloqueada')
    return senha === 'certa' ? { id: 'u-' + email, name: 'Bia', email } : null
  } }),
]`
await put('src/auth.server.ts', `import { AuthError, createAuth, credentials, emailLink, github, oidc, type StoredSession, type StoredUser } from '@tessurix/runtime/auth'
${options}
export const { handlers, auth, signIn, signOut, updateSession } = createAuth({ providers,
  callbacks: {
    signIn: ({ user }) => user.email === 'expulsa@exemplo.com' ? false : true,
    jwt({ token, user, trigger, session }) {
      if (user) token.papel = user.email === 'chefe@exemplo.com' ? 'chefe' : 'pessoa'
      if (user?.email === 'grande@exemplo.com') token.peso = 'x'.repeat(5000)
      if (trigger === 'update') token.tema = (session as { tema?: string }).tema
      return token
    },
    session({ session, token }) {
      session.user.papel = token!.papel as string
      return Object.assign(session, { tema: token!.tema, peso: String(token!.peso ?? '').length })
    },
  } })

// Short sessions, after the secret changed.
export const curta = createAuth({ providers, path: '/api/curta', secret: ['outro segredo de teste, que entrou depois', process.env.AUTH_SECRET!], session: { maxAge: 3, updateAge: 1 } })
// The same providers with a database.
export const banco = { users: new Map<string, StoredUser>(), accounts: new Map<string, string>(), sessions: new Map<string, StoredSession>(), links: new Map<string, { identifier: string; token: string; expires: Date }>(), cartas: [] as string[], columns: [] as string[] }
export const db = createAuth({ path: '/api/banco', providers: [...providers, emailLink({ send: ({ url }) => void banco.cartas.push(url) })], pages: { signIn: '/entrar', newUser: '/bem-vinda' }, adapter: {
  createUser: (user) => (banco.users.set(user.id, user), user),
  getUserByEmail: (email) => [...banco.users.values()].find((user) => user.email === email),
  getUserByAccount: ({ provider, providerAccountId }) => banco.users.get(banco.accounts.get(provider + providerAccountId) ?? ''),
  updateUser: (user) => { const next = { ...banco.users.get(user.id)!, ...user }; banco.users.set(user.id, next); return next },
  linkAccount: (account: Record<string, string>) => { banco.columns = Object.keys(account).sort(); banco.accounts.set(account.provider! + account.providerAccountId!, account.userId!) },
  createSession: (session) => void banco.sessions.set(session.sessionToken, session),
  getSessionAndUser: (token) => { const session = banco.sessions.get(token); return session && { session, user: banco.users.get(session.userId)! } },
  updateSession: (session) => void banco.sessions.set(session.sessionToken, { ...banco.sessions.get(session.sessionToken)!, ...session }),
  deleteSession: (token) => void banco.sessions.delete(token),
  createVerificationToken: (item) => void banco.links.set(item.identifier + item.token, item),
  useVerificationToken: ({ identifier, token }) => { const item = banco.links.get(identifier + token); banco.links.delete(identifier + token); return item },
} })
`)
await put('src/pages/api/auth/[...rota].server.ts', `import { handlers } from '../../../auth.server.js'\nexport const { GET, POST } = handlers\n`)
await put('src/pages/api/curta/[...rota].server.ts', `import { curta } from '../../../auth.server.js'\nexport const { GET, POST } = curta.handlers\n`)
await put('src/pages/api/banco/[...rota].server.ts', `import { db } from '../../../auth.server.js'\nexport const { GET, POST } = db.handlers\n`)
await put('src/pages/api/espiar.server.ts', `import { banco } from '../../auth.server.js'
export const GET = () => Response.json({ ...banco, users: [...banco.users.values()], accounts: [...banco.accounts], sessions: [...banco.sessions.values()], links: [...banco.links.values()] })
export const POST = async (request: Request) => { const user = await request.json(); banco.users.set(user.id, user); return Response.json(1) }\n`)
await put('src/pages/_middleware.server.ts', rt('type MiddlewareContext') + `import { auth } from '../auth.server.js'
export const matcher = ['/painel']
export default async function m(_: Request, { redirect, locals }: MiddlewareContext) { const session = await auth(); if (!session) return redirect('/'); locals.nome = session.user.name }\n`)
await put('src/pages/painel.server.tsx', rt('h, type ServerProps') + `import { auth } from '../auth.server.js'\nexport default async ({ locals }: ServerProps) => <main><h1>Painel de {String(locals.nome)}</h1><p id="papel">{(await auth())?.user.papel}</p></main>\n`)
await put('src/pages/entrar.server.tsx', rt('h') + `export default ({ query }: { query: URLSearchParams }) => <main><h1>Minha entrada</h1><p id="erro">{query.get('error')}</p></main>\n`)
await put('src/pages/bem-vinda.server.tsx', rt('h') + `import { db } from '../auth.server.js'\nexport default async () => <main><h1>Bem-vinda</h1><p id="quem">{(await db.auth())?.user.email}</p></main>\n`)
await put('src/pages/index.server.tsx', rt('h, Form, defineAction, type ServerProps') + `import { AuthError } from '@tessurix/runtime/auth'
import { auth, signIn, signOut } from '../auth.server.js'
import Menu from './menu.client.js'
import Sinal from './sinal.client.js'
export const actions = {
  senha: defineAction({ authorize: () => true, parse: (form) => form, async run(form, { invalid }) {
    try { await signIn('credentials', form, { redirectTo: '/painel' }) } catch (error) { if (error instanceof AuthError) invalid({ senha: error.message }); throw error }
  } }),
  empresa: defineAction({ authorize: () => true, parse: () => 0, run: () => signIn('empresa', {}, { redirectTo: '/painel' }) }),
  sair: defineAction({ authorize: () => true, parse: () => 0, run: () => signOut() }),
}
export default async function Home({ action }: ServerProps) {
  const session = await auth()
  return <main><h1 id="nome">{session?.user.name ?? 'ninguém'}</h1><Menu session={session} /><Sinal />
    <Form<typeof actions> action="senha" id="senha"><input name="email" value={action?.values.email} /><input name="senha" type="password" /><p id="aviso">{action?.errors.senha}</p><button>Com senha</button></Form>
    <Form<typeof actions> action="empresa"><button>Com a empresa</button></Form>
    <Form<typeof actions> action="sair"><button>Sair pela ação</button></Form></main>
}\n`)
await put('src/components/menu.tsx', `/** @jsxRuntime automatic */\n/** @jsxImportSource react */
import { getProviders, getSession, type Session, SessionProvider, signIn, signOut, useSession } from '@tessurix/react/session'
import { useState } from 'react'
function Quem() {
  const { data, status, update } = useSession()
  const [erro, setErro] = useState('')
  const entrar = async (senha: string) => { const { error, code } = await signIn('credentials', { email: 'bia@exemplo.com', senha, redirect: false }); setErro((error ?? 'nenhum') + (code ?? '')) }
  return <div><b id="react">{status + ' ' + (data?.user.name ?? '')}</b><i id="tema">{String((data as { tema?: string } | null)?.tema)}</i><u id="falha">{erro}</u>
    <button onClick={() => entrar('errada')}>React errado</button><button onClick={() => entrar('certa')}>React certo</button><button onClick={() => signIn('empresa')}>React empresa</button>
    <button onClick={() => update({ tema: 'escuro' })}>Tema</button><button onClick={() => signOut()}>React sair</button>
    <button onClick={async () => setErro((await getSession())?.user.name + ' ' + Object.values((await getProviders()) ?? {}).map((item) => item.name + ':' + item.type).join())}>Perguntar</button></div>
}
export default ({ session }: { session: Session | null }) => <SessionProvider session={session}><Quem /></SessionProvider>\n`)
await put('src/pages/menu.client.tsx', `import { reactComponent } from '@tessurix/react'\nimport Menu from '../components/menu.js'\nexport default reactComponent(Menu)\n`)
await put('src/pages/sinal.client.tsx', rt('h') + `import { useSession } from '@tessurix/runtime/session'\nexport default () => { const estado = useSession(); return <p id="sinal">{estado.bind((s) => s.status + ' ' + (s.data?.user.name ?? ''))}</p> }\n`)

const env = { ISSUER: issuer, AUTH_SECRET: 'um segredo de teste com mais de 32 letras', AUTH_EMPRESA_ID: 'cliente', AUTH_EMPRESA_SECRET: 'se:gredo', AUTH_GITHUB_ID: 'git', AUTH_GITHUB_SECRET: 'git-segredo' }
const made = build({ ISSUER: issuer })
assert.equal(made.status, 0, made.stdout + made.stderr)

/** A browser without a screen: keeps cookies and follows the pages that leave for the provider. */
function visitor(base) {
  const jar = new Map()
  const go = async (path, init = {}) => {
    const url = new URL(path, base)
    const own = url.origin === base
    const res = await fetch(url, { redirect: 'manual', ...init, headers: { ...(own && { cookie: [...jar].map(([k, v]) => k + '=' + v).join('; ') }), ...(init.method === 'POST' && { origin: base }), ...init.headers } })
    for (const line of res.headers.getSetCookie()) {
      const [, name, value, rest] = /^([^=]+)=([^;]*)(.*)$/.exec(line)
      assert.match(rest, /SameSite=Lax/)
      assert.match(rest, /HttpOnly/)
      if (/Max-Age=0/.test(rest)) jar.delete(name)
      else jar.set(name, value)
    }
    return res
  }
  const post = (path, values = {}, headers = {}) => go(path, { method: 'POST', body: new URLSearchParams(values), headers })
  /** Enters with a provider and returns the last address. */
  async function enter(id, { path = '/api/auth', callbackUrl = '/painel', change = (url) => url } = {}) {
    const html = await (await post(path + '/signin/' + id, { callbackUrl })).text()
    const away = /content="0;url=([^"]+)"/.exec(html)[1].replaceAll('&amp;', '&')
    const back = await go(away)
    const last = await go(change(back.headers.get('location')))
    return last.headers.get('location')
  }
  const session = async (path = '/api/auth') => (await go(path + '/session')).json()
  return { jar, go, post, enter, session }
}

await serve('start', async (base, log) => {
  // ---- OpenID Connect, without a database
  const ana = visitor(base)
  assert.equal(await ana.session(), null)
  assert.equal(await ana.enter('empresa'), '/painel')
  assert.deepEqual([asked.scope, asked.code_challenge_method, asked.redirect_uri], ['openid profile email', 'S256', base + '/api/auth/callback/empresa'])
  const { user, expires } = await ana.session()
  assert.deepEqual(user, { id: 'empresa:7', name: 'Ana', email: 'ana@exemplo.com', image: null, papel: 'pessoa' })
  assert(new Date(expires) - Date.now() > 29 * 86400000)
  assert.deepEqual([...ana.jar.keys()], ['tessurix.session'], 'the cookie of the way there leaves')
  assert.match(await (await ana.go('/painel')).text(), /Painel de (<!--sep-->)?Ana[\s\S]*id="papel">pessoa/)
  // A changed cookie, or one of the other kind, is nobody.
  const good = ana.jar.get('tessurix.session')
  ana.jar.set('tessurix.session', good.slice(0, -3) + (good.endsWith('AAA') ? 'BBB' : 'AAA'))
  assert.equal(await ana.session(), null)
  assert.equal((await ana.go('/painel')).headers.get('location'), '/')
  // ---- answers that the provider did not give to this browser
  for (const kind of ['state', 'issuer-param', 'nonce', 'issuer', 'audience', 'expired', 'none', 'hmac', 'signature', 'unknown-key']) {
    trick = kind
    const eve = visitor(base)
    assert.equal(await eve.enter('empresa'), '/api/auth/signin?error=OAuthCallbackError' + (kind === 'state' ? '' : '&callbackUrl=%2Fpainel').replace(/^&/, '&'), kind)
    assert.equal(await eve.session(), null, kind)
  }
  trick = 'denied'
  assert.equal(await visitor(base).enter('empresa'), '/api/auth/error?error=AccessDenied')
  trick = undefined
  const other = visitor(base)
  assert.match(await visitor(base).enter('empresa', { change: (url) => (void other.go(url), url) }), /painel/)
  const stolen = await visitor(base).enter('empresa', { change: (url) => url.replace('/empresa', '/github') })
  assert.match(stolen, /OAuthCallbackError/, 'an answer of one provider sent to another')
  assert.equal(log().includes('segredo'), false)
  // ---- where it goes at the end
  for (const [to, expected] of [['https://mal.example/x', '/'], ['//mal.example', '/'], ['/\\mal.example', '/'], ['javascript:alert(1)', '/'], [base + '/painel?a=1#b', '/painel?a=1#b'], ['/x?q=a\\b', '/x?q=a%5Cb'], ['/' + 'a'.repeat(2000), '/']])
    assert.equal(await visitor(base).enter('empresa', { callbackUrl: to }), expected, to.slice(0, 30))
  // ---- OAuth only
  const git = visitor(base)
  assert.equal(await git.enter('github'), '/painel')
  assert.deepEqual((await git.session()).user, { id: 'github:7', name: 'ana', email: 'ana@exemplo.com', image: 'https://fotos.example/7', papel: 'pessoa' })
  // ---- password
  const bia = visitor(base)
  assert.equal((await bia.post('/api/auth/signin/credentials', { email: 'bia@exemplo.com', senha: 'errada', callbackUrl: '/painel' })).headers.get('location'), '/api/auth/signin?error=CredentialsSignin&callbackUrl=%2Fpainel')
  assert.match(await (await bia.go('/api/auth/signin?error=CredentialsSignin')).text(), /role="alert">Os dados não conferem[\s\S]*Entrar com Empresa[\s\S]*Entrar com GitHub[\s\S]*type="password"/)
  assert.doesNotMatch(await (await bia.go('/api/auth/signin?callbackUrl=' + encodeURIComponent('/"><script>'))).text(), /<script/)
  assert.equal((await bia.post('/api/auth/signin/credentials', { email: 'bloqueada@exemplo.com' })).headers.get('location'), '/api/auth/signin?error=CredentialsSignin&code=bloqueada')
  assert.equal((await bia.post('/api/auth/callback/credentials', { email: 'bia@exemplo.com', senha: 'certa', callbackUrl: '/painel' })).headers.get('location'), '/painel')
  assert.equal((await bia.session()).user.id, 'u-bia@exemplo.com')
  assert.match(await (await visitor(base).post('/api/auth/signin/credentials', { email: 'expulsa@exemplo.com', senha: 'certa' })).headers.get('location'), /AccessDenied/)
  // A long session is divided, and leaves whole.
  const big = visitor(base)
  await big.post('/api/auth/signin/credentials', { email: 'grande@exemplo.com', senha: 'certa' })
  assert.deepEqual([...big.jar.keys()], ['tessurix.session.0', 'tessurix.session.1'])
  assert.equal((await big.session()).peso, 5000)
  await big.post('/api/auth/signout')
  assert.equal(big.jar.size, 0)
  // ---- another secret, renewal and end
  const old = visitor(base)
  await old.post('/api/auth/signin/credentials', { email: 'bia@exemplo.com', senha: 'certa' })
  assert.equal((await old.session('/api/curta')).user.name, 'Bia', 'the previous secret still reads')
  await old.post('/api/curta/signin/credentials', { email: 'bia@exemplo.com', senha: 'certa' })
  assert.equal(await old.session(), null, 'the previous one does not read what the new one wrote')
  const before = old.jar.get('tessurix.session')
  await old.session('/api/curta')
  assert.equal(old.jar.get('tessurix.session'), before)
  await sleep(1200)
  assert(await old.session('/api/curta'))
  const renewed = old.jar.get('tessurix.session')
  assert.notEqual(renewed, before)
  await sleep(2200)
  old.jar.set('tessurix.session', before)
  assert.equal(await old.session('/api/curta'), null)
  old.jar.set('tessurix.session', renewed)
  assert(await old.session('/api/curta'), 'the renewed one lives longer')
  // ---- other sites
  for (const origin of ['https://mal.example', undefined]) {
    const res = await fetch(base + '/api/auth/signin/credentials', { method: 'POST', body: new URLSearchParams({ email: 'a@b.co', senha: 'certa' }), headers: origin ? { origin } : {} })
    assert.deepEqual([res.status, res.headers.getSetCookie()], [403, []])
  }
  assert.equal((await bia.post('/api/auth/session', { data: 'x'.repeat(70000) })).status, 400)
  const { empresa, credentials } = await (await fetch(base + '/api/auth/providers')).json()
  assert.deepEqual(empresa, { id: 'empresa', name: empresa.name, type: 'oidc', signinUrl: base + '/api/auth/signin/empresa', callbackUrl: base + '/api/auth/callback/empresa' })
  assert.equal(credentials.type, 'credentials')
  for (const path of ['/api/auth/nada', '/api/auth/callback/nada', '/api/auth/callback/empresa/mais', '/api/auth/callback/credentials']) assert.equal((await bia.go(path)).status, 404, path)
  const tries = []
  for (let i = 0; i < 12; i++) tries.push((await bia.post('/api/auth/signin/credentials', { email: 'alvo@exemplo.com', senha: 'n' + i }, { 'x-tessurix-auth': '1' })).status)
  assert.deepEqual(tries, [...Array(10).fill(401), 429, 429])

  // ---- with a database
  const spy = async () => (await fetch(base + '/api/espiar')).json()
  const db = { path: '/api/banco' }
  const first = visitor(base)
  assert.equal(await first.enter('empresa', db), '/bem-vinda')
  let state = await spy()
  assert.equal(state.users.length, 1)
  assert(state.users[0].emailVerified)
  assert.deepEqual(state.columns, ['access_token', 'expires_at', 'id_token', 'provider', 'providerAccountId', 'refresh_token', 'token_type', 'type', 'userId'])
  assert(!state.sessions.some(({ sessionToken }) => sessionToken === first.jar.get('tessurix.session')), 'the database does not have the value of the cookie')
  assert.equal((await first.session(db.path)).user.email, 'ana@exemplo.com')
  assert.equal(await first.enter('empresa', db), '/painel', 'the second time is not a new person')
  assert.equal((await spy()).sessions.length, 1, 'the previous session ends')
  // The same address by another way.
  const twin = visitor(base)
  assert.equal(await twin.enter('github', db), '/entrar?error=AccountNotLinked&callbackUrl=%2Fpainel')
  // An OAuth flow started while logged out cannot be linked onto a logged-in session at callback time.
  const hijacked = visitor(base)
  const hijackHtml = await (await hijacked.post(db.path + '/signin/github', { callbackUrl: '/painel' })).text()
  const hijackAway = /content="0;url=([^"]+)"/.exec(hijackHtml)[1].replaceAll('&amp;', '&')
  const hijackBack = await hijacked.go(hijackAway)
  hijacked.jar.set('tessurix.session', first.jar.get('tessurix.session'))
  assert.equal((await hijacked.go(hijackBack.headers.get('location'))).headers.get('location'), '/entrar?error=AccountNotLinked&callbackUrl=%2Fpainel')
  assert.equal(await first.enter('github', db), '/painel', 'who is inside adds a way')
  assert.equal(await twin.enter('github', db), '/painel')
  assert.equal((await twin.session(db.path)).user.id, state.users[0].id)
  // linkByVerifiedEmail needs both sides.
  const plant = (id, email, emailVerified) => fetch(base + '/api/espiar', { method: 'POST', body: JSON.stringify({ id, email, name: id, emailVerified }) })
  await plant('nova', 'nova@exemplo.com', '2026-01-01')
  await plant('falsa', 'falsa@exemplo.com', null)
  member = { sub: '8', email: 'nova@exemplo.com', email_verified: false }
  assert.match(await visitor(base).enter('empresa', db), /AccountNotLinked/)
  member = { sub: '8', email: 'nova@exemplo.com', email_verified: true }
  assert.equal(await visitor(base).enter('empresa', db), '/painel')
  member = { sub: '9', email: 'falsa@exemplo.com', email_verified: true }
  assert.match(await visitor(base).enter('empresa', db), /AccountNotLinked/)
  member = person
  // ---- link by e-mail
  const caio = visitor(base)
  assert.equal((await caio.post('/api/banco/signin/email', { email: ' Caio@Exemplo.com ', callbackUrl: '/painel' })).headers.get('location'), '/api/banco/verify-request')
  for (const email of ['sem-arroba', 'a@b.co,c@d.co', 'a@b.co\r\nBcc: x@y.zz', '"a@b.co"@mal.example']) assert.match((await caio.post('/api/banco/signin/email', { email })).headers.get('location'), /EmailSignin/, email)
  state = await spy()
  const link = state.cartas.at(-1)
  assert(!state.links[0].token.includes(new URL(link).searchParams.get('token')))
  for (let i = 0; i < 2; i++) assert.match(await (await caio.go(link)).text(), /caio@exemplo\.com[\s\S]*<button/, 'opening does not use the link')
  assert.equal((await spy()).links.length, 1)
  const fields = Object.fromEntries(new URL(link).searchParams)
  assert.equal((await caio.post('/api/banco/callback/email', { ...fields, email: 'ana@exemplo.com' })).headers.get('location'), '/api/banco/error?error=Verification')
  assert.equal((await caio.post('/api/banco/callback/email', fields)).headers.get('location'), '/bem-vinda')
  assert.match(await (await caio.go('/bem-vinda')).text(), /id="quem">caio@exemplo\.com/)
  assert.match((await visitor(base).post('/api/banco/callback/email', fields)).headers.get('location'), /Verification/, 'once')
  // Signing out ends the session for whoever copied the cookie.
  const copy = visitor(base)
  copy.jar.set('tessurix.session', caio.jar.get('tessurix.session'))
  assert(await copy.session(db.path))
  await caio.post('/api/banco/signout')
  assert.equal(await copy.session(db.path), null)
}, env)
console.log('OK auth: protocol, accounts and refusals')

const browser = await launchBrowser()
try {
  await serve('start', async (base) => {
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    const problems = []
    page.on('pageerror', (error) => problems.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !/status of (401|422)/.test(message.text()) && !/favicon/.test(message.location().url) && problems.push(message.text() + message.location().url))
    const shows = (id, text) => page.locator(id, { hasText: text }).waitFor()
    await page.goto(base)
    await shows('#react', 'unauthenticated')
    await shows('#sinal', 'unauthenticated')
    await page.getByRole('button', { name: 'React errado' }).click()
    await shows('#falha', 'CredentialsSignin')
    await page.getByRole('button', { name: 'React certo' }).click()
    await shows('#react', 'authenticated Bia')
    await shows('#sinal', 'authenticated Bia')
    await page.getByRole('button', { name: 'Tema' }).click()
    await shows('#tema', 'escuro')
    await page.getByRole('button', { name: 'React sair' }).click()
    await shows('#react', 'unauthenticated')
    await shows('#nome', 'ninguém')
    // The forms of the page, with the script.
    await page.fill('#senha [name=email]', 'chefe@exemplo.com')
    await page.fill('#senha [name=senha]', 'errada')
    await page.getByRole('button', { name: 'Com senha' }).click()
    await shows('#aviso', 'não conferem')
    await page.fill('#senha [name=senha]', 'certa')
    await page.getByRole('button', { name: 'Com senha' }).click()
    await shows('#papel', 'chefe')
    await page.goto(base)
    await shows('#react', 'authenticated Bia')
    await page.getByRole('button', { name: 'Sair pela ação' }).click()
    await shows('#nome', 'ninguém')
    await page.getByRole('button', { name: 'Com a empresa' }).click()
    await page.waitForURL(base + '/painel')
    await shows('h1', 'Painel de Ana')
    await page.context().clearCookies()
    await page.goto(base)
    await page.getByRole('button', { name: 'React empresa' }).click()
    await shows('#react', 'authenticated Ana')
    assert.deepEqual(problems, [])
    // The same without JavaScript.
    const plain = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
    plain.setDefaultTimeout(10000)
    await plain.goto(base + '/api/auth/signin?callbackUrl=/painel')
    await plain.getByRole('button', { name: 'Entrar com Empresa' }).click()
    await plain.locator('h1', { hasText: 'Painel de Ana' }).waitFor()
    await plain.goto(base)
    await plain.getByRole('button', { name: 'Sair pela ação' }).click()
    await plain.locator('#nome', { hasText: 'ninguém' }).waitFor()
    await plain.getByRole('button', { name: 'Com a empresa' }).click()
    await plain.locator('h1', { hasText: 'Painel de Ana' }).waitFor()
  }, env)
  // ---- tessurix dev, opened by the other name of this machine
  await serve('dev', async (base) => {
    const local = base.replace('127.0.0.1', 'localhost')
    const page = await (await browser.newContext()).newPage()
    page.setDefaultTimeout(20000)
    await page.goto(local + '/api/auth/signin?callbackUrl=/painel')
    await page.getByRole('button', { name: 'Entrar com Empresa' }).click()
    await page.waitForURL(local + '/painel')
    assert.equal(asked.redirect_uri, local + '/api/auth/callback/empresa')
    await fetch(base + '/api/auth/signin/empresa', { method: 'POST', headers: { origin: base, 'x-tessurix-origin': 'https://mal.example' }, body: new URLSearchParams() }).then(async (res) => assert.doesNotMatch(await res.text(), /mal\.example/))
  }, env)
  // ---- with basePath and HTTPS
  await put('src/pages/_routes.server.ts', `export const basePath='/loja'\n`)
  const again = build({ ISSUER: issuer })
  assert.equal(again.status, 0, again.stdout + again.stderr)
  await serve('start', async (base) => {
    const at = 'https://loja.example'
    const send = (path, init) => fetch(base + '/loja' + path, { redirect: 'manual', ...init })
    const res = await send('/api/auth/signin/empresa', { method: 'POST', headers: { origin: at }, body: new URLSearchParams({ callbackUrl: at + '/loja/painel' }) })
    const [cookie] = res.headers.getSetCookie()
    assert.match(cookie, /^__Host-tessurix\.flow=.*Path=\/;.*Secure/)
    const back = await fetch(/url=([^"]+)"/.exec(await res.text())[1].replaceAll('&amp;', '&'), { redirect: 'manual' })
    const url = new URL(back.headers.get('location'))
    assert.equal(url.origin + url.pathname, at + '/loja/api/auth/callback/empresa')
    const end = await send('/api/auth/callback/empresa' + url.search, { headers: { cookie: cookie.split(';')[0] } })
    assert.equal(end.headers.get('location'), '/loja/painel')
    assert(end.headers.getSetCookie().some((line) => line.startsWith('__Host-tessurix.session=')))
  }, { ...env, TESSURIX_ORIGIN: 'https://loja.example' })
} finally {
  await browser.close()
  provider.close()
}
await rm(root, { recursive: true, force: true })
console.log('OK auth: browser, forms without JavaScript and basePath')
