import { createElement, type AnchorHTMLAttributes, type ReactNode, type Ref } from 'react'
import { pageUrl, type Route } from '../runtime.js'

interface Address {
  pathname?: string
  query?: Record<string, string | number | boolean | readonly string[] | null | undefined>
  hash?: string
}
export interface LinkProps<T extends string = string> extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: Route<T> | Address
  replace?: boolean | undefined
  /** false keeps the scroll and the focus where they are. */
  scroll?: boolean | undefined
  /** Loads the page before the click: with the intention, when visible, or never. */
  prefetch?: boolean | 'intent' | 'visible' | 'none' | null | undefined
  children?: ReactNode
  ref?: Ref<HTMLAnchorElement>
}
function format({ pathname = '', query = {}, hash = '' }: Address) {
  const search = new URLSearchParams()
  for (const [name, value] of Object.entries(query))
    for (const item of Array.isArray(value) ? (value as readonly string[]) : [value])
      if (item != null) search.append(name, String(item))
  return pathname + (search.size ? '?' + search : '') + (hash && '#' + hash.replace(/^#/, ''))
}
/** Link inside a component of React. The navigation of Tessurix follows it. */
export function Link<T extends string>({ href, replace, scroll, prefetch, ...props }: LinkProps<T>) {
  const mode = prefetch === false ? 'none' : typeof prefetch === 'string' ? prefetch : 'intent'
  return createElement('a', {
    ...props,
    href: pageUrl(typeof href === 'string' ? href : format(href)),
    'data-prefetch': mode,
    'data-replace': replace ? '' : undefined,
    'data-scroll': scroll === false ? 'false' : undefined,
  })
}
export default Link
