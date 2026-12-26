import { cloneElement, createContext, createElement, isValidElement, type ReactNode, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { type Formats, type Formatter, formatterOf, type IntlConfig, intlNow, type Locale, makeTranslator, type Messages, type Namespace, type Translator as BaseTranslator, translatorOf, zoneOf } from '../intl.js'

export { type AppIntl, createFormatter, type Formats, type Formatter, hasLocale, IntlError, type IntlErrorCode, type Locale, type MessageKey, type Messages, type Namespace } from '../intl.js'
export type Translator<N = undefined> = BaseTranslator<N, ReactNode>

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
