// Lines of a title with the same width: the component of the react-wrap-balancer package. The browsers of today do it with one line of CSS.
import { type Context, type ComponentPropsWithoutRef, createContext, createElement, type ElementType, Fragment, type HTMLAttributes, type ReactElement, type ReactNode, type Ref, useContext, useId, useLayoutEffect, useRef } from 'react'

export interface BalancerOwnProps<T extends ElementType = ElementType> extends HTMLAttributes<HTMLElement> {
  as?: T | undefined
  /** From 0, the width of the browser, to 1, the smallest one. */
  ratio?: number | undefined
  /** With false, it measures even where the CSS exists. */
  preferNative?: boolean | undefined
  nonce?: string | undefined
}
type BalancerProps<T extends ElementType> = BalancerOwnProps<T> & Omit<ComponentPropsWithoutRef<T>, keyof BalancerOwnProps> & { ref?: Ref<unknown> }
type Box = HTMLElement & { __wrap_o?: ResizeObserver | undefined }
type Relayout = (id: string | number, ratio: number, wrapper?: Box | null) => void
declare global {
  interface Window {
    __wrap_b: Relayout
    __wrap_n?: number
  }
}
// It also goes to the page as text, to run before React: it uses nothing from outside.
const relayout: Relayout = (id, ratio, wrapper) => {
  const box = wrapper || document.querySelector<Box>(`[data-br="${id}"]`)
  const parent = box?.parentElement
  if (!box || !parent) return
  const { style } = box
  style.maxWidth = ''
  const { clientWidth: width, clientHeight: height } = parent
  if (width) {
    let low = width / 2 - 0.25
    let high = width + 0.5
    style.maxWidth = low + 'px'
    low = Math.max(box.scrollWidth, low)
    while (low + 1 < high) {
      const middle = Math.round((low + high) / 2)
      style.maxWidth = middle + 'px'
      if (parent.clientHeight === height) high = middle
      else low = middle
    }
    style.maxWidth = high * ratio + width * (1 - ratio) + 'px'
  }
  if (!box.__wrap_o) {
    box.__wrap_o = new ResizeObserver(() => self.__wrap_b(0, Number(box.dataset.brr), box))
    box.__wrap_o.observe(parent)
  }
}
const code = () => `self.__wrap_n=self.__wrap_n||(self.CSS&&CSS.supports("text-wrap","balance")?1:2);self.__wrap_b=${relayout};`
const script = (nonce: string | undefined, text: string) => createElement('script', { suppressHydrationWarning: true, nonce, dangerouslySetInnerHTML: { __html: text } })
const Around: Context<{ preferNative: boolean; provided: boolean }> = /* @__PURE__ */ createContext<{ preferNative: boolean; provided: boolean }>({ preferNative: true, provided: false })
const useLayout: typeof useLayoutEffect = typeof window === 'undefined' ? () => {} : useLayoutEffect

/** The script goes to the page only once. */
export function Provider({ preferNative = true, nonce, children }: { preferNative?: boolean | undefined; nonce?: string | undefined; children?: ReactNode }): ReactElement {
  return createElement(Around.Provider, { value: { preferNative, provided: true } }, script(nonce, code()), children)
}
export function Balancer<T extends ElementType = 'span'>({ ratio = 1, preferNative, nonce, children, as, ref, ...props }: BalancerProps<T>): ReactElement {
  const id = useId()
  const box = useRef<Box>(null)
  const around = useContext(Around)
  const native = preferNative ?? around.preferNative
  const idle = () => native && (self.__wrap_n ??= CSS.supports('text-wrap', 'balance') ? 1 : 2) === 1
  useLayout(() => {
    if (idle() || !box.current) return
    self.__wrap_b = relayout
    relayout(0, ratio, box.current)
  }, [children, native, ratio])
  useLayout(() => {
    const node = box.current
    if (idle() || !node) return
    return () => {
      node.__wrap_o?.disconnect()
      node.__wrap_o = undefined
    }
  }, [native])
  const place = (node: Box | null) => {
    box.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }
  return createElement(
    Fragment,
    null,
    createElement(
      (as ?? 'span') as ElementType,
      { ...props, 'data-br': id, 'data-brr': ratio, ref: place, style: { display: 'inline-block', verticalAlign: 'top', textDecoration: 'inherit', textWrap: native ? 'balance' : 'initial' }, suppressHydrationWarning: true },
      children,
    ),
    script(nonce, `${around.provided ? '' : code()}${native ? 'self.__wrap_n!=1&&' : ''}self.__wrap_b("${id}",${ratio})`),
  )
}
export { Balancer as default }
