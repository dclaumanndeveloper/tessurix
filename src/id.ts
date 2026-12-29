// Identifiers: the versions of UUID (RFC 9562) and short ones for addresses.
export type UUIDTypes<Bytes extends Uint8Array = Uint8Array> = string | Bytes
interface Random {
  /** 16 bytes or more. */
  random?: Uint8Array
  rng?: () => Uint8Array
}
export interface Version1Options extends Random {
  node?: Uint8Array
  clockseq?: number
  msecs?: number
  nsecs?: number
}
export type Version4Options = Random
export type Version6Options = Version1Options
export interface Version7Options extends Random {
  msecs?: number
  seq?: number
}

export const NIL = '00000000-0000-0000-0000-000000000000'
export const MAX = 'ffffffff-ffff-ffff-ffff-ffffffffffff'
const form = /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i

export const validate = (uuid: unknown): boolean => typeof uuid === 'string' && (form.test(uuid) || uuid === NIL || uuid.toLowerCase() === MAX)
export function version(uuid: string): number {
  if (!validate(uuid)) throw TypeError('Invalid UUID')
  return Number.parseInt(uuid[14] as string, 16)
}
export function parse(uuid: string): Uint8Array {
  if (!validate(uuid)) throw TypeError('Invalid UUID')
  return Uint8Array.from(uuid.replaceAll('-', '').match(/../g) as string[], (pair) => Number.parseInt(pair, 16))
}
const write = (bytes: Uint8Array, offset = 0) => {
  let text = ''
  for (let i = 0; i < 16; i++) text += (i === 4 || i === 6 || i === 8 || i === 10 ? '-' : '') + ((bytes[offset + i] as number) + 256).toString(16).slice(1)
  return text
}
export function stringify(bytes: Uint8Array, offset = 0): string {
  const text = write(bytes, offset)
  if (!validate(text)) throw TypeError('Stringified UUID is invalid')
  return text
}

const bytesOf = (options?: Random) => {
  const bytes = options?.random ?? options?.rng?.() ?? crypto.getRandomValues(new Uint8Array(16))
  if (bytes.length < 16) throw Error('Random bytes length must be >= 16')
  return bytes
}
/** The text, or the buffer of the caller with the bytes inside. */
function give<Bytes extends Uint8Array>(bytes: Uint8Array, buffer?: Bytes, offset = 0): string | Bytes {
  if (!buffer) return write(bytes)
  if (offset < 0 || offset + 16 > buffer.length) throw RangeError(`UUID byte range ${offset}:${offset + 15} is out of buffer bounds`)
  buffer.set(bytes.subarray(0, 16), offset)
  return buffer
}
/** The version and the variant, over what is there. */
const mark = (bytes: Uint8Array, kind: number) => {
  bytes[6] = ((bytes[6] as number) & 15) | (kind << 4)
  bytes[8] = ((bytes[8] as number) & 63) | 128
  return bytes
}
interface Make<Options> {
  (options?: Options, buffer?: undefined, offset?: number): string
  <Bytes extends Uint8Array = Uint8Array>(options: Options | undefined, buffer: Bytes, offset?: number): Bytes
}

/** Random. */
export const v4 = ((options?: Version4Options, buffer?: Uint8Array, offset?: number) => {
  // Outside of https there is no randomUUID().
  if (!options && !buffer && crypto.randomUUID) return crypto.randomUUID()
  return give(mark(bytesOf(options), 4), buffer, offset)
}) as Make<Version4Options>

/** The time, in units of 100 ns since 1582, and the place that made it. */
function timed({ msecs = Date.now(), nsecs = 0, clockseq, node }: Version1Options, random: Uint8Array): Uint8Array {
  const time = (BigInt(msecs) + 12219292800000n) * 10000n + BigInt(nsecs)
  const bytes = new Uint8Array(16)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, Number(time & 0xffffffffn))
  view.setUint16(4, Number((time >> 32n) & 0xffffn))
  view.setUint16(6, Number((time >> 48n) & 0xfffn))
  view.setUint16(8, (clockseq ?? ((random[8] as number) << 8) | (random[9] as number)) & 0x3fff)
  bytes.set(node?.subarray(0, 6) ?? random.subarray(10, 16), 10)
  // A place that is not the address of a network card.
  if (!node) bytes[10] = (bytes[10] as number) | 1
  return mark(bytes, 1)
}
const last: { msecs: number; nsecs: number; node?: Uint8Array | undefined; clockseq: number } = { msecs: Number.NEGATIVE_INFINITY, nsecs: 0, clockseq: 0 }
/** Two in the same millisecond are different, and a clock that goes back gives another place. */
function next(random: Uint8Array): Uint8Array {
  const now = Date.now()
  last.nsecs = now === last.msecs ? last.nsecs + 1 : 0
  if (now < last.msecs || last.nsecs > 9999) {
    last.nsecs = 0
    last.node = undefined
  }
  if (!last.node) {
    last.node = random.slice(10, 16)
    last.node[0] = (last.node[0] as number) | 1
    last.clockseq = ((random[8] as number) << 8) | (random[9] as number)
  }
  last.msecs = now
  return timed(last as Version1Options, random)
}
const timeOf = (options?: Version1Options) => (options && Object.keys(options).length ? timed(options, bytesOf(options)) : next(bytesOf()))
/** By the time and the place. */
export const v1 = ((options?: Version1Options, buffer?: Uint8Array, offset?: number) => give(timeOf(options), buffer, offset)) as Make<Version1Options>
/** The same as v1, in the order of the time. */
export const v6 = ((options?: Version6Options, buffer?: Uint8Array, offset?: number) => give(v1ToV6(timeOf(options)), buffer, offset)) as Make<Version6Options>

