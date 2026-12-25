// HTTPS of tessurix dev: a certificate made only with node:crypto.
import { createHash, generateKeyPairSync, randomBytes, sign, X509Certificate } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { isIP } from 'node:net'
import { join } from 'node:path'

const day = 86400000
// DER: a type, a length and the content.
function der(tag, ...parts) {
  const body = Buffer.concat(parts.map((part) => (typeof part === 'string' ? Buffer.from(part) : part)))
  const size = []
  for (let left = body.length; left; left >>= 8) size.unshift(left & 255)
  return Buffer.concat([Buffer.from(body.length < 128 ? [tag, body.length] : [tag, 128 | size.length, ...size]), body])
}
const seq = (...parts) => der(0x30, ...parts)
const bytes = (...list) => Buffer.from(list)
const bits = (unused, data) => der(3, bytes(unused), data)
function oid(text) {
  const [a, b, ...rest] = text.split('.').map(Number)
  const out = [a * 40 + b]
  for (const part of rest) {
    const group = [part & 127]
    for (let left = part >> 7; left; left >>= 7) group.unshift(128 | (left & 127))
    out.push(...group)
  }
  return der(6, bytes(...out))
}
const algorithm = seq(oid('1.2.840.10045.4.3.2'))
const person = (name) => seq(der(0x31, seq(oid('2.5.4.3'), der(12, name))))
const time = (ms) => der(0x17, new Date(ms).toISOString().replace(/^\d\d|[-:T]|\.\d+/g, ''))
const extension = (id, critical, value) => seq(oid('2.5.29.' + id), ...(critical ? [der(1, bytes(255))] : []), der(4, value))
const keyId = (key) => createHash('sha1').update(key).digest()
function address(ip) {
  if (isIP(ip) === 4) return Buffer.from(ip.split('.').map(Number))
  const [head, tail] = ip.split('::').map((side) => (side ? side.split(':') : []))
  const groups = tail ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head
  return Buffer.from(groups.map((group) => group.padStart(4, '0')).join(''), 'hex')
}
function certificate({ subject, issuer, key, signer, extensions }) {
  const body = seq(
    der(0xa0, der(2, bytes(2))),
    der(2, Buffer.concat([bytes(1), randomBytes(15)])),
    algorithm,
    person(issuer),
    // Apple refuses more than 825 days.
    seq(time(Date.now() - day), time(Date.now() + 800 * day)),
    person(subject),
    key,
    der(0xa3, seq(...extensions)),
  )
  const text = seq(body, algorithm, bits(0, sign('sha256', body, signer))).toString('base64')
  return '-----BEGIN CERTIFICATE-----\n' + text.replace(/.{1,64}/g, '$&\n') + '-----END CERTIFICATE-----\n'
}
/** An authority and a certificate for these names. The key of the authority is not kept, so nothing else can be signed with it. */
export function createCertificate(names) {
  const pair = () => {
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    return { key: publicKey.export({ type: 'spki', format: 'der' }), privateKey }
  }
  const authority = pair()
  const own = pair()
  const issuer = 'Tessurix dev ' + randomBytes(4).toString('hex')
  const ca = certificate({
    subject: issuer,
    issuer,
    key: authority.key,
    signer: authority.privateKey,
    extensions: [
      extension(19, true, seq(der(1, bytes(255)), der(2, bytes(0)))),
      extension(15, true, bits(2, bytes(4))),
      extension(14, false, der(4, keyId(authority.key))),
    ],
  })
  const cert = certificate({
    subject: 'localhost',
    issuer,
    key: own.key,
    signer: authority.privateKey,
    extensions: [
      extension(19, true, seq()),
      extension(15, true, bits(7, bytes(128))),
      extension(37, false, seq(oid('1.3.6.1.5.5.7.3.1'))),
      extension(35, false, seq(der(0x80, keyId(authority.key)))),
      extension(17, false, seq(...names.map((name) => (isIP(name) ? der(0x87, address(name)) : der(0x82, name))))),
    ],
  })
  return { ca, cert, key: own.privateKey.export({ type: 'pkcs8', format: 'pem' }) }
}
const covers = (cert, name) => (isIP(name) ? cert.checkIP(name) : cert.checkHost(name))
/** The certificate of this project. It changes only when it is about to end or misses a name. */
export async function localCertificate(folder, names) {
  const file = (name) => join(folder, name)
  if (['key.pem', 'cert.pem', 'ca.pem'].every((name) => existsSync(file(name)))) {
    const [key, cert] = await Promise.all([readFile(file('key.pem')), readFile(file('cert.pem'))])
    const now = new X509Certificate(cert)
    if (Date.parse(now.validTo) - Date.now() > 7 * day && names.every((name) => covers(now, name))) return { key, cert, ca: file('ca.pem'), created: false }
  }
  await mkdir(folder, { recursive: true })
  const made = createCertificate(names)
  await writeFile(file('key.pem'), made.key, { mode: 0o600 })
  await writeFile(file('cert.pem'), made.cert)
  await writeFile(file('ca.pem'), made.ca)
  return { key: made.key, cert: made.cert, ca: file('ca.pem'), created: true }
}
/** The command that makes the browsers of this system trust it. Tessurix never runs it. */
export function trustCommand(ca) {
  const path = '"' + ca + '"'
  if (process.platform === 'darwin') return 'security add-trusted-cert -r trustRoot -k ~/Library/Keychains/login.keychain-db ' + path
  if (process.platform === 'win32') return 'certutil -addstore -user Root ' + path
  return 'certutil -d sql:$HOME/.pki/nssdb -A -t C,, -n tessurix-dev -i ' + path
}
