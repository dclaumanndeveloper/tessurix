// Sign in with providers, passwords and links by e-mail. The server side: use it in src/auth.server.ts.
import { randomUUID } from 'node:crypto'
import { basePath, cookies, getLocales, localeOf, localePath, type MiddlewareContext, pageOf, redirect, type ServerCookies, unstable_rethrow, withBase } from '../runtime.js'
import { type AppRequest, middleware } from '../server.js'
import { hashOf, random, same, seal, unseal } from './crypto.js'
import { begin, finish, type Flow } from './oauth.js'
import { escape, form, leaving, messages, page, passkeyScript, signInPage } from './pages.js'
import type { CredentialsProvider, EmailProvider, PasskeyProvider, Profile, Provider, ProviderUser, RemoteProvider, Tokens } from './providers.js'
import { type Authenticator, algorithms, type PasskeyAnswer, readCreated, readUsed } from './webauthn.js'

export * from './mail.js'
export {
  apple, asgardeo, atlassian, auth0, authentik, azureAdB2C, bankidNo, battlenet, beyondidentity, bitbucket, box, boxyhqSaml, clickup, cognito, coinbase, concept2, descope, dribbble, dropbox, duendeIdentityServer, eventbrite, eveonline, facebook, faceit, figma, fortyTwo, foursquare, freshbooks, frontegg, fusionauth, hubspot, huggingface, identityServer4, kakao, keycloak, kinde, line, linkedin, logto, mailchimp, mailru, mastodon, mattermost, medium, naver, netlify, nextcloud, notion, okta, onelogin, oryHydra, osu, patreon, pingId, pinterest, pipedrive, reddit, roblox, salesforce, simplelogin, slack, spotify, strava, threads, tiktok, todoist, trakt, twitch, twitter, unitedEffects, vipps, vk, webex, wechat, wikimedia, wordpress, workos, yandex, zitadel, zoho, zoom
} from './more.js'
export type { AppleOptions, IssuerOptions } from './more.js'
export { credentials, discord, emailLink, github, gitlab, google, microsoft, oauth, oidc, passkey } from './providers.js'
export type { Authenticator } from './webauthn.js'
export type { CredentialsOptions, EmailOptions, Field, OAuthOptions, OidcOptions, Profile, Provider, ProviderOptions, ProviderUser, Tokens } from './providers.js'

/** Extend it with declare module '@tessurix/runtime/auth' { interface AuthUser { papel?: string } }. */
export interface AuthUser {
  id: string
  name?: string | null
  email?: string | null
  image?: string | null
}
/** What only the session has. Extend it in the same way, with what the session() callback adds. */
export interface SessionUser extends AuthUser {}
export interface Session {
  user: SessionUser
  /** ISO 8601. */
  expires: string
}
/** Content of the cookie with the 'jwt' strategy. The browser cannot read it. */
export interface AuthToken {
  sub: string
  name?: string | null
  email?: string | null
  picture?: string | null
  [name: string]: unknown
}
export interface Account extends Tokens {
  type: 'oauth' | 'oidc' | 'email' | 'credentials' | 'webauthn'
  provider: string
  providerAccountId: string
  userId?: string
}
export interface StoredUser extends AuthUser {
  email: string
  emailVerified: Date | null
}
export interface StoredSession {
  /** A summary of the value of the cookie, never the value itself. */
  sessionToken: string
  userId: string
  expires: Date
}
export interface VerificationToken {
  identifier: string
  token: string
  expires: Date
}
type Maybe<T> = T | null | undefined | PromiseLike<T | null | undefined>
/** Where users, accounts and sessions are stored. The same methods as the adapters of Auth.js. */
export interface AuthAdapter {
  createUser?(user: StoredUser): StoredUser | PromiseLike<StoredUser>
  getUser?(id: string): Maybe<StoredUser>
  getUserByEmail?(email: string): Maybe<StoredUser>
  getUserByAccount?(account: { provider: string; providerAccountId: string }): Maybe<StoredUser>
  updateUser?(user: Partial<StoredUser> & { id: string }): StoredUser | PromiseLike<StoredUser>
  // biome-ignore lint/suspicious/noExplicitAny: the adapters of Auth.js have their own type of account
  linkAccount?(account: any): unknown
  createSession?(session: StoredSession): unknown
  getSessionAndUser?(sessionToken: string): Maybe<{ session: StoredSession; user: StoredUser }>
  updateSession?(session: Partial<StoredSession> & { sessionToken: string }): unknown
  deleteSession?(sessionToken: string): unknown
  createVerificationToken?(token: VerificationToken): unknown
  /** Returns the token and erases it, in one operation. */
  useVerificationToken?(token: { identifier: string; token: string }): Maybe<VerificationToken>
  // Passkeys
  getAuthenticator?(credentialID: string): Maybe<Authenticator>
  createAuthenticator?(authenticator: Authenticator): unknown
  listAuthenticatorsByUserId?(userId: string): Authenticator[] | PromiseLike<Authenticator[]>
  updateAuthenticatorCounter?(credentialID: string, counter: number): unknown
}
export type AuthErrorType =
  | 'PasskeyError' | 'CredentialsSignin' | 'TooManyAttempts' | 'AccountNotLinked' | 'AccessDenied' | 'Verification' | 'EmailSignin' | 'OAuthCallbackError' | 'Configuration'
