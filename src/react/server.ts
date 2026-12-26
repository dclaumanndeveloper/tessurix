import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { bridge, type Inserted } from './core.js'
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

/** Emotion writes one <style> before each component. Together they need one hash in the policy, and its code in the browser knows this form. */
function joined(html: string) {
  const sign = signer()
  if (!sign || !html.includes('<style data-emotion="')) return html
  const groups = new Map<string, { names: string[]; css: string }>()
  const place = (key: string) => '<!--emotion ' + key + '-->'
  const next = html.replace(/<style data-emotion="([\w-]+) ([\w -]+)" data-tx-code="([\w-]+)">([\s\S]*?)<\/style>/g, (tag, key: string, names: string, mark: string, css: string) => {
    // It looks for each global one by its name.
    if (key.endsWith('-global') || !sign(css, mark)) return tag
    const group = groups.get(key)
    if (!group) return groups.set(key, { names: names.split(' '), css }) && place(key)
    const fresh = names.split(' ').filter((name) => !group.names.includes(name))
    if (fresh.length) {
      group.names.push(...fresh)
      group.css += css
    }
    return ''
  })
  return [...groups].reduce((text, [key, { names, css }]) => text.replace(place(key), () => `<style data-emotion="${key} ${names.join(' ')}" data-tx-code="${String(sign(css))}">${css}</style>`), next)
}

const slot = Symbol.for('tessurix.inserted')
/**
 * Runs what useServerInsertedHTML() received while these components were drawn, and puts the result before them.
 * outer: the ones of the components around, such as a provider of the layout, because their library also has the CSS of these.
 */
function withStyles(draw: () => string, outer: Inserted[][]) {
  const previous = Reflect.get(globalThis, slot)
  const list: Inserted[] = []
  Reflect.set(globalThis, slot, list)
  try {
    const html = draw()
    const added = [...outer.flat(), ...list]
      .map(({ callback, sent }) => {
        const html = renderToStaticMarkup(callback())
        // A callback that always gives the same.
        if (sent.has(html)) return ''
        sent.add(html)
        return html
      })
      .join('')
    // The mark lets the policy of the page accept this CSS.
    const marked = added.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (_, attributes: string, css: string) => {
      const mark = signer()?.(css)
      return `<style data-tx-style=""${attributes.replace(/ data-tx-code="[^"]*"/, '')}${mark ? ` data-tx-code="${mark}"` : ''}>${css}</style>`
    })
    return marked + html
  } finally {
    Reflect.set(globalThis, slot, previous)
  }
}

export const reactComponent = bridge({
  toHtml(node, prefix, outer) {
    const [html, head] = withHead(() => withStyles(() => joined(clean(prefix ? renderToString(node, { identifierPrefix: prefix }) : renderToStaticMarkup(node))), outer))
    return head + html
  },
  start() {
    throw Error('Use the browser version of @tessurix/react')
  },
})
export { pageView } from './core.js'
export type { ComponentOptions, ReactProps } from './core.js'
