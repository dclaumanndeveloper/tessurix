import {
  createElement,
  type Component,
  type ExoticComponent,
  type FunctionComponent,
  type JSX as ReactJSX,
  type Key,
  type ReactElement,
  type ReactNode,
} from 'react'
import {createRoot} from 'react-dom/client'
import {h,type Child,type Binding} from './runtime.js'

// The server sends the fallback. Only this container belongs to the external renderer.
export function reactView(render:()=>ReactNode,fallback?:Child,updates?:Binding){
 return h('div',{class:'tx-interop',ref:(el:HTMLElement)=>{
 const root=createRoot(el)
 const draw=()=>root.render(render())
 const off=updates?.subscribe(draw)
 if(!updates)draw()
 return ()=>{off?.();root.unmount()}
 }},fallback)
}

type VariadicProps<P> = Omit<P, 'children'> & { key?: Key | null; children?: ReactNode }

export function react<K extends keyof ReactJSX.IntrinsicElements>(
  type: K,
  props?: (ReactJSX.IntrinsicElements[K] & { key?: Key | null }) | null,
  ...children: ReactNode[]
): ReactElement
export function react<P extends object>(
  type: abstract new (props: P) => Component<P>,
  props?: VariadicProps<P> | null,
  ...children: ReactNode[]
): ReactElement
export function react<P extends object>(
  type: FunctionComponent<P> | ExoticComponent<P>,
  props?: VariadicProps<P> | null,
  ...children: ReactNode[]
): ReactElement
export function react(
  type: unknown,
  props?: Record<string, unknown> | null,
  ...children: ReactNode[]
): ReactElement {
  // Single boundary cast bridging React 19 createElement and Recharts v2 class defaultProps.
  return createElement(type as Parameters<typeof createElement>[0], props ?? null, ...children)
}

