// cacheComponents: finds the part of a page that is the same for every visitor.
// A view belongs to it when it ends in one turn of the event loop, with only the cached data ready.
import { control } from './control.mjs'
import { createHash } from 'node:crypto'
import { recordTags } from './data.mjs'
import { oneRender } from './fetch.mjs'
import { postpone, requests } from './request.mjs'

const mark = /<!--tx-hole:([\w.-]+)-->/g
export const holeMark = (key) => '<!--tx-hole:' + key + '-->'
/** The data of the views that run again, as text. What is too large is read again. */
export function pack(data) {
  let left = 1024 * 1024
  return Object.fromEntries([...data].filter(([, { length }]) => (left -= length) >= 0).map(([name, payload]) => [name, Buffer.from(payload).toString('base64')]))
}
/** Runs a view of a request with the data of the shared part. */
export function withData(stored, run) {
  const request = requests.get()
  return request ? requests.run(Object.assign(Object.create(request), { stored }), run) : run()
}
/** Runs a region that takes note of what privateCache() allows. early: before the click. */
export function withFill(fill, run, early) {
  const request = requests.get()
  return request ? requests.run(Object.assign(Object.create(request), { fill, early }), run) : run()
}
export const digest = (html) => createHash('sha256').update(html).digest('base64url').slice(0, 22)
export const fillHoles = (html, find) => html.replace(mark, (whole, key) => find(key) ?? whole)
/** The place of a view that arrives later. A layout stays in the browser, so its regions can change again. */
export const holeView = (key, inside, waiting = true) =>
  '<div class="contents"' +
  (waiting ? ' data-tx-defer="' + key + '" aria-busy="true"' : '') +
  (/^l\d/.test(key) ? ' data-tx-live="' + key + '"' : '') +
  '>' +
  inside +
  '</div>'

/** The framework asks whether a query is the one that nobody may read. */
export const unread = Symbol('unread')
/** What each request changes. Reading it leaves the view out of the shared part. */
export function anonymous(props, nonce) {
  const traps = ['get', 'has', 'ownKeys', 'getOwnPropertyDescriptor', 'set', 'defineProperty', 'deleteProperty']
  const veil = (name, target) => new Proxy(target, Object.fromEntries(traps.map((trap) => [trap, (_, key) => (trap === 'get' && key === unread ? true : postpone(name))])))
  const own = Object.getOwnPropertyDescriptors({
    ...props,
    draft: false,
    query: veil('query', new URLSearchParams()),
    locals: veil('locals', {}),
    cookies: veil('cookies()', {}),
    redirect(target) {
      throw Object.assign(Error('redirect'), { txRedirect: target })
    },
    notFound() {
      throw Object.assign(Error('not found'), { txNotFound: true })
    },
  })
  for (const name of ['user', 'ssoEnabled', ...(nonce ? ['nonce'] : [])])
    own[name] = { enumerable: true, configurable: true, get: () => postpone(name) }
  return joined(own)
}
// A spread would read every value, so the framework copies the properties without reading them.
const joined = (own) =>
  Object.defineProperties({}, {
    ...own,
    [Symbol.for('tessurix.join')]: { value: (more) => joined({ ...own, ...Object.getOwnPropertyDescriptors(more) }) },
  })

/**
 * Draws a whole page without a request. Unlike the shared part, it waits for files, databases and other sites.
 * { html, tags } when it is the same for everyone, { name } of what asked for the request, or { error }.
 */
export async function attempt(draw) {
  watch()
  let timer
  const tags = new Set()
  const asked = new Promise((done, fail) => {
    timer = setTimeout(() => fail(Error('a página levou mais de 60 segundos')), 60000)
    let name
    const region = {
      whole: true,
      used: new Map(),
      get dynamic() {
        return name
      },
      set dynamic(value) {
        name = value
        done({ name })
      },
    }
    requests.run({ place: 'page', region }, () => recordTags(tags, () => oneRender(draw))).then((html) => done(name ? { name } : { html, tags }), fail)
  })
  try {
    return await asked
  } catch (error) {
    if (control(error)?.txDynamic) return { name: error.message }
    // The page ends in another one, such as the one of notFound().
    return error?.txRedirect || error?.txNotFound || error?.txDenied ? { name: error.message, ends: true } : { error }
  } finally {
    clearTimeout(timer)
  }
}

