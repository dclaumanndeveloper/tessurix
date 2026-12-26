import type { ReactNode } from 'react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { bridge } from './core.js'
import { withHead } from './head.js'

// A form with a function in action makes React add this inline script, which the CSP refuses.
// Without it, a form sent before the page is ready does nothing, the same as with the script refused.
const replay = /<script>addEventListener\("submit",function\(a\)\{(?:(?!<\/script>).)*\$\$reactFormReplay(?:(?!<\/script>).)*<\/script>/
const clean = (html: string) => checked(html.includes('$$reactFormReplay') ? html.replace(replay, '') : html)

const signer = () => Reflect.get(globalThis, Symbol.for('tessurix.sign')) as ((code: string, mark?: string) => unknown) | undefined
/** The code in HTML that a visitor wrote cannot say that it is from the project. */
function checked(html: string) {
  if (!/data-tx-(code|style)/i.test(html)) return html
  const sign = signer()
  return html.replace(/<(style|script)(?=[\s/])(?:"[^"]*"|'[^']*'|[^>"'])*>/gi, (tag: string, name: string, at: number) => {
    if (!/data-tx-(code|style)/i.test(tag)) return tag
    const start = at + tag.length
    const end = html.slice(start).search(new RegExp('</' + name, 'i'))
    const mark = / data-tx-code="([\w-]*)"/.exec(tag)?.[1]
    const code = html.slice(start, end < 0 ? undefined : start + end)
    if (sign ? mark && sign(code, mark) : / data-tx-style=""/.test(tag)) return tag
    return tag.replace(/data-tx-(code|style)/gi, 'data-blocked')
  })
}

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
    const marked = added.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (_, attributes: string, css: string) => {
      const mark = signer()?.(css)
      return `<style data-tx-style=""${attributes}${mark ? ` data-tx-code="${mark}"` : ''}>${css}</style>`
    })
    return marked + html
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
export type { ComponentOptions, ReactProps } from './core.js'
