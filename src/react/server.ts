import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { bridge } from './core.js'

export const reactComponent = bridge({
  toHtml: (node, prefix) =>
    prefix ? renderToString(node, { identifierPrefix: prefix }) : renderToStaticMarkup(node),
  start() {
    throw Error('Use the browser version of @tessurix/react')
  },
})
export type { ReactProps } from './core.js'
