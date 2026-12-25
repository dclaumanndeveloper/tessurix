import { createContext, createElement, useCallback, useContext, useEffect, useRef, useSyncExternalStore, type AnchorHTMLAttributes, type ReactNode, type Ref, type RefObject } from 'react'
import { pagePath, pageUrl, type Route } from '../runtime.js'

interface Address {
  pathname?: string
  query?: Record<string, string | number | boolean | readonly string[] | null | undefined>
  hash?: string
}
export interface LinkProps<T extends string = string> extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: Route<T> | Address
  /** With i18n: opens the page in another language, or false for the address as it is written. */
  locale?: string | false | undefined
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
export function Link<T extends string>({ href, replace, scroll, prefetch, transitionTypes, onNavigate, locale, ref, ...props }: LinkProps<T>) {
  const mode = prefetch === false ? 'none' : prefetch === 'shell' ? 'auto' : prefetch === 'prefetch' ? 'full' : typeof prefetch === 'string' ? prefetch : prefetch ? 'full' : 'auto'
  const place = useRef<HTMLAnchorElement>(null)
  const attach = useNavigate(onNavigate, ref)
  const both = useCallback(
    (el: HTMLAnchorElement | null) => {
      place.current = el
      return attach(el)
    },
    [attach],
  )
  const link = createElement('a', {
    ...props,
    ref: both,
    href: pageUrl(pagePath(typeof href === 'string' ? href : format(href), locale)),
    'data-prefetch': mode,
    'data-replace': replace ? '' : undefined,
    'data-scroll': scroll === false ? 'false' : undefined,
    'data-transition': transitionTypes?.length ? transitionTypes.join(' ') : undefined,
  })
  return createElement(LinkContext.Provider, { value: place }, link)
}
const LinkContext = /* @__PURE__ */ createContext<RefObject<HTMLAnchorElement | null> | null>(null)
/** Inside a Link: pending is true from the click until the page arrives. In CSS, the same is a[data-pending]. */
export function useLinkStatus(): { pending: boolean } {
  const place = useContext(LinkContext)
  const watch = useCallback(
    (changed: () => void) => {
      const el = place?.current
      if (!el) return () => {}
      const observer = new MutationObserver(changed)
      observer.observe(el, { attributeFilter: ['data-pending'] })
      return () => observer.disconnect()
    },
    [place],
  )
  const pending = useSyncExternalStore(
    watch,
    () => !!place?.current?.hasAttribute('data-pending'),
    () => false,
  )
  return { pending }
}
export default Link