interface Turn {
  (uuid: string): string
  (uuid: Uint8Array): Uint8Array
}
/** 60 bits of time in another order. */
const turned = (change: (time: string) => string, kind: number) =>
  ((uuid: UUIDTypes) => {
    const bytes = typeof uuid === 'string' ? parse(uuid) : uuid.slice(0, 16)
    const digits = change(write(bytes).slice(0, 18).replaceAll('-', ''))
    for (let i = 0; i < 8; i++) bytes[i] = Number.parseInt(digits.slice(i * 2, i * 2 + 2), 16)
    mark(bytes, kind)
    return typeof uuid === 'string' ? write(bytes) : bytes
  }) as Turn
export const v1ToV6: Turn = /* @__PURE__ */ turned((time) => time.slice(13) + time.slice(8, 12) + time.slice(0, 5) + '6' + time.slice(5, 8), 6)
export const v6ToV1: Turn = /* @__PURE__ */ turned((time) => time.slice(7, 12) + time.slice(13) + time.slice(3, 7) + '1' + time.slice(0, 3), 1)

let moment = Number.NEGATIVE_INFINITY
let turn = 0
/** In the order of the time, and random after it. It is the one for the key of a table. */
export const v7 = ((options?: Version7Options, buffer?: Uint8Array, offset?: number) => {
  const random = bytesOf(options)
  const first = (((random[6] as number) & 127) << 24) | ((random[7] as number) << 16) | ((random[8] as number) << 8) | (random[9] as number)
  let { msecs = Date.now(), seq = first } = options ?? {}
  if (!options) {
    // Two in the same millisecond keep the order.
    if (msecs > moment) {
      moment = msecs
      turn = first
    } else {
      turn = (turn + 1) | 0
      if (!turn) moment++
    }
    msecs = moment
    seq = turn
  }
  const bytes = new Uint8Array(16)
  const view = new DataView(bytes.buffer)
  view.setUint16(0, msecs / 2 ** 32)
  view.setUint32(2, msecs)
  view.setUint16(6, 0x7000 | (seq >>> 20))
  view.setUint16(8, 0x8000 | ((seq >>> 6) & 0x3fff))
  bytes[10] = (seq << 2) | ((random[10] as number) & 3)
  bytes.set(random.subarray(11, 16), 11)
  return give(bytes, buffer, offset)
}) as Make<Version7Options>

type Hash = (bytes: Uint8Array) => Uint8Array
interface Named {
  (value: string | Uint8Array, namespace: UUIDTypes, buffer?: undefined, offset?: number): string
  <Bytes extends Uint8Array = Uint8Array>(value: string | Uint8Array, namespace: UUIDTypes, buffer: Bytes, offset?: number): Bytes
  /** The namespaces of the standard. */
  DNS: string
  URL: string
}
const named = (kind: number, hash: Hash) =>
  Object.assign(
    (value: string | Uint8Array, namespace: UUIDTypes, buffer?: Uint8Array, offset?: number) => {
      const place = typeof namespace === 'string' ? parse(namespace) : namespace
      if (place?.length !== 16) throw TypeError('Namespace must be array-like (16 iterable integer values, 0-255)')
      const name = typeof value === 'string' ? new TextEncoder().encode(value) : value
      const bytes = new Uint8Array(16 + name.length)
      bytes.set(place)
      bytes.set(name, 16)
      return give(mark(hash(bytes), kind), buffer, offset)
    },
    { DNS: '6ba7b810-9dad-11d1-80b4-00c04fd430c8', URL: '6ba7b811-9dad-11d1-80b4-00c04fd430c8' },
  ) as Named

