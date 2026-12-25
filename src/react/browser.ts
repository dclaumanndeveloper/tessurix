import { createRoot, hydrateRoot } from 'react-dom/client'
import { bridge } from './core.js'

export const reactComponent = bridge({
  toHtml: () => '',
  start(el, node, identifierPrefix, hydrate) {
    // The CSS of useServerInsertedHTML() is not part of the components. In the head, their library finds it.
    for (const style of el.querySelectorAll(':scope > style[data-tx-style]')) document.head.append(style)
    if (hydrate) return hydrateRoot(el, node, { identifierPrefix })
    const root = createRoot(el, { identifierPrefix })
    root.render(node)
    return root
  },
})
export type { ReactProps } from './core.js'
