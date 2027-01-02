import { createElement, type ReactNode } from 'react'
import { renderToPipeableStream, renderToStaticMarkup, renderToString } from 'react-dom/server'
import { bridge, ServerInsertedHTMLContext, type Insert, type Inserted } from './core.js'
import { headsOf } from './head.js'

// A form with a function in action makes React add this inline script, which the CSP refuses.
// Without it, a form sent before the page is ready does nothing, the same as with the script refused.
const replay = /<script>addEventListener\("submit",function\(a\)\{(?:(?!<\/script>).)*\$\$reactFormReplay(?:(?!<\/script>).)*<\/script>/
const clean = (html: string) => checked(html.includes('$$reactFormReplay') ? html.replace(replay, '') : html)

const signer = () => Reflect.get(globalThis, Symbol.for('tessurix.sign')) as ((code: string, mark?: string) => unknown) | undefined
/** The code in HTML that a visitor wrote cannot say that it is from the project. */
function checked(html: string) {
  if (!/data-tx-(code|style)|tessurix\/lazy|data-google/i.test(html)) return html
  const sign = signer()
  return html.replace(/<(style|script)(?=[\s/])(?:"[^"]*"|'[^']*'|[^>"'])*>/gi, (tag: string, name: string, at: number) => {
    let next = tag
    if (name.toLowerCase() === 'script' && /type\s*=\s*["']?tessurix\/lazy["']?|data-google/i.test(next))
      next = next.replace(/tessurix\/lazy/gi, 'tessurix/blocked').replace(/data-google/gi, 'data-blocked-google').replace(/data-src/gi, 'data-blocked-src')
    if (!/data-tx-(code|style)/i.test(next)) return next
    const start = at + tag.length
    const end = html.slice(start).search(new RegExp('</' + name, 'i'))
    const mark = / data-tx-code="([\w-]*)"/.exec(next)?.[1]
    const code = html.slice(start, end < 0 ? undefined : start + end)
    if (sign ? mark && sign(code, mark) : / data-tx-style=""/.test(next)) return next
    return next.replace(/data-tx-(code|style)/gi, 'data-blocked')
  })
}

/** <style href precedence>: React writes all the ones of a kind in one element. It is of the project when each part of its text is. */
function hoisted(html: string) {
  const sign = signer()
  const known = Reflect.get(globalThis, '__txHoisted') as Map<string, string> | undefined
  if (!sign || !known || !html.includes('<style data-precedence="')) return html
  return html.replace(/<style data-precedence="[^"]*" data-href="([^"]*)">([\s\S]*?)<\/style>/g, (tag, names: string, css: string) => (css && css === names.split(' ').map((name) => known.get(name)).join('') ? tag.replace('>', ` data-tx-code="${String(sign(css))}">`) : tag))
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

/**
 * What useServerInsertedHTML() received while the components were drawn. It goes before them.
 * outer: the ones of the components around, such as a provider of the layout, because their library also has the CSS of these.
 */
function insertedBy(list: Inserted[], outer: Inserted[][]) {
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
  return added
    .replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (_, attributes: string, css: string) => {
      const mark = signer()?.(css)
      return `<style data-tx-style=""${attributes.replace(/ data-tx-code="[^"]*"/, '')}${mark ? ` data-tx-code="${mark}"` : ''}>${css}</style>`
    })
    .replace(/<script(?=[\s>])/g, '<script data-tx-style=""')
}
/** The longest time that the page waits for what a component asks for. After it, the browser does the work. */
const patience = 10_000
/** The HTML with everything that the components asked for, such as the data of useSuspenseQuery(). */
function complete(node: ReactNode, prefix: string | undefined): Promise<string> {
  return new Promise((resolve, reject) => {
    let html = ''
    const text = new TextDecoder()
    const target = {
      write(chunk: string | Uint8Array) {
        html += typeof chunk === 'string' ? chunk : text.decode(chunk, { stream: true })
        return true
      },
      end: () => resolve(html),
      on: () => target,
      destroy: reject,
    }
    const stream = renderToPipeableStream(node, {
      ...(prefix && { identifierPrefix: prefix }),
      progressiveChunkSize: Infinity,
      onAllReady() {
        clearTimeout(timer)
        stream.pipe(target as never)
      },
      onShellError(error) {
        clearTimeout(timer)
        reject(error)
      },
      // The browser tries again, as with renderToString().
      onError() {},
    })
    const timer = setTimeout(() => stream.abort(), patience)
  })
}
/** Components that asked for something the last time, and the ones whose <Suspense> only has an error. */
const slow = new WeakSet<object>()
const failing = new WeakSet<object>()
const left = '<!--$!-->'
const suspended = (error: unknown) => /#426|suspended while responding/.test(String(error))

export const reactComponent = bridge({
  toHtml(node, prefix, outer, view) {
    const draw = <T>(run: (node: ReactNode) => T) => {
      const list: Inserted[] = []
      const heads: ReactNode[] = []
      // A component may call the function later.
      const insert: Insert = Object.assign((callback: () => ReactNode) => void list.push({ callback, sent: new Set() }), { list, heads })
      const drawn = run(createElement(ServerInsertedHTMLContext.Provider, { value: insert }, node))
      return [drawn, (html: string) => { const main = joined(hoisted(clean(html))); return headsOf(heads) + insertedBy(list, outer) + main }] as const
    }
    const wait = async (before?: string) => {
      const [job, finish] = draw((node) => complete(node, prefix))
      const html = await job
      if (html === before) failing.add(view!)
      else if (before !== undefined) slow.add(view!)
      return finish(html)
    }
    if (view && slow.has(view)) return wait()
    try {
      const [html, finish] = draw((node) => (prefix ? renderToString(node, { identifierPrefix: prefix }) : renderToStaticMarkup(node)))
      return view && html.includes(left) && !failing.has(view) ? wait(html) : finish(html)
    } catch (error) {
      if (!view || !suspended(error)) throw error
      return wait('')
    }
  },
  start() {
    throw Error('Use the browser version of @tessurix/react')
  },
})
export { pageView } from './core.js'
export type { ComponentOptions, ReactProps } from './core.js'
