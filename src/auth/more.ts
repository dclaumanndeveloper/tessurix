// Ready providers besides the ones of providers.ts. Each has the id of Auth.js, so the callback address does not change.
import type { Profile, ProviderOptions, ProviderUser, RemoteProvider } from './providers.js'
import { standard } from './providers.js'

type Settings = Omit<RemoteProvider, keyof ProviderOptions | 'type'> & Partial<Pick<RemoteProvider, 'scope' | 'profile' | 'params'>>
export interface IssuerOptions extends ProviderOptions {
  /** Address of your account in the service. Default: the variable AUTH_<ID>_ISSUER. */
  issuer?: string | undefined
}
type Ready<O> = (options?: O) => RemoteProvider
const person = (id: unknown, name?: unknown, email?: unknown, image?: unknown, emailVerified = false): ProviderUser => ({
  id: String(id ?? ''),
  name: (name as string) || null,
  email: (email as string) || null,
  image: (image as string) || null,
  emailVerified,
})
const full = (...names: unknown[]) => names.filter(Boolean).join(' ')
/** OpenID Connect with one address for everyone. */
const open = (settings: Settings): Ready<ProviderOptions> => (options = {}) => ({ scope: 'openid profile email', profile: standard, ...settings, ...options, type: 'oidc' })
/** OpenID Connect with an address of each customer. */
const own = (id: string, name: string, more: Partial<Settings> = {}): Ready<IssuerOptions> => (options = {}) => ({
  scope: 'openid profile email',
  profile: standard,
  ...more,
  ...options,
  type: 'oidc',
  id,
  name,
})
/** OAuth 2 without OpenID Connect. Addresses that start with / are of the issuer. */
const plain = <O extends ProviderOptions = ProviderOptions>(settings: Settings): Ready<O> => (options) => ({
  scope: '',
  tokenAuth: 'basic',
  profile: (profile: Profile) => ({ ...standard(profile), id: String(profile.id ?? profile.sub) }),
  ...settings,
  ...options,
  type: 'oauth',
})

// ---- OpenID Connect
export interface AppleOptions extends ProviderOptions {
  /** Default: AUTH_APPLE_TEAM_ID. */
  teamId?: string | undefined
  /** Default: AUTH_APPLE_KEY_ID. */
  keyId?: string | undefined
  /** Content of the .p8 file. Default: AUTH_APPLE_PRIVATE_KEY. Apple asks for a secret that expires, and it is signed here each time. */
  privateKey?: string | undefined
}
export const apple = ({ teamId, keyId, privateKey, ...options }: AppleOptions = {}): RemoteProvider => ({
  scope: 'name email',
  // The name only arrives the first time, written by the browser. The address comes signed.
  profile: (profile) => ({ ...standard(profile), name: full(profile.user?.name?.firstName, profile.user?.name?.lastName).slice(0, 200) || null }),
  ...options,
  type: 'oidc',
  id: 'apple',
  name: 'Apple',
  issuer: 'https://appleid.apple.com',
  tokenAuth: 'post',
  pkce: false,
  formPost: true,
  signed: { teamId, keyId, privateKey },
})
export const linkedin = open({ id: 'linkedin', name: 'LinkedIn', issuer: 'https://www.linkedin.com/oauth', tokenAuth: 'post', pkce: false, nonce: false })
export const slack = open({ id: 'slack', name: 'Slack', issuer: 'https://slack.com', pkce: false })
export const line = open({ id: 'line', name: 'LINE', issuer: 'https://access.line.me', pkce: false, sharedKey: true })
export const huggingface = open({ id: 'huggingface', name: 'Hugging Face', issuer: 'https://huggingface.co' })
export const roblox = open({ id: 'roblox', name: 'Roblox', issuer: 'https://apis.roblox.com/oauth/', scope: 'openid profile' })
export const salesforce = open({ id: 'salesforce', name: 'Salesforce', issuer: 'https://login.salesforce.com' })
export const simplelogin = open({
  id: 'simplelogin',
  name: 'SimpleLogin',
  issuer: 'https://app.simplelogin.io',
  nonce: false,
  profile: (profile) => ({ ...standard(profile), image: profile.avatar_url ?? null }),
})
export const twitch = open({
  id: 'twitch',
  name: 'Twitch',
  issuer: 'https://id.twitch.tv/oauth2',
  tokenAuth: 'post',
  scope: 'openid user:read:email',
  params: { claims: '{"id_token":{"email":null,"email_verified":null,"picture":null,"preferred_username":null}}' },
  profile: (profile) => ({ ...standard(profile), name: profile.preferred_username ?? null }),
})
export const vipps = open({ id: 'vipps', name: 'Vipps', issuer: 'https://api.vipps.no/access-management-1.0/access/', scope: 'openid name email' })

