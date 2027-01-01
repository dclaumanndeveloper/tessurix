// A small style sheet goes inside the document, so the first paint does not wait for another request.
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { combinedPath, stylesheetLink, withAssets, withVersion } from './base.mjs'
import { plainDocument, routeCss } from './route-css.mjs'
import { fonts } from './fonts.mjs'

/** Characters of CSS. A larger sheet costs more in each document than the request that it avoids. */
const limit = 40 * 1024
/** The same sheet means something else inside a page when an address in it is relative. */
const portable = (css) => !/<\/style|@import|url\(\s*(?!["']?\s*(?:[/#]|data:|https?:))/i.test(css)

const codes = new Map()
/** The hash of a code with the mark of the project. HTML of a visitor does not have the mark, so it stays blocked. */
function hashOf(code, mark) {
  const key = mark + code
  let hash = codes.get(key)
  if (hash === undefined) {
    hash = !!globalThis[Symbol.for('tessurix.sign')]?.(code, mark) && sha(code)
    if (codes.size >= 256) codes.clear()
    codes.set(key, hash)
  }
  return hash
}
// The parser of HTML changes the line endings, and the hash is of what it reads.
const sha = (code) => "'sha256-" + createHash('sha256').update(code.replace(/\r\n?/g, '\n')).digest('base64') + "'"
const policyOf = (res) => String(res.getHeader('Content-Security-Policy') ?? '')
function allow(res, name, hashes) {
  let policy = policyOf(res)
  const directive = new RegExp('(?<![\\w-])' + name + ' [^;]*')
  // A middleware may write only default-src, which covers the others.
  if (!directive.test(policy)) policy = policy.replace(/(?<![\w-])default-src( [^;]*)/, (text, values) => text + '; ' + name + (values.trim() === "'none'" ? '' : values))
  res.setHeader('Content-Security-Policy', policy.replace(directive, (text) =>
    // With a hash, the browser would ignore 'unsafe-inline', and block what the project allowed.
    / 'unsafe-inline'/.test(text) && !/ '(nonce|sha\d+)-| 'strict-dynamic'/.test(text) ? text : text + ' ' + [...hashes].join(' ')))
}
/** The nonce that the middleware or the project wrote in the policy of this answer. */
const nonceOf = (res) => /(?<![\w-])(?:script|default)-src [^;]*'nonce-([\w+/=-]+)'/.exec(policyOf(res))?.[1]
/** With 'strict-dynamic' the browser ignores 'self': the scripts of Tessurix need the nonce of the answer, as in Next.js. */
function ownScripts(html, nonce) {
  if (!nonce || typeof html !== 'string') return html
  const place = withAssets('/_tessurix/')
  return html.replace(/<(?:script|link rel="modulepreload")(?= )[^>]*>/g, (tag) =>
    / nonce=/.test(tag) || !(tag.includes(' src="' + place) || tag.includes(' href="' + place)) ? tag : tag.replace(/^<\w+/, (name) => name + ' nonce="' + nonce + '"'))
}
/**
 * The code of the parts that arrive after the headers. A value of this answer allows the code of the project in them.
 * Returns what writes that value in each part.
 */
export function laterCode(res) {
  const own = nonceOf(res)
  if (!globalThis[Symbol.for('tessurix.sign')]) return (html) => ownScripts(html, own)
  const nonce = own ?? randomBytes(16).toString('base64')
  for (const name of ['script-src', 'style-src']) if (!new RegExp('(?<![\\w-])' + name + " [^;]*'nonce-").test(policyOf(res))) allow(res, name, ["'nonce-" + nonce + "'"])
  return (html) =>
    typeof html !== 'string' || !html.includes(' data-tx-code="')
      ? ownScripts(html, own)
      : ownScripts(html, own).replace(/<(script|style)(?= )([^>]* data-tx-code="([\w-]+)")>([\s\S]*?)<\/\1>/g, (all, name, attributes, mark, code) =>
          hashOf(code, mark) && !/ nonce=/.test(attributes) ? '<' + name + attributes + ' nonce="' + nonce + '">' + code + '</' + name + '>' : all,
        )
}
/** The CSS that a library wrote while the page was drawn, with useServerInsertedHTML() or with <style>. */
function allowStyles(res, html) {
  if (typeof html !== 'string' || !/<style (?:data-tx-style|[^>]*data-tx-code=)/.test(html)) return
  const hashes = new Set()
  // Without a secret there are no marks.
  if (!globalThis[Symbol.for('tessurix.sign')]) for (const [, css] of html.matchAll(/<style data-tx-style[^>]*>([\s\S]*?)<\/style>/g)) hashes.add(sha(css))
  for (const [, mark, css] of html.matchAll(/<style(?= )[^>]* data-tx-code="([\w-]+)">([\s\S]*?)<\/style>/g)) {
    const hash = hashOf(css, mark)
    if (hash) hashes.add(hash)
  }
  // With too many, the header would not fit. The browser applies the CSS when the page starts.
  if (hashes.size && hashes.size <= 32) allow(res, 'style-src', hashes)
}
/** The inline code of Script, and of <script> in a component of React. */
function allowScripts(res, html) {
  if (typeof html !== 'string' || !html.includes(' data-tx-code="')) return
  const hashes = new Set()
  for (const [, mark, code] of html.matchAll(/<script(?= )[^>]* data-tx-code="([\w-]+)">([\s\S]*?)<\/script>/g)) {
    const hash = hashOf(code, mark)
    if (hash) hashes.add(hash)
  }
  if (hashes.size > 32) console.warn('[tessurix] A page has more than 32 inline scripts, so the policy blocks them. Use files.')
  else if (hashes.size) allow(res, 'script-src', hashes)
}
/**
 * sri: { algorithm }. An import map has the hash of every script of the build, so the browser also checks
 * the ones that other scripts import, and the ones of the next pages.
 */
export function scriptHashes(sri, scripts = new Map()) {
  if (sri === undefined) return
  const { algorithm = 'sha256', ...rest } = Object(sri)
  if (typeof sri !== 'object' || !['sha256', 'sha384', 'sha512'].includes(algorithm) || Object.keys(rest).length) throw Error("sri needs { algorithm: 'sha256', 'sha384' or 'sha512' }")
  // The scripts of development change all the time.
  if (process.env.TESSURIX_DEV) return
  const integrity = {}
  for (const [path, body] of scripts)
    if (path.endsWith('.js')) integrity[path === '/_tessurix/navigation.js' ? withVersion(path) : withAssets(path)] = algorithm + '-' + createHash(algorithm).update(body).digest('base64')
  const text = JSON.stringify({ integrity })
  return { hash: "'sha256-" + createHash('sha256').update(text).digest('base64') + "'", html: '<script type="importmap">' + text + '</script>' }
}
/** map: result of scriptHashes(). */
export function inlineStyles(enabled = true, map, pages = new Map(), reading) {
  const simple = reading && !map && !process.env.TESSURIX_DEV && {
    ...reading,
    hash: sha(reading.code),
    html: '<script type="module" data-tx-reading>' + reading.code + '</script>',
  }
  if (typeof enabled !== 'boolean') throw Error('inlineCss must be true or false')
  const parts = []
  let automatic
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
      const link = stylesheetLink(path)
      const hash = "'sha256-" + createHash('sha256').update(text).digest('base64') + "'"
      parts.push({ link, hash, size: text.length, html: '<style ' + attributes + '>' + text + '</style>' })
    }
    if (parts.reduce((sum, part) => sum + part.size, 0) > limit) {
      if (parts.length === (fonts().css ? 2 : 1) && portable(style)) automatic = routeCss(style)
      parts.length = 0
    }
  }
  const combine = !parts.length && !process.env.TESSURIX_DEV && fonts().css
  const project = stylesheetLink('/style.css')
  const font = stylesheetLink('/_tessurix/fonts.css')
  const combined = stylesheetLink(combinedPath)
  // Only CSS exported by the page may receive a hash. Never read CSS from the response.
  const critical = new Map()
  const prepare = (css) => {
    const text = (css + (combine ? '\n' + fonts().css : '')).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
    if (text.length <= limit && portable(text)) return { text, hash: sha(text) }
  }
  for (const [id, css] of pages) {
    if (css === false) continue
    if (typeof css !== 'string' || !css.trim()) throw Error('criticalCss needs a non-empty CSS string')
    if (!enabled || parts.length || process.env.TESSURIX_DEV) continue
    critical.set(id, prepare(css))
  }
  // Stored pages are sent many times.
  const saved = new Map()
  const place = (html) => {
    const end = html.indexOf('</head>')
    let head = html.slice(0, end)
    for (const { link, html: style } of parts) head = head.replace(link, () => style)
    // The map only works before the first script.
    if (map) head = head.replace('<meta charset="utf-8">', (meta) => meta + map.html)
    return head + html.slice(end)
  }
  return {
    hashes: parts.map((part) => part.hash),
    /** The largest text that every page has. */
    sheet: parts.map((part) => part.html).sort((a, b) => b.length - a.length)[0],
    scripts: map ? [map.hash] : [],
    /** stored: the same text is sent again. Internal navigations keep the link, because the page already has the CSS. */
    document(req, res, html, stored, originalPolicy) {
      const ownPolicy = (simple || automatic || critical.size) && policyOf(res) === originalPolicy
      const readOnly = simple && ownPolicy && !nonceOf(res) && typeof html === 'string' &&
        req.headers['sec-fetch-dest'] !== 'empty' && html.includes(simple.tag) && plainDocument(html) &&
        !/<(?:a|area|form|button|input|select|textarea|iframe)\b| data-blur\b| data-tx-(?:loading|style|code|stream)\b/i.test(html)
      allowStyles(res, html)
      allowScripts(res, html)
      html = ownScripts(html, nonceOf(res))
      if (combine && typeof html === 'string' && html.includes(project) && html.includes(font))
        html = html.replace(project, () => combined).replace(font, '')
      if ((automatic || pages.size) && typeof html === 'string') {
        const marker = pages.size && /<!--tx-critical:(\d+)-->/.exec(html)
        const link = combine ? combined : project
        if (marker) html = html.replace(marker[0], '')
        if (ownPolicy && req.headers['sec-fetch-dest'] !== 'empty' && html.includes(link)) {
          const sheet = marker ? critical.get(Number(marker[1])) : automatic?.(html, prepare)
          if (sheet) {
            allow(res, 'style-src', [sheet.hash])
            // The automatic subset covers the whole document. Only another page needs the rest.
            const rel = marker ? 'rel="preload" as="style"' : 'rel="tx-stylesheet"'
            const deferred = link.replace('rel="stylesheet"', 'data-tx-deferred ' + rel)
            const fallback = marker ? '<noscript>' + link + '</noscript>' : ''
            html = html.replace(link, () => '<style data-tx-critical>' + sheet.text + '</style>' + deferred + fallback)
          }
        }
      }
      // A manual critical sheet needs navigation.js to apply the preload.
      if (readOnly && !html.includes('data-tx-deferred rel="preload"')) {
        allow(res, 'script-src', [simple.hash])
        html = html.replace(simple.tag, () => simple.html)
      }
      if ((!parts.length && !map) || typeof html !== 'string' || req.headers['sec-fetch-dest'] === 'empty') return html
      // headers() or a middleware may have written another policy.
      const policy = policyOf(res)
      if (nonceOf(res)) stored = false
      if (policy && ![...parts, ...(map ? [map] : [])].every((part) => policy.includes(part.hash))) return html
      if (!stored) return place(html)
      const key = sha(html)
      let page = saved.get(key)
      if (page) {
        saved.delete(key)
        saved.set(key, page)
      } else {
        page = place(html)
        if (saved.size >= 256) saved.delete(saved.keys().next().value)
        saved.set(key, page)
      }
      return page
    },
  }
}
