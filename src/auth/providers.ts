import type { AuthUser } from './index.js'

/** What the provider answered. The names are the ones of OAuth. */
export interface Tokens {
  access_token?: string
  refresh_token?: string
  id_token?: string
  token_type?: string
  scope?: string
  /** Seconds since 1970. */
  expires_at?: number
  session_state?: string
}
// biome-ignore lint/suspicious/noExplicitAny: each provider has its own fields
export type Profile = Record<string, any>
/** emailVerified: the provider confirmed that the address belongs to this person. */
export type ProviderUser = Omit<AuthUser, 'id'> & { id: string; emailVerified?: boolean }

export interface ProviderOptions {
  /** Default: the variable AUTH_<ID>_ID, such as AUTH_GOOGLE_ID. */
  clientId?: string | undefined
  /** Default: the variable AUTH_<ID>_SECRET. */
  clientSecret?: string | undefined
  scope?: string
  /** Other parameters of the authorization address, such as { prompt: 'select_account' }. */
  params?: Record<string, string>
  /** Turns the data of the provider into the user. */
  profile?: (profile: Profile, tokens: Tokens) => ProviderUser | Promise<ProviderUser>
  /** Enters in the account that already has the same address, when both sides verified it. Default: false. */
  linkByVerifiedEmail?: boolean
}
export interface OAuthOptions extends ProviderOptions {
  /** Part of the callback address: /api/auth/callback/<id>. */
  id: string
  name: string
  authorization: string
  token: string
  userinfo?: string
  /** How the secret goes to the token address. Default: 'post'. */
  tokenAuth?: 'basic' | 'post' | 'none'
}
export interface OidcOptions extends ProviderOptions {
  id: string
  name: string
  /** The addresses come from <issuer>/.well-known/openid-configuration. */
  issuer: string
  /** Default: the one that the provider announces. */
  tokenAuth?: 'basic' | 'post' | 'none'
}
/** Asks the provider for JSON, with the access token. */
export type Ask = (url: string, init?: { method?: 'POST'; body?: URLSearchParams; headers?: Record<string, string> }) => Promise<Profile>
export interface RemoteProvider extends ProviderOptions {
  type: 'oauth' | 'oidc'
  id: string
  name: string
  scope: string
  authorization?: string
  token?: string
  userinfo?: string
  issuer?: string | undefined
  /** 'query': in the address of a GET, as WeChat asks. */
  tokenAuth?: 'basic' | 'post' | 'none' | 'query'
  /** Address of the document of OpenID Connect, inside the issuer, when it is not in the usual place. */
  discovery?: string
  /** false: the provider refuses PKCE. The state still ties the answer to this browser. */
  pkce?: boolean
  /** false: the provider does not repeat the nonce in the ID token. */
  nonce?: boolean
  /** The provider sends the answer in a form of its own site. */
  formPost?: boolean
  /** The ID token is signed with the secret of the application. */
  sharedKey?: boolean
  /** Other names for client_id and client_secret. */
  names?: { id?: string; secret?: string }
  /** The secret is a token signed with this key, as Apple asks. */
  signed?: { teamId?: string | undefined; keyId?: string | undefined; privateKey?: string | undefined }
  /** For issuers with a part that depends on the account. */
  issuerFor?: (claims: Profile) => string
  /** answer: all that came with the tokens, and clientId. */
  load?: (ask: Ask, tokens: Tokens, answer: Profile) => Promise<Profile>
  profile: (profile: Profile, tokens: Tokens) => ProviderUser | Promise<ProviderUser>
}
export interface Field {
  label?: string
  type?: string
  placeholder?: string
}
export interface CredentialsProvider {
  type: 'credentials'
  id: string
  name: string
  fields: Record<string, Field>
  authorize: (values: Record<string, string>, request: { headers: Headers }) => AuthUser | null | Promise<AuthUser | null>
}
export interface EmailProvider {
  type: 'email'
  id: string
  name: string
  maxAge: number
  linkUnverified: boolean
  send: (message: { to: string; url: string; expires: Date }) => unknown
}
export interface PasskeyProvider {
  type: 'passkey'
  id: string
  name: string
}
export type Provider = RemoteProvider | CredentialsProvider | EmailProvider | PasskeyProvider

const checkId = (id: string) => {
  if (!/^[a-z\d][a-z\d-]*$/.test(id)) throw Error('Invalid provider id: ' + id)
  return id
}
export const standard = (profile: Profile): ProviderUser => ({
  id: String(profile.sub),
  name: profile.name ?? profile.preferred_username ?? null,
  email: profile.email ?? null,
  image: profile.picture ?? null,
  // Some write it as text.
  emailVerified: profile.email_verified === true || profile.email_verified === 'true',
})
/** Any provider of OpenID Connect: Keycloak, Auth0, Okta, Cognito, Zitadel… */
export const oidc = (options: OidcOptions): RemoteProvider => ({
  scope: 'openid profile email',
  profile: standard,
  ...options,
  type: 'oidc',
  id: checkId(options.id),
})
/** A provider with OAuth 2 and no OpenID Connect. */
export const oauth = (options: OAuthOptions & { userinfo: string }): RemoteProvider => ({
  scope: '',
  tokenAuth: 'post',
  profile: (profile) => ({ ...standard(profile), id: String(profile.id ?? profile.sub) }),
  ...options,
  type: 'oauth',
  id: checkId(options.id),
})
export const google = (options: ProviderOptions = {}): RemoteProvider => oidc({ ...options, id: 'google', name: 'Google', issuer: 'https://accounts.google.com' })
export const gitlab = ({ baseUrl = 'https://gitlab.com', ...options }: ProviderOptions & { baseUrl?: string } = {}): RemoteProvider =>
  oidc({ ...options, id: 'gitlab', name: 'GitLab', issuer: baseUrl })
