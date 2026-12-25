// A small style sheet goes inside the document, so the first paint does not wait for another request.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { withVersion } from './base.mjs'
import { fonts } from './fonts.mjs'

/** Characters of CSS. A larger sheet costs more in each document than the request that it avoids. */
const limit = 40 * 1024
/** The same sheet means something else inside a page when an address in it is relative. */
const portable = (css) => !/<\/style|@import|url\(\s*(?!["']?\s*(?:[/#]|data:|https?:))/i.test(css)

/** The CSS that a library wrote while the page was drawn, with useServerInsertedHTML(). */
function allowStyles(res, html) {
  if (typeof html !== 'string' || !html.includes('<style data-tx-style')) return
  const found = html.matchAll(/<style data-tx-style[^>]*>([\s\S]*?)<\/style>/g)
  const hashes = new Set(Array.from(found, ([, css]) => "'sha256-" + createHash('sha256').update(css.replace(/\r\n?/g, '\n')).digest('base64') + "'"))
  const policy = String(res.getHeader('Content-Security-Policy') ?? '')
  // With too many, the header would not fit. The browser applies the CSS when the page starts.
  if (hashes.size <= 32) res.setHeader('Content-Security-Policy', policy.replace(/\bstyle-src [^;]*/, (text) => text + ' ' + [...hashes].join(' ')))
}
export function inlineStyles(enabled = true) {
  if (typeof enabled !== 'boolean') throw Error('inlineCss must be true or false')
  const parts = []
  if (enabled && !process.env.TESSURIX_DEV) {
    let style = ''
    try {
      style = readFileSync('dist/style.css', 'utf8')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    for (const [css, path, attributes] of [
      [style, '/style.css', 'data-tx-css'],
      [fonts()?.css, '/_tessurix/fonts.css', 'data-tx-fonts'],
    ]) {
      // The parser of HTML changes the line endings, and the hash is of what it reads.
      const text = css?.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
      if (!text || !portable(text)) continue
      const link = '<link ' + (path === '/style.css' ? '' : 'data-tx-fonts ') + 'rel="stylesheet" href="' + withVersion(path) + '">'
      const hash = "'sha256-" + createHash('sha256').update(text).digest('base64') + "'"
      parts.push({ link, hash, size: text.length, html: '<style ' + attributes + '>' + text + '</style>' })
    }
    if (parts.reduce((sum, part) => sum + part.size, 0) > limit) parts.length = 0
  }
  // Stored pages are sent many times.
  const saved = new Map()
  const place = (html) => {
    const end = html.indexOf('</head>')
    let head = html.slice(0, end)
    for (const { link, html: style } of parts) head = head.replace(link, () => style)
    return head + html.slice(end)
  }
  return {
    hashes: parts.map((part) => part.hash),
    /** stored: the same text is sent again. Internal navigations keep the link, because the page already has the CSS. */
    document(req, res, html, stored) {
      allowStyles(res, html)
      if (!parts.length || typeof html !== 'string' || req.headers['sec-fetch-dest'] === 'empty') return html
      // headers() or a middleware may have written another policy.
      const policy = String(res.getHeader('Content-Security-Policy') ?? '')
      if (policy && !parts.every((part) => policy.includes(part.hash))) return html
      if (!stored) return place(html)
      let page = saved.get(html)
      if (!page) {
        page = place(html)
        if (saved.size >= 256) saved.clear()
        saved.set(html, page)
      }
      return page
    },
  }
}