let watching = false
/** A read of the request may fail in a promise that nobody awaits yet. */
function watch() {
  if (watching) return
  watching = true
  process.on('unhandledRejection', (error) => {
    if (error?.txDynamic) return
    // The same as without this listener.
    if (process.listenerCount('unhandledRejection') === 1) throw error
  })
}
function begin(shell, { key, draw, fallback = '', late }) {
  const region = { key, fallback, late, tags: new Set(), used: new Map(), children: [] }
  requests
    .run({ place: 'shell', shell, region }, () => recordTags(region.tags, async () => draw()))
    .then((drawn) => {
      region.children = (drawn.holes ?? []).map((hole) => begin(shell, hole))
      region.value = drawn.value
      region.shape = drawn.html
    })
    .catch((error) => {
      region.error = error
    })
  return region
}
/** Runs the views and looks at them before any file, timer or network can answer. */
const inOneTurn = (start, look, intl) =>
  new Promise((resolve, reject) => {
    let regions
    setImmediate(() => {
      oneRender(async () => {
        regions = start()
      }, intl).catch(reject)
    })
    setImmediate(() => {
      try {
        resolve(look(regions))
      } catch (error) {
        reject(error)
      }
    })
  })
function shapes(regions, found = new Map()) {
  for (const { key, shape, children } of regions) {
    if (shape !== undefined) found.set(key, shape)
    shapes(children, found)
  }
  return found
}
const reason = ({ key, dynamic, error, shape }, moving) =>
  dynamic ?? (error ? (error.txRedirect ? 'redirect()' : error.txNotFound ? 'notFound()' : String(error.message ?? error)) : shape === undefined ? 'dados sem cache' : moving.has(key) ? 'um valor que muda a cada vez, como a hora' : undefined)
/** The region as HTML, with the places of the views that need a request. */
function close(region, moving) {
  if (reason(region, moving)) return
  const result = { ready: new Map(), holes: [], shapes: {}, data: new Map(), tags: [...region.tags], life: region.tags.life }
  for (const child of region.children) {
    const inside = close(child, moving)
    if (inside) {
      merge(result, inside)
      result.ready.set(child.key, inside.html)
    } else {
      result.holes.push(child.key)
      result.ready.set(child.key, holeView(child.key, child.fallback))
    }
  }
  // This view runs again on each request, only to reach its regions.
  if (result.holes.length) {
    result.shapes[region.key] = digest(region.shape)
    for (const [name, payload] of region.used) result.data.set(name, payload)
  }
  result.html = fillHoles(region.shape, (key) => result.ready.get(key))
  return result
}
function merge(result, { holes, shapes, data, tags, life = Infinity }) {
  result.holes.push(...holes)
  Object.assign(result.shapes, shapes)
  for (const [name, payload] of data) result.data.set(name, payload)
  result.tags.push(...tags)
  if (life < (result.life ?? Infinity)) result.life = life
}
const limit = 50000
/** Waits for the cached data that the views read. The rest of what they do is not awaited. */
async function warm(shell, start, intl) {
  const end = Date.now() + limit
  await inOneTurn(start, () => {}, intl)
  while (shell.pending.size && Date.now() < end) {
    let timer
    await Promise.race([
      Promise.allSettled(shell.pending),
      new Promise((done) => {
        timer = setTimeout(done, end - Date.now())
      }),
    ])
    clearTimeout(timer)
    // What was read may ask for more.
    await inOneTurn(() => {}, () => {}, intl)
  }
}
/**
 * list: the parts of the page, as { key, draw }. The shared part does not wait for one with late. draw() returns { html, holes, value }, and each hole is one more part.
 * Without a shared part, the result has only why.
 */
export async function drawShell(list, intl) {
  watch()
  const shell = { ready: new Map(), pending: new Set() }
  const start = () => list().map((part) => begin(shell, part))
  await warm(shell, start, intl)
  // Drawn twice, some milliseconds apart: a clock or a random number gives another text.
  const first = await inOneTurn(start, (regions) => shapes(regions), intl)
  await new Promise((done) => setTimeout(done, 5))
  return inOneTurn(start, (regions) => {
    const moving = new Set([...shapes(regions)].filter(([key, html]) => first.has(key) && first.get(key) !== html).map(([key]) => key))
    const ready = new Map()
    const result = { parts: {}, values: {}, holes: [], shapes: {}, data: new Map(), tags: [] }
    for (const region of regions) {
      const why = reason(region, moving)
      if (why && region.late && (region.dynamic || !region.error)) {
        result.holes.push(region.key)
        continue
      }
      if (why) return { why, failed: !!region.error && !region.dynamic && !region.error.txRedirect && !region.error.txNotFound && !region.error.txDenied }
      const part = close(region, moving)
      merge(result, part)
      result.parts[region.key] = region.shape
      result.values[region.key] = region.value
      for (const [key, html] of part.ready) ready.set(key, html)
    }
    result.fill = (html) => fillHoles(html, (key) => ready.get(key))
    return result
  }, intl)
}
