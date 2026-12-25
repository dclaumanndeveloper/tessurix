import { createElement, useCallback, useEffect, useRef, type AnchorHTMLAttributes, type ReactNode, type Ref } from 'react'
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
  /** Prepares the page before the click: with the intention, when visible, with the data of the visitor (true), or never. */
  prefetch?: boolean | 'auto' | 'intent' | 'visible' | 'shell' | 'full' | 'prefetch' | 'navigation' | 'none' | null | undefined
  /** With viewTransitions: names for the CSS, in :active-view-transition-type(name). */
  transitionTypes?: readonly string[] | undefined
  /** Runs when the link opens a page of the site without loading it whole. preventDefault() stays in the page. */
  onNavigate?: ((event: { preventDefault(): void }) => void) | undefined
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
/** React has no event for the navigation, so the element listens to it. */
function useNavigate(onNavigate: LinkProps['onNavigate'], ref: Ref<HTMLAnchorElement> | undefined) {
  const latest = useRef(onNavigate)
  useEffect(() => {
    latest.current = onNavigate
  })
  return useCallback(
    (el: HTMLAnchorElement | null) => {
      const release = typeof ref === 'function' ? ref(el) : undefined
      if (ref && typeof ref === 'object') ref.current = el
      const listen = (event: Event) => latest.current?.(event)
      el?.addEventListener('navigate', listen)
      return () => {
        el?.removeEventListener('navigate', listen)
        if (typeof release === 'function') release()
        else if (typeof ref === 'function') ref(null)
        else if (ref) ref.current = null
      }
    },
    [ref],
  )
}
/** Link inside a component of React. The navigation of Tessurix follows it. */
export function Link<T extends string>({ href, replace, scroll, prefetch, transitionTypes, onNavigate, ref, ...props }: LinkProps<T>) {
  const mode = prefetch === false ? 'none' : prefetch === 'shell' ? 'auto' : prefetch === 'prefetch' ? 'full' : typeof prefetch === 'string' ? prefetch : prefetch ? 'full' : 'auto'
  return createElement('a', {
    ...props,
    ref: useNavigate(onNavigate, ref),
    href: pageUrl(typeof href === 'string' ? href : format(href)),
    'data-prefetch': mode,
    'data-replace': replace ? '' : undefined,
    'data-scroll': scroll === false ? 'false' : undefined,
    'data-transition': transitionTypes?.length ? transitionTypes.join(' ') : undefined,
  })
}
export default Link
