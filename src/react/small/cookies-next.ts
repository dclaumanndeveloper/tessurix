// The hooks of cookies-next.
import { createContext, createElement, useContext, useEffect, useMemo, useState, type FC, type ReactNode } from 'react'
import { deleteCookie, getCookie, getCookies, hasCookie, revalidateCookies, setCookie, type CookieValueTypes, type OptionsType, type TmpCookiesObj } from '../../small/cookies-next-client.js'
import { stringify } from '../../small/cookies-next-common.js'

export interface PollingOptions {
  enabled?: boolean
  intervalMs?: number
}
interface Shared {
  jar: TmpCookiesObj
  change: (update: (jar: TmpCookiesObj) => TmpCookiesObj) => void
}
const Context = /* @__PURE__ */ createContext<Shared | null>(null)

/** Looks at the cookies from time to time, for the ones that other code writes. */
export function useCookiesPolling(onChange: (newCookies: TmpCookiesObj | undefined) => void, { intervalMs = 1000, enabled = false }: PollingOptions = {}): void {
  useEffect(() => {
    if (!enabled) return
    const before = getCookies()
    const timer = setInterval(() => revalidateCookies(onChange, before), intervalMs)
    return () => clearInterval(timer)
  }, [onChange, intervalMs, enabled])
}
export const CookiesNextProvider: FC<{ children: ReactNode; pollingOptions?: PollingOptions }> = ({ children, pollingOptions }) => {
  const [jar, change] = useState<TmpCookiesObj>({})
  useEffect(() => change(getCookies() ?? {}), [])
  // The jar of the last drawing is the one to compare with.
  useCookiesPolling((next) => next && change(next), pollingOptions)
  const value = useMemo(() => ({ jar, change }), [jar])
  return createElement(Context.Provider, { value }, children)
}

const nothing = () => undefined
/** The functions do nothing until the component is in the page, so the HTML of the server is the same. */
function useWhenMounted<T>(fn: T): T {
  const [isMounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return isMounted ? fn : (nothing as T)
}
export const useGetCookies = (): typeof getCookies => useWhenMounted(getCookies)
export const useGetCookie = (): typeof getCookie => useWhenMounted(getCookie)
export const useHasCookie = (): typeof hasCookie => useWhenMounted(hasCookie)
export const useSetCookie = (): typeof setCookie => useWhenMounted(setCookie)
export const useDeleteCookie = (): typeof deleteCookie => useWhenMounted(deleteCookie)
export const useCookiesNext = () => useWhenMounted(all)
const all = { getCookies, getCookie, hasCookie, setCookie, deleteCookie }

function useShared(): Shared {
  const shared = useContext(Context)
  if (!shared) throw Error('useCookieContext must be used within a CookieProvider')
  return shared
}
export const useReactiveGetCookies = (): (() => TmpCookiesObj | undefined) => {
  const { jar } = useShared()
  return () => jar
}
export const useReactiveGetCookie = (): ((key: string) => CookieValueTypes) => {
  const { jar } = useShared()
  return (key) => jar[key]
}
export const useReactiveHasCookie = (): ((key: string) => boolean) => {
  const { jar } = useShared()
  return (key) => Object.hasOwn(jar, key)
}
export const useReactiveSetCookie = (): ((key: string, data: unknown, options?: OptionsType) => void) => {
  const { change } = useShared()
  return (key, data, options) => {
    change((before) => ({ ...before, [key]: encodeURIComponent(stringify(data)) }))
    setCookie(key, data, options)
  }
}
export const useReactiveDeleteCookie = (): ((key: string, options?: OptionsType) => void) => {
  const { change } = useShared()
  return (key, options) => {
    change((before) => {
      const { [key]: _gone, ...rest } = before
      return rest
    })
    deleteCookie(key, options)
  }
}
export const useRevalidateCookiesState = (): (() => void) => {
  const { jar, change } = useShared()
  return () => revalidateCookies((next) => next && change(() => next), jar)
}
export const useReactiveCookiesNext = () => ({
  getCookies: useReactiveGetCookies(),
  getCookie: useReactiveGetCookie(),
  hasCookie: useReactiveHasCookie(),
  setCookie: useReactiveSetCookie(),
  deleteCookie: useReactiveDeleteCookie(),
  revalidateCookiesState: useRevalidateCookiesState(),
})
