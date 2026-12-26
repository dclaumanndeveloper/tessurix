import { createContext, createElement, Fragment, type ReactNode, type ScriptHTMLAttributes, useContext, useEffect, useSyncExternalStore } from 'react'
import { setTheme, startTheme, themeCode, themeNames, themeNow, type ThemeOptions, type ThemeState, watchTheme } from '../theme.js'

export type { Attribute, ThemeOptions } from '../theme.js'
export interface ThemeProviderProps extends ThemeOptions {
  children?: ReactNode
  /** The policy of the page already accepts the script, so this is only for another host. */
  nonce?: string | undefined
  scriptProps?: (ScriptHTMLAttributes<HTMLScriptElement> & Record<`data-${string}`, unknown>) | undefined
}
export interface UseThemeProps extends Partial<ThemeState> {
  themes: string[]
  forcedTheme?: string | undefined
  setTheme: typeof setTheme
}
const unknown: ThemeState = { theme: undefined, resolvedTheme: undefined, systemTheme: undefined }
const Options = createContext<ThemeOptions | undefined>(undefined)

/** Around the page, in the first layout. The HTML already opens with the right colors. */
export function ThemeProvider({ children, nonce, scriptProps, ...options }: ThemeProviderProps): ReactNode {
  // Only the outer one decides.
  const outer = useContext(Options)
  const key = JSON.stringify(options)
  useEffect(() => {
    if (!outer) startTheme(JSON.parse(key) as ThemeOptions)
  }, [outer, key])
  if (outer) return createElement(Fragment, null, children)
  return createElement(
    Options.Provider,
    { value: options },
    createElement('script', { ...scriptProps, ...(nonce && { nonce: typeof document === 'undefined' ? nonce : '' }), suppressHydrationWarning: true, dangerouslySetInnerHTML: { __html: themeCode(options) } }),
    children,
  )
}
/** theme is undefined on the server and in the first drawing, because only the browser knows the choice. */
export function useTheme(): UseThemeProps {
  const options = useContext(Options)
  const state = useSyncExternalStore(watchTheme, themeNow, () => unknown)
  return { ...state, themes: themeNames(options), forcedTheme: options?.forcedTheme, setTheme }
}
