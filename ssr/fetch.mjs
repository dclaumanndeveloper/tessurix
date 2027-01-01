// The cache options that Next.js adds to fetch: cache: 'force-cache', next.revalidate and next.tags.
import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { changing, forever } from './request.mjs'

const store = Symbol.for('tessurix.cache')
const mark = Symbol.for('tessurix.fetch')
// Set by the development server, with `serverComponentsHmrCache`.
const hmr = Symbol.for('tessurix.hmr')
// The current render: the requests that it already made, and the address of its page.
const made = new AsyncLocalStorage()
globalThis[Symbol.for('tessurix.rendering')] = {
  at: () => made.getStore()?.at,
  actionPath: () => made.getStore()?.at?.actionPath ?? made.getStore()?.actionPath,
  /** A layout knows the parts of the address below it. */
  run: (at, view) => made.run({ ...made.getStore(), at }, view),
  /** The result of a function for the same arguments, once in each render. An error is also the same. */
  once(run, args) {
    const memory = made.getStore()
    if (!memory) return run(...args)
    let step = memory.once.get(run)
    if (!step) memory.once.set(run, (step = { next: new Map() }))
    for (const arg of args) {
      let next = step.next.get(arg)
      if (!next) step.next.set(arg, (next = { next: new Map() }))
      step = next
    }
    if (!step.done) {
      step.done = {}
      try {
        step.done.value = run(...args)
      } catch (error) {
        step.done.error = error
        step.done.failed = true
      }
    }
    if (step.done.failed) throw step.done.error
    return step.done.value
  },
}
/** Tells the components of this render where they are. */
export function locate(at, actionPath) {
  const store = made.getStore()
  if (!store) return
  store.at = at
  if (actionPath !== undefined) store.actionPath = actionPath
}
/** The same GET of one render runs once. What answers in parts keeps the same memory until the end. intl: texts that it already has. */
export async function oneRender(run, intl = { all: new Map() }) {
  const memory = { requests: new Map(), once: new Map(), intl, contexts: {} }
  const result = await made.run(memory, run)
  if (!result?.chunks) return result
  return {
    ...result,
    chunks(...args) {
      const parts = made.run(memory, () => result.chunks(...args))
      return {
        next: () => made.run(memory, () => parts.next()),
        return: (value) => made.run(memory, () => parts.return(value)),
        [Symbol.asyncIterator]() {
          return this
        },
      }
    },
  }
}
/** What this render already has, or undefined outside one. */
export const memoryOf = () => made.getStore()
/** What is stored for everybody does not reuse the requests of one render. */
export const alone = (run) => made.run(undefined, run)

