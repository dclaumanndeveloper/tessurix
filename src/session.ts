// The session in the browser. The server side is @tessurix/runtime/auth.
import type { AuthErrorType, Session } from './auth/index.js'
import { effect, navigate, type Readable, signal, withBase } from './runtime.js'

export type { AuthUser, Session } from './auth/index.js'
export type SessionState =
  | { status: 'loading'; data: undefined }
  | { status: 'authenticated'; data: Session }
  | { status: 'unauthenticated'; data: null }
export interface SignInResult {
  ok: boolean
  error?: AuthErrorType
  code?: string
  url?: string
}
interface Store {
  state: SessionState
  path: string
  watchers: Set<() => void>
  /** Number of the last question, so an old answer does not replace a new one. */
  asked: number
  started: boolean
}
// The islands of a page may have their own copy of this file. All of them share one store.
const slot = Symbol.for('tessurix.session')
const fresh = (): Store => ({ state: { status: 'loading', data: undefined }, path: '/api/auth', watchers: new Set(), asked: 0, started: false })
const store = (): Store => {
  if (typeof document === 'undefined') return fresh()
  const shared = globalThis as { [slot]?: Store }
  return (shared[slot] ??= fresh())
}
function put(data: Session | null) {
  const own = store()
  own.state = data ? { status: 'authenticated', data } : { status: 'unauthenticated', data: null }
  own.watchers.forEach((notify) => {
    notify()
  })
}
const send = (action: string, values?: object) =>
  fetch(withBase(store().path + '/' + action), {
    cache: 'no-store',
    ...(values && { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tessurix-Auth': '1' }, body: JSON.stringify(values) }),
  })
/** Reads the session again. */
export async function refreshSession(): Promise<void> {
  const own = store()
  const turn = ++own.asked
  try {
    const response = await send('session')
    if (response.ok && turn === own.asked) put((await response.json()) as Session | null)
  } catch {
    // Without a connection, the last answer stays.
  }
}
/** The session, asked to the server now. */
export async function getSession(): Promise<Session | null> {
  await refreshSession()
  return store().state.data ?? null
}
export interface ProviderInfo {
  id: string
  name: string
  type: string
  signinUrl: string
  callbackUrl: string
}
/** The ways to enter that the site has, by id. */
export async function getProviders(): Promise<Record<string, ProviderInfo> | null> {
  const response = await send('providers')
  return response.ok ? ((await response.json()) as Record<string, ProviderInfo>) : null
}
const visible = () => {
  if (document.visibilityState === 'visible') void refreshSession()
}
/** Calls notify on each change, and asks the server the first time. */
export function watchSession(notify: () => void): () => void {
  const own = store()
  own.watchers.add(notify)
  if (own.watchers.size === 1) document.addEventListener('visibilitychange', visible)
  if (!own.started) {
    own.started = true
    if (own.state.status === 'loading') void refreshSession()
  }
  return () => {
    own.watchers.delete(notify)
    if (!own.watchers.size) document.removeEventListener('visibilitychange', visible)
  }
}
export const sessionNow = (): SessionState => store().state
/** Options for the whole page. session: what auth() answered, so the first drawing already has it. path: the one of createAuth(). */
export function startSession({ session, path }: { session?: Session | null; path?: string }): void {
  if (typeof document === 'undefined') return
  const own = store()
  if (path) own.path = path
  if (session !== undefined && own.state.status === 'loading') put(session)
}
/** The session as a signal, for components of Tessurix. */
export function useSession(session?: Session | null): Readable<SessionState> {
  startSession(session === undefined ? {} : { session })
  const first: SessionState = session === undefined ? sessionNow() : session ? { status: 'authenticated', data: session } : { status: 'unauthenticated', data: null }
  const state = signal(first)
  if (typeof document !== 'undefined')
    effect(() => {
      const follow = () => state.set(sessionNow())
      const stop = watchSession(follow)
      if (store().state.status !== 'loading') follow()
      return stop
    })
  return state
}
/**
 * Enters with a provider, or with the fields of credentials() and emailLink().
 * redirect: false returns the result instead of opening the next page.
 */
export async function signIn(provider?: string, { redirectTo, redirect = true, ...values }: { redirectTo?: string; redirect?: boolean; [field: string]: unknown } = {}): Promise<SignInResult> {
  const next = redirectTo ?? location.href
  if (!provider) {
    location.assign(withBase(store().path + '/signin?callbackUrl=' + encodeURIComponent(next)))
    return { ok: true }
  }
  const response = await send('signin/' + encodeURIComponent(provider), { ...values, callbackUrl: next })
  const result = (await response.json().catch(() => ({ ok: false, error: 'Configuration' }))) as SignInResult
  if (!result.ok) return result
  if (/^https?:/.test(result.url!)) {
    location.assign(result.url!)
    return result
  }
  await changed()
  if (redirect) navigate(result.url!)
  return result
}
/** Pages that were already open belong to the other session. */
async function changed() {
  document.dispatchEvent(new Event('tessurix:changed'))
  await refreshSession()
}
export async function signOut({ redirectTo, redirect = true }: { redirectTo?: string; redirect?: boolean } = {}): Promise<void> {
  const response = await send('signout', { callbackUrl: redirectTo ?? location.href })
  if (!response.ok) throw Error('signOut failed: ' + response.status)
  const { url } = (await response.json()) as { url: string }
  await changed()
  if (redirect) navigate(url)
}
/** Sends data to the jwt() callback, which decides what to accept. */
export async function updateSession(data?: unknown): Promise<Session | null> {
  const turn = ++store().asked
  const response = await send('session', { data })
  if (!response.ok) throw Error('updateSession failed: ' + response.status)
  const session = (await response.json()) as Session | null
  if (turn === store().asked) put(session)
  return session
}

// ---- passkeys
/** Whether this browser has passkeys. */
export const hasPasskeys = (): boolean => typeof PublicKeyCredential !== 'undefined' && !!navigator.credentials
const toBytes = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (sign) => sign.charCodeAt(0))
const toText = (data: ArrayBuffer) => btoa(Array.from(new Uint8Array(data), (byte) => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
async function withDevice(action: 'use' | 'create', values: object, { redirectTo, redirect = true, autofill = false, signal: stop }: PasskeyOptions): Promise<SignInResult> {
  const refused = { ok: false, error: 'PasskeyError' } as const
  if (!hasPasskeys()) return refused
  const read = async (response: Response) => (await response.json().catch(() => ({ ok: false, error: 'Configuration' }))) as SignInResult & { options?: never }
  const asked = await read(await send('passkey/passkey', { ...values, action }))
  if (!asked.ok) return asked
  // biome-ignore lint/suspicious/noExplicitAny: the JSON form of the options is not in the types of every version
  const options = asked.options as any
  const list = (items: { id: string }[]) => items.map((item) => ({ ...item, id: toBytes(item.id) }))
  let credential: PublicKeyCredential | null
  try {
    const publicKey = { ...options, challenge: toBytes(options.challenge) }
    credential = (await (action === 'use'
      ? navigator.credentials.get({ publicKey: { ...publicKey, allowCredentials: list(options.allowCredentials) }, ...(autofill && { mediation: 'conditional' as const }), ...(stop && { signal: stop }) })
      : navigator.credentials.create({ publicKey: { ...publicKey, user: { ...options.user, id: toBytes(options.user.id) }, excludeCredentials: list(options.excludeCredentials) }, ...(stop && { signal: stop }) }))) as PublicKeyCredential | null
  } catch {
    // The person gave up, or the device does not have a passkey of this site.
    return refused
  }
  if (!credential) return refused
  const { clientDataJSON, attestationObject, authenticatorData, signature, getTransports } = credential.response as AuthenticatorAttestationResponse & AuthenticatorAssertionResponse
  const response =
    action === 'use'
      ? { clientDataJSON: toText(clientDataJSON), authenticatorData: toText(authenticatorData as ArrayBuffer), signature: toText(signature) }
      : { clientDataJSON: toText(clientDataJSON), attestationObject: toText(attestationObject), transports: getTransports?.call(credential.response) }
  const result = await read(await send('signin/passkey', { answer: JSON.stringify({ id: credential.id, response }), callbackUrl: redirectTo ?? location.href }))
  if (!result.ok) return result
  await changed()
  if (redirect) navigate(result.url!)
  return result
}
export interface PasskeyOptions {
  redirectTo?: string
  /** false returns the result instead of opening the next page. */
  redirect?: boolean
  /** Suggests the passkeys in a field with autocomplete="username webauthn", without a button. */
  autofill?: boolean
  signal?: AbortSignal
}
/** Enters with a passkey. Call it on a click, except with autofill. */
export const signInWithPasskey = (options: PasskeyOptions = {}): Promise<SignInResult> => withDevice('use', {}, options)
/** Creates a passkey: for the person who is inside or, with email, for a new account. */
export const createPasskey = ({ email, name, ...options }: Omit<PasskeyOptions, 'autofill'> & { email?: string; name?: string } = {}): Promise<SignInResult> =>
  withDevice('create', { ...(email !== undefined && { email }), ...(name !== undefined && { name }) }, options)