export const asgardeo = own('asgardeo', 'Asgardeo', { discovery: '/oauth2/token/.well-known/openid-configuration' })
export const auth0 = own('auth0', 'Auth0')
export const authentik = own('authentik', 'authentik')
export const azureAdB2C = own('azure-ad-b2c', 'Azure AD B2C', { profile: (profile) => ({ ...standard(profile), email: profile.emails?.[0] ?? profile.email ?? null, emailVerified: false }) })
export const battlenet = own('battlenet', 'Battle.net', { scope: 'openid', profile: (profile) => person(profile.sub, profile.battle_tag) })
export const bankidNo = open({
  id: 'bankid-no',
  name: 'BankID',
  issuer: 'https://auth.bankid.no/auth/realms/prod',
  scope: 'openid profile',
  params: { ui_locales: 'no', login_hint: 'BIS' },
})
export const beyondidentity = own('beyondidentity', 'Beyond Identity')
export const cognito = own('cognito', 'Cognito', { profile: (profile) => ({ ...standard(profile), name: profile.name ?? profile['cognito:username'] ?? null }) })
export const descope = own('descope', 'Descope')
export const duendeIdentityServer = own('duende-identity-server6', 'Duende IdentityServer')
export const frontegg = own('frontegg', 'Frontegg', { discovery: '/oauth/.well-known/openid-configuration' })
export const fusionauth = own('fusionauth', 'FusionAuth')
export const identityServer4 = own('identity-server4', 'IdentityServer4')
export const keycloak = own('keycloak', 'Keycloak')
export const kinde = own('kinde', 'Kinde')
export const logto = own('logto', 'Logto', { profile: (profile) => ({ ...standard(profile), name: profile.name ?? profile.username ?? null }) })
export const okta = own('okta', 'Okta')
export const onelogin = own('onelogin', 'OneLogin', { discovery: '/oidc/2/.well-known/openid-configuration' })
export const oryHydra = own('hydra', 'Ory Hydra')
export const pingId = own('ping-id', 'Ping Identity')
export const unitedEffects = own('united-effects', 'United Effects')
export const zitadel = own('zitadel', 'ZITADEL')

