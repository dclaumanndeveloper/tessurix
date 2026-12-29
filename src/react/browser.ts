import { startTransition } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { bridge } from './core.js'

export const reactComponent = bridge({
  toHtml: () => '',
  start(el, node, identifierPrefix, hydrate) {
    // The CSS of useServerInsertedHTML() is not part of the components. In the head, their library finds it.
    for (const style of el.querySelectorAll(':scope > style[data-tx-style]')) document.head.append(style)
    // A script of useServerInsertedHTML() already ran.
    for (const script of el.querySelectorAll(':scope > script[data-tx-style]')) script.remove()
    // React keeps the ones with precedence for the whole visit, and expects them in the head.
    for (const style of el.querySelectorAll<HTMLStyleElement>('style[data-precedence][data-href]')) {
      if (style.dataset.href?.split(' ').every((name) => document.head.querySelector(`style[data-href~="${CSS.escape(name)}"]`))) style.remove()
      else document.head.append(style)
    }
    // Emotion writes its CSS among the elements only on the server. Its own code moves the one of the first page.
    if (hydrate)
      for (const style of el.querySelectorAll('style[data-emotion*=" "][data-tx-code]:not([data-s])')) {
        style.setAttribute('data-s', '')
        document.head.append(style)
      }
    // Only the policy of the page reads this mark. The code of the browser writes it without a value.
    for (const code of el.querySelectorAll('[data-tx-code]')) {
      if (code.localName === 'style') code.setAttribute('data-tx-code', '')
      else code.removeAttribute('data-tx-code')
      code.removeAttribute('nonce')
    }
    // The server wrote it for the head, where Head puts it again.
    for (const list of el.querySelectorAll(':scope > template[data-tx-heads]')) list.remove()
    // The server sent the fallback of a promise that had not arrived. It is what the page asked for, not an error.
    const late = el.closest('[data-late]')
    // In a navigation the data that the server read does not come along, so the browser reads it again and it may be newer. The context of the page may have changed too.
    const asked = el.dataset.waited === 'again'
    const quiet = (late || asked) && {
      onRecoverableError(error: unknown) {
        if (!(late && /#419|could not finish this Suspense|does not support Suspense/.test(String(error))) && !(asked && /#418|Hydration failed/.test(String(error)))) reportError(error)
      },
    }
    const root = hydrate ? hydrateRoot(el, node, { identifierPrefix, ...quiet }) : createRoot(el, { identifierPrefix })
    if (!hydrate) root.render(node)
    // The effects are cleaned up while the elements are still in the page.
    return { render: (next, later) => (later ? startTransition(() => root.render(next)) : flushSync(() => root.render(next))), unmount: () => root.unmount() }
  },
})
export { pageView } from './core.js'
export type { ComponentOptions, ReactProps } from './core.js'
