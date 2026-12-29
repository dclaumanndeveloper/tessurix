// The hooks and the components of react-cookie.
import { createContext, createElement, forwardRef, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useState, type ComponentType, type FC, type ReactNode, type Ref } from 'react'
import Cookies, { type Cookie, type CookieGetOptions, type CookieSetOptions } from '../../small/universal-cookie.js'

export { Cookies }
export interface ReactCookieProps {
  cookies?: Cookies
  defaultSetOptions?: CookieSetOptions | undefined
  allCookies?: { [name: string]: Cookie }
  // biome-ignore lint/suspicious/noExplicitAny: the type of the package.
  children?: any
  // biome-ignore lint/suspicious/noExplicitAny: the same.
  ref?: any
}
const Context = /* @__PURE__ */ createContext<Cookies | null>(null)
let outside: Cookies | undefined
/** Without a <CookiesProvider>, all share one, as in the version 7. The version 8 throws an error. */
const useShared = (): Cookies => {
  const given = useContext(Context)
  if (given) return given
  outside ??= new Cookies()
  return outside
}
const useEffectBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect

export const CookiesProvider: FC<ReactCookieProps> = ({ cookies, defaultSetOptions, children }) => {
  const value = useMemo(() => cookies || new Cookies(undefined, defaultSetOptions), [cookies, defaultSetOptions])
  return createElement(Context.Provider, { value }, children as ReactNode)
}

/** With names, the component is only drawn again when one of them changes. */
export function useCookies<T extends string, U = { [K in T]?: Cookie }>(dependencies?: T[], options?: CookieGetOptions): [U, (name: T, value: Cookie, options?: CookieSetOptions) => void, (name: T, options?: CookieSetOptions) => void, () => void] {
  const cookies = useShared()
  const read = () => cookies.getAll({ doNotUpdate: true, ...options })
  const [all, setAll] = useState<Record<string, Cookie>>(read)
  useEffectBeforePaint(() => {
    const onChange = () => {
      const next = read()
      if (!dependencies || dependencies.some((name) => next[name] !== all[name])) setAll(next)
    }
    cookies.addChangeListener(onChange)
    return () => cookies.removeChangeListener(onChange)
  }, [cookies, all])
  const actions = useMemo(() => [cookies.set.bind(cookies), cookies.remove.bind(cookies), cookies.update] as const, [cookies])
  return [all as U, ...actions]
}

const skipped = new Set(['name', 'length', 'prototype', 'caller', 'callee', 'arguments', 'arity', '$$typeof', 'render', 'compare', 'type', 'childContextTypes', 'contextType', 'contextTypes', 'defaultProps', 'displayName', 'getDefaultProps', 'getDerivedStateFromError', 'getDerivedStateFromProps', 'mixins', 'propTypes', 'WrappedComponent'])
/** Gives the component the props cookies and allCookies. */
export function withCookies<T extends ReactCookieProps>(Wrapped: ComponentType<T>): ComponentType<Omit<T, keyof ReactCookieProps>> {
  const Inner = ({ innerRef, cookies, ...props }: { innerRef: Ref<unknown>; cookies: Cookies }) => {
    const [, redraw] = useReducer((count: number) => count + 1, 0)
    useEffect(() => {
      cookies.addChangeListener(redraw)
      return () => cookies.removeChangeListener(redraw)
    }, [cookies])
    return createElement(Wrapped as ComponentType<object>, { ...props, ...(innerRef ? { ref: innerRef } : undefined), cookies, allCookies: cookies.getAll({ doNotUpdate: true }) } as object)
  }
  const Outer = forwardRef((props, innerRef) => createElement(Inner, { cookies: useShared(), ...props, innerRef }))
  const statics: Record<string, unknown> = {}
  for (const key of Object.getOwnPropertyNames(Wrapped)) if (!skipped.has(key)) statics[key] = (Wrapped as unknown as Record<string, unknown>)[key]
  return Object.assign(Outer, statics, { displayName: `withCookies(${Wrapped.displayName || Wrapped.name})`, WrappedComponent: Wrapped }) as unknown as ComponentType<Omit<T, keyof ReactCookieProps>>
}
