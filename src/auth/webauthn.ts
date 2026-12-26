// Passkeys: what the browser and the device answer, checked in the order of WebAuthn Level 3, sections 7.1 and 7.2. Only node:crypto.
import { createHash, createPublicKey, type JsonWebKey, verify } from 'node:crypto'
import { same } from './crypto.js'

/** The same fields as the adapters of Auth.js. Bytes are written in base64. */
export interface Authenticator {
  credentialID: string
  userId: string
  providerAccountId: string
  credentialPublicKey: string
  counter: number
  credentialDeviceType: string
  credentialBackedUp: boolean
  transports?: string | null
}
/** What comes from the browser, with bytes in base64url. */
export interface PasskeyAnswer {
  id: string
  response: { clientDataJSON: string; attestationObject?: string; authenticatorData?: string; signature?: string; transports?: string[] }
}
export interface PasskeyExpected {
  challenge: string
  origin: string
}
const fail = (why: string): never => {
  throw Error('Passkey: ' + why)
}
const bytes = (text: unknown): Buffer => (typeof text === 'string' && /^[\w-]*$/.test(text) ? Buffer.from(text, 'base64url') : fail('invalid data'))

// ---- CBOR, only what an authenticator writes: numbers, bytes, text, lists, maps, true, false and null
type Cbor = number | string | boolean | null | Buffer | Cbor[] | Map<Cbor, Cbor>
function cbor(data: Buffer, start = 0): { value: Cbor; end: number } {
  let at = start
  let depth = 0
  const take = (size: number) => {
    if (at + size > data.length) fail('incomplete data')
    at += size
    return data.subarray(at - size, at)
  }
  function read(): Cbor {
    if (++depth > 16) fail('invalid data')
    const first = take(1)[0]!
    const [kind, info] = [first >> 5, first & 31]
    if (kind === 7) {
      depth--
      return info === 20 ? false : info === 21 ? true : info === 22 ? null : fail('unsupported data')
    }
    const size = info < 24 ? info : info === 24 ? take(1)[0]! : info === 25 ? take(2).readUInt16BE() : info === 26 ? take(4).readUInt32BE() : fail('unsupported data')
    let value: Cbor
    if (kind === 0) value = size
    else if (kind === 1) value = -1 - size
    else if (kind === 2) value = take(size)
    else if (kind === 3) value = take(size).toString('utf8')
    else if (kind === 4 || kind === 5) {
      if (size > 1000) fail('invalid data')
      if (kind === 4) value = Array.from({ length: size }, read)
      else {
        value = new Map<Cbor, Cbor>()
        for (let i = 0; i < size; i++) {
          const key = read()
          if (value.has(key)) fail('repeated key')
          value.set(key, read())
        }
      }
    } else value = fail('unsupported data')
    depth--
    return value
  }
  const value = read()
  return { value, end: at }
}
/** The algorithms asked for when a passkey is created, in this order. */
export const algorithms = [-7, -8, -257]
/** A COSE key as node:crypto reads it. */
function keyOf(cose: Buffer): { key: JsonWebKey; hash: string | null } {
  const map = cbor(cose).value
  if (!(map instanceof Map)) return fail('invalid key')
  const part = (name: number) => {
    const value = map.get(name)
    return Buffer.isBuffer(value) ? value.toString('base64url') : fail('invalid key')
  }
  const [kind, algorithm, curve] = [map.get(1), map.get(3), map.get(-1)]
  if (kind === 2 && algorithm === -7 && curve === 1) return { key: { kty: 'EC', crv: 'P-256', x: part(-2), y: part(-3) }, hash: 'sha256' }
  if (kind === 1 && algorithm === -8 && curve === 6) return { key: { kty: 'OKP', crv: 'Ed25519', x: part(-2) }, hash: null }
  if (kind === 3 && algorithm === -257) return { key: { kty: 'RSA', n: part(-1), e: part(-2) }, hash: 'sha256' }
  return fail('unsupported algorithm')
}
function checkClient(text: Buffer, type: string, { challenge, origin }: PasskeyExpected) {
  const data = JSON.parse(text.toString('utf8')) as Record<string, unknown>
  if (data.type !== type) fail('another operation')
  if (typeof data.challenge !== 'string' || !same(data.challenge, challenge)) fail('another challenge')
  if (data.origin !== origin) fail('another site')
  if (data.crossOrigin === true) fail('inside another site')
}
function readDevice(data: Buffer, origin: string) {
  if (data.length < 37) fail('incomplete data')
  if (!data.subarray(0, 32).equals(createHash('sha256').update(new URL(origin).hostname).digest())) fail('another domain')
  const flags = data[32]!
  // The device asked for the finger, the face or the PIN: this is the only thing the person shows.
  if (!(flags & 1) || !(flags & 4)) fail('the person was not verified')
  const [multiDevice, backedUp] = [!!(flags & 8), !!(flags & 16)]
  if (backedUp && !multiDevice) fail('invalid flags')
  return { flags, counter: data.readUInt32BE(33), credentialDeviceType: multiDevice ? 'multiDevice' : 'singleDevice', credentialBackedUp: backedUp }
}
/** A new passkey. The brand of the device is not asked for, so its certificate is not read. */
export function readCreated(answer: PasskeyAnswer, expected: PasskeyExpected): Omit<Authenticator, 'userId' | 'providerAccountId'> {
  checkClient(bytes(answer.response?.clientDataJSON), 'webauthn.create', expected)
  const whole = cbor(bytes(answer.response.attestationObject)).value
  const data = whole instanceof Map ? whole.get('authData') : undefined
  if (!Buffer.isBuffer(data)) return fail('invalid data')
  const { flags, ...device } = readDevice(data, expected.origin)
  if (!(flags & 64) || data.length < 55) fail('no key')
  const size = data.readUInt16BE(53)
  const id = data.subarray(55, 55 + size)
  if (!size || size > 1023 || id.length !== size || !id.equals(bytes(answer.id))) fail('invalid id')
  const start = 55 + size
  const cose = data.subarray(start, cbor(data, start).end)
  createPublicKey({ key: keyOf(cose).key, format: 'jwk' })
  const transports = Array.isArray(answer.response.transports) ? answer.response.transports.filter((item) => /^[a-z-]{1,20}$/.test(item)).slice(0, 8) : []
  return { ...device, credentialID: id.toString('base64'), credentialPublicKey: Buffer.from(cose).toString('base64'), transports: transports.join(',') || null }
}
/** Someone entering. Returns the new counter. */
export function readUsed(answer: PasskeyAnswer, saved: Authenticator, expected: PasskeyExpected): number {
  const client = bytes(answer.response?.clientDataJSON)
  checkClient(client, 'webauthn.get', expected)
  const device = bytes(answer.response.authenticatorData)
  const { counter } = readDevice(device, expected.origin)
  const { key, hash } = keyOf(Buffer.from(saved.credentialPublicKey, 'base64'))
  const signed = Buffer.concat([device, createHash('sha256').update(client).digest()])
  if (!verify(hash, signed, createPublicKey({ key, format: 'jwk' }), bytes(answer.response.signature))) fail('invalid signature')
  // Passkeys that are copied between devices always count zero.
  if ((counter || saved.counter) && counter <= saved.counter) fail('the counter went back: this passkey may have been copied')
  return counter
}
