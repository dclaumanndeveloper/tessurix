// Shows something else when a component below throws: the names of the react-error-boundary package.
import { Component, type ComponentProps, type ComponentRef, type ComponentType, type Context, createContext, createElement, type ErrorInfo, type ForwardRefExoticComponent, forwardRef, type JSX, type PropsWithChildren, type PropsWithoutRef, type ReactNode, type RefAttributes, useContext, useMemo, useState } from 'react'

// biome-ignore lint/suspicious/noExplicitAny: anything can be thrown, and the versions 4 and 5 give it without a type.
type Thrown = any
export interface FallbackProps {
  error: Thrown
  resetErrorBoundary: (...args: Thrown[]) => void
}
export type ErrorBoundaryContextType = FallbackProps & { didCatch: boolean }
export type OnErrorCallback = (error: Thrown, info: ErrorInfo) => void
type Reset = { reason: 'imperative-api'; args: Thrown[] } | { reason: 'keys'; prev: Thrown[] | undefined; next: Thrown[] | undefined }
type Shared = PropsWithChildren<{
  onError?: OnErrorCallback | undefined
  onReset?: ((details: Reset) => void) | undefined
  /** When one of them changes, it tries again. */
  resetKeys?: Thrown[] | undefined
}>
export type ErrorBoundaryPropsWithFallback = Shared & { fallback: ReactNode; FallbackComponent?: never; fallbackRender?: never }
export type ErrorBoundaryPropsWithComponent = Shared & { fallback?: never; FallbackComponent: ComponentType<FallbackProps>; fallbackRender?: never }
export type ErrorBoundaryPropsWithRender = Shared & { fallback?: never; FallbackComponent?: never; fallbackRender: (props: FallbackProps) => ReactNode }
export type ErrorBoundaryProps = ErrorBoundaryPropsWithFallback | ErrorBoundaryPropsWithComponent | ErrorBoundaryPropsWithRender

export const ErrorBoundaryContext: Context<ErrorBoundaryContextType | null> = /* @__PURE__ */ createContext<ErrorBoundaryContextType | null>(null)
type State = { didCatch: boolean; error: Thrown }
const fine: State = { didCatch: false, error: null }

export class ErrorBoundary extends Component<ErrorBoundaryProps, State> {
  override state: State = fine
  static getDerivedStateFromError(error: Thrown): State {
    return { didCatch: true, error }
  }
  resetErrorBoundary = (...args: Thrown[]): void => {
    if (this.state.didCatch) this.again({ reason: 'imperative-api', args })
  }
  private again(details: Reset) {
    this.props.onReset?.(details)
    this.setState(fine)
  }
  override componentDidCatch(error: Thrown, info: ErrorInfo): void {
    this.props.onError?.(error, info)
  }
  override componentDidUpdate(before: ErrorBoundaryProps, was: State): void {
    const prev = before.resetKeys
    const next = this.props.resetKeys
    const [a, b] = [prev ?? [], next ?? []]
    if (this.state.didCatch && was.didCatch && (a.length !== b.length || a.some((key, index) => !Object.is(key, b[index])))) this.again({ reason: 'keys', prev, next })
  }
  override render(): ReactNode {
    const { props, state, resetErrorBoundary } = this
    const { error, didCatch } = state
    let shown = props.children
    if (didCatch) {
      const given: FallbackProps = { error, resetErrorBoundary }
      if (typeof props.fallbackRender === 'function') shown = props.fallbackRender(given)
      else if (props.FallbackComponent) shown = createElement(props.FallbackComponent, given)
      else if ('fallback' in props) shown = props.fallback
      else throw error
    }
    return createElement(Provider, { didCatch, error, resetErrorBoundary }, shown)
  }
}
function Provider({ children, didCatch, error, resetErrorBoundary }: PropsWithChildren<ErrorBoundaryContextType>) {
  const value = useMemo(() => ({ didCatch, error, resetErrorBoundary }), [didCatch, error, resetErrorBoundary])
  return createElement(ErrorBoundaryContext.Provider, { value }, children)
}
export interface UseErrorBoundaryApi<E = Thrown> {
  error: E | null
  resetBoundary: () => void
  showBoundary: (error: E) => void
}
/** For the errors of an event or of a promise, which React does not see. */
export function useErrorBoundary<E = Thrown>(): UseErrorBoundaryApi<E> {
  const around = useContext(ErrorBoundaryContext)
  if (!around) throw new Error('ErrorBoundaryContext not found')
  const { error, resetErrorBoundary } = around
  const [shown, show] = useState<[E] | null>(null)
  const api = useMemo(
    () => ({
      error: error as E | null,
      resetBoundary() {
        resetErrorBoundary()
        show(null)
      },
      showBoundary: (error: E) => show([error]),
    }),
    [error, resetErrorBoundary],
  )
  if (shown) throw shown[0]
  return api
}
export function getErrorMessage(thrown: unknown): string | undefined {
  const text = typeof thrown === 'object' ? (thrown as { message?: unknown } | null)?.message : thrown
  return typeof text === 'string' ? text : undefined
}
export function withErrorBoundary<T extends ComponentType<Thrown>>(Inner: T, props: ErrorBoundaryProps): ForwardRefExoticComponent<PropsWithoutRef<JSX.LibraryManagedAttributes<T, ComponentProps<T>>> & RefAttributes<ComponentRef<T>>> {
  const Outer = forwardRef<unknown, object>((own, ref) => createElement(ErrorBoundary, props, createElement(Inner as ComponentType<Thrown>, { ...own, ref })))
  Outer.displayName = `withErrorBoundary(${Inner.displayName || Inner.name || 'Unknown'})`
  return Outer as never
}
