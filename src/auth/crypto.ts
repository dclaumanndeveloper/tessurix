// Cookies that only the server reads, and the ID tokens of OpenID Connect. Only node:crypto.
import { constants, createCipheriv, createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, hkdfSync, type JsonWebKey, type KeyObject, randomBytes, sign, timingSafeEqual, verify } from 'node:crypto'

export const random = (bytes = 32): string => randomBytes(bytes).toString('base64url')
export const digest = (text: string): string => createHash('sha256').update(text).digest('base64url')
export const hashOf = (text: string): string => createHash('sha256').update(text).digest('hex')
export function same(a: string, b: string): boolean {
  const [one, two] = [Buffer.from(hashOf(a)), Buffer.from(hashOf(b))]
  return timingSafeEqual(one, two)
}

const keys = new Map<string, Buffer>()
/** One key for each use, so a cookie of one kind is never accepted as another. */
function keyFor(secret: string, use: string): Buffer {
  const name = use + '\n' + secret
  const known = keys.get(name)
  if (known) return known
  const key = Buffer.from(hkdfSync('sha256', secret, '', 'tessurix:auth:' + use, 32))
  keys.set(name, key)
  return key
}
/** AES-256-GCM: the browser neither reads nor changes the content. */
export function seal(value: unknown, use: string, secrets: readonly string[]): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFor(secrets[0]!, use), iv)
  return Buffer.concat([iv, cipher.update(JSON.stringify(value), 'utf8'), cipher.final(), cipher.getAuthTag()]).toString('base64url')
}
/** The first secret writes. The others only read, so a secret can be replaced without ending the sessions. */
export function unseal<T>(text: string | undefined, use: string, secrets: readonly string[]): T | undefined {
  if (!text || !/^[\w-]+$/.test(text)) return
  const bytes = Buffer.from(text, 'base64url')
  if (bytes.length < 29) return
  for (const secret of secrets)
    try {
      const cipher = createDecipheriv('aes-256-gcm', keyFor(secret, use), bytes.subarray(0, 12), { authTagLength: 16 })
      cipher.setAuthTag(bytes.subarray(-16))
      return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]).toString()) as T
    } catch {}
  return
}

export type Jwk = JsonWebKey & { kid?: string; use?: string; alg?: string }
type Check = (key: KeyObject, data: Buffer, signature: Buffer) => boolean
const rsa = (hash: string): Check => (key, data, signature) => verify(hash, data, key, signature)
const pss = (hash: string): Check => (key, data, signature) =>
  verify(hash, data, { key, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_DIGEST }, signature)
const curve = (hash: string): Check => (key, data, signature) => verify(hash, data, { key, dsaEncoding: 'ieee-p1363' }, signature)
// "none" and the algorithms with a shared secret are left out on purpose.
const algorithms: Record<string, { kty: string; crv?: string; check: Check }> = {
  RS256: { kty: 'RSA', check: rsa('sha256') },
  RS384: { kty: 'RSA', check: rsa('sha384') },
  RS512: { kty: 'RSA', check: rsa('sha512') },
  PS256: { kty: 'RSA', check: pss('sha256') },
  PS384: { kty: 'RSA', check: pss('sha384') },
  PS512: { kty: 'RSA', check: pss('sha512') },
  ES256: { kty: 'EC', crv: 'P-256', check: curve('sha256') },
  ES384: { kty: 'EC', crv: 'P-384', check: curve('sha384') },
  EdDSA: { kty: 'OKP', crv: 'Ed25519', check: (key, data, signature) => verify(null, data, key, signature) },
}
export type Claims = Record<string, unknown> & { sub: string }
export interface Expected {
  issuer: string | ((claims: Claims) => string)
  clientId: string
  /** undefined: the provider does not repeat it. */
  nonce: string | undefined
  /** Only for a provider that signs with the secret of the application. */
  secret?: string | undefined
  /** fresh: asks the provider again, for a key that appeared after the last time. */
  keys: (fresh: boolean) => Promise<readonly Jwk[]>
}
const parse = (part: string | undefined) => JSON.parse(Buffer.from(part ?? '', 'base64url').toString()) as Record<string, unknown>
/** Checks the signature and the claims, in the order of OpenID Connect Core 3.1.3.7. */
export async function readIdToken(token: unknown, { issuer, clientId, nonce, keys, secret }: Expected): Promise<Claims> {
  const fail = (why: string): never => {
    throw Error('ID token: ' + why)
  }
  const parts = typeof token === 'string' ? token.split('.') : []
  if (parts.length !== 3) return fail('invalid format')
  const { alg, kid, crit } = parse(parts[0])
  const data = Buffer.from(parts[0] + '.' + parts[1])
  const signature = Buffer.from(parts[2]!, 'base64url')
  // The kind of the key comes from the settings, never from the token.
  if (secret !== undefined && alg === 'HS256' && crit === undefined) {
    if (!same(createHmac('sha256', secret).update(data).digest('hex'), signature.toString('hex'))) return fail('invalid signature')
    return claimsOf()
  }
  const algorithm = typeof alg === 'string' && Object.hasOwn(algorithms, alg) ? algorithms[alg] : undefined
  if (!algorithm || crit !== undefined) return fail('unsupported algorithm')
  const fits = (key: Jwk) =>
    key.kty === algorithm.kty && (!algorithm.crv || key.crv === algorithm.crv) && key.use !== 'enc' && (!key.alg || key.alg === alg) && (kid === undefined || key.kid === kid)
  let candidates = (await keys(false)).filter(fits)
  if (!candidates.length) candidates = (await keys(true)).filter(fits)
  const valid = candidates.some((jwk) => {
    const key = createPublicKey({ key: jwk, format: 'jwk' })
    return (algorithm.kty !== 'RSA' || (key.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048) && algorithm.check(key, data, signature)
  })
  if (!valid) return fail('invalid signature')
  return claimsOf()

  function claimsOf(): Claims {
    const claims = parse(parts[1]) as Claims
    const { aud, azp, exp, nbf, sub } = claims
    const now = Date.now() / 1000
    // One minute for clocks that differ.
    if (typeof sub !== 'string' || !sub) return fail('no sub')
    if (claims.iss !== (typeof issuer === 'string' ? issuer : issuer(claims))) return fail('another issuer')
    if (![aud].flat().includes(clientId)) return fail('another application')
    if ((Array.isArray(aud) && aud.length > 1 && azp === undefined) || (azp !== undefined && azp !== clientId)) return fail('another authorized party')
    if (typeof exp !== 'number' || exp < now - 60 || (typeof nbf === 'number' && nbf > now + 60)) return fail('expired')
    if (nonce !== undefined && (typeof claims.nonce !== 'string' || !same(claims.nonce, nonce))) return fail('another nonce')
    return claims
  }
}
/** The secret that Apple asks for: a token of a few minutes, signed with the key of the team. */
export function appleSecret(clientId: string, teamId: string, keyId: string, privateKey: string): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const text = part({ alg: 'ES256', kid: keyId }) + '.' + part({ iss: teamId, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: clientId })
  // A variable may have the lines of the file written as \n.
  const key = createPrivateKey(privateKey.replaceAll('\\n', '\n'))
  return text + '.' + sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')
}
