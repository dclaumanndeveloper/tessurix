// The ready providers, Apple, the services of e-mail and passkeys, in an app that installs the packages.
import assert from 'node:assert/strict'
import { createHash, createHmac, createPublicKey, generateKeyPairSync, verify } from 'node:crypto'
import { once } from 'node:events'
import { rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const { publicKey, privateKey } = await generateKeyPair('RS256')
const team = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
let asked, sent, trick, nonce
const mails = []
// One server answers for every provider. Each path starts with its name.
const provider = createServer(async (req, res) => {
  const url = new URL(req.url, issuer)
  let text = ''
  for await (const part of req) text += part
  const json = (data, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data))
  const [, id, step] = url.pathname.split('/')
  const now = Math.floor(Date.now() / 1000)
  if (url.pathname.endsWith('/.well-known/openid-configuration'))
    return json({ issuer: issuer + '/' + id, authorization_endpoint: issuer + '/' + id + '/entrar', token_endpoint: issuer + '/' + id + '/token', jwks_uri: issuer + '/' + id + '/chaves' })
  if (step === 'chaves') return json({ keys: [{ ...(await exportJWK(publicKey)), kid: 'a', alg: 'RS256' }] })
  if (step === 'entrar') {
    asked = Object.fromEntries(url.searchParams)
    nonce = asked.nonce
    if (asked.response_mode !== 'form_post') return res.writeHead(302, { location: asked.redirect_uri + '?' + new URLSearchParams({ code: 'c', state: asked.state }) }).end()
    const fields = { code: 'c', state: asked.state, user: JSON.stringify({ name: { firstName: 'Ana', lastName: '<b>Lima</b>' }, email: 'outra@exemplo.com' }) }
    const value = (item) => item.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
    return res.writeHead(200, { 'content-type': 'text/html' }).end(`<form method="post" action="${asked.redirect_uri}">${Object.entries(fields).map(([k, v]) => `<input name="${k}" value="${value(v)}">`).join('')}</form><script>document.forms[0].submit()</script>`)
  }
  if (step === 'token') {
    sent = { method: req.method, query: Object.fromEntries(url.searchParams), body: Object.fromEntries(new URLSearchParams(text)) }
    if (id === 'apple' || id === 'linkedin') {
      const claims = { sub: 'p1', email: 'ana@exemplo.com', email_verified: 'true', name: 'Do token', iss: issuer + '/' + id, aud: 'cliente', iat: now, exp: now + 60, ...(id === 'apple' && { nonce }) }
      return json({ access_token: 't', id_token: await new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'a' }).sign(privateKey) })
    }
    if (id === 'line') {
      const body = b64({ alg: 'HS256' }) + '.' + b64({ sub: 'l1', name: 'Rin', iss: issuer + '/line', aud: 'cliente', iat: now, exp: now + 60, nonce })
      return json({ access_token: 't', id_token: body + '.' + createHmac('sha256', trick === 'key' ? 'errada' : 'segredo').update(body).digest('base64url') })
    }
    return json({ access_token: 't', openid: 'aberto', user_id: 'ana', email: 'vk@exemplo.com', scope: ['a', 'b'] })
  }
  if (step === 'pessoa' || step === 'ocs') sent.person = { method: req.method, query: Object.fromEntries(url.searchParams), headers: req.headers }
  if (id === 'tiktok') return json({ data: { user: { open_id: 'tk', display_name: 'Tica', avatar_url: 'https://f.example/1' } }, error: { code: 'ok' } })
  if (id === 'nextcloud') return json({ ocs: { data: { id: 'nc', displayname: 'Nuno', email: 'nuno@exemplo.com' } } })
  if (id === 'wechat') return json({ unionid: 'un', nickname: 'Wei' })
  json({}, 404)
}).listen(0, '127.0.0.1')
await once(provider, 'listening')
const issuer = 'http://127.0.0.1:' + provider.address().port
// Tessurix answers at localhost, so the provider is another site for the browser.
const free = createServer().listen(0, '127.0.0.1')
await once(free, 'listening')
const port = String(free.address().port)
free.close()
await once(free, 'close')
const site = 'http://localhost:' + port

