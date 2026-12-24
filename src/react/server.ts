import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { bridge } from './core.js'

// A form with a function in action makes React add this inline script, which the CSP refuses.
// Without it, a form sent before the page is ready does nothing, the same as with the script refused.
const replay = /<script>addEventListener\("submit",function\(a\)\{(?:(?!<\/script>).)*\$\$reactFormReplay(?:(?!<\/script>).)*<\/script>/
const clean = (html: string) => (html.includes('$$reactFormReplay') ? html.replace(replay, '') : html)

export const reactComponent = bridge({
  toHtml: (node, prefix) =>
    clean(prefix ? renderToString(node, { identifierPrefix: prefix }) : renderToStaticMarkup(node)),
  start() {
    throw Error('Use the browser version of @tessurix/react')
  },
})
export type { ReactProps } from './core.js'
