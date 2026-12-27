// @tessurix/runtime/testing in a *.client.test.tsx.
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { mount } from './renderer.mjs'

export { assert, test }
const server = (name) => () => {
  throw Error(name + ' é do servidor: use em um arquivo .test.tsx, sem .client')
}
export const renderToString = server('renderToString')
export const middlewareMatches = server('middlewareMatches')
export const runMiddleware = server('runMiddleware')

const opened = new Set()
afterEach(async () => {
  for (const view of [...opened].reverse()) await view.close()
})
const isReact = (value) => typeof value === 'object' && value !== null && typeof value.$$typeof === 'symbol'
/** What the interaction started: promises, effects and the next frame of the scheduler. */
const settled = async () => {
  for (let n = 0; n < 3; n++) await new Promise((done) => setImmediate(done))
}
async function react(root) {
  const [{ act }, { createRoot }] = await Promise.all([import('react'), import('react-dom/client')])
  const inside = async (run) => {
    const before = globalThis.IS_REACT_ACT_ENVIRONMENT
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    try {
      await act(run)
    } finally {
      globalThis.IS_REACT_ACT_ENVIRONMENT = before
    }
  }
  const own = createRoot(root)
  return { inside, draw: (view) => inside(async () => own.render(view)), end: () => inside(async () => own.unmount()) }
}
const clean = (text) => text.replace(/\s+/g, ' ').trim()
const nameOf = (item) =>
  clean(
    item.getAttribute('aria-labelledby')?.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ') ||
      item.getAttribute('aria-label') ||
      [...(item.labels ?? [])].map((label) => label.textContent).join(' ') ||
      item.getAttribute('placeholder') ||
      '',
  )
/** Opens a component in the page. A function is a view of Tessurix, and an element of React opens with React. */
export async function open(view, { path, params = {} } = {}) {
  if (path !== undefined) history.replaceState(null, '', path)
  // The same elements of a page, where the components read the address.
  const page = document.createElement('div')
  page.id = 'tessurix'
  const root = page.appendChild(document.createElement('div'))
  root.dataset.txPage = ''
  root.dataset.params = JSON.stringify(params)
  document.body.appendChild(page)
  const isElement = isReact(view)
  const own = isElement ? await react(root) : undefined
  let end = own?.end
  if (own) await own.draw(view)
  else end = mount(root, typeof view === 'function' ? view : () => view)
  const act = async (run) => {
    await (own ? own.inside(async () => run()) : run())
    await settled()
  }
  const missing = (what) => Error('Nada na página para ' + what + ':\n' + root.innerHTML)
  const all = (selector, text) =>
    [...document.body.querySelectorAll(selector)].filter((item) => text === undefined || (text instanceof RegExp ? text.test(clean(item.textContent)) : clean(item.textContent) === text))
  const find = (selector, text) => all(selector, text)[0]
  const get = (selector, text) => {
    const item = find(selector, text)
    if (!item) throw missing(selector + (text === undefined ? '' : ' com ' + text))
    return item
  }
  const field = (label) => {
    const item = [...document.body.querySelectorAll('input,textarea,select,[contenteditable]')].find((item) => nameOf(item) === label)
    if (!item) throw missing('o campo ' + label)
    return item
  }
  const one = (target) => (typeof target === 'string' ? get(target) : target)
  const opening = {
    root,
    all,
    find,
    get,
    field,
    text: () => clean(root.textContent),
    act,
    async click(target, text) {
      const item = typeof target === 'string' ? get(target, text) : target
      await act(() => {
        const Pointer = globalThis.PointerEvent ?? MouseEvent
        const more = { bubbles: true, cancelable: true, composed: true, button: 0 }
        if (item.disabled) return
        item.dispatchEvent(new Pointer('pointerdown', more))
        if (item.dispatchEvent(new MouseEvent('mousedown', more))) (item.closest('button,a[href],input,select,textarea,[tabindex]') ?? document.activeElement)?.focus?.()
        item.dispatchEvent(new Pointer('pointerup', more))
        item.dispatchEvent(new MouseEvent('mouseup', more))
        item.click()
      })
    },
    async fill(target, value) {
      const item = one(target)
      await act(() => {
        item.focus()
        if (item.isContentEditable || item.hasAttribute('contenteditable')) item.textContent = value
        else {
          // React keeps the last value in the element itself, so the setter of the class goes around it.
          const kind = item.localName === 'textarea' ? HTMLTextAreaElement : item.localName === 'select' ? HTMLSelectElement : HTMLInputElement
          Object.getOwnPropertyDescriptor(kind.prototype, 'value').set.call(item, value)
        }
        item.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, inputType: 'insertText' }))
        item.dispatchEvent(new Event('change', { bubbles: true }))
      })
    },
    async press(key, target = document.activeElement) {
      const item = one(target)
      await act(() => {
        const more = { key, bubbles: true, cancelable: true }
        const goes = item.dispatchEvent(new KeyboardEvent('keydown', more))
        // Enter in a field sends the form, as in a browser.
        if (goes && key === 'Enter' && item.localName === 'input' && item.form) {
          const button = item.form.querySelector('button:not([type]),[type=submit]')
          if (button) button.click()
          else item.form.requestSubmit()
        } else if (goes && (key === 'Enter' || key === ' ') && /^(button|a)$/.test(item.localName)) item.click()
        item.dispatchEvent(new KeyboardEvent('keyup', more))
      })
    },
    async wait(check, { timeout = 1000 } = {}) {
      const until = Date.now() + timeout
      for (;;) {
        let failure
        try {
          const value = await check()
          if (value !== false && value !== null) return value
        } catch (error) {
          failure = error
        }
        if (Date.now() > until) throw failure ?? missing('a condição de wait()')
        await act(() => new Promise((done) => setTimeout(done, 10)))
      }
    },
    async close() {
      if (!opened.delete(opening)) return
      await end()
      page.remove()
    },
  }
  opened.add(opening)
  await settled()
  return opening
}