const mark: unique symbol = Symbol.for('tessurix.AuthError')
/** Reason of a refusal. code: a text of the project, such as 'bloqueado', that arrives in the address and in signIn(). */
export class AuthError extends Error {
  /** The page and src/auth.server.ts are separate bundles, each with its own copy of this class. */
  static override [Symbol.hasInstance](value: unknown): boolean {
    // biome-ignore lint/complexity/noThisInStatic: a class that extends this one is compared as usual
    if (this === AuthError) return value instanceof Error && Reflect.get(value, mark) === true
    // biome-ignore lint/complexity/noThisInStatic: the same
    return Function.prototype[Symbol.hasInstance].call(this, value)
  }
  readonly [mark] = true
  readonly type: AuthErrorType
  readonly code: string | undefined
  constructor(type: AuthErrorType, code?: string, cause?: unknown) {
    super(messages[type] ?? type, { cause })
    this.name = 'AuthError'
    this.type = type
    this.code = code
  }
}
export interface AuthConfig {
  providers: readonly Provider[]
  /** Default: the variable AUTH_SECRET. In a list, the first one writes and the others only read. */
  secret?: string | readonly string[]
  adapter?: AuthAdapter
  session?: {
    /** 'jwt': all in the cookie. 'database': the cookie only has a code, and signing out ends it at once. Default: 'database' with an adapter. */
    strategy?: 'jwt' | 'database'
    /** Seconds. Default: 30 days. */
    maxAge?: number
    /** Seconds between renewals. Default: one day. */
    updateAge?: number
  }
  /** Pages of the project. signIn and error receive ?error=. */
  pages?: { signIn?: string; error?: string; verifyRequest?: string; newUser?: string }
  callbacks?: {
    /** false refuses. A path sends the person there without a session. */
    signIn?(data: { user: AuthUser; account: Account; profile?: Profile }): boolean | string | Promise<boolean | string>
    /** Runs when the person enters, on updateSession() and on each renewal. null ends the session. */
    jwt?(data: { token: AuthToken; user?: AuthUser; account?: Account; profile?: Profile; trigger?: 'signIn' | 'signUp' | 'update'; session?: unknown }): AuthToken | null | Promise<AuthToken | null>
    /** What auth() and useSession() receive. Everything here reaches the browser. */
    session?(data: { session: Session; token?: AuthToken; user?: StoredUser }): Session | Promise<Session>
    /**
     * Decides in the middleware of createAuth() who opens each address. false sends the person to the sign-in page.
     * An answer, such as a redirect, is sent as it is.
     */
    authorized?(data: { auth: Session | null; request: AppRequest }): boolean | Response | undefined | Promise<boolean | Response | undefined>
  }
  events?: {
    signIn?(data: { user: AuthUser; account: Account; isNewUser: boolean }): unknown
    signOut?(data: { userId: string }): unknown
    createUser?(data: { user: AuthUser }): unknown
    linkAccount?(data: { user: AuthUser; account: Account }): unknown
  }
  /** Address of the handler. Default: '/api/auth'. */
  path?: string
}
export interface SignInOptions {
  /** Path opened at the end. Default: '/'. */
  redirectTo?: string
}
export interface Auth {
  /** Export them from src/pages/api/auth/[...rota].server.ts. */
  handlers: { GET(request: Request): Promise<Response>; POST(request: Request): Promise<Response> }
  /** Session of the visitor, or null. Works in pages, layouts, handlers, actions and the middleware. */
  auth(): Promise<Session | null>
  /** For actions and handlers. Always ends with a redirect, or with an AuthError. */
  /** values: the fields, and redirectTo may be one of them. */
  signIn(provider?: string, values?: FormData | Record<string, string>, options?: SignInOptions): Promise<never>
  signOut(options?: SignInOptions): Promise<never>
  /** Runs the callbacks again, with data for jwt(). Needs an answer that has not started. */
  updateSession(data?: unknown): Promise<Session | null>
  /** For src/pages/_middleware.server.ts: export { middleware as default } from '../auth.server.js'. It asks callbacks.authorized(). */
  middleware(request: Request, context: MiddlewareContext): Promise<Response | undefined>
}

interface Current {
  req?: { headers: Record<string, string | string[] | undefined>; socket: { remoteAddress?: string } }
  origin?: string
  /** Language of the page, or the one that the visitor prefers. */
  locale?: string
  sent?: boolean
}
interface Sealed {
  t: AuthToken
  /** When it was written and when it ends, in milliseconds. */
  i: number
  e: number
}
const current = () => (Reflect.get(globalThis, Symbol.for('tessurix.request')) as { get(): Current | undefined } | undefined)?.get()
const chunk = 3600
const text = (value: unknown) => (typeof value === 'string' ? value : '')
const see = (location: string) => new Response(null, { status: 303, headers: { location } })