const seconds = 86400 * 30
const warned = new Set()
/** The life of the answer in seconds, false without a limit, or undefined when it is not stored. */
function life(cache, { revalidate } = {}, url) {
  if (revalidate !== undefined && revalidate !== false && (typeof revalidate !== 'number' || !(revalidate >= 0)))
    throw Error('Invalid next.revalidate in fetch(): ' + revalidate)
  const never = cache === 'no-store' || cache === 'no-cache' || cache === 'reload'
  if ((never && (revalidate === false || revalidate > 0)) || (cache === 'force-cache' && revalidate === 0)) {
    if (!warned.has(url) && warned.size < 100) {
      warned.add(url)
      console.warn('[tessurix] fetch(' + url + ") has cache: '" + cache + "' and revalidate: " + revalidate + '. Both are ignored.')
    }
    return
  }
  if (never || revalidate === 0) return
  if (revalidate === undefined) return cache === 'force-cache' ? false : undefined
  return revalidate === Infinity ? false : revalidate && Math.max(1, Math.ceil(revalidate))
}
function tagList(tags = []) {
  if (!Array.isArray(tags) || tags.length > 128 || tags.some((tag) => typeof tag !== 'string' || !tag || tag.length > 256))
    throw Error('Invalid next.tags in fetch()')
  return tags
}
const digest = (value) => createHash('sha256').update(value).digest('hex')
/** The form of multipart bodies has a random boundary, so the key has the fields. */
async function bodyKey(body, bytes) {
  if (!(body instanceof FormData)) return digest(bytes)
  const fields = []
  for (const [name, value] of body)
    fields.push([name, typeof value === 'string' ? value : [value.name, value.type, digest(new Uint8Array(await value.arrayBuffer()))]])
  return digest(JSON.stringify(fields))
}
class Unstored extends Error {
  constructor(answer) {
    super('The answer has the status ' + answer.status)
    this.answer = answer
  }
}
function rebuild({ status, statusText, headers, body, url }) {
  const response = new Response([204, 205, 304].includes(status) ? null : body, { status, statusText, headers })
  Object.defineProperty(response, 'url', { value: url })
  return response
}
async function stored(original, input, { next, cache: _, signal, ...init }, revalidate, tags) {
  const request = new Request(input, init)
  signal?.throwIfAborted()
  const bytes = request.body ? new Uint8Array(await request.arrayBuffer()) : undefined
  // The trace of each visit is different, and does not change the answer.
  const headers = [...request.headers].filter(
    ([name, value]) => !/^trace(parent|state)$/.test(name) && !(name === 'content-type' && value.startsWith('multipart/form-data') && init.body instanceof FormData),
  )
  const run = async () => {
    const response = await original(request.url, {
      ...init,
      method: request.method,
      headers: request.headers,
      redirect: request.redirect,
      body: bytes,
    })
    const answer = {
      status: response.status,
      statusText: response.statusText,
      // The body is already decoded.
      headers: [...response.headers].filter(([name]) => !['content-encoding', 'content-length', 'transfer-encoding'].includes(name)),
      body: new Uint8Array(await response.arrayBuffer()),
      url: response.url,
    }
    if (answer.status !== 200) throw new Unstored(answer)
    return answer
  }
  const args = [request.method, request.url, headers, request.redirect, bytes ? await bodyKey(init.body, bytes) : null]
  const job = globalThis[store]
    .read({ key: 'tessurix:fetch', tags, ...(revalidate !== false && { revalidate, stale: seconds }) }, args, run)
    .catch((error) => {
      if (error instanceof Unstored) return error.answer
      throw error
    })
    .then(rebuild)
  if (!signal) return job
  // The visitor who gives up does not stop the request of the others.
  let stop
  const aborted = new Promise((_, reject) => {
    stop = () => reject(signal.reason)
    signal.addEventListener('abort', stop, { once: true })
  })
  return Promise.race([job, aborted]).finally(() => signal.removeEventListener('abort', stop))
}
/** Identical requests of one render. Anything that may differ from another request is part of the key. */
function sameKey(input, init) {
  const request = input instanceof Request ? input : undefined
  const method = String(init.method ?? request?.method ?? 'GET').toUpperCase()
  if (!['GET', 'HEAD'].includes(method) || init.signal || init.body || request?.body) return
  const { headers, method: _, next, ...rest } = init
  if (Object.values(rest).some((value) => value !== null && ['object', 'function'].includes(typeof value))) return
  return JSON.stringify([method, request?.url ?? String(input), [...new Headers(headers ?? request?.headers)], rest, next])
}
// Set by the development server, with `logging.fetches`.
const log = Symbol.for('tessurix.fetches')
const watch = Symbol.for('tessurix.watch')
/** Prints the requests of the server when they end. stored() marks the ones that really left. */
async function logged(run, input, init) {
  const started = performance.now()
  const left = { fetch: false }
  const method = init?.method ?? input?.method ?? 'GET'
  const url = input instanceof Request ? input.url : String(input)
  const end = globalThis[watch]?.fetch(method, url)
  const line = (result) => {
    end?.(result, !left.fetch)
    if (globalThis[log]) console.log('  fetch ' + method + ' ' + clean(url) + ' ' + result + ' em ' + Math.round(performance.now() - started) + ' ms' + (left.fetch ? '' : ' (cache)'))
  }
  try {
    const response = await run(left)
    line(response.status)
    return response
  } catch (error) {
    line('falhou')
    throw error
  }
}
// biome-ignore lint/suspicious/noControlCharactersInRegex: nothing in an address may change the terminal
const clean = (text) => text.replace(/[\0-\x1f\x7f-\x9f]+/g, ' ').slice(0, 500)
/** fetch(new URL('./font.ttf', import.meta.url)): only the files that the build put beside the bundles. */
function besideFile(input) {
  if (!(input instanceof URL) || input.protocol !== 'file:') return
  const path = fileURLToPath(input)
  if (basename(dirname(path)) !== '.tessurix' || !/^file-[a-f0-9]{24}(\.\w+)?$/.test(basename(path))) return
  // Windows has a short and a long name for the same folder.
  if (realpathSync.native(dirname(path)) !== realpathSync.native('.tessurix')) return
  return readFile(path).then((data) => new Response(data))
}
/** Replaces the fetch of the server once. Without options and outside a render, it is the original one. */
export function installFetch() {
  const original = globalThis.fetch
  if (original[mark]) return
  const extended = function fetch(input, init) {
    const own = besideFile(input)
    if (own) return own
    if (!globalThis[log] && !globalThis[watch]) return direct(original, input, init)
    return logged((left) => direct((...args) => ((left.fetch = true), original(...args)), input, init), input, init)
  }
  const direct = (original, input, init) => {
    const memory = made.getStore()?.requests
    if (!memory && !init?.next && init?.cache !== 'force-cache') return original(input, init)
    return answer(original, memory, input, init ?? {})
  }
  extended[mark] = true
  globalThis.fetch = extended
}
async function answer(original, memory, input, init) {
  const key = memory && sameKey(input, init)
  if (key === undefined) return send(original, input, init)
  let job = memory.get(key)
  if (!job) memory.set(key, (job = send(original, input, init)))
  return (await job).clone()
}
async function send(original, input, init) {
  const { next, ...plain } = init
  const url = input instanceof Request ? input.url : String(input)
  const tags = tagList(next?.tags)
  const time = life(init.cache, next, url)
  if (time !== undefined) return stored(original, input, init, time, tags)
  const never = forever('fetch() sem cache', ['no-store', 'no-cache', 'reload'].includes(init.cache) || next?.revalidate === 0)
  if (never) return never
  changing()
  // A stored page that made this request is refreshed by its tags.
  if (tags.length) globalThis[store].note(tags)
  const kept = globalThis[hmr]
  return kept && made.getStore() ? kept.run(() => original(input, plain), sameKey(input, init)) : original(input, plain)
}
