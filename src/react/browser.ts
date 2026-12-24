import { createRoot, hydrateRoot } from 'react-dom/client'
import { bridge } from './core.js'

export const reactComponent = bridge({
  toHtml: () => '',
  start(el, node, identifierPrefix, hydrate) {
    if (hydrate) return hydrateRoot(el, node, { identifierPrefix })
    const root = createRoot(el, { identifierPrefix })
    root.render(node)
    return root
  },
})
export type { ReactProps } from './core.js'
