// The conversation with the provider: addresses, code and data of the person.
import { appleSecret, digest, type Jwk, random, readIdToken } from './crypto.js'
import type { Ask, Profile, RemoteProvider, Tokens } from './providers.js'

export interface Flow {
  /** Provider, state, verifier, nonce, address after entering, address of the provider and end. */
  p: string
  s: string
  v: string
  n: string
  c: string
  u: string
  e: number
  /** User ID when started by a recently authenticated session for account linking. */
  uId?: string
}
const loopback = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/
/** Addresses that carry codes and secrets use HTTPS, except the ones of this machine. */
function safe(url: unknown, name: string): string {
  if (typeof url !== 'string' || !URL.canParse(url) || (!url.startsWith('https://') && !loopback.test(url))) throw Error('The ' + name + ' address needs HTTPS')
  return url
}
async function json(url: string, init: RequestInit = {}): Promise<Profile> {
  const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000), ...init, headers: { accept: 'application/json', 'user-agent': 'tessurix', ...init.headers } })
  const data = (await response.json().catch(() => undefined)) as Profile | undefined
  // The body may have secrets, so only the code of the error is shown.
  // TikTok writes an error with the code 'ok'.
  if (!response.ok || !data || (data.error && data.error.code !== 'ok')) throw Error(new URL(url).host + ' answered ' + response.status + (typeof data?.error === 'string' ? ' ' + data.error.slice(0, 80) : ''))
  return data
}
interface Known {
  value: Promise<Profile>
  until: number
}
const documents = new Map<string, Known>()
/** Public documents of the provider, kept for one hour. A failure is not kept. */
function shared(url: string, fresh = false): Promise<Profile> {
  const known = documents.get(url)
  // Tokens with invented keys cannot make this server ask all the time.
  if (known && known.until > Date.now() && !(fresh && known.until - Date.now() < 3_570_000)) return known.value
  const value = json(url)
  documents.set(url, { value, until: Date.now() + 3_600_000 })
  value.catch(() => documents.delete(url))
  return value
}
const variable = (provider: RemoteProvider, name: string) => 'AUTH_' + provider.id.toUpperCase().replaceAll('-', '_') + '_' + name
function issuerOf(provider: RemoteProvider): string {
  const issuer = provider.issuer ?? process.env[variable(provider, 'ISSUER')]
  if (!issuer) throw Error('Missing ' + variable(provider, 'ISSUER'))
  return issuer
}
const inside = (provider: RemoteProvider, url: string | undefined) => (url?.startsWith('/') ? issuerOf(provider).replace(/\/$/, '') + url : url)
async function addresses(provider: RemoteProvider): Promise<Profile> {
  if (provider.type === 'oauth') return { authorization_endpoint: inside(provider, provider.authorization), token_endpoint: inside(provider, provider.token) }
  const issuer = safe(issuerOf(provider), 'issuer')
  const found = await shared(issuer.replace(/\/$/, '') + (provider.discovery ?? '/.well-known/openid-configuration'))
  if (!provider.issuerFor && !provider.discovery && found.issuer !== issuer) throw Error('The provider says that its issuer is ' + found.issuer)
  return found
}
export function client(provider: RemoteProvider): { id: string; secret: string | undefined } {
  const read = (name: string) => process.env[variable(provider, name)]
  const need = (value: string | undefined, name: string) => {
    if (!value) throw Error('Missing ' + variable(provider, name))
    return value
  }
  const id = need(provider.clientId ?? read('ID'), 'ID')
  const secret = provider.clientSecret ?? read('SECRET')
  if (!secret && provider.signed) {
    const { teamId, keyId, privateKey } = provider.signed
    return { id, secret: appleSecret(id, need(teamId ?? read('TEAM_ID'), 'TEAM_ID'), need(keyId ?? read('KEY_ID'), 'KEY_ID'), need(privateKey ?? read('PRIVATE_KEY'), 'PRIVATE_KEY')) }
  }
  if (provider.tokenAuth !== 'none') need(secret, 'SECRET')
  return { id, secret }
}
/** Starts: the address of the provider and what the callback has to find in the cookie. */
export async function begin(provider: RemoteProvider, redirectUri: string, callback: string): Promise<Flow> {
  const { authorization_endpoint } = await addresses(provider)
  const flow = { p: provider.id, s: random(), v: random(), n: random(), c: callback, e: Date.now() + 600_000 }
  const url = new URL(safe(authorization_endpoint, 'authorization'))
  for (const [name, value] of Object.entries({
    ...provider.params,
    response_type: 'code',
    [provider.names?.id ?? 'client_id']: client(provider).id,
    redirect_uri: redirectUri,
    state: flow.s,
    ...(provider.pkce !== false && { code_challenge: digest(flow.v), code_challenge_method: 'S256' }),
    ...(provider.scope && { scope: provider.scope }),
    ...(provider.type === 'oidc' && provider.nonce !== false && { nonce: flow.n }),
    ...(provider.formPost && { response_mode: 'form_post' }),
  }))
    url.searchParams.set(name, value)
  return { ...flow, u: url.href }
}
const encoded = (text: string) => new URLSearchParams([['', text]]).toString().slice(1)
/** Ends: changes the code for tokens and reads who the person is. */
export async function finish(provider: RemoteProvider, flow: Flow, query: URLSearchParams, redirectUri: string): Promise<{ profile: Profile; tokens: Tokens }> {
  const found = await addresses(provider)
  const { id, secret } = client(provider)
  const iss = query.get('iss')
  // RFC 9207: an answer of another provider never reaches this one.
  if (iss !== null && provider.type === 'oidc' && !provider.issuerFor && iss !== found.issuer) throw Error('The answer came from another issuer')
  const code = query.get('code')
  if (!code) throw Error('The provider sent no code')
  const announced = found.token_endpoint_auth_methods_supported as string[] | undefined
  const way = provider.tokenAuth ?? (!announced || announced.includes('client_secret_basic') ? 'basic' : 'post')
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, ...(provider.pkce !== false && { code_verifier: flow.v }) })
  if (way !== 'basic') body.set(provider.names?.id ?? 'client_id', id)
  if (way === 'post' || way === 'query') body.set(provider.names?.secret ?? 'client_secret', secret!)
  const token = safe(found.token_endpoint, 'token')
  const answer = await json(way === 'query' ? token + '?' + body : token, {
    ...(way !== 'query' && { method: 'POST', body }),
    headers: way === 'basic' ? { authorization: 'Basic ' + Buffer.from(encoded(id) + ':' + encoded(secret!)).toString('base64') } : {},
  })
  const tokens: Tokens = {}
  for (const name of ['access_token', 'refresh_token', 'id_token', 'token_type', 'scope', 'session_state'] as const) {
    const value = name === 'scope' && Array.isArray(answer.scope) ? answer.scope.join(' ') : answer[name]
    if (typeof value === 'string') tokens[name] = value
  }
  if (Number(answer.expires_in) > 0) tokens.expires_at = Math.floor(Date.now() / 1000 + Number(answer.expires_in))
  const ask: Ask = (url, init) => json(safe(inside(provider, url), 'userinfo'), { ...init, headers: { ...init?.headers, authorization: 'Bearer ' + tokens.access_token } })
  if (provider.type === 'oauth') {
    if (!tokens.access_token) throw Error('The provider sent no access token')
    return { tokens, profile: await (provider.load?.(ask, tokens, { ...answer, clientId: id }) ?? ask(provider.userinfo!)) }
  }
  const claims = await readIdToken(tokens.id_token, {
    issuer: provider.issuerFor ?? found.issuer,
    clientId: id,
    nonce: provider.nonce === false ? undefined : flow.n,
    secret: provider.sharedKey ? secret : undefined,
    keys: async (fresh) => ((await shared(safe(found.jwks_uri, 'keys'), fresh)).keys ?? []) as Jwk[],
  })
  if (claims.email !== undefined || !found.userinfo_endpoint || !tokens.access_token) return { tokens, profile: claims }
  const more = await ask(found.userinfo_endpoint)
  if (more.sub !== claims.sub) throw Error('The data belongs to another person')
  return { tokens, profile: { ...more, ...claims } }
}
