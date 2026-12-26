const key = '[a-zA-Z_][\\w-]*'
export function parseSegments(parts) {
  const used = new Set()
  return parts.map((part, i) => {
    if (part === '.well-known' || /^[\w~-][\w.~-]*$/.test(part)) return part
    for (const [left, right, mode] of [
      ['[[...', ']]', '?*'],
      ['[...', ']', '*'],
      ['[[', ']]', '?'],
      ['[', ']', ''],
    ]) {
      const match = part.startsWith(left.trim()) && part.endsWith(right)
      if (!match) continue
      const name = part.slice(left.trim().length, -right.length)
      if (!new RegExp('^' + key + '$').test(name) || used.has(name) || (mode && i !== parts.length - 1))
        throw Error('Invalid route ' + part)
      used.add(name)
      return ':' + mode + name
    }
    throw Error('Invalid route ' + part)
  })
}
export function rank(s) {
  if (!s) return -1
  return !s.startsWith(':')
    ? 0
    : s.startsWith(':?*')
      ? 4
      : s.startsWith(':*')
        ? 3
        : s.startsWith(':?')
          ? 2
          : 1
}
function valid(value) {
  return (
    typeof value === 'string' &&
    value.length <= 512 &&
    value !== '' &&
    // Decoded separators and control characters never reach the application.
    !/[/\\\p{Cc}\p{Cs}]/u.test(value) &&
    value !== '.' &&
    value !== '..'
  )
}
export function match(segments, path) {
  const parts = path === '/' ? [] : path.slice(1).split('/')
  const params = Object.create(null)
  let i = 0
  for (const part of segments) {
    if (!part.startsWith(':')) {
      if (part !== parts[i++]) return
      continue
    }
    const [, mode, name] = /^:([?*]*)([\w-]+)$/.exec(part)
    if (i === parts.length && mode.includes('?')) continue
    if (i >= parts.length) return
    const all = mode.includes('*')
    const raw = all ? parts.slice(i) : [parts[i]]
    let values
    try {
      values = raw.map(decodeURIComponent)
    } catch {
      return
    }
    if (!values.every(valid)) return
    params[name] = all ? values : values[0]
    i += values.length
  }
  if (i === parts.length) return params
}
export function pathname(segments, params) {
  return (
    '/' +
    segments
      .flatMap((part) => {
        if (!part.startsWith(':')) return [part]
        const [, mode, name] = /^:([?*]*)([\w-]+)$/.exec(part)
        const v = params[name]
        if (mode.includes('?') && (v == null || (Array.isArray(v) && !v.length))) return []
        if (mode.includes('*') !== Array.isArray(v)) throw Error('Bad static params for ' + name)
        const items = Array.isArray(v) ? v : [v]
        if (!items.length || !items.every(valid)) throw Error('Invalid static value for ' + name)
        return items.map(encodeURIComponent)
      })
      .join('/')
  )
}
/** Exact origins that server redirects may leave to. */
export function redirectOrigins(list = []) {
  if (!Array.isArray(list)) throw Error('redirectOrigins must be a list')
  for (const origin of list) {
    const url = typeof origin === 'string' && URL.canParse(origin) ? new URL(origin) : null
    if (!url || url.origin !== origin || !['https:', 'http:'].includes(url.protocol))
      throw Error('Invalid redirect origin: ' + origin)
  }
  return new Set(list)
}
/** Local path with optional query and hash, or a URL in an allowed origin. */
export function destination(value, origins = new Set()) {
  // Outside of basePath: pageUrl() removes this start, which no written address keeps.
  if (value?.outside) return '/..' + destination(value.outside)
  const text = String(value)
  const split = text.search(/[?#]/)
  const path = split < 0 ? text : text.slice(0, split)
  if (/^\/(?![\\/])/.test(text) && !/[\\\s]/.test(text)) {
    localPath(path)
    const url = new URL(text, 'http://local')
    return url.pathname + url.search + url.hash
  }
  const url = !/[\\\s]/.test(text) && /^https?:\/\//i.test(text) && URL.canParse(text) ? new URL(text) : null
  if (url && !url.username && !url.password && origins.has(url.origin)) return url.href
  throw Error(
    url
      ? 'Redirect to ' + url.origin + ' is not in redirectOrigins (_routes.server.ts)'
      : 'Expected canonical local path',
  )
}
export function localPath(value) {
  if (
    typeof value !== 'string' ||
    !/^\/(?!\/)/.test(value) ||
    /[\\\s#?]/.test(value) ||
    new URL(value, 'http://local').pathname !== value
  )
    throw Error('Expected canonical local path')
  return value
}
/** One spelling per path: /%61dmin becomes /admin, and /@ana becomes /%40ana. */
export function canonicalPath(path) {
  try {
    return path
      .split('/')
      .map((part) => encodeURIComponent(decodeURIComponent(part)))
      .join('/')
  } catch {
    return path
  }
}
/** Folders such as (site) organize files and layouts without changing the address. */
export const isGroup = (part) => /^\([\w-]+\)$/.test(part)