/** The message with its end, in blocks of 64 bytes. */
function padded(bytes: Uint8Array, little: boolean): DataView {
  const all = new Uint8Array(((bytes.length + 72) >> 6) << 6)
  all.set(bytes)
  all[bytes.length] = 128
  const view = new DataView(all.buffer)
  view.setUint32(all.length - (little ? 8 : 4), bytes.length * 8, little)
  return view
}
const roll = (value: number, by: number) => (value << by) | (value >>> (32 - by))
const digest = (words: number[], little: boolean) => {
  const bytes = new Uint8Array(words.length * 4)
  const view = new DataView(bytes.buffer)
  words.forEach((word, i) => { view.setUint32(i * 4, word, little) })
  return bytes
}
const md5: Hash = (bytes) => {
  const view = padded(bytes, true)
  const turns = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
  let [a, b, c, d] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  for (let block = 0; block < view.byteLength; block += 64) {
    const before = [a, b, c, d] as const
    for (let i = 0; i < 64; i++) {
      const part = i >> 4
      const mixed = part === 0 ? (b & c) | (~b & d) : part === 1 ? (d & b) | (~d & c) : part === 2 ? b ^ c ^ d : c ^ (b | ~d)
      const at = part === 0 ? i : part === 1 ? 5 * i + 1 : part === 2 ? 3 * i + 5 : 7 * i
      const sum = a + mixed + Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) + view.getUint32(block + (at & 15) * 4, true)
      ;[a, d, c, b] = [d, c, b, (b + roll(sum | 0, turns[part * 4 + (i & 3)] as number)) | 0]
    }
    a = (a + before[0]) | 0
    b = (b + before[1]) | 0
    c = (c + before[2]) | 0
    d = (d + before[3]) | 0
  }
  return digest([a, b, c, d], true)
}
const sha1: Hash = (bytes) => {
  const view = padded(bytes, false)
  let [a, b, c, d, e] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  const words = new Int32Array(80)
  for (let block = 0; block < view.byteLength; block += 64) {
    const before = [a, b, c, d, e] as const
    for (let i = 0; i < 80; i++) {
      words[i] = i < 16 ? view.getInt32(block + i * 4) : roll((words[i - 3] as number) ^ (words[i - 8] as number) ^ (words[i - 14] as number) ^ (words[i - 16] as number), 1)
      const mixed = i < 20 ? ((b & c) | (~b & d)) + 0x5a827999 : i < 40 ? (b ^ c ^ d) + 0x6ed9eba1 : i < 60 ? ((b & c) | (b & d) | (c & d)) + 0x8f1bbcdc : (b ^ c ^ d) + 0xca62c1d6
      ;[e, d, c, b, a] = [d, c, roll(b, 30), a, (roll(a, 5) + mixed + e + (words[i] as number)) | 0]
    }
    a = (a + before[0]) | 0
    b = (b + before[1]) | 0
    c = (c + before[2]) | 0
    d = (d + before[3]) | 0
    e = (e + before[4]) | 0
  }
  return digest([a, b, c, d, e], false)
}
/** Of a name, with MD5: the same name always gives the same one. */
export const v3: Named = /* @__PURE__ */ named(3, md5)
/** Of a name, with SHA-1: the same name always gives the same one. */
export const v5: Named = /* @__PURE__ */ named(5, sha1)

/** The letters of nanoid(): 64 that an address takes as they are. */
export const urlAlphabet = 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict'
/** At most 65536 bytes at a time come from the system. */
export function random(size: number): Uint8Array {
  const bytes = new Uint8Array(size | 0)
  for (let from = 0; from < bytes.length; from += 65536) crypto.getRandomValues(bytes.subarray(from, from + 65536))
  return bytes
}
export function customRandom<Type extends string = string>(alphabet: string, defaultSize: number, source: (size: number) => Uint8Array): (size?: number) => Type {
  // A byte over the last whole turn of the alphabet would make its first letters more common.
  const limit = 256 - (256 % alphabet.length)
  return (asked = defaultSize) => {
    const size = asked | 0
    let id = ''
    while (id.length < size) {
      const bytes = source(limit === 256 ? size : Math.ceil((410 * size) / limit))
      for (let i = bytes.length - 1; i >= 0 && id.length < size; i--) if ((bytes[i] as number) < limit) id += alphabet[(bytes[i] as number) % alphabet.length]
    }
    return id as Type
  }
}
export const customAlphabet = <Type extends string = string>(alphabet: string, defaultSize = 21): ((size?: number) => Type) => customRandom<Type>(alphabet, defaultSize, random)
/** 21 letters repeat as rarely as a UUID. */
export function nanoid<Type extends string = string>(size = 21): Type {
  let id = ''
  for (const byte of random(size)) id += urlAlphabet[byte & 63]
  return id as Type
}

/** Without the random numbers of the system: never for what must be secret. */
export const quickAlphabet = <Type extends string = string>(alphabet: string, defaultSize = 21) => (size = defaultSize): Type => {
  let id = ''
  for (let i = size | 0; i > 0; i--) id += alphabet[(Math.random() * alphabet.length) | 0]
  return id as Type
}
export const quickId = <Type extends string = string>(size = 21): Type => quickAlphabet<Type>(urlAlphabet)(size)
