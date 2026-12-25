// redirects, rewrites and headers of _routes.server.ts, with the patterns of next.config.js.
import { basePath } from './base.mjs'
import { canonicalPath, destination, match, parseSegments } from './patterns.mjs'

const exact = (text) => text.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')
/** /blog/:slug, /docs/:path*, /post/:id(\\d+), /old-:rest? and /(.*) */
function compileSource(source) {
  if (typeof source !== 'string' || !source.startsWith('/')) throw Error('Invalid source: ' + source)
  const names = []
  let pattern = ''
  let last = ''
  const literal = (char) => {
    pattern += last
    last = exact(encodeURI(char))
  }
  for (let i = 0; i < source.length; ) {
    const char = source[i]
    if (char === '\\') {
      literal(source[i + 1] ?? '')
      i += 2
      continue
    }
    const named = char === ':' ? /^:(\w+)/.exec(source.slice(i)) : undefined
    if (!named && char !== '(') {
      if ('{}*+?)'.includes(char) || (char === ':' && !named)) throw Error('Unexpected ' + char + ' in ' + source)
      const point = String.fromCodePoint(source.codePointAt(i))
      literal(point)
      i += point.length
      continue
    }
    const name = named?.[1] ?? String(names.filter(({ name }) => /^\d+$/.test(name)).length)
    if (names.some((item) => item.name === name)) throw Error('Duplicate parameter ' + name + ' in ' + source)
    i += named?.[0].length ?? 0
    let value = '[^/]+?'
    if (source[i] === '(') {
      let depth = 0
      const start = i
      for (; i < source.length; i++) {
        if (source[i] === '\\') i++
        else if (source[i] === '(') depth++
        else if (source[i] === ')' && !--depth) break
      }
      if (depth) throw Error('Unbalanced pattern in ' + source)
      value = source.slice(start + 1, i++)
      if (/(?<!\\)\((?!\?[:=!<])/.test(value)) throw Error('Use (?:…) for groups in ' + source)
    }
    const mode = '*+?'.includes(source[i] ?? ' ') ? source[i++] : ''
    // The slash before a parameter belongs to it, so an optional one also accepts the path without it.
    const slash = last === '\\/' ? last : ''
    if (!slash) pattern += last
    last = ''
    const group =
      slash + '(?<p' + names.length + '>' + (/[*+]/.test(mode) ? '(?:' + value + ')(?:' + slash + '(?:' + value + '))*' : value) + ')'
    pattern += /[*?]/.test(mode) ? '(?:' + group + ')?' : group
    names.push({ name })
  }
  // Most rules are refused by their fixed start, without the expression.
  const start = /^[\w/-]*/.exec(source)[0].replace(/\/?$/, '')
  return { start: start.toLowerCase(), test: new RegExp('^' + pattern + last + '\\/?$', 'i'), names: names.map(({ name }) => name) }
}
const cookieValue = (header = '', key) => {
  for (const part of header.split(';')) {
    const at = part.indexOf('=')
    if (at > 0 && part.slice(0, at).trim() === key) return part.slice(at + 1).trim()
  }
}
function compileCondition({ type, key, value }) {
  if (!['header', 'cookie', 'host', 'query'].includes(type)) throw Error('Invalid condition type: ' + type)
  if (type === 'host' ? !value : !key) throw Error('A ' + type + ' condition needs ' + (type === 'host' ? 'value' : 'key'))
  const test = value === undefined ? undefined : new RegExp('^' + value + '$')
  const names = value === undefined ? [key.replace(/\W/g, '')] : [...value.matchAll(/\(\?<(\w+)>/g)].map((m) => m[1])
  return {
    names,
    /** The captured values, or undefined when the condition does not match. */
    read(req, query) {
      const found =
        type === 'header'
          ? req.headers[key.toLowerCase()]
          : type === 'cookie'
            ? cookieValue(req.headers.cookie, key)
            : type === 'host'
              ? (req.headers.host ?? '').replace(/:\d+$/, '').toLowerCase()
              : query.getAll(key).at(-1)
      if (found === undefined) return
      const text = String(found)
      if (!test) return text ? { [names[0]]: text } : undefined
      const match = test.exec(text)
      return match ? { ...match.groups } : undefined
    },
  }
}
// Each request asks many rules about the same address.
let asked, forms
function spellings(path) {
  if (path !== asked) {
    const canonical = canonicalPath(path)
    forms = (canonical === path ? [path] : [path, canonical]).map((text) => [text, text.toLowerCase()])
    asked = path
  }
  return forms
}
const hidden = /[/\\\p{Cc}]/u
/** A parameter never adds a parent folder, a slash or a control character to the address. */
function safe(value) {
  return value.split('/').every((part) => {
    try {
      const text = decodeURIComponent(part)
      return text !== '.' && text !== '..' && !hidden.test(text)
    } catch {
      return false
    }
  })
}
const plain = (value) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
function compileDestination(text, names) {
  if (typeof text !== 'string') throw Error('Invalid destination: ' + text)
  const [, origin = '', rest] = /^(https?:\/\/[^/?#]*)?(.*)$/is.exec(text)
  if (origin && (!URL.canParse(origin) || new URL(origin).origin !== origin.toLowerCase()))
    throw Error('The origin of a destination must be fixed: ' + text)
  if (!origin && !/^\/(?![\\/])/.test(rest)) throw Error('Invalid destination: ' + text)
  const [, path, search = '', hash = ''] = /^([^?#]*)(\?[^#]*)?(#.*)?$/s.exec(rest)
  const used = new Set()
  const each = (part, write) =>
    part.replace(/\\(.)|:(\w+)[*+?]?/g, (_, escaped, name) => {
      if (escaped) return escaped
      if (!names.includes(name)) throw Error('Unknown parameter :' + name + ' in ' + text)
      return write(name)
    })
  each(path + hash, (name) => used.add(name) && '')
  each(search, () => '')
  return {
    origin: origin.toLowerCase(),
    /** An address with the parameters, or undefined when one of them is not safe in a path. */
    fill(params, query, pass) {
      if ([...used].some((name) => !safe(params[name] ?? ''))) return
      let target = each(path, (name) => params[name] ?? '')
      if (!target.startsWith('/')) target = '/' + target
      if (target.length > 1) target = target.replace(/\/$/, '')
      const own = new URLSearchParams(each(search, (name) => encodeURIComponent(plain(params[name] ?? ''))))
      const fixed = new Set(own.keys())
      for (const [key, value] of query) if (!fixed.has(key)) own.append(key, value)
      // Parameters that the destination does not use arrive in the query.
      if (pass && !used.size)
        for (const [key, value] of Object.entries(params))
          if (value !== undefined && !own.has(key) && !/^\d+$/.test(key)) own.append(key, plain(value))
      const text = own.size ? '?' + own : ''
      return { path: target, query: text.slice(1), href: origin + target + text + each(hash, (name) => params[name] ?? '') }
    },
  }
}
export function compileRule(rule, keys) {
  const extra = Object.keys(rule).find((key) => !['source', 'has', 'missing', 'locale', ...keys].includes(key))
  if (extra) throw Error('Unsupported key in a rule: ' + extra)
  if (rule.locale !== undefined && rule.locale !== false) throw Error('locale in a rule only accepts false (' + rule.source + ')')
  const { start, test, names } = compileSource(rule.source)
  const find = (path) => {
    for (const [text, lower] of spellings(path)) {
      const found = lower.startsWith(start) && test.exec(text)
      if (found) return found
    }
  }
  const has = (rule.has ?? []).map(compileCondition)
  const missing = (rule.missing ?? []).map(compileCondition)
  return {
    names: [...names, ...has.flatMap((item) => item.names)],
    /** locale: false compares the address with its language. */
    whole: rule.locale === false,
    conditional: has.length + missing.length > 0,
    covers: (path) => !!find(path),
    match(path, req, query) {
      const found = find(path)
      if (!found) return
      const params = Object.fromEntries(names.map((name, i) => [name, found.groups?.['p' + i]]))
      for (const item of has) {
        const values = item.read(req, query)
        if (!values) return
        for (const [name, value] of Object.entries(values)) if (value !== undefined) params[name] = encodeURIComponent(value)
      }
      return missing.some((item) => item.read(req, query)) ? undefined : params
    },
  }
}
/**
 * Paths that go through _middleware.server.ts. Without a matcher, every page and handler does.
 * Each item has the form of the folders, such as /painel/[[...resto]], the one of the rules, such as /painel/:resto*,
 * or is { source, has, missing }.
 */
export function pathMatcher(matcher) {
  if (matcher === undefined) return Object.assign(() => true, { covers: () => true })
  const patterns = [matcher].flat().map((item) => {
    if (typeof item === 'object' || /[:(]/.test(item)) return compileRule(typeof item === 'object' ? item : { source: item }, [])
    if (typeof item !== 'string' || !item.startsWith('/')) throw Error('Invalid matcher: ' + item)
    const segments = item === '/' ? [] : parseSegments(item.slice(1).split('/'))
    const covers = (path) => !!(match(segments, path) || match(segments, canonicalPath(path)))
    return { covers, match: covers }
  })
  return Object.assign((path, req, query) => patterns.some((item) => item.match(path, req, query)), {
    /** Some request to this path goes through it. */
    covers: (path) => patterns.some((item) => item.covers(path)),
  })
}
/** An address of this application, or undefined for //host and other forms that leave it. */
const inside = (href) => {
  try {
    return destination(href)
  } catch {}
}
const list = async (value) => {
  const rules = typeof value === 'function' ? await value() : value
  return rules ?? []
}
// Written by the server itself, or unsafe in answers shared by a CDN.
const refused = /^(set-cookie|connection|transfer-encoding|content-length|content-encoding|keep-alive|upgrade|x-request-id)$/i
/** outside: only the rules with basePath: false, which compare the whole address.
 * Objects such as {'/old': '/new'} keep their first meaning and are read by the server. */
export async function compileRules(config = {}, outside = false) {
  const own = (rules) =>
    Array.isArray(rules)
      ? rules.filter((rule) => (rule.basePath === false && !!basePath()) === outside).map(({ basePath, ...rule }) => {
          if (basePath !== undefined && basePath !== false) throw Error('basePath in a rule only accepts false (' + rule.source + ')')
          return rule
        })
      : rules
  const [redirects, rewrites, headers] = (await Promise.all([config.redirects, config.rewrites, config.headers].map(list))).map((rules) =>
    Array.isArray(rules) ? own(rules) : Object.fromEntries(Object.entries(rules).map(([key, value]) => [key, own(value)])),
  )
  const moves = (Array.isArray(redirects) ? redirects : []).map((rule) => {
    const base = compileRule(rule, ['destination', 'permanent', 'statusCode'])
    const status = rule.statusCode ?? (rule.permanent ? 308 : 307)
    if (![301, 302, 303, 307, 308].includes(status) || (rule.statusCode === undefined && typeof rule.permanent !== 'boolean'))
      throw Error('A redirect needs permanent: true or false (' + rule.source + ')')
    return { ...base, status, target: compileDestination(rule.destination, base.names) }
  })
  const rewrite = (rule) => {
    const base = compileRule(rule, ['destination'])
    const target = compileDestination(rule.destination, base.names)
    if (outside && !target.origin) throw Error('A rewrite with basePath: false needs another server: ' + rule.source)
    return { ...base, target }
  }
  const staged = Array.isArray(rewrites)
    ? { afterFiles: rewrites }
    : ['beforeFiles', 'afterFiles', 'fallback'].some((key) => Array.isArray(rewrites[key]))
      ? rewrites
      : {}
  const [before, after, fallback] = ['beforeFiles', 'afterFiles', 'fallback'].map((key) => (staged[key] ?? []).map(rewrite))
  if (!Array.isArray(headers)) throw Error('headers must be a list')
  const extras = headers.map((rule) => {
    const base = compileRule(rule, ['headers'])
    for (const { key, value } of rule.headers ?? [])
      if (!/^[\w-]+$/.test(key ?? '') || typeof value !== 'string' || /[\r\n]/.test(value) || refused.test(key))
        throw Error('Invalid header in ' + rule.source + ': ' + key)
    return { ...base, headers: rule.headers ?? [] }
  })
  const all = [...moves, ...before, ...after, ...fallback, ...extras]
  if (!all.length) return
  const conditional = all.filter((rule) => rule.conditional)
  const reserved = (path) => /^\/(_tessurix|_actions|_vercel|auth)(\/|$)/.test(path)
  return {
    /** Objects are read as fixed addresses. */
    redirects: moves.length > 0,
    rewrites: before.length + after.length + fallback.length > 0,
    /** The answer depends on more than the address, so a CDN cannot share it. */
    varies: (path) => conditional.some((rule) => rule.covers(path)),
    headers(path, req, query, full = path) {
      const found = new Map()
      for (const rule of extras) {
        const params = rule.match(rule.whole ? full : path, req, query)
        if (!params) continue
        for (const { key, value } of rule.headers)
          found.set(
            key.toLowerCase(),
            value.replace(/:(\w+)[*+?]?/g, (text, name) => (rule.names.includes(name) ? (params[name] ?? '') : text)),
          )
      }
      return found
    },
    /** full: the address with the language of i18n, for the rules with locale: false. */
    redirect(path, req, query, full = path) {
      if (reserved(path)) return
      for (const rule of moves) {
        const params = rule.match(rule.whole ? full : path, req, query)
        const filled = params && rule.target.fill(params, query)
        if (!filled) continue
        // Sources ignore the case, so /About to /about would otherwise never end.
        if (!rule.target.origin && filled.path === (rule.whole ? full : path)) continue
        const location = rule.target.origin ? new URL(filled.href).href : inside(filled.href)
        if (location) return { status: rule.status, location, whole: rule.whole }
      }
    },
    /** known(path): 'fixed', 'dynamic' or undefined. Returns { path, query } or { external }. */
    rewrite(path, req, query, known, full = path) {
      if (reserved(path)) return
      let current = { path, query: undefined }
      const search = () => (current.query === undefined ? query : new URLSearchParams(current.query))
      const step = (rule) => {
        const params = rule.match(rule.whole && current.path === path ? full : current.path, req, search())
        const filled = params && rule.target.fill(params, search(), true)
        if (!filled) return
        if (rule.target.origin) return { external: new URL(filled.href) }
        return !inside(filled.path) || reserved(filled.path) ? undefined : filled
      }
      for (const rule of before) {
        const next = step(rule)
        if (next?.external) return next
        if (next) current = next
      }
      const pass = (rules) => {
        for (const rule of rules) {
          const next = step(rule)
          if (next && (next.external || known(next.path))) return next
        }
      }
      const kind = known(current.path)
      if (kind === 'fixed') return current
      return pass(after) ?? (kind ? current : (pass(fallback) ?? current))
    },
  }
}
