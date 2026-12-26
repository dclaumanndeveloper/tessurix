import { createElement, type CSSProperties, type ReactNode, useEffect, useRef } from 'react'
import { showQueryTools, type ToolsPosition } from '../query-tools.js'
import { type QueryClient, useQueryClient } from './query.js'

const off = process.env.NODE_ENV !== 'development'
export interface DevtoolsOptions {
  initialIsOpen?: boolean | undefined
  buttonPosition?: ToolsPosition | 'relative' | undefined
  client?: QueryClient | undefined
  /** Options of the original panel that change nothing here. */
  position?: 'top' | 'bottom' | 'left' | 'right' | undefined
  errorTypes?: unknown[] | undefined
  styleNonce?: string | undefined
  shadowDOMTarget?: ShadowRoot | undefined
  hideDisabledQueries?: boolean | undefined
  theme?: 'light' | 'dark' | 'system' | undefined
}
export interface DevtoolsPanelOptions extends Omit<DevtoolsOptions, 'initialIsOpen' | 'buttonPosition' | 'position'> {
  style?: CSSProperties | undefined
  onClose?: (() => unknown) | undefined
}
function Tools({ client: own, initialIsOpen, buttonPosition }: DevtoolsOptions): ReactNode {
  const client = useQueryClient(own)
  useEffect(() => showQueryTools(client, { open: initialIsOpen, position: buttonPosition === 'relative' ? undefined : buttonPosition }), [client])
  return null
}
function Panel({ client: own, style, onClose }: DevtoolsPanelOptions): ReactNode {
  const client = useQueryClient(own)
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  const closes = !!onClose
  useEffect(() => (box.current ? showQueryTools(client, { inside: box.current, onClose: closes ? () => void close.current?.() : undefined }) : undefined), [client, closes])
  return createElement('div', { ref: box, style: { height: 500, ...style } })
}
const nothing = (): ReactNode => null
/** The queries of the page, only in development. */
export const ReactQueryDevtools: (options: DevtoolsOptions) => ReactNode = off ? nothing : Tools
export const ReactQueryDevtoolsPanel: (options: DevtoolsPanelOptions) => ReactNode = off ? nothing : Panel
