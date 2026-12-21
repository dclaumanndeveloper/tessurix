const key = '[a-zA-Z][\\w]*'
export function parseSegments(parts) {
  const used = new Set()
  return parts.map((part, i) => {
    if (/^[a-zA-Z0-9_-]+$/.test(part)) return part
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
    /^[\p{L}\p{M}\p{N}._~-]+$/u.test(value) &&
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
    const [, mode, name] = /^:([?*]*)(\w+)$/.exec(part)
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
        const [, mode, name] = /^:([?*]*)(\w+)$/.exec(part)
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
