// What the components share: an element that can lend its props to its child, a value that the page may control, and an exit with animation.
import {
  Children, cloneElement, type ComponentPropsWithRef, createContext, createElement, Fragment, type ForwardRefExoticComponent, type FunctionComponent, isValidElement, type JSX, type ReactElement, type ReactNode, type Ref,
  useCallback, useContext, useEffect, useId as useReactId, useInsertionEffect, useLayoutEffect, useRef, useState, useSyncExternalStore,
} from 'react'
import { flushSync as flush } from 'react-dom'

// biome-ignore lint/suspicious/noExplicitAny: the props of any element
type Any = any
export type Props = Record<string, Any>
export type Tag = keyof JSX.IntrinsicElements
/** The props of an element. With asChild, they go to the only child, and no element is created. */
export type Of<T extends Tag> = ComponentPropsWithRef<T> & { asChild?: boolean | undefined }
export type Direction = 'ltr' | 'rtl'
export type Orientation = 'horizontal' | 'vertical'

/** A function that takes its ref with the other props, with the type that React.ElementRef<typeof Part> knows. */
export type Part<P> = ForwardRefExoticComponent<P>
/** Gives the component its name in the errors and in the tools of React. */
export const part = <P>(name: string, draw: (props: P) => ReactNode): Part<P> => Object.assign(draw as unknown as Part<P>, { displayName: name })

export const attribute = (is: unknown) => (is ? '' : undefined)

/** The handler of the page runs first, and event.preventDefault() in it stops the other one. */
export const on =
  <E>(theirs: ((event: E) => void) | undefined, own: (event: E) => void, always = false) =>
  (event: E): void => {
    theirs?.(event)
    if (always || !(event as { defaultPrevented?: boolean }).defaultPrevented) own(event)
  }

type AnyRef<T> = Ref<T> | undefined
/** One ref for all of them. */
export function useRefs<T>(...refs: AnyRef<T>[]): (node: T | null) => () => void {
  return useCallback((node: T | null) => {
    const undo = refs.map((ref) => {
      if (typeof ref === 'function') return ref(node)
      if (ref) ref.current = node
      return undefined
    })
    return () => {
      for (const [i, ref] of refs.entries()) {
        const end = undo[i]
        if (typeof end === 'function') end()
        else if (typeof ref === 'function') ref(null)
        else if (ref) ref.current = null
      }
    }
  }, refs)
}

// ---------- asChild ----------
const words = (...values: unknown[]) => [...new Set(values.flatMap((value) => (typeof value === 'string' ? value.trim().split(/\s+/) : [])).filter(Boolean))].join(' ') || undefined
/** The props of the component and the ones of the child. The child wins, and handlers, classes and styles add up. */
export function merge(own: Props, child: Props): Props {
  const all: Props = { ...own, ...child }
  for (const [name, theirs] of Object.entries(child)) {
    const mine = own[name]
    if (/^on[A-Z]/.test(name)) {
      if (mine && theirs)
        all[name] = (...args: unknown[]) => {
          const answer = theirs(...args)
          mine(...args)
          return answer
        }
      else all[name] = theirs || mine
    } else if (name === 'style') all[name] = { ...mine, ...theirs }
    else if (name === 'className') all[name] = [mine, theirs].filter(Boolean).join(' ')
    else if (name === 'aria-describedby') all[name] = words(theirs, mine)
  }
  return all
}
const mark = Symbol.for('radix.slottable')
const isSlottable = (child: unknown): child is ReactElement<Props> => isValidElement(child) && typeof child.type === 'function' && (child.type as Any).__radixId === mark

export type SlotProps = ComponentPropsWithRef<'span'> & { children?: ReactNode }
export function createSlot(owner: string): Part<Any> {
  return part<Props>(owner + '.Slot', ({ children, ref, ...own }) => {
    let target: ReactElement<Props> | undefined
    let marked = false
    const inside: ReactNode[] = []
    Children.forEach(children, (child) => {
      if (!isSlottable(child)) return void inside.push(child)
      marked = true
      const view = 'child' in child.props ? child.props.child : child.props.children
      if (isValidElement<Props>(view)) {
        target = view
        inside.push('child' in child.props ? child.props.children(view.props.children) : view.props.children)
      }
    })
    if (target) target = cloneElement(target, undefined, ...inside)
    else if (!marked && Children.count(children) === 1 && isValidElement<Props>(children)) target = children
    const refs = useRefs(ref, target?.props.ref)
    if (!target) {
      if (children || children === 0) throw Error(`${owner} expects ${marked ? 'Slottable to receive ' : ''}a single React element as its child.`)
      return children
    }
    return cloneElement(target, { ...merge(own, target.props), ...(target.type !== Fragment && { ref: ref ? refs : target.props.ref }) })
  })
}
export const Slot: Part<SlotProps> = /* @__PURE__ */ createSlot('Slot')
export function createSlottable(owner: string): FunctionComponent<{ children: ReactNode } | { child: ReactNode; children: (child: ReactNode) => ReactNode }> {
  return Object.assign(part<Any>(owner + '.Slottable', (props) => ('child' in props ? props.children(props.child) : props.children)), { __radixId: mark })
}

