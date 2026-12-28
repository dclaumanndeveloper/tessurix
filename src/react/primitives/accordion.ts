import { createElement, type KeyboardEvent, type Ref, useEffect, useRef, useState } from 'react'
import { attribute, type Direction, el, inOrder, type Of, on, type Orientation, part, type Part, parts, useControlled, useDirection, useId, useRefs } from './base.js'
import { Collapsible, CollapsibleContent, type CollapsibleContentProps, type CollapsibleProps, CollapsibleTrigger, type CollapsibleTriggerProps } from './collapsible.js'

interface State {
  value: string[]
  set: (item: string, open: boolean) => void
  /** The open one can be closed. */
  closes: boolean
  disabled: boolean | undefined
  orientation: Orientation
  triggers: Set<HTMLElement>
}
const [provide, useAccordion] = /* @__PURE__ */ parts<State>('Accordion')
const [provideItem, useItem] = /* @__PURE__ */ parts<{ open: boolean; disabled: boolean | undefined; trigger: string }>('AccordionItem')

interface Shared extends Omit<Of<'div'>, 'defaultValue' | 'dir'> {
  disabled?: boolean | undefined
  dir?: Direction | undefined
  orientation?: Orientation | undefined
}
export interface AccordionSingleProps extends Shared {
  type: 'single'
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?(value: string): void
  /** A click closes the open one. */
  collapsible?: boolean | undefined
}
export interface AccordionMultipleProps extends Shared {
  type: 'multiple'
  value?: string[] | undefined
  defaultValue?: string[] | undefined
  onValueChange?(value: string[]): void
}
export const Accordion: Part<AccordionSingleProps | AccordionMultipleProps> = /* @__PURE__ */ part('Accordion', (given) => {
  const { type, value: now, defaultValue, onValueChange, collapsible = false, disabled, dir, orientation = 'vertical', ...props } = given as AccordionSingleProps
  const many = (type as string) === 'multiple'
  const [value, setValue] = useControlled<string | string[]>(now, defaultValue ?? (many ? [] : ''), onValueChange as ((value: string | string[]) => void) | undefined)
  const [triggers] = useState(() => new Set<HTMLElement>())
  const rtl = useDirection(dir) === 'rtl'
  const set = (item: string, open: boolean) => {
    if (many) setValue((before) => (open ? [...before, item] : (before as string[]).filter((one) => one !== item)))
    else if (open || collapsible) setValue(open ? item : '')
  }
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!/^(Home|End|Arrow(Up|Down|Left|Right))$/.test(event.key)) return
    const line = inOrder(triggers).filter((node) => !(node as HTMLButtonElement).disabled)
    const at = line.indexOf(event.target as HTMLElement)
    if (at < 0) return
    event.preventDefault()
    const steps: Record<string, number> = orientation === 'vertical' ? { ArrowDown: 1, ArrowUp: -1 } : { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? line.length - 1 : (at + (steps[event.key] ?? 0) + line.length) % line.length
    line[next]?.focus()
  }
  return provide(
    { value: many ? (value as string[]) : value ? [value as string] : [], set, closes: many || collapsible, disabled, orientation, triggers },
    el('div', { ...props, 'data-orientation': orientation, onKeyDown: disabled ? undefined : on(props.onKeyDown, move) }),
  )
})
const dataOf = (orientation: Orientation, open: boolean) => ({ 'data-orientation': orientation, 'data-state': open ? 'open' : 'closed' })

export interface AccordionItemProps extends Omit<CollapsibleProps, 'open' | 'defaultOpen' | 'onOpenChange'> {
  value: string
}
export const AccordionItem: Part<AccordionItemProps> = /* @__PURE__ */ part('AccordionItem', ({ value, ...props }) => {
  const { orientation, set, ...all } = useAccordion('AccordionItem')
  const open = all.value.includes(value)
  const disabled = all.disabled || props.disabled
  return provideItem({ open, disabled, trigger: useId() }, createElement(Collapsible, { ...dataOf(orientation, open), ...props, disabled, open, onOpenChange: (next) => set(value, next) }))
})
export type AccordionHeaderProps = Of<'h3'>
export const AccordionHeader: Part<AccordionHeaderProps> = /* @__PURE__ */ part('AccordionHeader', (props) => {
  const { open, disabled } = useItem('AccordionHeader')
  return el('h3', { ...dataOf(useAccordion('AccordionHeader').orientation, open), 'data-disabled': attribute(disabled), ...props })
})
export type AccordionTriggerProps = CollapsibleTriggerProps
export const AccordionTrigger: Part<AccordionTriggerProps> = /* @__PURE__ */ part('AccordionTrigger', (props) => {
  const { orientation, closes, triggers } = useAccordion('AccordionTrigger')
  const { open, trigger } = useItem('AccordionTrigger')
  const node = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const element = node.current
    if (!element) return
    triggers.add(element)
    return () => void triggers.delete(element)
  }, [triggers])
  return createElement(CollapsibleTrigger, {
    'data-radix-collection-item': '',
    'aria-disabled': (open && !closes) || undefined,
    'data-orientation': orientation,
    id: trigger,
    ...props,
    ref: useRefs(props.ref as Ref<HTMLButtonElement>, node),
  } as CollapsibleTriggerProps)
})
export type AccordionContentProps = CollapsibleContentProps
export const AccordionContent: Part<AccordionContentProps> = /* @__PURE__ */ part('AccordionContent', (props) => {
  const { orientation } = useAccordion('AccordionContent')
  return createElement(CollapsibleContent, {
    role: 'region',
    'aria-labelledby': useItem('AccordionContent').trigger,
    'data-orientation': orientation,
    ...props,
    style: { '--radix-accordion-content-height': 'var(--radix-collapsible-content-height)', '--radix-accordion-content-width': 'var(--radix-collapsible-content-width)', ...props.style },
  } as CollapsibleContentProps)
})
export { Accordion as Root, AccordionContent as Content, AccordionHeader as Header, AccordionItem as Item, AccordionTrigger as Trigger }