// ---- OAuth 2
export const atlassian = plain({
  id: 'atlassian',
  name: 'Atlassian',
  authorization: 'https://auth.atlassian.com/authorize',
  token: 'https://auth.atlassian.com/oauth/token',
  userinfo: 'https://api.atlassian.com/me',
  scope: 'read:me',
  params: { audience: 'api.atlassian.com' },
  pkce: false,
  profile: (it) => person(it.account_id, it.name, it.email, it.picture),
})
export const bitbucket = plain({
  id: 'bitbucket',
  name: 'Bitbucket',
  authorization: 'https://bitbucket.org/site/oauth2/authorize',
  token: 'https://bitbucket.org/site/oauth2/access_token',
  userinfo: 'https://api.bitbucket.org/2.0/user',
  scope: 'account',
  profile: (it) => person(it.account_id, it.display_name ?? it.username, null, it.links?.avatar?.href),
})
export const box = plain({
  id: 'box',
  name: 'Box',
  authorization: 'https://account.box.com/api/oauth2/authorize',
  token: 'https://api.box.com/oauth2/token',
  userinfo: 'https://api.box.com/2.0/users/me',
  tokenAuth: 'post',
  profile: (it) => person(it.id, it.name, it.login, it.avatar_url),
})
export const boxyhqSaml = plain<IssuerOptions>({
  id: 'boxyhq-saml',
  name: 'BoxyHQ SAML',
  authorization: '/api/oauth/authorize',
  token: '/api/oauth/token',
  userinfo: '/api/oauth/userinfo',
  params: { provider: 'saml' },
  tokenAuth: 'post',
  profile: (it) => person(it.id, full(it.firstName, it.lastName), it.email),
})
export const clickup = plain({
  id: 'click-up',
  name: 'ClickUp',
  authorization: 'https://app.clickup.com/api',
  token: 'https://api.clickup.com/api/v2/oauth/token',
  userinfo: 'https://api.clickup.com/api/v2/user',
  tokenAuth: 'post',
  pkce: false,
  profile: ({ user: it }) => person(it.id, it.username, it.email, it.profilePicture),
})
export const coinbase = plain({
  id: 'coinbase',
  name: 'Coinbase',
  authorization: 'https://login.coinbase.com/oauth2/auth',
  token: 'https://login.coinbase.com/oauth2/token',
  userinfo: 'https://api.coinbase.com/v2/user',
  scope: 'wallet:user:email wallet:user:read',
  profile: ({ data: it }) => person(it.id, it.name, it.email, it.avatar_url),
})
export const concept2 = plain({
  id: 'concept2',
  name: 'Concept2',
  authorization: 'https://log.concept2.com/oauth/authorize',
  token: 'https://log.concept2.com/oauth/access_token',
  userinfo: 'https://log.concept2.com/api/users/me',
  scope: 'user:read',
  profile: ({ data: it }) => person(it.id, it.username, it.email, it.profile_image),
})
export const dribbble = plain({
  id: 'dribbble',
  name: 'Dribbble',
  authorization: 'https://dribbble.com/oauth/authorize',
  token: 'https://dribbble.com/oauth/token',
  userinfo: 'https://api.dribbble.com/v2/user',
  tokenAuth: 'post',
  profile: (it) => person(it.id, it.name, it.email, it.avatar_url),
})
export const dropbox = plain({
  id: 'dropbox',
  name: 'Dropbox',
  authorization: 'https://www.dropbox.com/oauth2/authorize',
  token: 'https://api.dropboxapi.com/oauth2/token',
  scope: 'account_info.read',
  params: { token_access_type: 'offline' },
  load: (ask) => ask('https://api.dropboxapi.com/2/users/get_current_account', { method: 'POST' }),
  profile: (it) => person(it.account_id, it.name?.display_name, it.email, it.profile_photo_url, it.email_verified === true),
})
export const eventbrite = plain({
  id: 'eventbrite',
  name: 'Eventbrite',
  authorization: 'https://www.eventbrite.com/oauth/authorize',
  token: 'https://www.eventbrite.com/oauth/token',
  userinfo: 'https://www.eventbriteapi.com/v3/users/me/',
  scope: 'user.profile',
  tokenAuth: 'post',
  profile(it) {
    const main = (it.emails as { primary?: boolean; email: string; verified?: boolean }[] | undefined)?.find((item) => item.primary)
    return person(it.id, it.name, main?.email, null, main?.verified === true)
  },
})
export const eveonline = plain({
  id: 'eveonline',
  name: 'EVE Online',
  authorization: 'https://login.eveonline.com/v2/oauth/authorize',
  token: 'https://login.eveonline.com/v2/oauth/token',
  userinfo: 'https://login.eveonline.com/oauth/verify',
  scope: 'publicData',
  pkce: false,
  profile: (it) => person(it.CharacterID, it.CharacterName, null, `https://image.eveonline.com/Character/${it.CharacterID}_128.jpg`),
})
export const facebook = plain({
  id: 'facebook',
  name: 'Facebook',
  authorization: 'https://www.facebook.com/v19.0/dialog/oauth',
  token: 'https://graph.facebook.com/oauth/access_token',
  userinfo: 'https://graph.facebook.com/me?fields=id,name,email,picture',
  scope: 'email',
  tokenAuth: 'post',
  profile: (it) => person(it.id, it.name, it.email, it.picture?.data?.url),
})
export const faceit = plain({
  id: 'faceit',
  name: 'FACEIT',
  authorization: 'https://accounts.faceit.com/accounts?redirect_popup=true',
  token: 'https://api.faceit.com/auth/v1/oauth/token',
  userinfo: 'https://api.faceit.com/auth/v1/resources/userinfo',
  profile: (it) => person(it.guid, it.nickname ?? it.name, it.email, it.picture),
})
export const figma = plain({
  id: 'figma',
  name: 'Figma',
  authorization: 'https://www.figma.com/oauth',
  token: 'https://api.figma.com/v1/oauth/token',
  userinfo: 'https://api.figma.com/v1/me',
  scope: 'current_user:read',
  pkce: false,
  profile: (it) => person(it.id, it.handle, it.email, it.img_url),
})
export const foursquare = plain({
  id: 'foursquare',
  name: 'Foursquare',
  authorization: 'https://foursquare.com/oauth2/authenticate',
  token: 'https://foursquare.com/oauth2/access_token',
  tokenAuth: 'post',
  load: (ask, { access_token }) => ask('https://api.foursquare.com/v2/users/self?' + new URLSearchParams({ v: '20230131', oauth_token: access_token! })),
  profile: ({ response: { user: it } }) => person(it.id, full(it.firstName, it.lastName), it.contact?.email, it.photo?.prefix && `${it.photo.prefix}original${it.photo.suffix}`),
})
export const freshbooks = plain({
  id: 'freshbooks',
  name: 'FreshBooks',
  authorization: 'https://auth.freshbooks.com/service/auth/oauth/authorize',
  token: 'https://api.freshbooks.com/auth/oauth/token',
  userinfo: 'https://api.freshbooks.com/auth/api/v1/users/me',
  tokenAuth: 'post',
  profile: ({ response: it }) => person(it.id, full(it.first_name, it.last_name), it.email),
})
export const fortyTwo = plain({
  id: '42-school',
  name: '42 School',
  authorization: 'https://api.intra.42.fr/oauth/authorize',
  token: 'https://api.intra.42.fr/oauth/token',
  userinfo: 'https://api.intra.42.fr/v2/me',
  scope: 'public',
  tokenAuth: 'post',
  profile: (it) => person(it.id, it.usual_full_name, it.email, it.image?.link),
})
export const hubspot = plain({
  id: 'hubspot',
  name: 'HubSpot',
  authorization: 'https://app.hubspot.com/oauth/authorize',
  token: 'https://api.hubapi.com/oauth/v1/token',
  scope: 'oauth',
  tokenAuth: 'post',
  load: (ask, { access_token }) => ask('https://api.hubapi.com/oauth/v1/access-tokens/' + encodeURIComponent(access_token!)),
  profile: (it) => person(it.user_id, it.user, it.user),
})
export const kakao = plain({
  id: 'kakao',
  name: 'Kakao',
  authorization: 'https://kauth.kakao.com/oauth/authorize',
  token: 'https://kauth.kakao.com/oauth/token',
  userinfo: 'https://kapi.kakao.com/v2/user/me',
  tokenAuth: 'post',
  profile: ({ id, kakao_account: it }) => person(id, it?.profile?.nickname, it?.email, it?.profile?.profile_image_url, it?.is_email_valid === true && it?.is_email_verified === true),
})
export const mailchimp = plain({
  id: 'mailchimp',
  name: 'Mailchimp',
  authorization: 'https://login.mailchimp.com/oauth2/authorize',
  token: 'https://login.mailchimp.com/oauth2/token',
  userinfo: 'https://login.mailchimp.com/oauth2/metadata',
  tokenAuth: 'post',
  profile: (it) => person(it.login?.login_id, it.accountname, it.login?.email),
})
export const mailru = plain({
  id: 'mailru',
  name: 'Mail.ru',
  authorization: 'https://oauth.mail.ru/login',
  token: 'https://oauth.mail.ru/token',
  scope: 'userinfo',
  load: (ask, { access_token }) => ask('https://oauth.mail.ru/userinfo?' + new URLSearchParams({ access_token: access_token! })),
  profile: (it) => person(it.id, it.name, it.email, it.image),
})
/** issuer: address of the instance, such as https://mastodon.social. */
export const mastodon = plain<IssuerOptions>({
  id: 'mastodon',
  name: 'Mastodon',
  authorization: '/oauth/authorize',
  token: '/oauth/token',
  userinfo: '/api/v1/accounts/verify_credentials',
  scope: 'read',
  profile: (it) => person(it.id, it.username, null, it.avatar_static),
})
export const mattermost = plain<IssuerOptions>({
  id: 'mattermost',
  name: 'Mattermost',
  authorization: '/oauth/authorize',
  token: '/oauth/access_token',
  userinfo: '/api/v4/users/me',
  tokenAuth: 'post',
  profile: (it) => person(it.id, it.username ?? full(it.first_name, it.last_name), it.email, null, it.email_verified === true),
})
export const medium = plain({
  id: 'medium',
  name: 'Medium',
  authorization: 'https://medium.com/m/oauth/authorize',
  token: 'https://api.medium.com/v1/tokens',
  userinfo: 'https://api.medium.com/v1/me',
  scope: 'basicProfile',
  tokenAuth: 'post',
  profile: ({ data: it }) => person(it.id, it.name, null, it.imageUrl),
})
export const naver = plain({
  id: 'naver',
  name: 'Naver',
  authorization: 'https://nid.naver.com/oauth2.0/authorize',
  token: 'https://nid.naver.com/oauth2.0/token',
  userinfo: 'https://openapi.naver.com/v1/nid/me',
  tokenAuth: 'post',
  profile: ({ response: it }) => person(it.id, it.nickname ?? it.name, it.email, it.profile_image),
})
export const netlify = plain({
  id: 'netlify',
  name: 'Netlify',
  authorization: 'https://app.netlify.com/authorize',
  token: 'https://api.netlify.com/oauth/token',
  userinfo: 'https://api.netlify.com/api/v1/user',
  tokenAuth: 'post',
  profile: (it) => person(it.id, it.full_name, it.email, it.avatar_url),
})
export const nextcloud = plain<IssuerOptions>({
  id: 'nextcloud',
  name: 'Nextcloud',
  authorization: '/apps/oauth2/authorize',
  token: '/apps/oauth2/api/v1/token',
  async load(ask, _, answer) {
    const { ocs } = await ask('/ocs/v1.php/cloud/users/' + encodeURIComponent(answer.user_id), { headers: { 'OCS-APIRequest': 'true' } })
    return ocs.data
  },
  profile: (it) => person(it.id, it.displayname, it.email),
})
export const notion = plain({
  id: 'notion',
  name: 'Notion',
  authorization: 'https://api.notion.com/v1/oauth/authorize',
  token: 'https://api.notion.com/v1/oauth/token',
  params: { owner: 'user' },
  load: async (ask) => (await ask('https://api.notion.com/v1/users/me', { headers: { 'Notion-Version': '2022-06-28' } })).bot.owner.user,
  profile: (it) => person(it.id, it.name, it.person?.email, it.avatar_url),
})
export const osu = plain({
  id: 'osu',
  name: 'osu!',
  authorization: 'https://osu.ppy.sh/oauth/authorize',
  token: 'https://osu.ppy.sh/oauth/token',
  userinfo: 'https://osu.ppy.sh/api/v2/me',
  scope: 'identify',
  tokenAuth: 'post',
  profile: (it) => person(it.id, it.username, null, it.avatar_url),
})
export const patreon = plain({
  id: 'patreon',
  name: 'Patreon',
  authorization: 'https://www.patreon.com/oauth2/authorize',
  token: 'https://www.patreon.com/api/oauth2/token',
  userinfo: 'https://www.patreon.com/api/oauth2/api/current_user',
  scope: 'identity identity[email]',
  tokenAuth: 'post',
  profile: ({ data: { id, attributes: it } }) => person(id, it.full_name, it.email, it.image_url, it.is_email_verified === true),
})
export const pinterest = plain({
  id: 'pinterest',
  name: 'Pinterest',
  authorization: 'https://www.pinterest.com/oauth',
  token: 'https://api.pinterest.com/v5/oauth/token',
  userinfo: 'https://api.pinterest.com/v5/user_account',
  scope: 'user_accounts:read',
  profile: (it) => person(it.username, it.username, null, it.profile_image),
})
export const pipedrive = plain({
  id: 'pipedrive',
  name: 'Pipedrive',
  authorization: 'https://oauth.pipedrive.com/oauth/authorize',
  token: 'https://oauth.pipedrive.com/oauth/token',
  userinfo: 'https://api.pipedrive.com/users/me',
  profile: ({ data: it }) => person(it.id, it.name, it.email, it.icon_url),
})
export const reddit = plain({
  id: 'reddit',
  name: 'Reddit',
  authorization: 'https://www.reddit.com/api/v1/authorize',
  token: 'https://www.reddit.com/api/v1/access_token',
  userinfo: 'https://oauth.reddit.com/api/v1/me',
  scope: 'identity',
  pkce: false,
  profile: (it) => person(it.id, it.name, null, it.icon_img?.replaceAll('&amp;', '&')),
})
export const spotify = plain({
  id: 'spotify',
  name: 'Spotify',
  authorization: 'https://accounts.spotify.com/authorize',
  token: 'https://accounts.spotify.com/api/token',
  userinfo: 'https://api.spotify.com/v1/me',
  scope: 'user-read-email',
  // Spotify says that the address is not verified.
  profile: (it) => person(it.id, it.display_name, it.email, it.images?.[0]?.url),
})
export const strava = plain({
  id: 'strava',
  name: 'Strava',
  authorization: 'https://www.strava.com/api/v3/oauth/authorize',
  token: 'https://www.strava.com/api/v3/oauth/token',
  userinfo: 'https://www.strava.com/api/v3/athlete',
  scope: 'read',
  params: { approval_prompt: 'auto' },
  tokenAuth: 'post',
  profile: (it) => person(it.id, full(it.firstname, it.lastname), null, it.profile),
})
export const threads = plain({
  id: 'threads',
  name: 'Threads',
  authorization: 'https://threads.net/oauth/authorize',
  token: 'https://graph.threads.net/oauth/access_token',
  userinfo: 'https://graph.threads.net/v1.0/me?fields=id,username,threads_profile_picture_url',
  scope: 'threads_basic',
  tokenAuth: 'post',
  pkce: false,
  profile: (it) => person((it.data ?? it).id, (it.data ?? it).username, null, (it.data ?? it).threads_profile_picture_url),
})
export const tiktok = plain({
  id: 'tiktok',
  name: 'TikTok',
  authorization: 'https://www.tiktok.com/v2/auth/authorize',
  token: 'https://open.tiktokapis.com/v2/oauth/token/',
  userinfo: 'https://open.tiktokapis.com/v2/user/info/?fields=open_id,avatar_url,display_name',
  scope: 'user.info.basic',
  tokenAuth: 'post',
  names: { id: 'client_key' },
  profile: ({ data: { user: it } }) => person(it.open_id, it.display_name, null, it.avatar_url),
})
export const todoist = plain({
  id: 'todoist',
  name: 'Todoist',
  authorization: 'https://todoist.com/oauth/authorize',
  token: 'https://todoist.com/oauth/access_token',
  scope: 'data:read',
  tokenAuth: 'post',
  load: async (ask) => (await ask('https://api.todoist.com/api/v1/sync', { method: 'POST', body: new URLSearchParams({ sync_token: '*', resource_types: '["user"]' }) })).user,
  profile: (it) => person(it.id, it.full_name, it.email, it.avatar_big),
})
export const trakt = plain({
  id: 'trakt',
  name: 'Trakt',
  authorization: 'https://trakt.tv/oauth/authorize',
  token: 'https://api.trakt.tv/oauth/token',
  tokenAuth: 'post',
  load: (ask, _, { clientId }) => ask('https://api.trakt.tv/users/me?extended=full', { headers: { 'trakt-api-version': '2', 'trakt-api-key': clientId } }),
  profile: (it) => person(it.ids?.slug, it.name, null, it.images?.avatar?.full),
})
export const twitter = plain({
  id: 'twitter',
  name: 'X',
  authorization: 'https://x.com/i/oauth2/authorize',
  token: 'https://api.x.com/2/oauth2/token',
  userinfo: 'https://api.x.com/2/users/me?user.fields=profile_image_url',
  scope: 'users.read tweet.read offline.access',
  profile: ({ data: it }) => person(it.id, it.name, it.email, it.profile_image_url),
})
export const vk = plain({
  id: 'vk',
  name: 'VK',
  authorization: 'https://oauth.vk.com/authorize?v=5.131',
  token: 'https://oauth.vk.com/access_token?v=5.131',
  scope: 'email',
  tokenAuth: 'post',
  load: async (ask, _, { email }) => ({ ...(await ask('https://api.vk.com/method/users.get?fields=photo_100&v=5.131')).response[0], email }),
  profile: (it) => person(it.id, full(it.first_name, it.last_name), it.email, it.photo_100),
})
export const webex = plain({
  id: 'webex',
  name: 'Webex',
  authorization: 'https://webexapis.com/v1/authorize',
  token: 'https://webexapis.com/v1/access_token',
  userinfo: 'https://webexapis.com/v1/people/me',
  scope: 'spark:kms spark:people_read',
  tokenAuth: 'post',
  profile: (it) => person(it.id, it.displayName, it.emails?.[0], it.avatar),
})
/** platform: 'website' shows a QR code on computers. 'official-account' works inside WeChat. */
export const wechat = ({ platform = 'official-account', ...options }: ProviderOptions & { platform?: 'official-account' | 'website' } = {}): RemoteProvider =>
  plain({
    id: 'wechat',
    name: 'WeChat',
    authorization: 'https://open.weixin.qq.com/connect/' + (platform === 'website' ? 'qrconnect' : 'oauth2/authorize'),
    token: 'https://api.weixin.qq.com/sns/oauth2/access_token',
    scope: platform === 'website' ? 'snsapi_login' : 'snsapi_userinfo',
    tokenAuth: 'query',
    names: { id: 'appid', secret: 'secret' },
    pkce: false,
    load: (ask, { access_token }, { openid }) => ask('https://api.weixin.qq.com/sns/userinfo?' + new URLSearchParams({ access_token: access_token!, openid, lang: 'zh_CN' })),
    profile: (it) => person(it.unionid ?? it.openid, it.nickname, null, it.headimgurl),
  })(options)
