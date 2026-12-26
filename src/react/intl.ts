import { addressIn, type IntlHref } from '../intl.js'
import { pageOf, type Route } from '../runtime.js'
import { Link as PageLink, type LinkProps } from './link.js'
import { usePathname as useAddress, useRouter as usePageRouter } from './navigation.js'
import { cloneElement, createContext, createElement, isValidElement, type ReactNode, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { type Formats, type Formatter, formatterOf, type IntlConfig, intlNow, type Extractor as BaseExtractor, type Locale, makeExtractor, makeTranslator, type Messages, type Namespace, type Translator as BaseTranslator, translatorOf, zoneOf } from '../intl.js'

export { addressIn, type AppIntl, createFormatter, type ExtractedMessage, type Formats, type Formatter, getPathname, hasLocale, IntlError, type IntlAddress, type IntlHref, IntlErrorCode, type IntlConfig, type DateTimeOptions, type NumberOptions, type RelativeOptions, type Locale, type MessageKey, type Messages, type Namespace } from '../intl.js'
export type Translator<N = undefined> = BaseTranslator<N, ReactNode>

export type Extractor = BaseExtractor<ReactNode>

const Own = createContext<IntlConfig | undefined>(undefined)
const follow = (notify: () => void) => {
  document.addEventListener('tessurix:navigated', notify)
  return () => document.removeEventListener('tessurix:navigated', notify)
}
/** The configuration of the page, unless an IntlProvider of React changed it. */
function useConfig(): IntlConfig {
  const page = useSyncExternalStore(follow, intlNow, intlNow)
  return useContext(Own) ?? page
}
const keyed = (value: unknown, key: string) => (isValidElement(value) ? cloneElement(value, { key }) : value)
const translate = <N>(config: IntlConfig, namespace?: string): Translator<N> => translatorOf(config, 'react:' + (namespace ?? ''), () => makeTranslator<N, ReactNode>(config, namespace, keyed))

/** Without the configuration of the page, such as in a test. */
export function createTranslator<N extends Namespace | undefined = undefined>({ namespace, ...config }: IntlConfig & { namespace?: N }): Translator<N> {
  return makeTranslator(config, namespace as string | undefined, keyed)
}
export interface IntlProviderProps extends Partial<Omit<IntlConfig, 'messages' | 'formats'>> {
  messages?: IntlConfig['messages'] | null
  formats?: Formats | null | undefined
  children?: ReactNode
}
/** Inside client components, for texts that are not the ones of the page. What is not given stays the same. */
export function IntlProvider({ children, ...changes }: IntlProviderProps): ReactNode {
  const above = useConfig()
  const given = Object.entries(changes).filter(([, value]) => value !== undefined)
  // The same values keep the same functions.
  const [kept] = useState<{ from?: unknown[]; config?: IntlConfig }>({})
  const from = [above, ...given.flat()]
  if (!kept.config || from.length !== kept.from!.length || from.some((value, i) => value !== kept.from![i])) {
    kept.from = from
    kept.config = { ...above, ...Object.fromEntries(given.map(([name, value]) => [name, value ?? undefined])) } as IntlConfig
  }
  return createElement(Own.Provider, { value: given.length ? kept.config : above }, children)
}
/** Texts of the page: const t = useTranslations('Cart'), and then t('title'). */
export const useTranslations = <N extends Namespace | undefined = undefined>(namespace?: N): Translator<N> => translate<N>(useConfig(), namespace as string | undefined)
/** Texts written in the component: const t = useExtracted(), and then t('Hello!'). The build puts them in the files of messages. */
export function useExtracted(_namespace?: string): Extractor {
  const config = useConfig()
  return translatorOf(config, 'react:extract:', () => makeExtractor<ReactNode>(config, keyed))
}
export const useFormatter = (): Formatter => formatterOf(useConfig())
export const useLocale = (): Locale => useConfig().locale as Locale
export const useTimeZone = (): string => zoneOf(useConfig())
export const useMessages = (): Messages => (useConfig().messages ?? {}) as Messages
/** now of the configuration, or the moment of the first drawing. updateInterval: milliseconds, to follow the clock. */
export function useNow({ updateInterval }: { updateInterval?: number } = {}): Date {
  const { now } = useConfig()
  const [moment, change] = useState(() => now ?? new Date())
  useEffect(() => {
    if (!updateInterval) return
    const timer = setInterval(() => change(new Date()), updateInterval)
    return () => clearInterval(timer)
  }, [updateInterval])
  return updateInterval ? moment : (now ?? moment)
}

export interface IntlLinkProps extends Omit<LinkProps, 'href'> {
  href: IntlHref
}
/** Link that also receives { pathname, params, query, hash }. */
export const Link = ({ href, ...props }: IntlLinkProps): ReactNode => createElement(PageLink, { ...props, href: addressIn(href) as Route<string> })
/** Page in the address, without the language. With i18n.pathnames, it is the folder: '/blog/[slug]'. */
export const usePathname = (): string => pageOf(useAddress())
type Router = ReturnType<typeof usePageRouter>
type Open<K extends 'push' | 'replace' | 'prefetch'> = (href: IntlHref, options?: Parameters<Router[K]>[1]) => void
/** The router, with addresses such as { pathname, params } and another language in the options. */
export function useRouter(): Omit<Router, 'push' | 'replace' | 'prefetch'> & { push: Open<'push'>; replace: Open<'replace'>; prefetch: Open<'prefetch'> } {
  const router = usePageRouter()
  return useMemo(
    () => ({
      ...router,
      push: (href, options) => router.push(addressIn(href) as Route<string>, options),
      replace: (href, options) => router.replace(addressIn(href) as Route<string>, options),
      prefetch: (href, options) => router.prefetch(addressIn(href) as Route<string>, options),
    }),
    [router],
  )
}
