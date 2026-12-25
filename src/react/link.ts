import { Children, cloneElement, createContext, createElement, isValidElement, useCallback, useContext, useEffect, useRef, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent, type ReactNode, type Ref, type RefObject } from 'react'
import { pagePath, pageUrl, type Route } from '../runtime.js'
import { addressOf, type Address, type Url } from './address.js'

export interface LinkProps<T extends string = string> extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: Route<T> | Address
  /** The address that opens, when href is the file of the page: href="/blog/[slug]" as="/blog/one". */
  as?: Url | undefined
  /** Changes only the address, in a link to the same page with another query. */
  shallow?: boolean | undefined
  /** The child is the link: a component, or an <a>, which does not need this. */
  legacyBehavior?: boolean | undefined
  /** With legacyBehavior: gives href to a component. */
  passHref?: boolean | undefined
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
type Child = AnchorHTMLAttributes<HTMLAnchorElement> & { ref?: Ref<HTMLAnchorElement> }
/** Link inside a component of React. The navigation of Tessurix follows it. */
export function Link<T extends string>({ href, replace, scroll, prefetch, transitionTypes, onNavigate, locale, ref, as, shallow, legacyBehavior, passHref, children, ...props }: LinkProps<T>) {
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
  const own = {
    href: pageUrl(pagePath(addressOf(as ?? href), locale)),
    'data-prefetch': mode,
    'data-replace': replace ? '' : undefined,
    'data-scroll': scroll === false ? 'false' : undefined,
    'data-shallow': shallow ? '' : undefined,
    'data-transition': transitionTypes?.length ? transitionTypes.join(' ') : undefined,
  }
  const only = Children.count(children) === 1 ? Children.toArray(children)[0] : undefined
  // One <a> inside another is never valid.
  const child = isValidElement<Child>(only) && (legacyBehavior || only.type === 'a') ? only : undefined
  if (!child) return createElement(LinkContext.Provider, { value: place }, createElement('a', { ...props, ...own, ref: both }, children))
  const { onClick } = props
  const link = cloneElement(child, {
    ...props,
    ...own,
    ...child.props,
    href: child.type === 'a' || passHref ? (child.props.href ?? own.href) : undefined,
    onClick:
      onClick || child.props.onClick
        ? (event: MouseEvent<HTMLAnchorElement>) => {
            child.props.onClick?.(event)
            onClick?.(event)
          }
        : undefined,
    ref: both,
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