export const wikimedia = plain({
  id: 'wikimedia',
  name: 'Wikimedia',
  authorization: 'https://meta.wikimedia.org/w/rest.php/oauth2/authorize',
  token: 'https://meta.wikimedia.org/w/rest.php/oauth2/access_token',
  userinfo: 'https://meta.wikimedia.org/w/rest.php/oauth2/resource/profile',
  tokenAuth: 'post',
  profile: (it) => person(it.sub, it.username, it.email, null, it.confirmed_email === true),
})
export const wordpress = plain({
  id: 'wordpress',
  name: 'WordPress.com',
  authorization: 'https://public-api.wordpress.com/oauth2/authorize',
  token: 'https://public-api.wordpress.com/oauth2/token',
  userinfo: 'https://public-api.wordpress.com/rest/v1/me',
  scope: 'auth',
  tokenAuth: 'post',
  profile: (it) => person(it.ID, it.display_name, it.email, it.avatar_URL, it.email_verified === true),
})
/** connection: the one of the company. Or use params, with provider or organization. */
export const workos = ({ connection, ...options }: ProviderOptions & { connection?: string } = {}): RemoteProvider =>
  plain({
    id: 'workos',
    name: 'WorkOS',
    authorization: 'https://api.workos.com/sso/authorize',
    token: 'https://api.workos.com/sso/token',
    userinfo: 'https://api.workos.com/sso/profile',
    tokenAuth: 'post',
    ...(connection && { params: { connection } }),
    profile: (it) => person(it.id, full(it.first_name, it.last_name), it.email, it.raw_attributes?.picture),
  })(options)
