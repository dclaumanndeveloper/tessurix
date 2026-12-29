// Identifiers in the order of time (ULID): 10 letters for the time and 16 by chance.
export type PRNG = () => number
export type ULID = string
export type ULIDFactory = (seedTime?: number) => ULID
export type UUID = string
export enum ULIDErrorCode {
  Base32IncorrectEncoding = 'B32_ENC_INVALID',
  DecodeTimeInvalidCharacter = 'DEC_TIME_CHAR',
  DecodeTimeValueMalformed = 'DEC_TIME_MALFORMED',
  EncodeTimeNegative = 'ENC_TIME_NEG',
  EncodeTimeSizeExceeded = 'ENC_TIME_SIZE_EXCEED',
  EncodeTimeValueMalformed = 'ENC_TIME_MALFORMED',
  PRNGDetectFailure = 'PRNG_DETECT',
  ULIDInvalid = 'ULID_INVALID',
  Unexpected = 'UNEXPECTED',
  UUIDInvalid = 'UUID_INVALID',
}
export class ULIDError extends Error {
  code: ULIDErrorCode
  constructor(errorCode: ULIDErrorCode, message: string) {
    super(`${message} (${errorCode})`)
    this.name = 'ULIDError'
    this.code = errorCode
  }
}
export const MAX_ULID = '7ZZZZZZZZZZZZZZZZZZZZZZZZZ'
export const MIN_ULID = '00000000000000000000000000'
export const TIME_LEN = 10
export const TIME_MAX = 281474976710655
/** The letters of Crockford: without I, L, O and U, which look like others. */
const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** A number from 0 to 1, from the safe source of the browser and of Node.js. */
function detectPRNG(): PRNG {
  if (typeof globalThis.crypto?.getRandomValues !== 'function') throw new ULIDError(ULIDErrorCode.PRNGDetectFailure, 'Failed to find a reliable PRNG')
  return () => (crypto.getRandomValues(new Uint8Array(1))[0] as number) / 256
}
const chance = (prng: PRNG) => {
  let text = ''
  while (text.length < 16) text = letters.charAt(Math.floor(prng() * 32) % 32) + text
  return text
}
const seedOf = (time?: number) => (!time || Number.isNaN(Number(time)) ? Date.now() : time)

export function encodeTime(now: number, len = TIME_LEN): string {
  const wrong = (code: ULIDErrorCode, reason: string) => {
    throw new ULIDError(code, `${reason}: ${now}`)
  }
  if (Number.isNaN(Number(now))) wrong(ULIDErrorCode.EncodeTimeValueMalformed, 'Time must be a number')
  if (now > TIME_MAX) wrong(ULIDErrorCode.EncodeTimeSizeExceeded, `Cannot encode a time larger than ${TIME_MAX}`)
  if (now < 0) wrong(ULIDErrorCode.EncodeTimeNegative, 'Time must be positive')
  if (!Number.isInteger(now)) wrong(ULIDErrorCode.EncodeTimeValueMalformed, 'Time must be an integer')
  let text = ''
  for (let left = now; text.length < len; left = Math.floor(left / 32)) text = letters.charAt(left % 32) + text
  return text
}
export function decodeTime(id: ULID): number {
  if (id.length !== 26) throw new ULIDError(ULIDErrorCode.DecodeTimeValueMalformed, 'Malformed ULID')
  let time = 0
  const text = id.slice(0, TIME_LEN).toUpperCase()
  // From the end, so that the error names the same letter.
  for (let i = text.length - 1; i >= 0; i--) {
    const value = letters.indexOf(text[i] as string)
    if (value < 0) throw new ULIDError(ULIDErrorCode.DecodeTimeInvalidCharacter, `Time decode error: Invalid character: ${text[i]}`)
    time += value * 32 ** (text.length - 1 - i)
  }
  if (time > TIME_MAX) throw new ULIDError(ULIDErrorCode.DecodeTimeValueMalformed, `Malformed ULID: timestamp too large: ${time}`)
  return time
}
export function isValid(id: string): boolean {
  return typeof id === 'string' && /^[\dA-HJKMNP-TV-Z]{26}$/i.test(id)
}
export function ulid(seedTime?: number, prng: PRNG = detectPRNG()): ULID {
  return encodeTime(seedOf(seedTime)) + chance(prng)
}
/** In the same millisecond, each one comes after the last one. */
export function monotonicFactory(prng: PRNG = detectPRNG()): ULIDFactory {
  let time = 0
  let last = ''
  return (seedTime) => {
    const now = seedOf(seedTime)
    if (now <= time) last = incrementBase32(last)
    else {
      time = now
      last = chance(prng)
    }
    return encodeTime(time) + last
  }
}
export function incrementBase32(str: string): string {
  const [, before = '', letter = '', end = ''] = /^(.*)([^Z])(Z*)$/s.exec(str) ?? []
  const value = letter ? letters.indexOf(letter) : -1
  if (value < 0) throw new ULIDError(ULIDErrorCode.Base32IncorrectEncoding, 'Incorrectly encoded string')
  return before + letters.charAt(value + 1) + '0'.repeat(end.length)
}
/** What a person wrote: the letters that look like a number become that number. */
export function fixULIDBase32(id: string): string {
  return id.replace(/[il]/gi, '1').replace(/o/gi, '0').replaceAll('-', '')
}
export function ulidToUUID(ulid: ULID): UUID {
  if (!/^[0-7][\dA-HJKMNP-TV-Z]{25}$/i.test(ulid)) throw new ULIDError(ULIDErrorCode.ULIDInvalid, `Invalid ULID: ${ulid}`)
  let value = 0n
  for (const letter of ulid.toUpperCase()) value = value * 32n + BigInt(letters.indexOf(letter))
  return value
    .toString(16)
    .padStart(32, '0')
    .replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
    .toUpperCase()
}
export function uuidToULID(uuid: string): ULID {
  if (!/^[\da-f]{8}-([\da-f]{4}-){3}[\da-f]{12}$/i.test(uuid)) throw new ULIDError(ULIDErrorCode.UUIDInvalid, `Invalid UUID: ${uuid}`)
  let text = ''
  for (let value = BigInt('0x' + uuid.replaceAll('-', '')); text.length < 26; value /= 32n) text = letters.charAt(Number(value % 32n)) + text
  return text
}
