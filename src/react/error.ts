import { Component, createElement, startTransition, Suspense, type ComponentType, type ReactNode } from 'react'
import { navigate } from '../runtime.js'
import { Head } from './head.js'

export interface ErrorInfo {
  /** What was thrown. In JavaScript it may be anything. */
  error: unknown
  /** Loads the data of the page again and draws the children again. */
  retry: () => void
  /** Draws the children again with the data that is already there. */
  reset: () => void
}
type Failure = { error: unknown } | undefined
interface Props {
  own: Record<string, unknown>
  view: (props: Record<string, unknown>, info: ErrorInfo) => ReactNode
  children?: ReactNode
}
function Fallback({ own, view, info }: Omit<Props, 'children'> & { info: ErrorInfo }) {
  return view(own, info)
}
class Boundary extends Component<Props, { failure: Failure }> {
  override state: { failure: Failure } = { failure: undefined }
  static getDerivedStateFromError = (error: unknown) => ({ failure: { error } })
  reset = () => startTransition(() => this.setState({ failure: undefined }))
  // Another page, or the same one with new data, starts without the error.
  moved = () => this.state.failure && this.reset()
  override componentDidMount() {
    document.addEventListener('tessurix:navigated', this.moved)
  }
  override componentWillUnmount() {
    document.removeEventListener('tessurix:navigated', this.moved)
  }
  override render() {
    const { own, view, children } = this.props
    const { failure } = this.state
    if (failure) return createElement(Fallback, { own, view, info: { error: failure.error, retry: () => navigate(), reset: this.reset } })
    // When the children fail on the server, the browser draws them, and the boundary sees the error.
    return createElement(Suspense, { fallback: null }, children)
  }
}
/** Makes a component that shows the fallback when its children throw while they are drawn. */
export function catchError<P extends object>(fallback: (props: P, info: ErrorInfo) => ReactNode): ComponentType<P & { children?: ReactNode }> {
  return function CatchError({ children, ...own }) {
    return createElement(Boundary, { own, view: fallback as unknown as Props['view'] }, children)
  }
}
const messages: Record<number, string> = { 400: 'Bad Request', 404: 'This page could not be found', 405: 'Method Not Allowed', 500: 'Internal Server Error' }
export interface StatusPageProps {
  statusCode?: number | undefined
  /** Text in the place of the one of the status. */
  title?: string | undefined
}
/** Page with a status and its text. */
export function StatusPage({ statusCode, title }: StatusPageProps): ReactNode {
  const text = title ?? messages[statusCode ?? 0] ?? 'An unexpected error has occurred'
  const center = { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1.25rem', fontFamily: 'system-ui, sans-serif' }
  return createElement(
    'main',
    { style: center },
    createElement(Head, null, createElement('title', null, (statusCode ? statusCode + ': ' : '') + text)),
    statusCode ? createElement('h1', { style: { margin: 0, fontSize: '1.5rem' } }, statusCode) : null,
    createElement('p', { style: { margin: 0 } }, text + '.'),
  )
}
StatusPage.getInitialProps = ({ res, err }: { res?: { statusCode: number } | undefined; err?: { statusCode?: number } | null | undefined }): StatusPageProps => ({ statusCode: res?.statusCode ?? err?.statusCode ?? 404 })
