import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

// One-time codes of RFC 6238: SHA-1, 30 seconds and 6 digits, the format of the authenticator apps.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const period = 30000
function encode(bytes) {
  const bits = [...bytes].map((n) => n.toString(2).padStart(8, '0')).join('')
  return bits.replace(/.{1,5}/g, (part) => alphabet[parseInt(part.padEnd(5, '0'), 2)])
}
function decode(text) {
  const clean = text.replace(/[\s=]/g, '').toUpperCase()
  if (!clean || /[^A-Z2-7]/.test(clean)) throw Error('Invalid TOTP secret')
  const bits = [...clean].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('')
  return Buffer.from(bits.match(/.{8}/g)?.map((byte) => parseInt(byte, 2)) ?? [])
}
/** 160 random bits in base32. */
export const newSecret = () => encode(randomBytes(20))
export function totp(secret) {
  const key = decode(secret)
  function at(step) {
    const counter = Buffer.alloc(8)
    counter.writeBigUInt64BE(BigInt(step))
    const hash = createHmac('sha1', key).update(counter).digest()
    const number = hash.readUInt32BE(hash[19] & 15) & 0x7fffffff
    return String(number % 1000000).padStart(6, '0')
  }
  return {
    generate: ({ timestamp = Date.now() } = {}) => at(Math.floor(timestamp / period)),
    /** Distance in steps to the moment of the code, or null. */
    validate({ token, timestamp = Date.now(), window = 1 }) {
      if (!/^\d{6}$/.test(token)) return null
      const now = Math.floor(timestamp / period)
      let found = null
      // Compares every step, so the time does not tell which one matched.
      for (let delta = -window; delta <= window; delta++)
        if (now + delta >= 0 && timingSafeEqual(Buffer.from(at(now + delta)), Buffer.from(token))) found ??= delta
      return found
    },
  }
}
