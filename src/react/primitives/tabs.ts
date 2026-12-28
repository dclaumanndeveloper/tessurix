import { createElement, type KeyboardEvent, type MouseEvent, useEffect, useRef } from 'react'
import { attribute, type Direction, el, type Of, on, type Orientation, part, type Part, parts, Presence, useControlled, useDirection, useId } from './base.js'
import { useRoving, useRovingItem } from './roving.js'

interface State {
  id: string
  value: string
  select: (value: string) => void
  orientation: Orientation
  dir: Direction
  manual: boolean
}
const [provide, useTabs] = /* @__PURE__ */ parts<State>('Tabs')

export interface TabsProps extends Omit<Of<'div'>, 'defaultValue' | 'dir'> {
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?(value: string): void
  orientation?: Orientation | undefined
  dir?: Direction | undefined
  /** manual: the arrows only move the focus, and Enter or Space opens the tab. */
  activationMode?: 'automatic' | 'manual' | undefined
}
export const Tabs: Part<TabsProps> = /* @__PURE__ */ part('Tabs', ({ value: given, defaultValue = '', onValueChange, orientation = 'horizontal', dir, activationMode, ...props }) => {
  const direction = useDirection(dir)
  const [value, select] = useControlled(given, defaultValue, onValueChange)
  return provide({ id: useId(), value, select, orientation, dir: direction, manual: activationMode === 'manual' }, el('div', { dir: direction, 'data-orientation': orientation, ...props }))
})
export interface TabsListProps extends Of<'div'> {
  loop?: boolean | undefined
}
export const TabsList: Part<TabsListProps> = /* @__PURE__ */ part('TabsList', ({ loop = true, ...props }) => {
  const { orientation, dir } = useTabs('TabsList')
  const [own, around] = useRoving({ orientation, dir, loop }, { role: 'tablist', 'aria-orientation': orientation, ...props })
  return around(el('div', own))
})
export interface TabsTriggerProps extends Of<'button'> {
  value: string
}
export const TabsTrigger: Part<TabsTriggerProps> = /* @__PURE__ */ part('TabsTrigger', ({ value, disabled = false, ...props }) => {
  const tabs = useTabs('TabsTrigger')
  const active = tabs.value === value
  // The key opens the tab on the way down, and the browser still sends the click after it.
  const pressed = useRef(false)
  const isKey = (event: KeyboardEvent) => event.target === event.currentTarget && (event.key === ' ' || event.key === 'Enter')
  const open = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.focus({ focusVisible: false } as FocusOptions)
    tabs.select(value)
  }
  return el(
    'button',
    useRovingItem(
      { focusable: !disabled, active, onArrive: () => !active && !disabled && !tabs.manual && tabs.select(value) },
      {
        type: 'button',
        role: 'tab',
        'aria-selected': active,
        'aria-controls': `${tabs.id}-content-${value}`,
        'data-state': active ? 'active' : 'inactive',
        'data-disabled': attribute(disabled),
        disabled,
        id: `${tabs.id}-trigger-${value}`,
        ...props,
        onMouseDown: on(props.onMouseDown, (event) => {
          // Ctrl + click opens the menu on a Mac.
          if (!disabled && !event.button && !event.ctrlKey) open(event)
          else event.preventDefault()
        }),
        onBlur: on(props.onBlur, () => void (pressed.current = false), true),
        onClick: on(props.onClick, (event) => {
          const byKey = pressed.current
          pressed.current = false
          // element.click(), such as the one of a screen reader.
          if (!byKey && !disabled && !active && !event.detail && !event.button && !event.ctrlKey && event.currentTarget.contains(event.target as Node)) open(event)
        }),
        onKeyDown: on(props.onKeyDown, (event) => {
          if (disabled || !isKey(event)) return
          pressed.current = true
          tabs.select(value)
        }),
        onKeyUp: on(
          props.onKeyUp,
          (event) => {
            if (isKey(event)) setTimeout(() => void (pressed.current = false))
          },
          true,
        ),
      },
    ),
  )
})
export interface TabsContentProps extends Of<'div'> {
  value: string
  /** Keeps the element while it is closed, for a library of animation. */
  forceMount?: true | undefined
}
export const TabsContent: Part<TabsContentProps> = /* @__PURE__ */ part('TabsContent', ({ value, forceMount, children, ...props }) => {
  const tabs = useTabs('TabsContent')
  const active = tabs.value === value
  // The one that is open from the start does not play its entrance.
  const still = useRef(active)
  useEffect(() => {
    const frame = requestAnimationFrame(() => void (still.current = false))
    return () => {
      cancelAnimationFrame(frame)
      still.current = true
    }
  }, [])
  return createElement(Presence, {
    present: forceMount || active,
    children: ({ present }) =>
      el('div', {
        'data-state': active ? 'active' : 'inactive',
        'data-orientation': tabs.orientation,
        role: 'tabpanel',
        'aria-labelledby': `${tabs.id}-trigger-${value}`,
        hidden: !present,
        id: `${tabs.id}-content-${value}`,
        tabIndex: 0,
        ...props,
        style: { ...props.style, animationDuration: still.current ? '0s' : undefined },
        children: present && children,
      }),
  })
})
export { Tabs as Root, TabsContent as Content, TabsList as List, TabsTrigger as Trigger }