/** The element, or its child with asChild. */
export function el(tag: Tag, { asChild, ...props }: Props): ReactElement<Props> {
  return createElement<Props>(asChild ? Slot : (tag as Any), props)
}

// ---------- State ----------
/** The last one that was drawn, always with the same identity. */
export function useLast<A extends unknown[], R>(run: ((...args: A) => R) | undefined): (...args: A) => R | undefined {
  const last = useRef(run)
  useInsertionEffect(() => {
    last.current = run
  })
  return useCallback((...args) => last.current?.(...args), [])
}
export type Change<T> = (next: T | ((before: T) => T)) => void
/** With a value of the page, only the page changes it. */
export function useControlled<T>(value: T | undefined, initial: T, change: ((value: T) => void) | undefined): [T, Change<T>] {
  const [own, setOwn] = useState(initial)
  const before = useRef(own)
  const tell = useLast(change)
  useEffect(() => {
    if (before.current === own) return
    before.current = own
    tell(own)
  }, [own, tell])
  const set = useCallback<Change<T>>(
    (next) => {
      if (value === undefined) return setOwn(next)
      const last = typeof next === 'function' ? (next as (before: T) => T)(value) : next
      if (last !== value) tell(last)
    },
    [value, tell],
  )
  return [value === undefined ? own : value, set]
}
export const useId = (): string => 'radix-' + useReactId()
const never = () => () => {}
/** false on the server and in the first drawing in the browser. */
export const useHydrated = (): boolean => useSyncExternalStore(never, () => true, () => false)

const Directions = /* @__PURE__ */ createContext<Direction | undefined>(undefined)
export interface DirectionProviderProps {
  children?: ReactNode
  dir: Direction
}
export const DirectionProvider: FunctionComponent<DirectionProviderProps> = /* @__PURE__ */ part('DirectionProvider', ({ dir, children }) => createElement(Directions.Provider, { value: dir }, children))
export function useDirection(dir?: Direction): Direction {
  const around = useContext(Directions)
  return dir || around || 'ltr'
}

/** The context of one component, with an error that says what is missing. */
export function parts<T>(root: string): [(value: T, ...children: ReactNode[]) => ReactElement, (name: string) => T] {
  const Context = createContext<T | undefined>(undefined)
  return [
    (value, ...children) => createElement(Context.Provider, { value }, ...children),
    (name) => {
      const value = useContext(Context)
      if (value === undefined) throw Error(`\`${name}\` must be used within \`${root}\``)
      return value
    },
  ]
}

// ---------- Exit with animation ----------
const animation = (style: CSSStyleDeclaration | null) => style?.animationName || 'none'
/** Answers true until the CSS animation of the exit ends. */
export function usePresence(present: boolean): [boolean, (node: HTMLElement | null) => () => void] {
  const [kept, keep] = useState(present)
  const node = useRef<HTMLElement>(null)
  const style = useRef<CSSStyleDeclaration>(null)
  const before = useRef('none')
  useLayoutEffect(() => {
    const now = animation(style.current)
    const element = node.current
    if (present) {
      before.current = now
      keep(true)
    } else if (!element || now === 'none' || now === before.current || style.current?.display === 'none') keep(false)
    else {
      const end = (event: AnimationEvent) => {
        // Now, and not in the next frame, which would show the element once more.
        if (event.target === element && animation(style.current).includes(CSS.escape(event.animationName))) flush(() => keep(false))
      }
      element.addEventListener('animationend', end)
      element.addEventListener('animationcancel', end)
      return () => {
        element.removeEventListener('animationend', end)
        element.removeEventListener('animationcancel', end)
      }
    }
  }, [present])
  const ref = useCallback((element: HTMLElement | null) => {
    node.current = element
    style.current = element && (element.ownerDocument.defaultView ?? window).getComputedStyle(element)
    const start = (event: AnimationEvent) => {
      if (event.target === element) before.current = animation(style.current)
    }
    element?.addEventListener('animationstart', start)
    return () => {
      element?.removeEventListener('animationstart', start)
      node.current = style.current = null
    }
  }, [])
  return [present || kept, ref]
}
export interface PresenceProps {
  present: boolean
  children: ReactElement<Props> | ((state: { present: boolean }) => ReactElement<Props>)
}
/** A child that is a function is always drawn, and decides what to hide. */
export const Presence: FunctionComponent<PresenceProps> = /* @__PURE__ */ part('Presence', ({ present, children }) => {
  const [here, watch] = usePresence(present)
  const view = typeof children === 'function' ? children({ present: here }) : (Children.only(children) as ReactElement<Props>)
  const ref = useRefs(watch, view.props.ref as AnyRef<HTMLElement>)
  return here || typeof children === 'function' ? cloneElement(view, { ref }) : null
})

// ---------- Page ----------
export { flush }
/** The focused element, also inside a shadow root. */
export function focused(near: Element): Element | null {
  const root = near.getRootNode() as Document | ShadowRoot
  return ('activeElement' in root && root.activeElement) || near.ownerDocument.activeElement
}
/** In the order of the page. */
export const inOrder = <T extends Element>(items: Iterable<T>): T[] => [...items].sort((a, b) => (a.compareDocumentPosition(b) & 2 ? 1 : -1))