const plainOnes = ['atlassian', 'bitbucket', 'box', 'boxyhqSaml', 'clickup', 'coinbase', 'concept2', 'dribbble', 'dropbox', 'eventbrite', 'eveonline', 'facebook', 'faceit', 'figma', 'fortyTwo', 'foursquare', 'freshbooks', 'hubspot', 'kakao', 'mailchimp', 'mailru', 'mastodon', 'mattermost', 'medium', 'naver', 'netlify', 'notion', 'osu', 'patreon', 'pinterest', 'pipedrive', 'reddit', 'spotify', 'strava', 'threads', 'todoist', 'trakt', 'twitter', 'vk', 'webex', 'wikimedia', 'wordpress', 'workos', 'yandex', 'zoho', 'zoom']
const { app, put, build, serve, remove } = await installedApp('login-mais', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' })
await rm(join(app, 'src/pages/index.tsx'))
await put('src/auth.server.ts', `import * as ready from '@tessurix/runtime/auth'
import { apple, type Authenticator, createAuth, line, linkedin, nextcloud, passkey, resend, type StoredSession, type StoredUser, tiktok, wechat } from '@tessurix/runtime/auth'
declare const process: { env: Record<string, string | undefined> }
const at = process.env.ISSUER!
export const { handlers, auth } = createAuth({ providers: [
  { ...apple({ teamId: 'TIME', keyId: 'CHAVE', privateKey: process.env.P8! }), issuer: at + '/apple' },
  { ...linkedin(), issuer: at + '/linkedin' },
  { ...line(), issuer: at + '/line' },
  { ...tiktok(), authorization: at + '/tiktok/entrar', token: at + '/tiktok/token', userinfo: at + '/tiktok/pessoa' },
  { ...nextcloud({ issuer: at + '/nextcloud/' }), authorization: '/entrar', token: '/token' },
  { ...wechat(), authorization: at + '/wechat/entrar', token: at + '/wechat/token', load: (ask, _, { openid }) => ask(at + '/wechat/pessoa?openid=' + openid) },
] })
export const all = createAuth({ path: '/api/todos', providers: [${plainOnes.map((name) => 'ready.' + name + '()').join(', ')}] })
export const banco = { users: new Map<string, StoredUser>(), sessions: new Map<string, StoredSession>(), keys: new Map<string, Authenticator>(), links: new Map<string, { identifier: string; token: string; expires: Date }>(), accounts: [] as unknown[] }
export const db = createAuth({ path: '/api/chaves', providers: [passkey(), resend({ from: 'Loja <ola@loja.example>', apiKey: 'chave' })], adapter: {
  createUser: (user) => (banco.users.set(user.id, user), user),
  getUser: (id) => banco.users.get(id),
  getUserByEmail: (email) => [...banco.users.values()].find((user) => user.email === email),
  updateUser: (user) => { const next = { ...banco.users.get(user.id)!, ...user }; banco.users.set(user.id, next); return next },
  linkAccount: (account) => void banco.accounts.push(account),
  createSession: (session) => void banco.sessions.set(session.sessionToken, session),
  getSessionAndUser: (token) => { const session = banco.sessions.get(token); return session && { session, user: banco.users.get(session.userId)! } },
  updateSession: () => {},
  deleteSession: (token) => void banco.sessions.delete(token),
  createVerificationToken: (item) => void banco.links.set(item.token, item),
  useVerificationToken: ({ token }) => { const item = banco.links.get(token); banco.links.delete(token); return item },
  getAuthenticator: (id) => banco.keys.get(id),
  createAuthenticator: (item) => void banco.keys.set(item.credentialID, item),
  listAuthenticatorsByUserId: (id) => [...banco.keys.values()].filter((item) => item.userId === id),
  updateAuthenticatorCounter: (id, counter) => { banco.keys.get(id)!.counter = counter },
} })
`)
for (const [path, name] of [['auth', ''], ['todos', 'all'], ['chaves', 'db']])
  await put(`src/pages/api/${path}/[...rota].server.ts`, name ? `import { ${name} } from '../../../auth.server.js'\nexport const { GET, POST } = ${name}.handlers\n` : `import { handlers } from '../../../auth.server.js'\nexport const { GET, POST } = handlers\n`)
await put('src/pages/api/banco.server.ts', `import { banco } from '../../auth.server.js'
export const GET = () => Response.json({ users: [...banco.users.values()], keys: [...banco.keys.values()], accounts: banco.accounts })
export const POST = async (request: Request) => { for (const key of banco.keys.values()) key.counter = Number(await request.text()); return Response.json(1) }\n`)
await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import { auth } from '../auth.server.js'
export default async () => <main><h1>{(await auth())?.user.name ?? 'ninguém'}</h1></main>\n`)
await put('src/pages/react/chaves.client.tsx', `/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { reactComponent } from '@tessurix/react'
import { createPasskey, SessionProvider, signInWithPasskey, signOut, useSession } from '@tessurix/react/session'
import { useState } from 'react'
function Chaves() {
  const { data, status } = useSession()
  const [last, setLast] = useState('')
  const show = async (run: Promise<unknown>) => setLast(JSON.stringify(await run))
  return <div><p id="quem">{status} {data?.user.email}</p><p id="fim">{last}</p>
    <button type="button" onClick={() => show(createPasskey({ email: 'Bia@Exemplo.com', name: 'Bia', redirect: false }))}>criar</button>
    <button type="button" onClick={() => show(signInWithPasskey({ redirect: false }))}>entrar</button>
    <button type="button" onClick={() => show(signOut({ redirect: false }))}>sair</button></div>
}
export default reactComponent(() => <SessionProvider path="/api/chaves"><Chaves /></SessionProvider>)
`)
await put('src/pages/chaves.tsx', `import { h } from '@tessurix/runtime'\nimport Chaves from './react/chaves.client.js'\nexport default () => <main><Chaves /></main>\n`)

const ids = ['APPLE', 'LINKEDIN', 'LINE', 'TIKTOK', 'NEXTCLOUD', 'WECHAT', '42_SCHOOL', 'BOXYHQ_SAML', 'CLICK_UP', ...plainOnes.map((name) => name.toUpperCase())]
const env = {
  ISSUER: issuer,
  P8: team.privateKey.export({ type: 'pkcs8', format: 'pem' }).replaceAll('\n', '\\n'),
  AUTH_SECRET: createHash('sha256').update('teste').digest('hex'),
  ...Object.fromEntries(ids.flatMap((id) => [['AUTH_' + id + '_ID', 'cliente'], ...(id === 'APPLE' ? [] : [['AUTH_' + id + '_SECRET', 'segredo']]), ['AUTH_' + id + '_ISSUER', 'https://' + id.toLowerCase().replaceAll('_', '-') + '.example/']])),
  PORT: port,
  TESSURIX_ORIGIN: site,
}
const browser = await launchBrowser()
try {
  const built = build(env)
  assert.equal(built.status, 0, built.stdout + built.stderr)
  await serve('start', async (base, log) => {
    const jar = new Map()
    const go = async (path, init = {}) => {
      const own = new URL(path, base).origin === base
      const res = await fetch(new URL(path, base), { redirect: 'manual', ...init, headers: { ...(own && { cookie: [...jar].map(([k, v]) => k + '=' + v).join('; ') }), ...(init.method === 'POST' && { origin: site }), ...init.headers } })
      for (const line of res.headers.getSetCookie()) {
        const [, name, value, rest] = /^([^=]+)=([^;]*)(.*)$/.exec(line)
        if (/Max-Age=0/.test(rest)) jar.delete(name)
        else jar.set(name, value)
      }
      return res
    }
    const post = (path, values = {}, headers = {}) => go(path, { method: 'POST', body: new URLSearchParams(values), headers })
    const leave = async (path) => /content="0;url=([^"]+)"/.exec(await (await post(path)).text())?.[1].replaceAll('&amp;', '&')
    const enter = async (id) => {
      jar.clear()
      const back = await go(await leave('/api/auth/signin/' + id))
      const end = await go(back.headers.get('location').replace(site, base))
      return [end.headers.get('location'), await (await go('/api/auth/session')).json()]
    }

    // ---- addresses of the ready ones
    const page = await (await go('/api/todos/signin')).text()
    const found = [...page.matchAll(/action="\/api\/todos\/signin\/([^"]+)"/g)].map(([, id]) => id)
    assert.equal(found.length, plainOnes.length)
    for (const id of found) {
      const text = await leave('/api/todos/signin/' + id)
      assert(text, id + log().slice(-400))
      const url = new URL(text)
      assert.equal(url.protocol, 'https:', id)
      const { client_id, redirect_uri, response_type, state } = Object.fromEntries(url.searchParams)
      assert.deepEqual([client_id, redirect_uri, response_type, state.length > 20], ['cliente', site + '/api/todos/callback/' + id, 'code', true], id)
    }
    assert.match(await leave('/api/todos/signin/mastodon'), /^https:\/\/mastodon\.example\/oauth\/authorize\?/)
    assert.equal(new URL(await leave('/api/todos/signin/facebook')).searchParams.get('scope'), 'email')

    // ---- the ones that differ from the standard
    let [to, session] = await enter('tiktok')
    assert.deepEqual([to, session.user.id, session.user.image, asked.client_key, asked.client_id, sent.body.client_key, sent.body.client_secret], ['/', 'tiktok:tk', 'https://f.example/1', 'cliente', undefined, 'cliente', 'segredo'])
    ;[to, session] = await enter('wechat')
    assert.deepEqual([to, session.user.name, asked.appid, sent.method, sent.query.appid, sent.query.secret, sent.person.query.openid, asked.code_challenge], ['/', 'Wei', 'cliente', 'GET', 'cliente', 'segredo', 'aberto', undefined])
    ;[to, session] = await enter('nextcloud')
    assert.deepEqual([to, session.user.email, sent.person.headers['ocs-apirequest'], sent.person.headers.authorization], ['/', 'nuno@exemplo.com', 'true', 'Bearer t'])
    ;[to, session] = await enter('line')
    assert.deepEqual([to, session.user.name], ['/', 'Rin'], log().slice(-400))
    trick = 'key'
    assert.match((await enter('line'))[0], /OAuthCallbackError/)
    ;[to, session] = await enter('linkedin')
    assert.deepEqual([to, session.user.name, asked.nonce], ['/', 'Do token', undefined])

    // ---- the form that comes from another site
    const mal = { origin: 'https://mal.example' }
    const answer = await post('/api/auth/callback/apple', { code: 'x', state: 'y', outro: 'z', email: 'a' }, mal)
    const ticketLocation = answer.headers.get('location') ?? ''
    assert.deepEqual([answer.status, answer.headers.getSetCookie(), answer.headers.get('cache-control')], [303, [], 'no-store'])
    assert.match(ticketLocation, /^\/api\/auth\/callback\/apple\?ticket=[\w-]+$/)
    assert.equal(/[&?](code|state|outro|email)=/.test(ticketLocation), false)
    for (const path of ['/api/auth/callback/line', '/api/auth/signin/apple', '/api/auth/signout', '/api/auth/callback/apple/']) assert.notEqual((await post(path, {}, mal)).status, 303, path)
    assert.match((await go(ticketLocation)).headers.get('location'), /OAuthCallbackError/)
    assert.match((await go(ticketLocation)).headers.get('location'), /OAuthCallbackError/)

    // ---- Apple in the browser
    const context = await browser.newContext()
    const tab = await context.newPage()
    tab.setDefaultTimeout(15000)
    await tab.goto(site + '/api/auth/signin')
    await tab.getByRole('button', { name: 'Entrar com Apple' }).click()
    await tab.waitForURL(site + '/')
    assert.equal(await tab.locator('h1').textContent(), 'Ana <b>Lima</b>')
    assert.deepEqual([asked.scope, asked.code_challenge], ['name email', undefined])
    session = await tab.evaluate(async () => (await fetch('/api/auth/session')).json())
    assert.equal(session.user.email, 'ana@exemplo.com', 'the address is the signed one')
    const [head, body, signature] = sent.body.client_secret.split('.')
    const read = (part) => JSON.parse(Buffer.from(part, 'base64url'))
    assert.deepEqual(read(head), { alg: 'ES256', kid: 'CHAVE' })
    assert.deepEqual([read(body).iss, read(body).sub, read(body).aud], ['TIME', 'cliente', 'https://appleid.apple.com'])
    assert(verify('sha256', Buffer.from(head + '.' + body), { key: createPublicKey(team.publicKey.export({ type: 'spki', format: 'pem' })), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')))

    // ---- passkeys, with a device that Chromium imitates
    const cdp = await context.newCDPSession(tab)
    await cdp.send('WebAuthn.enable')
    const device = { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: device })
    const spy = async () => (await go('/api/banco')).json()
    const shows = (id, text) => tab.locator(id, { hasText: text }).waitFor()
    await tab.goto(site + '/chaves')
    await shows('#quem', 'unauthenticated')
    await tab.getByRole('button', { name: 'criar' }).click()
    await shows('#quem', 'authenticated bia@exemplo.com')
    const state = await spy()
    assert.deepEqual([state.users.length, state.users[0].emailVerified, state.keys.length, state.keys[0].userId, state.accounts[0].type], [1, null, 1, state.users[0].id, 'webauthn'])
    // The same device is not registered twice, and a second one enters in the same account.
    await tab.getByRole('button', { name: 'criar' }).click()
    await shows('#fim', 'PasskeyError')
    await tab.getByRole('button', { name: 'sair' }).click()
    await shows('#quem', 'unauthenticated')
    // Unauthenticated passkey creation challenge must not enumerate existing accounts.
    const askExisting = await post('/api/chaves/passkey/passkey', { action: 'create', email: 'bia@exemplo.com' })
    assert.deepEqual([askExisting.status, askExisting.headers.get('cache-control')], [200, 'no-store'])
    const beforeCreds = new Set((await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.map((c) => c.credentialId))
    await tab.getByRole('button', { name: 'criar' }).click()
    await shows('#fim', 'AccountNotLinked')
    for (const cred of (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials)
      if (!beforeCreds.has(cred.credentialId))
        await cdp.send('WebAuthn.removeCredential', { authenticatorId, credentialId: cred.credentialId })
    await tab.getByRole('button', { name: 'entrar' }).click()
    await shows('#quem', 'authenticated bia@exemplo.com')
    assert((await spy()).keys[0].counter > 0)
    // A copy has an old counter.
    await go('/api/banco', { method: 'POST', body: '9999' })
    await tab.getByRole('button', { name: 'sair' }).click()
    await shows('#quem', 'unauthenticated')
    await tab.getByRole('button', { name: 'entrar' }).click()
    await shows('#fim', 'PasskeyError')
    assert.match(log(), /counter went back/)
    await go('/api/banco', { method: 'POST', body: '1' })
    // The page of the framework.
    await tab.goto(site + '/api/chaves/signin?callbackUrl=/chaves')
    await tab.getByRole('button', { name: 'Entrar com Passkey' }).click()
    await tab.waitForURL(site + '/chaves')
    await shows('#quem', 'authenticated bia@exemplo.com')
    // What was already used, or belongs to another site, is refused.
    const use = async (change) => {
      await tab.evaluate(() => fetch('/api/chaves/signout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }))
      return tab.evaluate(async (change) => {
        const send = async (path, data) => (await fetch('/api/chaves/' + path + '/passkey', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tessurix-auth': '1' }, body: JSON.stringify(data) })).json()
        const { options } = await send('passkey', { action: 'use' })
        const answer = (await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) })).toJSON()
        const edit = (name, run) => (answer.response[name] = btoa(run(atob(answer.response[name].replaceAll('-', '+').replaceAll('_', '/')))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''))
        if (change === 'origin') edit('clientDataJSON', (text) => text.replace('localhost', 'mal.example'))
        if (change === 'type') edit('clientDataJSON', (text) => text.replace('webauthn.get', 'webauthn.create'))
        if (change === 'flags') edit('authenticatorData', (text) => text.slice(0, 32) + '\u0001' + text.slice(33))
        if (change === 'signature') edit('signature', (text) => text.slice(0, -1) + String.fromCharCode(text.charCodeAt(text.length - 1) ^ 1))
        if (change === 'challenge') await send('passkey', { action: 'use' })
        const first = await send('signin', { answer: JSON.stringify(answer) })
        return change === 'again' ? (await send('signin', { answer: JSON.stringify(answer) })).ok : first.ok
      }, change)
    }
    assert.equal(await use(), true)
    for (const change of ['origin', 'type', 'flags', 'signature', 'challenge', 'again']) assert.equal(await use(change), false, change)
    // Replaying a captured passkey cookie with a counter=0 assertion must be refused server-side.
    await go('/api/banco', { method: 'POST', body: '0' })
    const replayed = await (async () => {
      await tab.evaluate(() => fetch('/api/chaves/signout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }))
      const challengeRes = await tab.evaluate(async () => {
        const res = await fetch('/api/chaves/passkey/passkey', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tessurix-auth': '1' }, body: JSON.stringify({ action: 'use' }) })
        const { options } = await res.json()
        const answer = (await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) })).toJSON()
        return JSON.stringify(answer)
      })
      const capturedCookie = (await context.cookies()).find((c) => c.name === 'tessurix.passkey')
      const headers = { cookie: capturedCookie.name + '=' + capturedCookie.value, 'x-tessurix-auth': '1', 'content-type': 'application/json', origin: site }
      const firstTry = await fetch(site + '/api/chaves/signin/passkey', { method: 'POST', headers, body: JSON.stringify({ answer: challengeRes }) }).then((r) => r.json())
      await go('/api/banco', { method: 'POST', body: '0' })
      const secondTry = await fetch(site + '/api/chaves/signin/passkey', { method: 'POST', headers, body: JSON.stringify({ answer: challengeRes }) }).then((r) => r.json())
      return [firstTry.ok, secondTry.ok, secondTry.error]
    })()
    assert.deepEqual(replayed, [true, false, 'PasskeyError'], JSON.stringify(replayed))
    // Without the finger or the PIN there is no answer.
    await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false })
    await tab.goto(site + '/chaves')
    await tab.getByRole('button', { name: 'entrar' }).click()
    await shows('#fim', 'PasskeyError')
    for (const answer of ['', '{}', '{"response":{"clientDataJSON":"e30"}}', 'null']) assert.match((await post('/api/chaves/signin/passkey', { answer })).headers.get('location'), /error=PasskeyError/)
    await context.close()
  }, env)
  // ---- with basePath
  await put('src/pages/_routes.server.ts', `export const basePath='/loja'\n`)
  const again = build(env)
  assert.equal(again.status, 0, again.stdout + again.stderr)
  await serve('start', async () => {
    const context = await browser.newContext()
    const tab = await context.newPage()
    tab.setDefaultTimeout(15000)
    await tab.goto(site + '/loja/api/auth/signin?callbackUrl=/chaves')
    await tab.getByRole('button', { name: 'Entrar com Apple' }).click()
    await tab.waitForURL(site + '/loja/chaves')
    const cdp = await context.newCDPSession(tab)
    await cdp.send('WebAuthn.enable')
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })
    const who = (text) => tab.locator('#quem', { hasText: text }).waitFor()
    await who('unauthenticated')
    await tab.getByRole('button', { name: 'criar' }).click()
    await who('authenticated bia@exemplo.com')
    await tab.getByRole('button', { name: 'sair' }).click()
    await who('unauthenticated')
    await tab.goto(site + '/loja/api/chaves/signin?callbackUrl=/chaves')
    await tab.getByRole('button', { name: 'Entrar com Passkey' }).click()
    await tab.waitForURL(site + '/loja/chaves')
    await who('authenticated bia@exemplo.com')
    await context.close()
  }, env)
} finally {
  await browser.close()
  provider.close()
}

// ---- the services of e-mail
const real = globalThis.fetch
globalThis.fetch = async (url, init) => {
  mails.push({ url: String(url), ...init })
  return new Response('{}', { status: String(url).includes('postmark') ? 422 : 200 })
}
const { forwardemail, loops, mailgun, postmark, resend, sendgrid } = await import('./dist/auth/mail.js')
const mail = { from: 'Loja "A" <ola@loja.example>', apiKey: 'chave' }
const link = { to: 'ana@exemplo.com', url: 'https://loja.example/a?b=1&c="<x>', expires: new Date() }
for (const send of [resend(mail), sendgrid(mail), mailgun({ ...mail, region: 'EU' }), forwardemail(mail), loops({ transactionalId: 'modelo', apiKey: 'chave' })]) await send.send(link)
await assert.rejects(postmark(mail).send(link), { message: 'Postmark answered 422' })
await assert.rejects(resend({ from: 'a@b.co' }).send(link), /AUTH_RESEND_KEY/)
globalThis.fetch = real
assert.deepEqual(mails.map(({ url }) => new URL(url).host), ['api.resend.com', 'api.sendgrid.com', 'api.eu.mailgun.net', 'api.forwardemail.net', 'app.loops.so', 'api.postmarkapp.com'])
const [first, second, third, , fifth] = mails
assert.equal(first.headers.authorization, 'Bearer chave')
assert.match(JSON.parse(first.body).html, /href="https:\/\/loja\.example\/a\?b=1&amp;c=&quot;&lt;x&gt;"/)
assert.equal(JSON.parse(second.body).from.email, 'ola@loja.example')
assert.match(third.url, /\/v3\/loja\.example\/messages$/)
assert.deepEqual(JSON.parse(fifth.body), { transactionalId: 'modelo', email: link.to, dataVariables: { url: link.url } })
await remove()
console.log('OK login: ready providers, Apple, services of e-mail and passkeys')
