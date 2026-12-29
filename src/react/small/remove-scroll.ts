// Only what is inside of it scrolls, and not the page: the component of the react-remove-scroll package.
import { Children, type ComponentProps, cloneElement, createElement, type CSSProperties, type ElementType, type ReactElement, type ReactNode, type Ref, type RefObject, useEffect, useId, useRef } from 'react'
import { useScrollLock } from '../primitives/modal.js'

// biome-ignore lint/suspicious/noExplicitAny: a ref of any element.
type Shard = RefObject<any> | HTMLElement
interface Own extends Omit<ComponentProps<'div'>, 'children' | 'ref' | 'inert'> {
  ref?: Ref<HTMLElement> | undefined
  noRelative?: boolean | undefined
  noIsolation?: boolean | undefined
  /** The pointer reaches only what is inside. */
  inert?: boolean | undefined
  allowPinchZoom?: boolean | undefined
  enabled?: boolean | undefined
  removeScrollBar?: boolean | undefined
  className?: string | undefined
  style?: CSSProperties | undefined
  /** Other elements that also scroll. */
  shards?: Shard[] | undefined
  as?: string | ElementType | undefined
  gapMode?: 'padding' | 'margin' | undefined
}
export type IRemoveScrollProps = Own & ({ forwardProps: true; children: ReactElement } | { forwardProps?: false | undefined; children?: ReactNode })

function Lock({ forwardProps, children, className, removeScrollBar = true, enabled = true, shards, noRelative = false, noIsolation = false, inert = false, allowPinchZoom = false, as: Tag = 'div', gapMode = 'margin', ref, ...rest }: IRemoveScrollProps): ReactElement {
  const box = useRef<HTMLElement>(null)
  const boxes = () => [box.current, ...(shards ?? []).map((shard) => ('current' in shard ? (shard.current as HTMLElement | null) : shard))]
  const marks = useScrollLock(boxes, { active: enabled, gap: removeScrollBar && gapMode, still: noRelative, pinch: allowPinchZoom, loose: noIsolation })
  const id = useId().replace(/\W/g, '')
  const only = enabled && inert
  useEffect(() => {
    if (!only) return
    const [blocked, allowed] = ['block-interactivity-' + id, 'allow-interactivity-' + id]
    const inside = boxes().filter((node) => node !== null)
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`.${blocked}{pointer-events:none}.${allowed}{pointer-events:all}`)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    document.body.classList.add(blocked)
    for (const node of inside) node.classList.add(allowed)
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet)
      document.body.classList.remove(blocked)
      for (const node of inside) node.classList.remove(allowed)
    }
  }, [only, id, shards])
  const props = {
    ...rest,
    ...(enabled && marks),
    ref(node: HTMLElement | null) {
      box.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
  }
  return forwardProps ? cloneElement(Children.only(children) as ReactElement<object>, props) : createElement(Tag, { ...props, className }, children)
}
export const RemoveScroll: typeof Lock & { classNames: { fullWidth: string; zeroRight: string } } = /* @__PURE__ */ Object.assign(Lock, { classNames: { fullWidth: 'width-before-scroll-bar', zeroRight: 'right-scroll-bar-position' } })
