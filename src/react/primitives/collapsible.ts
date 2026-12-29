import { createElement, useEffect, useLayoutEffect, useRef } from 'react'
import { attribute, el, type Of, on, part, type Part, parts, Presence, type Props, useControlled, useId, useRefs } from './base.js'

const [provide, useCollapsible] = /* @__PURE__ */ parts<{ id: string; open: boolean; disabled: boolean | undefined; toggle: () => void }>('Collapsible')
const stateOf = (open: boolean) => (open ? 'open' : 'closed')

export interface CollapsibleProps extends Of<'div'> {
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  disabled?: boolean | undefined
  onOpenChange?(open: boolean): void
}
export const Collapsible: Part<CollapsibleProps> = /* @__PURE__ */ part('Collapsible', ({ open: given, defaultOpen = false, disabled, onOpenChange, ...props }) => {
  const [open, setOpen] = useControlled(given, defaultOpen, onOpenChange)
  return provide({ id: useId(), open, disabled, toggle: () => setOpen((before) => !before) }, el('div', { 'data-state': stateOf(open), 'data-disabled': attribute(disabled), ...props }))
})
export type CollapsibleTriggerProps = Of<'button'>
export const CollapsibleTrigger: Part<CollapsibleTriggerProps> = /* @__PURE__ */ part('CollapsibleTrigger', (props) => {
  const { id, open, disabled, toggle } = useCollapsible('CollapsibleTrigger')
  return el('button', {
    type: 'button',
    'aria-controls': open ? id : undefined,
    'aria-expanded': open,
    'data-state': stateOf(open),
    'data-disabled': attribute(disabled),
    disabled,
    ...props,
    onClick: on(props.onClick, toggle),
  })
})
const sizes = { height: '--radix-collapsible-content-height', width: '--radix-collapsible-content-width' } as const
const Panel = ({ present, children, ...props }: Props) => {
  const { id, open, disabled } = useCollapsible('CollapsibleContent')
  const node = useRef<HTMLElement>(null)
  // The one that is open from the start does not play its entrance.
  const still = useRef(open || present)
  const first = useRef<{ transitionDuration: string; animationName: string } | undefined>(undefined)
  useEffect(() => {
    const frame = requestAnimationFrame(() => void (still.current = false))
    return () => {
      cancelAnimationFrame(frame)
      still.current = true
    }
  }, [])
  // The CSS animates to these sizes, so they are measured without the animation, before the browser draws.
  useLayoutEffect(() => {
    const style = node.current?.style
    if (!node.current || !style || !present) return
    first.current ??= { transitionDuration: style.transitionDuration, animationName: style.animationName }
    style.transitionDuration = '0s'
    style.animationName = 'none'
    const size = node.current.getBoundingClientRect()
    for (const side of ['height', 'width'] as const) if (props.style?.[sizes[side]] === undefined) style.setProperty(sizes[side], size[side] + 'px')
    if (!still.current) Object.assign(style, first.current)
  }, [open, present])
  return el('div', { 'data-state': stateOf(open), 'data-disabled': attribute(disabled), id, hidden: !present, ...props, ref: useRefs(props.ref, node), children: present && children })
}
export interface CollapsibleContentProps extends Of<'div'> {
  forceMount?: true | undefined
}
export const CollapsibleContent: Part<CollapsibleContentProps> = /* @__PURE__ */ part('CollapsibleContent', ({ forceMount, ...props }) => {
  const { open } = useCollapsible('CollapsibleContent')
  return createElement(Presence, { present: forceMount || open, children: ({ present }) => createElement(Panel, { ...props, present }) })
})
export { Collapsible as Root, CollapsibleContent as Content, CollapsibleTrigger as Trigger }
