import type { ReactNode } from 'react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { bridge } from './core.js'
import { withHead } from './head.js'

// A form with a function in action makes React add this inline script, which the CSP refuses.
// Without it, a form sent before the page is ready does nothing, the same as with the script refused.
const replay = /<script>addEventListener\("submit",function\(a\)\{(?:(?!<\/script>).)*\$\$reactFormReplay(?:(?!<\/script>).)*<\/script>/
const clean = (html: string) => (html.includes('$$reactFormReplay') ? html.replace(replay, '') : html)

const slot = Symbol.for('tessurix.inserted')
/** Runs what useServerInsertedHTML() received while these components were drawn, and puts the result before them. */
function withStyles(draw: () => string) {
  const previous = Reflect.get(globalThis, slot)
  const list: (() => ReactNode)[] = []
  Reflect.set(globalThis, slot, list)
  try {
    const html = draw()
    const added = list.map((callback) => renderToStaticMarkup(callback())).join('')
    // The mark lets the policy of the page accept this CSS.
    return added.replace(/<style(?=[ >])/g, '<style data-tx-style=""') + html
  } finally {
    Reflect.set(globalThis, slot, previous)
  }
}

export const reactComponent = bridge({
  toHtml(node, prefix) {
    const [html, head] = withHead(() => withStyles(() => clean(prefix ? renderToString(node, { identifierPrefix: prefix }) : renderToStaticMarkup(node))))
    return head + html
  },
  start() {
    throw Error('Use the browser version of @tessurix/react')
  },
})
export type { ReactProps } from './core.js'
