import { parameter } from '../runtime.js'

export { addressOf, type Address, type Url } from '../runtime.js'
export type Query = Record<string, string | string[] | undefined>

/** Parameters of an address in a page such as /blog/[slug]. */
export function match(page: string, path: string): Query | undefined {
  const found: Query = {}
  const parts = path.split('/').filter(Boolean)
  const names = page.split('/').filter(Boolean)
  for (const [i, name] of names.entries()) {
    const [, , many, key] = parameter.exec(name) ?? []
    if (key && many) {
      const rest = parts.slice(i).map(decode)
      if (rest.length) found[key] = rest
      return found
    }
    const part = parts[i]
    if (part === undefined) return
    if (key) found[key] = decode(part)
    else if (name !== part && name !== decode(part)) return
  }
  return parts.length === names.length ? found : undefined
}
const decode = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