/** tenant: the id of the directory that may enter. 'common' accepts any Microsoft account, of companies or not. */
export function microsoft({ tenant = 'common', ...options }: ProviderOptions & { tenant?: string } = {}): RemoteProvider {
  const many = /^(common|organizations|consumers)$/.test(tenant)
  if (!many && !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(tenant)) throw Error("tenant needs the id of the directory, 'common', 'organizations' or 'consumers'")
  const host = 'https://login.microsoftonline.com/'
  return {
    ...oidc({
      // The address is written by the administrator of each directory, so it does not prove who the person is.
      profile: (profile) => ({ ...standard(profile), email: profile.email ?? null, emailVerified: false }),
      ...options,
      id: 'microsoft-entra-id',
      name: 'Microsoft',
      issuer: host + tenant + '/v2.0',
    }),
    // The token brings the directory of the person.
    ...(many && { issuerFor: ({ tid }) => host + (/^[\da-f-]{36}$/.test(String(tid)) ? tid : 'invalid') + '/v2.0' }),
  }
}
/** baseUrl: address of GitHub Enterprise Server. */
export function github({ baseUrl = 'https://github.com', ...options }: ProviderOptions & { baseUrl?: string } = {}): RemoteProvider {
  const api = baseUrl === 'https://github.com' ? 'https://api.github.com' : baseUrl + '/api/v3'
  return {
    ...oauth({
      scope: 'read:user user:email',
      profile: ({ id, name, login, email, avatar_url, email_verified }) => ({
        id: String(id),
        name: name ?? login,
        email: email ?? null,
        image: avatar_url ?? null,
        emailVerified: email_verified === true,
      }),
      ...options,
      id: 'github',
      name: 'GitHub',
      authorization: baseUrl + '/login/oauth/authorize',
      token: baseUrl + '/login/oauth/access_token',
      userinfo: api + '/user',
    }),
    // The profile only has the public address. The list says which one is verified.
    async load(ask) {
      const profile = await ask(api + '/user')
      const list = (await ask(api + '/user/emails').catch(() => [])) as { email: string; primary: boolean; verified: boolean }[]
      const main = Array.isArray(list) ? (list.find((item) => item.primary && item.verified) ?? list.find((item) => item.verified)) : undefined
      return { ...profile, email: main?.email ?? profile.email, email_verified: !!main }
    },
  }
}
export const discord = (options: ProviderOptions = {}): RemoteProvider =>
  oauth({
    scope: 'identify email',
    profile: ({ id, username, global_name, email, avatar, verified }) => ({
      id: String(id),
      name: global_name ?? username,
      email: email ?? null,
      image: avatar ? `https://cdn.discordapp.com/avatars/${id}/${avatar}.png` : null,
      emailVerified: verified === true,
    }),
    ...options,
    id: 'discord',
    name: 'Discord',
    authorization: 'https://discord.com/oauth2/authorize',
    token: 'https://discord.com/api/oauth2/token',
    userinfo: 'https://discord.com/api/users/@me',
  })
export interface CredentialsOptions<F extends Record<string, Field>> {
  /** Default: 'credentials'. */
  id?: string
  name?: string
  /** Names of the fields. The ones with type 'password' are never repeated nor written to the log. */
  fields: F
  /** The user, or null when the data is wrong. Compare passwords with scrypt, argon2 or bcrypt. */
  authorize: (values: { [K in keyof F]: string }, request: { headers: Headers }) => AuthUser | null | Promise<AuthUser | null>
}
export const credentials = <F extends Record<string, Field>>({ id = 'credentials', name = 'Senha', fields, authorize }: CredentialsOptions<F>): CredentialsProvider => ({
  type: 'credentials',
  id: checkId(id),
  name,
  fields,
  authorize: authorize as CredentialsProvider['authorize'],
})
export interface EmailOptions {
  id?: string
  name?: string
  /** Delivers the link, with the service that the project already uses. */
  send: EmailProvider['send']
  /** Seconds in which the link works. Default: 3600. */
  maxAge?: number
  /** Also enters in accounts whose address was never verified. Whoever created them keeps their access. Default: false. */
  linkUnverified?: boolean
}
/** A link that works once. Needs an adapter. */
export const emailLink = ({ id = 'email', name = 'E-mail', send, maxAge = 3600, linkUnverified = false }: EmailOptions): EmailProvider => ({
  type: 'email',
  id: checkId(id),
  name,
  send,
  maxAge,
  linkUnverified,
})
/** Enters with the finger, the face or the PIN of the device. Needs an adapter with the methods of authenticators. */
export const passkey = ({ name = 'Passkey' }: { name?: string } = {}): PasskeyProvider => ({ type: 'passkey', id: 'passkey', name })