export const yandex = plain({
  id: 'yandex',
  name: 'Yandex',
  authorization: 'https://oauth.yandex.ru/authorize',
  token: 'https://oauth.yandex.ru/token',
  userinfo: 'https://login.yandex.ru/info?format=json',
  scope: 'login:info login:email login:avatar',
  profile: (it) =>
    person(it.id, it.display_name ?? it.real_name ?? it.first_name, it.default_email ?? it.emails?.[0], !it.is_avatar_empty && it.default_avatar_id && `https://avatars.yandex.net/get-yapic/${it.default_avatar_id}/islands-200`),
})
export const zoho = plain({
  id: 'zoho',
  name: 'Zoho',
  authorization: 'https://accounts.zoho.com/oauth/v2/auth',
  token: 'https://accounts.zoho.com/oauth/v2/token',
  userinfo: 'https://accounts.zoho.com/oauth/user/info',
  scope: 'AaaServer.profile.Read',
  tokenAuth: 'post',
  profile: (it) => person(it.ZUID, full(it.First_Name, it.Last_Name), it.Email),
})
export const zoom = plain({
  id: 'zoom',
  name: 'Zoom',
  authorization: 'https://zoom.us/oauth/authorize',
  token: 'https://zoom.us/oauth/token',
  userinfo: 'https://api.zoom.us/v2/users/me',
  profile: (it) => person(it.id, full(it.first_name, it.last_name), it.email, it.pic_url),
})