export function createAuth(config: AuthConfig): Auth {
  const { providers, adapter, callbacks = {}, events = {}, pages = {}, path = '/api/auth' } = config
  const strategy = config.session?.strategy ?? (adapter ? 'database' : 'jwt')
  const maxAge = (config.session?.maxAge ?? 30 * 86400) * 1000
  const updateAge = (config.session?.updateAge ?? 86400) * 1000
  if (!/^(\/[\w-]+)+$/.test(path)) throw Error('path needs an address such as /api/auth')
  if (new Set(providers.map(({ id }) => id)).size !== providers.length) throw Error('Two providers have the same id')
  if (!(maxAge > 0) || !(updateAge >= 0)) throw Error('Invalid times in session')
  const need = (reason: string, ...names: (keyof AuthAdapter)[]) => {
    for (const name of names) if (typeof adapter?.[name] !== 'function') throw Error(reason + ' needs an adapter with ' + name + '()')
  }
  if (strategy === 'database') need("strategy: 'database'", 'createSession', 'getSessionAndUser', 'updateSession', 'deleteSession')
  if (providers.some(({ type }) => type === 'email')) need('emailLink()', 'createVerificationToken', 'useVerificationToken', 'getUserByEmail', 'createUser', 'updateUser')
  if (providers.some(({ type }) => type === 'passkey'))
    need('passkey()', 'getAuthenticator', 'createAuthenticator', 'listAuthenticatorsByUserId', 'updateAuthenticatorCounter', 'getUser', 'getUserByEmail', 'createUser', 'linkAccount')
  if (adapter && providers.some(({ type }) => type === 'oauth' || type === 'oidc')) need('A provider', 'getUserByAccount', 'getUserByEmail', 'createUser', 'linkAccount')

  let checked: readonly string[] | undefined
  /** Read on the first use, so a build without the variable still works. */
  function secrets(): readonly string[] {
    if (checked) return checked
    const list = [config.secret ?? process.env.AUTH_SECRET ?? []].flat()
    if (!list.length || list.some((item) => item.length < 32)) throw Error('AUTH_SECRET needs at least 32 characters. Create one with: openssl rand -base64 32')
    return (checked = list)
  }
  function visitor() {
    const jar = cookies()
    const request = current()
    const origin = request?.origin
    if (!request?.req || !origin) throw Error('Sessions need the Tessurix server')
    const prefix = origin.startsWith('https:') ? '__Host-tessurix.' : 'tessurix.'
    return { jar, request, origin, session: prefix + 'session', flow: prefix + 'flow', passkey: prefix + 'passkey' }
  }
  type Visitor = ReturnType<typeof visitor>
  const callbackOf = (at: Visitor, provider: Provider) => at.origin + withBase(path + '/callback/' + provider.id)
  /** A path of this application. Anything else becomes '/', so a link never uses the sign-in to leave the site. */
  function local(value: unknown, origin: string): string {
    if (typeof value !== 'string' || !value || value.length > 1024 || !URL.canParse(value, origin)) return '/'
    const url = new URL(value, origin)
    if (url.origin !== origin || url.pathname.startsWith('//')) return '/'
    const whole = /^https?:/i.test(value)
    const inside = whole && basePath && (url.pathname === basePath || url.pathname.startsWith(basePath + '/')) ? url.pathname.slice(basePath.length) || '/' : url.pathname
    return inside.startsWith('//') ? '/' : (inside + url.search + url.hash).replaceAll('\\', '%5C')
  }

  // ---- cookies: one is limited to 4 KB, so a long content is divided
  function readCookie({ jar }: Visitor, name: string): string | undefined {
    const whole = jar.get(name)
    if (whole !== undefined) return whole
    let value = ''
    for (let i = 0; jar.has(name + '.' + i); i++) value += jar.get(name + '.' + i)
    return value || undefined
  }
  function clear({ jar }: Visitor, name: string, keep: readonly string[] = []) {
    for (const item of (jar as ServerCookies).getAll()) if ((item.name === name || (item.name.startsWith(name + '.') && /^\d+$/.test(item.name.slice(name.length + 1)))) && !keep.includes(item.name)) jar.delete(item.name)
  }
  function writeCookie(at: Visitor, name: string, value: string, expires: number) {
    const parts = value.length <= chunk ? [[name, value]] : Array.from({ length: Math.ceil(value.length / chunk) }, (_, i) => [name + '.' + i, value.slice(i * chunk, (i + 1) * chunk)])
    if (parts.length > 5) throw Error('The session is too big for cookies. Keep less in jwt(), or use an adapter')
    clear(at, name, parts.map(([key]) => key!))
    for (const [key, part] of parts) at.jar.set(key!, part!, { maxAge: Math.max(1, Math.round((expires - Date.now()) / 1000)) })
  }

  // ---- session
  const known = new WeakMap<object, Promise<Session | null>>()
  const plain = (user: AuthUser, expires: number): Session => ({
    user: { id: user.id, name: user.name ?? null, email: user.email ?? null, image: user.image ?? null },
    expires: new Date(expires).toISOString(),
  })
  async function fromToken(token: AuthToken, expires: number): Promise<Session> {
    const session = plain({ id: token.sub, name: token.name ?? null, email: token.email ?? null, image: token.picture ?? null }, expires)
    return (await callbacks.session?.({ session, token })) ?? session
  }
  function writeToken(at: Visitor, token: AuthToken): number {
    const expires = Date.now() + maxAge
    writeCookie(at, at.session, seal({ t: token, i: Date.now(), e: expires } satisfies Sealed, 'session', secrets()), expires)
    return expires
  }
  const readToken = (at: Visitor) => {
    const saved = unseal<Sealed>(readCookie(at, at.session), 'session', secrets())
    return saved && saved.e > Date.now() ? saved : undefined
  }
  async function read(at: Visitor): Promise<Session | null> {
    const value = readCookie(at, at.session)
    if (!value) return null
    // The cookie can only change while the answer has not started.
    const may = !at.request.sent
    if (strategy === 'jwt') {
      const saved = readToken(at)
      if (!saved) return null
      if (!may || Date.now() - saved.i < updateAge) return fromToken(saved.t, saved.e)
      const token = callbacks.jwt ? await callbacks.jwt({ token: saved.t }) : saved.t
      if (!token) {
        if (!at.request.sent) clear(at, at.session)
        return null
      }
      return fromToken(token, at.request.sent ? saved.e : writeToken(at, token))
    }
    const id = hashOf(value)
    const found = await adapter!.getSessionAndUser!(id)
    if (!found) return null
    let expires = new Date(found.session.expires).getTime()
    if (!(expires > Date.now())) {
      await adapter!.deleteSession!(id)
      return null
    }
    if (may && expires - maxAge + updateAge <= Date.now()) {
      expires = Date.now() + maxAge
      await adapter!.updateSession!({ sessionToken: id, expires: new Date(expires) })
      if (!at.request.sent) writeCookie(at, at.session, value, expires)
    }
    const session = plain(found.user, expires)
    return (await callbacks.session?.({ session, user: found.user })) ?? session
  }
  /** Read once per request, wherever it is asked. */
  async function auth(): Promise<Session | null> {
    const at = visitor()
    let session = known.get(at.request)
    if (!session) {
      session = read(at)
      known.set(at.request, session)
    }
    return session
  }
  async function closeSession(at: Visitor): Promise<string | undefined> {
    const value = readCookie(at, at.session)
    let userId: string | undefined
    if (value && strategy === 'database') {
      const id = hashOf(value)
      userId = (await adapter!.getSessionAndUser!(id))?.user.id
      if (userId) await adapter!.deleteSession!(id)
    } else if (value) userId = readToken(at)?.t.sub
    clear(at, at.session)
    known.delete(at.request)
    return userId
  }
  async function openSession(at: Visitor, user: AuthUser, account: Account, profile: Profile | undefined, isNew: boolean) {
    let token: AuthToken | null = { sub: String(user.id), name: user.name ?? null, email: user.email ?? null, picture: user.image ?? null }
    if (strategy === 'jwt' && callbacks.jwt) token = await callbacks.jwt({ token, user, account, ...(profile && { profile }), trigger: isNew ? 'signUp' : 'signIn' })
    if (!token) throw new AuthError('AccessDenied')
    // A new code each time: one that someone planted before is worth nothing.
    await closeSession(at)
    if (strategy === 'jwt') writeToken(at, token)
    else {
      const value = random()
      const expires = Date.now() + maxAge
      await adapter!.createSession!({ sessionToken: hashOf(value), userId: user.id, expires: new Date(expires) })
      writeCookie(at, at.session, value, expires)
    }
    await events.signIn?.({ user, account, isNewUser: isNew })
  }
  async function updateSession(data?: unknown): Promise<Session | null> {
    const at = visitor()
    if (strategy === 'jwt') {
      const saved = readToken(at)
      if (!saved) return null
      const token = callbacks.jwt ? await callbacks.jwt({ token: saved.t, trigger: 'update', session: data }) : saved.t
      if (token) writeToken(at, token)
      else clear(at, at.session)
    }
    known.delete(at.request)
    return auth()
  }

  // ---- who enters
  const allow = async (at: Visitor, user: AuthUser, account: Account, profile?: Profile): Promise<string | undefined> => {
    const answer = await callbacks.signIn?.({ user, account, ...(profile && { profile }) })
    if (answer === false) throw new AuthError('AccessDenied')
    return typeof answer === 'string' ? local(answer, at.origin) : undefined
  }
  /** Finds or creates the account, and opens the session. Returns the path that comes next. */
  async function enter(at: Visitor, provider: RemoteProvider, data: ProviderUser, account: Account, profile: Profile, next: string, flow?: Flow): Promise<string> {
    const { emailVerified = false, ...person } = data
    if (!person.id || person.id === 'undefined') throw Error('The profile has no id')
    account.providerAccountId = String(person.id)
    const email = person.email ? normal(person.email) ?? null : null
    // Two providers may use the same number for different people.
    let user: AuthUser = { ...person, email, id: provider.id + ':' + person.id }
    let isNew = false
    let link = false
    if (adapter) {
      const owner = await adapter.getUserByAccount!({ provider: provider.id, providerAccountId: account.providerAccountId })
      const here = (await auth())?.user
      if (owner) user = owner
      else if (here) {
        // Only link when the OAuth flow was started by this same, recently authenticated user.
        if (!flow?.uId || flow.uId !== here.id) throw new AuthError('AccountNotLinked')
        user = here
        link = true
      } else {
        const existing = email ? await adapter.getUserByEmail!(email) : undefined
        if (existing && !(provider.linkByVerifiedEmail && emailVerified && existing.emailVerified)) throw new AuthError('AccountNotLinked')
        if (existing) user = existing
        else {
          user = { ...user, id: randomUUID() }
          isNew = true
        }
        link = true
      }
    }
    const other = await allow(at, user, account, profile)
    if (other) return other
    if (isNew) {
      user = await adapter!.createUser!({ ...user, email: email as string, emailVerified: emailVerified ? new Date() : null })
      await events.createUser?.({ user })
    }
    if (link) {
      await adapter!.linkAccount!({ ...account, userId: user.id })
      await events.linkAccount?.({ user, account })
    }
    await openSession(at, user, account, profile, isNew)
    return isNew && pages.newUser ? inLanguage(pages.newUser, next) : next
  }

  // Only of this process. Two servers count apart.
  const attempts = new Map<string, { count: number; until: number }>()
  function limit(key: string, most: number, seconds: number) {
    const now = Date.now()
    if (attempts.size >= 10_000) {
      for (const [name, { until }] of attempts) if (until <= now) attempts.delete(name)
      // The oldest ones leave, so memory does not grow without end.
      for (const name of attempts.keys()) {
        if (attempts.size < 10_000) break
        attempts.delete(name)
      }
    }
    const saved = attempts.get(key)
    const entry = saved && saved.until > now ? saved : { count: 0, until: now + seconds * 1000 }
    attempts.set(key, entry)
    if (++entry.count > most) throw new AuthError('TooManyAttempts')
  }
  const clientIp = (at: Visitor): string => {
    if (process.env.TESSURIX_TRUST_PROXY === '1') {
      const forwarded = at.request.req!.headers['x-forwarded-for']
      const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim()
      if (first) return first
    }
    return at.request.req!.socket.remoteAddress ?? ''
  }
  async function byCredentials(at: Visitor, provider: CredentialsProvider, given: Record<string, string>, next: string): Promise<string> {
    const values = Object.fromEntries(Object.keys(provider.fields).map((name) => [name, text(given[name]).slice(0, 4096)]))
    const visible = Object.entries(values)
      .filter(([name]) => provider.fields[name]?.type !== 'password')
      .map(([name, value]) => [name, value.trim().toLowerCase()])
    const ip = clientIp(at)
    const key = hashOf(JSON.stringify([provider.id, ip, visible]))
    limit(hashOf('cred-ip ' + provider.id + ' ' + ip), 40, 60)
    limit(key, 10, 60)
    const headers = new Headers()
    for (const [name, value] of Object.entries(at.request.req!.headers)) if (value !== undefined && !name.startsWith(':')) headers.set(name, String(value))
    const user = await provider.authorize(values, { headers })
    if (!user) throw new AuthError('CredentialsSignin')
    if (!user.id) throw Error('authorize() needs to return a user with an id')
    attempts.delete(key)
    const account: Account = { type: 'credentials', provider: provider.id, providerAccountId: String(user.id) }
    const other = await allow(at, user, account)
    if (other) return other
    await openSession(at, user, account, undefined, false)
    return next
  }
  /** One address, without the forms that some servers read as two. */
  function normal(value: unknown): string | undefined {
    const email = text(value).trim().toLowerCase()
    return email.length <= 254 && /^[^\s@"'<>(),;:\\[\]]+@[^\s@"'<>(),;:\\[\]]+\.[^\s@"'<>(),;:\\[\]]+$/.test(email) ? email : undefined
  }
  /** A page of the project in the language of the address that comes next, or in the one of the visitor. */
  const inLanguage = (page: string, next = '/') => {
    if (!getLocales().length) return page
    const own = localeOf(next)
    const says = next !== '/' && localePath(next, own, false) === next
    return localePath(page, says ? own : current()?.locale, false)
  }
  const verifyPage = (next: string) => (pages.verifyRequest ? inLanguage(pages.verifyRequest, next) : path + '/verify-request')
  const summary = (token: string, secret = secrets()[0]) => hashOf(token + secret)
  async function sendLink(at: Visitor, provider: EmailProvider, given: Record<string, string>, next: string): Promise<string> {
    const to = normal(given.email)
    if (!to) throw new AuthError('EmailSignin')
    limit(hashOf('email ' + to), 5, 600)
    const existing = await adapter!.getUserByEmail!(to)
    const other = await allow(at, existing ?? { id: to, email: to }, { type: 'email', provider: provider.id, providerAccountId: to })
    if (other) return other
    const token = random()
    const expires = new Date(Date.now() + provider.maxAge * 1000)
    await adapter!.createVerificationToken!({ identifier: to, token: summary(token), expires })
    const url = callbackOf(at, provider) + '?' + new URLSearchParams({ email: to, token, callbackUrl: next })
    try {
      await provider.send({ to, url, expires })
    } catch (error) {
      throw new AuthError('EmailSignin', undefined, error)
    }
    return verifyPage(next)
  }
  async function byLink(at: Visitor, provider: EmailProvider, given: Record<string, string>, next: string): Promise<string> {
    const to = normal(given.email)
    let saved: Awaited<ReturnType<NonNullable<AuthAdapter['useVerificationToken']>>> | null | undefined
    if (to && given.token) {
      for (const secret of secrets()) {
        saved = await adapter!.useVerificationToken!({ identifier: to, token: summary(given.token, secret) })
        if (saved) break
      }
    }
    if (!to || !saved || !(new Date(saved.expires).getTime() > Date.now())) throw new AuthError('Verification')
    let user = await adapter!.getUserByEmail!(to)
    // Someone may have registered an address that is not theirs, and would keep the access.
    if (user && !user.emailVerified && !provider.linkUnverified) throw new AuthError('AccountNotLinked')
    const account: Account = { type: 'email', provider: provider.id, providerAccountId: to }
    const other = await allow(at, user ?? { id: to, email: to }, account)
    if (other) return other
    const isNew = !user
    if (!user) {
      user = await adapter!.createUser!({ id: randomUUID(), name: null, image: null, email: to, emailVerified: new Date() })
      await events.createUser?.({ user })
    } else if (!user.emailVerified) user = await adapter!.updateUser!({ id: user.id, emailVerified: new Date() })
    await openSession(at, user, account, undefined, isNew)
    return isNew && pages.newUser ? inLanguage(pages.newUser, next) : next
  }
  // Fallback single-use challenge store when the adapter does not provide verification tokens.
  const passkeyChallenges = new Map<string, number>()
  async function recentSessionUser(at: Visitor, windowMs = 900_000): Promise<string | undefined> {
    if (strategy === 'jwt') {
      const saved = readToken(at)
      return saved && Date.now() - saved.i <= windowMs ? saved.t.sub : undefined
    }
    const value = readCookie(at, at.session)
    if (!value) return undefined
    const found = await adapter!.getSessionAndUser!(hashOf(value))
    if (!found) return undefined
    const expires = new Date(found.session.expires).getTime()
    const issuedAt = expires - maxAge
    return expires > Date.now() && Date.now() - issuedAt <= windowMs ? found.user.id : undefined
  }
  // ---- passkeys
  interface Asked {
    /** Challenge, operation, end and, when it creates, the person. */
    c: string
    a: 'use' | 'create'
    e: number
    u?: { id: string; name: string | null; email: string; isNew: boolean }
  }
  /** What the browser needs to ask the device. */
  async function askDevice(at: Visitor, provider: PasskeyProvider, given: Record<string, string>): Promise<object> {
    const rpId = new URL(at.origin).hostname
    const asked: Asked = { c: random(), a: given.action === 'create' ? 'create' : 'use', e: Date.now() + 300_000 }
    let options: object
    if (asked.a === 'use') options = { challenge: asked.c, rpId, userVerification: 'required', timeout: 300_000, allowCredentials: [] }
    else {
      const here = (await auth())?.user
      const email = here ? here.email ?? '' : normal(given.email)
      if (email === undefined) throw new AuthError('EmailSignin')
      if (!here) limit(hashOf('passkey ' + clientIp(at)), 20, 60)
      const name = text(given.name).trim().slice(0, 200) || here?.name || null
      asked.u = { id: here?.id ?? randomUUID(), name, email, isNew: !here }
      const saved = here ? await adapter!.listAuthenticatorsByUserId!(here.id) : []
      options = {
        challenge: asked.c,
        rp: { id: rpId, name: rpId },
        // The device keeps this id, so it says nothing about the person.
        user: { id: Buffer.from(hashOf('passkey ' + asked.u.id), 'hex').toString('base64url'), name: email || name || 'conta', displayName: name || email || 'conta' },
        pubKeyCredParams: algorithms.map((alg) => ({ type: 'public-key', alg })),
        authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
        attestation: 'none',
        timeout: 300_000,
        excludeCredentials: saved.map(({ credentialID, transports }) => ({ type: 'public-key', id: Buffer.from(credentialID, 'base64').toString('base64url'), ...(transports && { transports: transports.split(',') }) })),
      }
    }
    const challengeHash = hashOf(provider.id + asked.c)
    if (adapter?.createVerificationToken && adapter?.useVerificationToken) {
      await adapter.createVerificationToken({ identifier: 'passkey:' + provider.id, token: challengeHash, expires: new Date(asked.e) })
    } else {
      const now = Date.now()
      if (passkeyChallenges.size >= 10_000) {
        for (const [k, exp] of passkeyChallenges) if (exp <= now) passkeyChallenges.delete(k)
        for (const k of passkeyChallenges.keys()) {
          if (passkeyChallenges.size < 10_000) break
          passkeyChallenges.delete(k)
        }
      }
      passkeyChallenges.set(challengeHash, asked.e)
    }
    writeCookie(at, at.passkey, seal({ ...asked, c: challengeHash } satisfies Asked, 'passkey', secrets()), asked.e)
    return { ok: true, options }
  }
  async function byPasskey(at: Visitor, provider: PasskeyProvider, given: Record<string, string>, next: string): Promise<string> {
    const asked = unseal<Asked>(readCookie(at, at.passkey), 'passkey', secrets())
    // One question, one answer.
    clear(at, at.passkey)
    try {
      if (!asked || !(asked.e > Date.now())) throw Error('The question expired')
      const answer = JSON.parse(text(given.answer)) as PasskeyAnswer
      const challenge = text((JSON.parse(Buffer.from(text(answer.response?.clientDataJSON), 'base64url').toString()) as { challenge?: unknown }).challenge)
      if (!same(hashOf(provider.id + challenge), asked.c)) throw Error('Another challenge')
      if (adapter?.createVerificationToken && adapter?.useVerificationToken) {
        const used = await adapter.useVerificationToken({ identifier: 'passkey:' + provider.id, token: asked.c })
        if (!used || !(new Date(used.expires).getTime() > Date.now())) throw Error('The challenge was already used')
      } else {
        const until = passkeyChallenges.get(asked.c)
        passkeyChallenges.delete(asked.c)
        if (!until || !(until > Date.now())) throw Error('The challenge was already used')
      }
      const expected = { challenge, origin: at.origin }
      const account = (id: string): Account => ({ type: 'webauthn', provider: provider.id, providerAccountId: id })
      if (asked.a === 'use') {
        const id = Buffer.from(text(answer.id), 'base64url').toString('base64')
        const saved = id ? await adapter!.getAuthenticator!(id) : undefined
        const user = saved && (await adapter!.getUser!(saved.userId))
        if (!saved || !user) throw Error('Unknown passkey')
        const counter = readUsed(answer, saved, expected)
        const other = await allow(at, user, account(saved.providerAccountId))
        if (other) return other
        await adapter!.updateAuthenticatorCounter!(id, counter)
        await openSession(at, user, account(saved.providerAccountId), undefined, false)
        return next
      }
      const created = readCreated(answer, expected)
      const about = asked.u!
      if (await adapter!.getAuthenticator!(created.credentialID)) throw Error('This passkey already exists')
      let user: AuthUser = { id: about.id, name: about.name, email: about.email || null, image: null }
      if (about.isNew ? await adapter!.getUserByEmail!(about.email) : (await auth())?.user.id !== about.id) throw new AuthError('AccountNotLinked')
      if (!about.isNew) user = (await adapter!.getUser!(about.id)) ?? user
      const own = account(created.credentialID)
      const other = await allow(at, user, own)
      if (other) return other
      if (about.isNew) {
        user = await adapter!.createUser!({ ...user, email: about.email, emailVerified: null })
        await events.createUser?.({ user })
      }
      await adapter!.linkAccount!({ ...own, userId: user.id })
      await adapter!.createAuthenticator!({ ...created, userId: user.id, providerAccountId: created.credentialID })
      await events.linkAccount?.({ user, account: own })
      if (!about.isNew) return next
      await openSession(at, user, own, undefined, true)
      return pages.newUser ? inLanguage(pages.newUser, next) : next
    } catch (error) {
      throw failure(error, 'PasskeyError')
    }
  }
  const entry = (next: string, error?: string, code?: string) => {
    const query = new URLSearchParams({ ...(error && { error }), ...(code && { code }), ...(next !== '/' && { callbackUrl: next }) }).toString()
    return (pages.signIn ? inLanguage(pages.signIn, next) : path + '/signin') + (query ? '?' + query : '')
  }
  /** Address that comes next. The one of a provider starts with https:. */
  async function start(at: Visitor, id: string, given: Record<string, string>, next: string): Promise<string> {
    const provider = providers.find((item) => item.id === id)
    if (!provider) throw Error('Unknown provider: ' + id)
    if (provider.type === 'credentials') return byCredentials(at, provider, given, next)
    if (provider.type === 'email') return sendLink(at, provider, given, next)
    if (provider.type === 'passkey') return byPasskey(at, provider, given, next)
    const flow = await begin(provider, callbackOf(at, provider), next)
    const linkUserId = adapter ? await recentSessionUser(at) : undefined
    writeCookie(at, at.flow, seal({ ...flow, ...(linkUserId && { uId: linkUserId }) }, 'flow', secrets()), flow.e)
    return flow.u
  }
  const flowOf = (at: Visitor) => {
    const flow = unseal<Flow>(readCookie(at, at.flow), 'flow', secrets())
    return flow && flow.e > Date.now() ? flow : undefined
  }

  // ---- handler
  function failure(error: unknown, otherwise: AuthErrorType): AuthError {
    unstable_rethrow(error)
    const known = error instanceof AuthError ? error : new AuthError(otherwise, undefined, error)
    const cause = known.cause
    if (cause) console.error('[tessurix] auth ' + known.type + ':', cause instanceof Error ? cause.message : cause)
    return known
  }
  const refused = (error: AuthError, next: string) =>
    error.type === 'AccessDenied' || error.type === 'Configuration' || error.type === 'Verification'
      ? (pages.error ? inLanguage(pages.error, next) : path + '/error') + '?error=' + error.type
      : entry(next, error.type, error.code)
  const parts = (request: Request) => {
    const url = new URL(request.url)
    const [action = '', id = '', ...more] = url.pathname.startsWith(path + '/') ? url.pathname.slice(path.length + 1).split('/') : []
    return { url, action: more.length ? '' : action, id }
  }
  async function callback(at: Visitor, id: string, query: URLSearchParams): Promise<Response> {
    const provider = providers.find((item) => item.id === id)
    if (!provider || provider.type === 'credentials' || provider.type === 'passkey') return new Response(null, { status: 404 })
    if (provider.type === 'email') {
      const values = { email: query.get('email') ?? '', token: query.get('token') ?? '', callbackUrl: local(query.get('callbackUrl'), at.origin) }
      // Mail filters open the links before the person. Only the button uses the code.
      return page('Entrar', `<p>${escape(values.email)}</p>` + form(withBase(path + '/callback/' + id), values, 'Entrar'))
    }
    const flow = flowOf(at)
    clear(at, at.flow)
    let next = '/'
    try {
      if (!flow || flow.p !== id || !same(query.get('state') ?? '', flow.s)) throw Error('The answer does not belong to a sign-in of this browser')
      next = flow.c
      const error = query.get('error')
      if (error === 'access_denied') throw new AuthError('AccessDenied')
      if (error) throw Error('The provider answered ' + error.slice(0, 80))
      const { profile, tokens } = await finish(provider, flow, query, callbackOf(at, provider))
      if (provider.formPost && query.has('user')) {
        try {
          profile.user = JSON.parse(query.get('user')!)
        } catch {}
      }
      const account: Account = { ...tokens, type: provider.type, provider: provider.id, providerAccountId: '' }
      return see(await enter(at, provider, await provider.profile(profile, tokens), account, profile, next, flow))
    } catch (error) {
      return see(refused(failure(error, 'OAuthCallbackError'), next))
    }
  }
  const noStore = (res: Response) => {
    res.headers.set('cache-control', 'no-store')
    return res
  }
  const formPosts = new Map<string, { providerId: string; params: [string, string][]; expires: number }>()
  async function GET(request: Request): Promise<Response> {
    const at = visitor()
    const { url, action, id } = parts(request)
    const error = url.searchParams.get('error')
    const back = local(url.searchParams.get('callbackUrl'), at.origin)
    if (action === 'session' && !id) return noStore(Response.json(await auth()))
    if (action === 'providers' && !id) {
      const address = (kind: string, key: string) => at.origin + withBase(path + '/' + kind + '/' + key)
      return noStore(Response.json(Object.fromEntries(providers.map(({ id: key, name, type }) => [key, { id: key, name, type, signinUrl: address('signin', key), callbackUrl: address('callback', key) }]))))
    }
    if (action === 'passkey.js' && !id) return new Response(passkeyScript, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=3600' } })
    if (action === 'callback' && id) {
      if (url.searchParams.has('ticket')) {
        const ticket = url.searchParams.get('ticket')!
        const entry = formPosts.get(ticket)
        formPosts.delete(ticket)
        const params = entry && entry.providerId === id && entry.expires > Date.now() ? new URLSearchParams(entry.params) : new URLSearchParams()
        return noStore(await callback(at, id, params))
      }
      return noStore(await callback(at, id, url.searchParams))
    }
    if (action === 'signin' && !id) return noStore(pages.signIn ? see(entry(back, error ?? undefined)) : signInPage(providers, withBase(path), back, error))
    if (action === 'signout' && !id) return noStore(page('Sair', form(withBase(path + '/signout'), { callbackUrl: back }, 'Sair')))
    if (action === 'verify-request' && !id) return noStore(page('Confira seu e-mail', '<p>Enviamos um link para você entrar. Ele funciona uma vez.</p>'))
    if (action === 'error' && !id)
      return noStore(page('Não foi possível entrar', `<p role="alert">${escape(messages[error ?? ''] ?? 'Tente de novo.')}</p><p><a href="${escape(withBase(entry('/')))}">Voltar</a></p>`))
    if (action === 'go' && !id) {
      const flow = flowOf(at)
      return noStore(flow ? leaving(flow.u) : see(entry('/')))
    }
    return noStore(new Response(null, { status: 404 }))
  }
  async function bodyOf(request: Request): Promise<Record<string, string>> {
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const part of (request.body ?? []) as AsyncIterable<Uint8Array>) {
      if ((size += part.length) > 65_536) throw Error('The request is too big')
      chunks.push(part)
    }
    const type = request.headers.get('content-type') ?? ''
    const answer = new Response(new Blob(chunks as BlobPart[]), { headers: { 'content-type': type } })
    const data = type.startsWith('application/json') ? Object.entries((await answer.json()) as object) : [...(await answer.formData())]
    return Object.fromEntries(data.map(([key, value]) => [key, key === 'data' ? (value as string) : text(value)]))
  }
  /** The address where a provider delivers a form. It only turns the form into a GET, so any site may send to it. */
  const formAnswer = (address: string) => providers.some((provider) => 'formPost' in provider && provider.formPost && address === path + '/callback/' + provider.id)
  async function POST(request: Request): Promise<Response> {
    const at = visitor()
    const { action, id } = parts(request)
    if (formAnswer(new URL(request.url).pathname)) {
      // The form comes from the site of the provider, so the browser leaves the cookies out. The same address with GET receives them.
      const sent = await bodyOf(request).catch(() => ({}) as Record<string, string>)
      const params = Object.entries(sent).filter(([name, value]) => /^(code|state|error|iss|user)$/.test(name) && value.length <= 4096)
      const now = Date.now()
      if (formPosts.size >= 10_000) {
        for (const [k, v] of formPosts) if (v.expires <= now) formPosts.delete(k)
        for (const k of formPosts.keys()) {
          if (formPosts.size < 10_000) break
          formPosts.delete(k)
        }
      }
      const ticket = random()
      formPosts.set(ticket, { providerId: id!, params, expires: now + 60_000 })
      return noStore(see(path + '/callback/' + id + '?' + new URLSearchParams({ ticket })))
    }
    // The server already compared the origin. Every browser sends it here.
    if (!request.headers.has('origin')) return noStore(new Response(null, { status: 403 }))
    const script = request.headers.get('x-tessurix-auth') === '1'
    let given: Record<string, string>
    try {
      given = await bodyOf(request)
    } catch {
      return noStore(new Response(null, { status: 400 }))
    }
    const next = local(given.callbackUrl, at.origin)
    if (action === 'session' && !id) return noStore(Response.json(await updateSession(given.data)))
    const arrive = (to: string) => noStore(script ? Response.json({ ok: true, url: to }) : /^https?:/.test(to) ? leaving(to) : see(to))
    try {
      if (action === 'passkey' && id) {
        const provider = providers.find((item) => item.id === id)
        if (provider?.type === 'passkey') return noStore(Response.json(await askDevice(at, provider, given)))
      }
      if (action === 'signin' && id) return arrive(await start(at, id, given, next))
      if (action === 'callback' && id) {
        const provider = providers.find((item) => item.id === id)
        if (provider?.type === 'credentials') return arrive(await start(at, id, given, next))
        if (provider?.type === 'email') return arrive(await byLink(at, provider, given, next))
      }
      if (action === 'signout' && !id) {
        const userId = await closeSession(at)
        if (userId) await events.signOut?.({ userId })
        return arrive(next)
      }
    } catch (error) {
      const why = failure(error, 'Configuration')
      if (script) return noStore(Response.json({ ok: false, error: why.type, ...(why.code && { code: why.code }) }, { status: why.type === 'TooManyAttempts' ? 429 : 401 }))
      return noStore(see(refused(why, next)))
    }
    return noStore(new Response(null, { status: 404 }))
  }

  Object.assign(POST, { [Symbol.for('tessurix.anyOrigin')]: formAnswer })

  const guarded = middleware(async (request, _, { redirect: go, path: address }) => {
    const answer = (await callbacks.authorized?.({ auth: await auth(), request })) ?? true
    if (typeof answer !== 'boolean') return answer
    // Whoever has no session needs these ones to get it.
    if (answer || pageOf(address) === pages.signIn || address.startsWith(path + '/')) return
    return go(entry(address + request.address.search), 307)
  })

  return {
    handlers: { GET, POST },
    middleware: guarded,
    auth,
    updateSession,
    async signIn(provider, values = {}, options = {}) {
      const at = visitor()
      const given = Object.fromEntries([...(values instanceof FormData ? values : Object.entries(values))].map(([key, value]) => [key, text(value)]))
      const next = local(options.redirectTo ?? given.redirectTo ?? given.callbackUrl, at.origin)
      if (!provider) return redirect(entry(next))
      const to = await start(at, provider, given, next)
      // The provider is another site, so a page of this one leaves for it.
      return redirect(/^https?:/.test(to) ? path + '/go' : to)
    },
    async signOut(options = {}) {
      const at = visitor()
      const userId = await closeSession(at)
      if (userId) await events.signOut?.({ userId })
      return redirect(local(options.redirectTo, at.origin))
    },
  }
}
