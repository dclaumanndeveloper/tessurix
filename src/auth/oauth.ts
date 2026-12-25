// The conversation with the provider: addresses, code and data of the person.
import { digest, type Jwk, random, readIdToken } from './crypto.js'
import type { Profile, RemoteProvider, Tokens } from './providers.js'

export interface Flow {
  /** Provider, state, verifier, nonce, address after entering, address of the provider and end. */
  p: string
  s: string
  v: string
  n: string
  c: string
  u: string
  e: number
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
  if (!response.ok || !data || data.error) throw Error(new URL(url).host + ' answered ' + response.status + (typeof data?.error === 'string' ? ' ' + data.error.slice(0, 80) : ''))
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
async function addresses(provider: RemoteProvider): Promise<Profile> {
  if (provider.type === 'oauth') return { authorization_endpoint: provider.authorization, token_endpoint: provider.token }
  const issuer = safe(provider.issuer, 'issuer')
  const found = await shared(issuer.replace(/\/$/, '') + '/.well-known/openid-configuration')
  if (!provider.issuerFor && found.issuer !== issuer) throw Error('The provider says that its issuer is ' + found.issuer)
  return found
}
export function client(provider: RemoteProvider): { id: string; secret: string | undefined } {
  const name = 'AUTH_' + provider.id.toUpperCase().replaceAll('-', '_')
  const id = provider.clientId ?? process.env[name + '_ID']
  const secret = provider.clientSecret ?? process.env[name + '_SECRET']
  if (!id) throw Error('Missing ' + name + '_ID')
  if (!secret && provider.tokenAuth !== 'none') throw Error('Missing ' + name + '_SECRET')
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
    client_id: client(provider).id,
    redirect_uri: redirectUri,
    state: flow.s,
    code_challenge: digest(flow.v),
    code_challenge_method: 'S256',
    ...(provider.scope && { scope: provider.scope }),
    ...(provider.type === 'oidc' && { nonce: flow.n }),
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
  if (iss !== null && provider.type === 'oidc' && !provider.issuerFor && iss !== provider.issuer) throw Error('The answer came from another issuer')
  const code = query.get('code')
  if (!code) throw Error('The provider sent no code')
  const announced = found.token_endpoint_auth_methods_supported as string[] | undefined
  const way = provider.tokenAuth ?? (!announced || announced.includes('client_secret_basic') ? 'basic' : 'post')
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: flow.v })
  if (way !== 'basic') body.set('client_id', id)
  if (way === 'post') body.set('client_secret', secret!)
  const answer = await json(safe(found.token_endpoint, 'token'), {
    method: 'POST',
    body,
    headers: way === 'basic' ? { authorization: 'Basic ' + Buffer.from(encoded(id) + ':' + encoded(secret!)).toString('base64') } : {},
  })
  const tokens: Tokens = {}
  for (const name of ['access_token', 'refresh_token', 'id_token', 'token_type', 'scope', 'session_state'] as const) if (typeof answer[name] === 'string') tokens[name] = answer[name]
  if (Number(answer.expires_in) > 0) tokens.expires_at = Math.floor(Date.now() / 1000 + Number(answer.expires_in))
  const ask = (url: string) => json(safe(url, 'userinfo'), { headers: { authorization: 'Bearer ' + tokens.access_token } })
  if (provider.type === 'oauth') {
    if (!tokens.access_token) throw Error('The provider sent no access token')
    return { tokens, profile: await (provider.load?.(ask) ?? ask(provider.userinfo!)) }
  }
  const claims = await readIdToken(tokens.id_token, {
    issuer: provider.issuerFor ?? provider.issuer!,
    clientId: id,
    nonce: flow.n,
    keys: async (fresh) => ((await shared(safe(found.jwks_uri, 'keys'), fresh)).keys ?? []) as Jwk[],
  })
  if (claims.email !== undefined || !found.userinfo_endpoint || !tokens.access_token) return { tokens, profile: claims }
  const more = await ask(found.userinfo_endpoint)
  if (more.sub !== claims.sub) throw Error('The data belongs to another person')
  return { tokens, profile: { ...more, ...claims } }
}
