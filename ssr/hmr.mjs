// Development: when a file changes, the page is drawn again with the answers that its fetch() already had.
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { requests } from './request.mjs'

const slot = Symbol.for('tessurix.hmr')
const limit = 5 * 1024 * 1024
/** folder: outlives the server, which starts again on each change. enabled: serverComponentsHmrCache. */
export function keepAnswers(folder, enabled = true) {
  if (typeof enabled !== 'boolean') throw Error('serverComponentsHmrCache needs true or false')
  globalThis[slot] = enabled && folder ? { run } : undefined
  async function run(send, key) {
    const req = requests.get()?.req
    if (!req || key === undefined) return send()
    // Only the same page uses it. A visit or a full load asks again, and its answers take the place.
    const file = join(folder, createHash('sha256').update(JSON.stringify([req.url, key])).digest('hex') + '.json')
    if (req.headers['x-tessurix-refresh'] === '1') {
      const saved = await readFile(file, 'utf8').then(JSON.parse).catch(() => undefined)
      if (saved) {
        const response = new Response(Buffer.from(saved.body, 'base64'), { status: 200, statusText: saved.statusText, headers: saved.headers })
        Object.defineProperty(response, 'url', { value: saved.url })
        return response
      }
    }
    const response = await send()
    if (response.status === 200 && Number(response.headers.get('content-length') ?? 0) <= limit) save(file, response.clone()).catch(() => {})
    return response
  }
}
async function save(file, response) {
  const body = Buffer.from(await response.arrayBuffer())
  if (body.length > limit) return
  // The body is already decoded.
  const headers = [...response.headers].filter(([name]) => !['content-encoding', 'content-length', 'transfer-encoding'].includes(name))
  await mkdir(join(file, '..'), { recursive: true })
  await writeFile(file, JSON.stringify({ url: response.url, statusText: response.statusText, headers, body: body.toString('base64') }), { mode: 0o600 })
  const dir = join(file, '..')
  const names = (await readdir(dir)).filter((name) => name.endsWith('.json'))
  if (names.length > 200) {
    const dated = (await Promise.all(names.map(async (name) => ({ name, at: (await stat(join(dir, name)).catch(() => undefined))?.mtimeMs ?? 0 })))).sort((a, b) => a.at - b.at)
    for (const item of dated.slice(0, dated.length - 200)) await rm(join(dir, item.name), { force: true }).catch(() => {})
  }
}
