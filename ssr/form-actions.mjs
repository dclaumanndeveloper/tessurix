import { createCipheriv, createDecipheriv, createHash, createHmac } from 'node:crypto'
import { deserialize, serialize } from 'node:v8'
import { canonicalPath } from './patterns.mjs'
// The bundles of pages and of server modules have separate copies of this file.
const slot = Symbol.for('tessurix.form-actions')
const rendering = Symbol.for('tessurix.rendering')
const shared = () => (globalThis[slot] ??= { actions: new Map() })
const idOf = (key) => createHash('sha256').update(key).digest('hex').slice(0, 24)
const ids = new Map()
/** The first key closes, and any of them opens. They are the same in every process of the build. */
export function setActionKeys(...secrets) {
  const keys = secrets.filter(Boolean).map((secret) => createHash('sha256').update('tessurix form actions\0' + secret).digest())
  const found = shared()
  found.keys = keys
  // Script marks the inline code that the project wrote. HTML of a visitor cannot have the mark.
  // A stored page may have the mark of another key, so any of them is accepted.
  const mark = (key, code) => createHmac('sha256', key).update('script\0').update(code).digest('base64url').slice(0, 24)
  if (keys.length) globalThis[Symbol.for('tessurix.sign')] = (code, given) => (given === undefined ? mark(keys[0], code) : keys.some((key) => mark(key, code) === given))
  // formAction() is in ssr/renderer.mjs, which also goes to bundles without the modules of Node.
  found.address = (key, values) => {
    const id = idOf(key)
    const scope = globalThis[rendering]?.actionPath?.() ?? ''
    return '?_action=tx-' + id + (values.length || scope ? '-' + seal(keys[0], id, values, scope) : '')
  }
}
// The values are hidden from the visitor, and an altered text does not open. The same values give the same text,
// because a page may be compared with the one that was stored.
function seal(key, id, values, scope = '') {
  const aad = Buffer.from(scope ? id + '\0' + scope : id)
  const data = serialize(values)
  const iv = createHmac('sha256', key).update(aad).update('\0').update(data).digest().subarray(0, 12)
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(aad)
  const text = Buffer.concat([iv, cipher.update(data), cipher.final(), cipher.getAuthTag()]).toString('base64url')
  if (text.length > 6000) throw Error('with() accepts about 4 KB. Send an id and read the rest in the action')
  return text
}
function open(keys, id, text, scope = '') {
  const aad = Buffer.from(scope ? id + '\0' + scope : id)
  const data = Buffer.from(text, 'base64url')
  for (const key of keys)
    try {
      const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12), { authTagLength: 16 }).setAAD(aad).setAuthTag(data.subarray(-16))
      return deserialize(Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]))
    } catch {}
}
/** The action of an address, as the ones that pages export. undefined when it does not exist or was altered. */
export function openedAction(name, path) {
  const [, id, text] = /^tx-([a-f0-9]{24})(?:-([\w-]{38,6000}))?$/.exec(name) ?? []
  if (!id) return
  const scope = path ? canonicalPath(path) : ''
  if (scope && !text) return
  const { actions, keys } = shared()
  // Modules may still arrive after the start.
  if (!ids.has(id)) for (const key of actions.keys()) ids.set(idOf(key), key)
  const found = actions.get(ids.get(id))
  if (!found) return
  const values = text ? open(keys, id, text, scope) : []
  if (!values) return
  return {
    authorize: found.authorize,
    maxBytes: found.maxBytes,
    parse: (form) => form,
    // Only what was declared to be called receives other arguments than a form.
    call: found.open && ((args) => found.run(...values, ...args)),
    answered: found.answered,
    // As in every form, the browser goes back to the page.
    run: async (form) => void (await found.run(...values, form)),
  }
}
