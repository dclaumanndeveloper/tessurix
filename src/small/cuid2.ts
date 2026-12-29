// Identifiers that nobody can guess, with the way of the cuid2 package: a letter and the hash of time, chance, a count and the machine.
const DEFAULT = 24
const BIG = 32

/** SHA3-512 of one short text, as 16 numbers of 32 bits. Each lane of 64 bits is two numbers, the low one first. */
function sha3(text: string): Uint32Array {
  const bytes = new TextEncoder().encode(text)
  const state = new Uint32Array(50)
  // 72 bytes go in at each time. The last ones have the marks of the end.
  const padded = new Uint8Array((Math.floor(bytes.length / 72) + 1) * 72)
  padded.set(bytes)
  padded[bytes.length] = (padded[bytes.length] as number) | 6
  padded[padded.length - 1] = (padded[padded.length - 1] as number) | 128
  const words = new DataView(padded.buffer)
  const lanes = new Uint32Array(10)
  const turned = new Uint32Array(50)
  for (let block = 0; block < padded.length; block += 72) {
    for (let i = 0; i < 18; i++) state[i] = (state[i] as number) ^ words.getUint32(block + i * 4, true)
    // The number of each round comes from a register of 8 bits.
    let register = 1
    for (let round = 0; round < 24; round++) {
      for (let i = 0; i < 10; i++) lanes[i] = (state[i] as number) ^ (state[i + 10] as number) ^ (state[i + 20] as number) ^ (state[i + 30] as number) ^ (state[i + 40] as number)
      for (let x = 0; x < 10; x += 2) {
        const low = lanes[(x + 2) % 10] as number
        const high = lanes[(x + 3) % 10] as number
        const one = (lanes[(x + 8) % 10] as number) ^ ((low << 1) | (high >>> 31))
        const two = (lanes[(x + 9) % 10] as number) ^ ((high << 1) | (low >>> 31))
        for (let y = x; y < 50; y += 10) {
          state[y] = (state[y] as number) ^ one
          state[y + 1] = (state[y + 1] as number) ^ two
        }
      }
      // Each lane goes to another place, turned some bits more than the one before.
      turned[0] = state[0] as number
      turned[1] = state[1] as number
      for (let step = 0, x = 1, y = 0; step < 24; step++) {
        const turn = (((step + 1) * (step + 2)) / 2) % 64
        const from = (x + 5 * y) * 2
        const low = state[from + (turn >= 32 ? 1 : 0)] as number
        const high = state[from + (turn >= 32 ? 0 : 1)] as number
        const bits = turn % 32
        const next = (2 * x + 3 * y) % 5
        x = y
        y = next
        const to = (x + 5 * y) * 2
        turned[to] = bits ? (low << bits) | (high >>> (32 - bits)) : low
        turned[to + 1] = bits ? (high << bits) | (low >>> (32 - bits)) : high
      }
      for (let y = 0; y < 50; y += 10) for (let x = 0; x < 10; x++) state[y + x] = (turned[y + x] as number) ^ (~(turned[y + ((x + 2) % 10)] as number) & (turned[y + ((x + 4) % 10)] as number))
      for (let bit = 0; bit < 7; bit++) {
        if (register & 1) {
          const at = 2 ** bit - 1
          state[at >> 5] = (state[at >> 5] as number) ^ (1 << (at & 31))
        }
        register = register & 128 ? (register << 1) ^ 0x171 : register << 1
      }
    }
  }
  return state.slice(0, 16)
}
const hash = (text: string) => {
  const words = sha3(text)
  const view = new DataView(words.buffer)
  let hex = '0x'
  for (const [i, word] of words.entries()) {
    view.setUint32(i * 4, word, true)
    hex += view.getUint32(i * 4).toString(16).padStart(8, '0')
  }
  // The first letter says too little about the rest.
  return BigInt(hex).toString(36).slice(1)
}
/** A number from 0 to 1. */
const chance = () => (globalThis.crypto ? (crypto.getRandomValues(new Uint32Array(1))[0] as number) / 0x100000000 : Math.random())
const letters = (length: number, random: () => number) => {
  let text = ''
  while (text.length < length) text += Math.floor(random() * 36).toString(36)
  return text
}

export function getConstants(): { defaultLength: number; bigLength: number } {
  return { defaultLength: DEFAULT, bigLength: BIG }
}
function createCounter(count: number): () => number {
  return () => count++
}
function createFingerprint({ globalObj = globalThis, random = chance }: { globalObj?: object; random?: () => number } = {}): string {
  return hash(Object.keys(globalObj).toString() + letters(BIG, random)).slice(0, BIG)
}
export function init({ random = chance, counter = createCounter(Math.floor(random() * 476782367)), length = DEFAULT, fingerprint = createFingerprint({ random }) }: { random?: () => number; counter?: () => number; length?: number; fingerprint?: string } = {}): () => string {
  if (length > BIG) throw Error(`Length must be between 2 and ${BIG}. Received: ${length}`)
  return () => {
    const first = String.fromCharCode(97 + Math.floor(random() * 26))
    const time = Date.now().toString(36)
    const count = counter().toString(36)
    return first + hash(time + letters(length, random) + count + fingerprint).substring(1, length)
  }
}
let create: (() => string) | undefined
export function createId(): string {
  create ??= init()
  return create()
}
export function isCuid(id: string, { minLength = 2, maxLength = BIG }: { minLength?: number; maxLength?: number } = {}): boolean {
  return typeof id === 'string' && id.length >= minLength && id.length <= maxLength && /^[a-z][\da-z]+$/.test(id)
}
