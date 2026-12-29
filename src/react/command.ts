// A menu with a search: it hides what does not match, puts the best answer first and is all for the keyboard.
import {
  type ChangeEvent, cloneElement, type ComponentPropsWithRef, createContext, createElement, type CSSProperties, isValidElement, type KeyboardEvent, type ReactNode, type RefObject, useContext, useEffect, useLayoutEffect, useMemo, useRef,
  useState, useSyncExternalStore,
} from 'react'
import { el, type Of, type Part, part, type Props, useId, useLast, useRefs } from './primitives/base.js'
import { Content, type DialogProps, Overlay, Portal, Root } from './primitives/dialog.js'

export type CommandFilter = (value: string, search: string, keywords?: string[]) => number
export interface CommandState {
  search: string
  value: string
  selectedItemId?: string | undefined
  filtered: { count: number; items: Map<string, number>; groups: Set<string> }
}

// ---------- How much a text matches ----------
const spaces = /[\s-]/g
const marks = /[\\/_+.#"@[({&]/g
const last = (text: string, set: RegExp) => text.slice(-1).replace(set, '') === '' && text !== ''
const many = (text: string, set: RegExp) => text.match(set)?.length ?? 0
/** From 0, for no match, to 1. A letter that goes on from the last one is worth the most, then the start of a word, and then any other place. */
export const defaultFilter: CommandFilter = (value, search, keywords) => {
  const text = keywords?.length ? `${value} ${keywords.join(' ')}` : value
  const low = text.toLowerCase().replace(spaces, ' ')
  const wanted = search.toLowerCase().replace(spaces, ' ')
  const known = new Map<number, number>()
  const score = (at: number, letter: number): number => {
    if (letter === search.length) return at === text.length ? 1 : 0.99
    const key = at * (search.length + 1) + letter
    const before = known.get(key)
    if (before !== undefined) return before
    let best = 0
    for (let found = low.indexOf(wanted.charAt(letter), at); found >= 0; found = low.indexOf(wanted.charAt(letter), found + 1)) {
      let one = score(found + 1, letter + 1)
      if (one > best) {
        const jumped = text.slice(at, found)
        const words = jumped.slice(0, -1)
        if (found !== at) {
          if (last(jumped, marks)) one *= 0.8 * (at ? 0.999 ** many(words, marks) : 1)
          else if (last(jumped, spaces)) one *= 0.9 * (at ? 0.999 ** many(words, spaces) : 1)
          else one *= 0.17 * (at ? 0.999 ** (found - at) : 1)
        }
        if (text.charAt(found) !== search.charAt(letter)) one *= 0.9999
      }
      // Two letters in the other order, or one that was written once and not twice.
      const next = wanted.charAt(letter + 1)
      const twice = next === wanted.charAt(letter)
      if ((one < 0.1 && low.charAt(found - 1) === next) || (twice && low.charAt(found - 1) !== wanted.charAt(letter))) one = Math.max(one, score(found + 1, letter + 2) * 0.1)
      best = Math.max(best, one)
    }
    known.set(key, best)
    return best
  }
  return score(0, 0)
}

// ---------- The menu ----------
type Div = Of<'div'>
export interface CommandOptions {
  /** The name for who does not see the menu. */
  label?: string | undefined
  /** false: the page itself decides what to show. */
  shouldFilter?: boolean | undefined
  filter?: CommandFilter | undefined
  defaultValue?: string | undefined
  value?: string | undefined
  onValueChange?: ((value: string) => void) | undefined
  /** After the last one comes the first. */
  loop?: boolean | undefined
  disablePointerSelection?: boolean | undefined
  /** Ctrl with n, j, p and k. */
  vimBindings?: boolean | undefined
}
export type CommandProps = Omit<Div, keyof CommandOptions> & CommandOptions
interface Entry {
  value: string
  keywords?: string[] | undefined
  group?: string | undefined
  isItem?: boolean
}
type Need = 'count' | 'sort' | 'first' | 'any' | 'lost' | 'scroll' | 'id'
interface Menu {
  subscribe: (listener: () => void) => () => void
  snapshot: () => CommandState
  search: (text: string) => void
  choose: (value: string | undefined, quiet?: boolean) => void
  /** Adds an item or a group, and answers how to take it out. */
  add: (id: string, entry: Entry) => () => void
  change: (id: string, value: string, keywords: string[]) => void
  run: Map<string, () => void>
  options: () => CommandProps
  listId: string
  inputId: string
  labelId: string
  sizer: RefObject<HTMLDivElement | null>
}
const Menus = /* @__PURE__ */ createContext<Menu | undefined>(undefined)
const Groups = /* @__PURE__ */ createContext<{ id: string; forceMount?: boolean | undefined } | undefined>(undefined)
const useMenu = (): Menu => {
  const menu = useContext(Menus)
  if (!menu) throw Error('The parts of a command menu must be inside of <Command>')
  return menu
}
export function useCommandState<T = unknown>(selector: (state: CommandState) => T): T {
  const { subscribe, snapshot } = useMenu()
  const get = () => selector(snapshot())
  return useSyncExternalStore(subscribe, get, get)
}

const item = '[cmdk-item=""]'
const ready = item + ':not([aria-disabled="true"])'
const group = '[cmdk-group=""]'
const inside = '[cmdk-group-items=""]'
const hidden: CSSProperties = { position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', borderWidth: 0 }
/** The children inside of something else. With asChild, inside of the child. */
const within = ({ asChild, children }: { asChild?: boolean | undefined; children?: ReactNode }, draw: (children: ReactNode) => ReactNode): ReactNode =>
  asChild && isValidElement<Props>(children) ? cloneElement(children, undefined, draw(children.props.children)) : draw(children)

export const CommandRoot: Part<CommandProps> = /* @__PURE__ */ part('Command', (props) => {
  const { label, children: _, value, defaultValue, onValueChange: _change, filter: _filter, shouldFilter: _should, loop: _loop, disablePointerSelection: _pointer, vimBindings: _vim, onKeyDown, ...rest } = props
  const [listId, labelId, inputId] = [useId(), useId(), useId()]
  const sizer = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })
  const [, wake] = useState({})
  const [menu] = useState(() => {
    let state: CommandState = { search: '', value: value ?? defaultValue ?? '', filtered: { count: 0, items: new Map(), groups: new Set() } }
    const entries = new Map<string, Entry>()
    const listeners = new Set<() => void>()
    const needs = new Set<Need>(['scroll', 'id'])
    /** The order of the page, for when the search ends. An item is a new element each time it shows. */
    let order: Map<Element, (Element | string)[]> | undefined
    const keyOf = (child: Element) => (child.matches(item) ? child : child.matches(group) ? undefined : child.querySelector(item))?.id ?? child
    const filters = () => state.search !== '' && latest.current.shouldFilter !== false
    const set = (next: Partial<CommandState>) => {
      state = { ...state, ...next }
      for (const listener of listeners) listener()
    }
    const need = (...names: Need[]) => {
      for (const name of names) needs.add(name)
      wake({})
    }
    const items = () => [...(sizer.current?.querySelectorAll<HTMLElement>(ready) ?? [])]
    const chosen = () => sizer.current?.querySelector<HTMLElement>(item + '[aria-selected="true"]')
    const count = () => {
      const scores = new Map<string, number>()
      const groups = new Set<string>()
      let total = 0
      for (const [id, { value, keywords, group, isItem }] of entries) {
        if (!isItem) continue
        const score = !filters() ? 1 : value ? (latest.current.filter ?? defaultFilter)(value, state.search, keywords) : 0
        scores.set(id, score)
        if (!(score > 0)) continue
        total++
        if (group) groups.add(group)
      }
      state = { ...state, filtered: { count: total, items: scores, groups } }
    }
    const sort = () => {
      const list = sizer.current
      if (!list || !(order || filters())) return
      for (const parent of [list, ...list.querySelectorAll(inside)]) {
        const before = order?.get(parent) ?? []
        const now = [...parent.children]
        // What is new stays right before the one that React put it before.
        let next = before.length
        const rows = now.reverse().map((child) => {
          const at = before.indexOf(keyOf(child))
          if (at >= 0) next = at
          const own = child.matches(group) ? null : child.matches(ready) ? child : child.querySelector(ready)
          return { child, place: at < 0 ? next - 0.5 : at, score: own && filters() ? (state.filtered.items.get(own.id) ?? 0) : -1 }
        })
        now.reverse()
        rows.reverse()
        rows.sort((a, b) => a.place - b.place)
        // The items change places with each other, and what is not an item stays.
        const best = rows.filter(({ score }) => score >= 0).sort((a, b) => b.score - a.score)
        for (const [at, { score }] of [...rows.entries()]) if (score >= 0) rows[at] = best.shift() as (typeof rows)[0]
        if (rows.some(({ child }, at) => child !== now[at])) parent.append(...rows.map(({ child }) => child))
      }
      if (!filters()) order = undefined
    }
    const pick = (el: Element | null | undefined) => el && menu.choose(el.getAttribute('data-value') ?? '')
    const step = (by: number) => {
      const all = items()
      const at = all.indexOf(chosen() as HTMLElement) + by
      pick(all[at] ?? (latest.current.loop ? all[at < 0 ? all.length - 1 : 0] : undefined))
    }
    const jump = (by: 1 | -1) => {
      let near = chosen()?.closest(group)
      while (near) {
        near = by > 0 ? near.nextElementSibling : near.previousElementSibling
        const first = near?.matches(group) && near.querySelector(ready)
        if (first) return pick(first)
      }
      step(by)
    }
    const menu: Menu = {
      subscribe: (listener) => {
        listeners.add(listener)
        return () => void listeners.delete(listener)
      },
      snapshot: () => state,
      search: (text) => {
        if (text === state.search) return
        const list = sizer.current
        if (!state.search && list && latest.current.shouldFilter !== false) order = new Map([list, ...list.querySelectorAll(inside)].map((parent) => [parent, [...parent.children].map(keyOf)]))
        state = { ...state, search: text }
        count()
        need('sort', 'first')
        set({})
      },
      choose: (value = '', quiet) => {
        if (value === state.value) return
        // The keyboard stays in the field.
        const { activeElement } = document
        if (activeElement?.matches('[cmdk-input], [cmdk-root]')) (document.getElementById(inputId) ?? document.getElementById(listId))?.focus()
        const { value: given, onValueChange } = latest.current
        need('id', ...(quiet ? [] : (['scroll'] as const)))
        // Who gives the value is who changes it.
        if (given === undefined) set({ value })
        else onValueChange?.(value)
      },
      add: (id, entry) => {
        entries.set(id, entry)
        need('count', 'sort', 'any')
        return () => {
          entries.delete(id)
          need('count', ...(chosen()?.id === id ? (['lost'] as const) : []))
        }
      },
      change: (id, value, keywords) => {
        const entry = entries.get(id)
        if (!entry || (entry.value === value && entry.keywords?.join('\n') === keywords.join('\n'))) return
        Object.assign(entry, { value, keywords })
        need('count', 'sort')
      },
      run: new Map(),
      options: () => latest.current,
      listId,
      inputId,
      labelId,
      sizer,
    }
    /** After React changes the page. */
    const settle = () => {
      if (!needs.size) return
      const now = new Set(needs)
      needs.clear()
      if (now.delete('count')) {
        count()
        // The items that come and go are on the page only after this.
        if (now.size) need(...now)
        return set({})
      }
      if (now.has('sort')) sort()
      if (now.has('first') || (now.has('any') && !state.value) || (now.has('lost') && !chosen())) {
        const first = items()[0]?.getAttribute('data-value') ?? ''
        if (first !== state.value) {
          if (now.has('scroll')) needs.add('scroll')
          return menu.choose(first)
        }
      }
      const el = chosen()
      if (now.has('scroll') && el) {
        if (el.parentElement?.firstElementChild === el) el.closest(group)?.querySelector('[cmdk-group-heading=""]')?.scrollIntoView({ block: 'nearest' })
        el.scrollIntoView({ block: 'nearest' })
      }
      if (state.selectedItemId !== el?.id) set({ selectedItemId: el?.id })
    }
    const keys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229) return
      const vim = event.ctrlKey && latest.current.vimBindings !== false
      const by = event.key === 'ArrowDown' || (vim && /^[nj]$/.test(event.key)) ? 1 : event.key === 'ArrowUp' || (vim && /^[pk]$/.test(event.key)) ? -1 : 0
      const end = event.key === 'Home' ? 0 : event.key === 'End' ? -1 : by && event.metaKey ? (by > 0 ? -1 : 0) : undefined
      if (end !== undefined) pick(items().at(end))
      else if (by) event.altKey ? jump(by) : step(by)
      else if (event.key === 'Enter') {
        const el = chosen()
        if (el) menu.run.get(el.id)?.()
      } else return
      event.preventDefault()
    }
    return { ...menu, settle, keys, control: (value: string) => state.value !== value && (set({ value }), need('id')) }
  })
  useLayoutEffect(() => {
    if (value !== undefined) menu.control(value.trim())
  }, [value, menu])
  useLayoutEffect(menu.settle)
  return el('div', {
    tabIndex: -1,
    ...rest,
    'cmdk-root': '',
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event)
      menu.keys(event)
    },
    children: within(props, (children) => [
      createElement('label', { key: 'label', 'cmdk-label': '', htmlFor: inputId, id: labelId, style: hidden } as ComponentPropsWithRef<'label'>, label),
      createElement(Menus.Provider, { key: 'menu', value: menu }, children),
    ]),
  })
})

/** The value of an item or of a group: what the page says, the text of its children, or the text that it shows. */
function useValue(id: string, node: RefObject<HTMLElement | null>, given: unknown, children: unknown, keywords: string[] = []): RefObject<string | undefined> {
  const { change } = useMenu()
  const said = [given, children].find((one) => typeof one === 'string') as string | undefined
  const known = useRef(said?.trim())
  if (said !== undefined) known.current = said.trim()
  useLayoutEffect(() => {
    if (said === undefined && node.current) known.current = node.current.textContent?.trim() ?? ''
    if (known.current === undefined) return
    node.current?.setAttribute('data-value', known.current)
    change(
      id,
      known.current,
      keywords.map((word) => word.trim()),
    )
  })
  return known
}

export interface CommandItemProps extends Omit<Div, 'onSelect' | 'disabled' | 'value'> {
  disabled?: boolean | undefined
  onSelect?: ((value: string) => void) | undefined
  /** Without it, the text of the item. */
  value?: string | undefined
  /** Other words that find it. */
  keywords?: string[] | undefined
  /** Shows also when it does not match. */
  forceMount?: boolean | undefined
}
export const CommandItem: Part<CommandItemProps> = /* @__PURE__ */ part('CommandItem', ({ ref, disabled, onSelect, value, keywords, forceMount, ...props }) => {
  const id = useId()
  const node = useRef<HTMLDivElement>(null)
  const refs = useRefs(node, ref)
  const menu = useMenu()
  const around = useContext(Groups)
  const forced = forceMount ?? around?.forceMount
  const group = around?.id
  useLayoutEffect(() => (forced ? undefined : menu.add(id, { value: '', group, isItem: true })), [menu, id, group, forced])
  const known = useValue(id, node, value, props.children, keywords)
  const selected = useCommandState((state) => state.value !== '' && state.value === known.current)
  const shown = useCommandState((state) => forced || menu.options().shouldFilter === false || !state.search || (state.filtered.items.get(id) ?? 0) > 0)
  const choose = () => menu.choose(known.current, true)
  const select = useLast(() => {
    choose()
    onSelect?.(known.current ?? '')
  })
  useEffect(() => {
    if (!shown || disabled) return
    menu.run.set(id, select)
    return () => void menu.run.delete(id)
  }, [menu, id, shown, disabled, select])
  if (!shown) return null
  return el('div', {
    ...props,
    ref: refs,
    id,
    'cmdk-item': '',
    role: 'option',
    'aria-disabled': !!disabled,
    'aria-selected': selected,
    'data-disabled': !!disabled,
    'data-selected': selected,
    onPointerMove: disabled || menu.options().disablePointerSelection ? undefined : choose,
    onClick: disabled ? undefined : select,
  })
})

export interface CommandGroupProps extends Omit<Div, 'heading' | 'value'> {
  heading?: ReactNode
  /** For a group without a heading. */
  value?: string | undefined
  forceMount?: boolean | undefined
}
export const CommandGroup: Part<CommandGroupProps> = /* @__PURE__ */ part('CommandGroup', ({ ref, heading, value, forceMount, ...props }) => {
  const id = useId()
  const title = useId()
  const node = useRef<HTMLDivElement>(null)
  const refs = useRefs(node, ref)
  const menu = useMenu()
  const shown = useCommandState((state) => forceMount || menu.options().shouldFilter === false || !state.search || state.filtered.groups.has(id))
  const said = [value, heading].find((one) => typeof one === 'string') as string | undefined
  useLayoutEffect(() => {
    const text = said ?? node.current?.querySelector('[cmdk-group-heading=""]')?.textContent
    if (text != null) node.current?.setAttribute('data-value', text.trim())
  })
  const context = useMemo(() => ({ id, forceMount }), [id, forceMount])
  return el('div', {
    ...props,
    ref: refs,
    'cmdk-group': '',
    role: 'presentation',
    hidden: shown ? undefined : true,
    children: within(props, (children) => [
      heading ? createElement('div', { key: 'heading', 'cmdk-group-heading': '', 'aria-hidden': true, id: title } as Props, heading) : null,
      createElement('div', { key: 'items', 'cmdk-group-items': '', role: 'group', 'aria-labelledby': heading ? title : undefined } as Props, createElement(Groups.Provider, { value: context }, children)),
    ]),
  })
})

export interface CommandSeparatorProps extends Div {
  /** Shows also in a search. */
  alwaysRender?: boolean | undefined
}
export const CommandSeparator: Part<CommandSeparatorProps> = /* @__PURE__ */ part('CommandSeparator', ({ alwaysRender, ...props }) => {
  const idle = useCommandState((state) => !state.search)
  return alwaysRender || idle ? el('div', { ...props, 'cmdk-separator': '', role: 'separator' }) : null
})

export interface CommandInputProps extends Omit<Of<'input'>, 'onChange' | 'value' | 'type'> {
  value?: string | undefined
  onValueChange?: ((search: string) => void) | undefined
}
export const CommandInput: Part<CommandInputProps> = /* @__PURE__ */ part('CommandInput', ({ onValueChange, value, ...props }) => {
  const menu = useMenu()
  const search = useCommandState((state) => state.search)
  const active = useCommandState((state) => state.selectedItemId)
  useEffect(() => {
    if (value != null) menu.search(value)
  }, [value, menu])
  return el('input', {
    ...props,
    'cmdk-input': '',
    autoComplete: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    'aria-autocomplete': 'list',
    role: 'combobox',
    'aria-expanded': true,
    'aria-controls': menu.listId,
    'aria-labelledby': menu.labelId,
    'aria-activedescendant': active,
    id: menu.inputId,
    type: 'text',
    value: value ?? search,
    onChange: ({ target }: ChangeEvent<HTMLInputElement>) => {
      if (value == null) menu.search(target.value)
      onValueChange?.(target.value)
    },
  })
})

export interface CommandListProps extends Div {
  /** The name of the list for who does not see it. */
  label?: string | undefined
}
/** Its height is in --cmdk-list-height, to animate it. */
export const CommandList: Part<CommandListProps> = /* @__PURE__ */ part('CommandList', ({ ref, label = 'Suggestions', ...props }) => {
  const node = useRef<HTMLDivElement>(null)
  const refs = useRefs(node, ref)
  const { sizer, listId } = useMenu()
  const active = useCommandState((state) => state.selectedItemId)
  useEffect(() => {
    const inner = sizer.current
    if (!inner) return
    let frame = 0
    const watch = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => node.current?.style.setProperty('--cmdk-list-height', inner.offsetHeight.toFixed(1) + 'px'))
    })
    watch.observe(inner)
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
  }, [sizer])
  return el('div', {
    ...props,
    ref: refs,
    'cmdk-list': '',
    role: 'listbox',
    tabIndex: -1,
    'aria-activedescendant': active,
    'aria-label': label,
    id: listId,
    children: within(props, (children) => createElement('div', { ref: sizer, 'cmdk-list-sizer': '' } as Props, children)),
  })
})

export type CommandEmptyProps = Div
/** Shows when nothing matches. */
export const CommandEmpty: Part<CommandEmptyProps> = /* @__PURE__ */ part('CommandEmpty', (props) => (useCommandState((state) => state.filtered.count === 0) ? el('div', { ...props, 'cmdk-empty': '', role: 'presentation' }) : null))

export interface CommandLoadingProps extends Div {
  /** From 0 to 100. */
  progress?: number | undefined
  label?: string | undefined
}
export const CommandLoading: Part<CommandLoadingProps> = /* @__PURE__ */ part('CommandLoading', ({ progress, label = 'Loading...', ...props }) =>
  el('div', {
    ...props,
    'cmdk-loading': '',
    role: 'progressbar',
    'aria-valuenow': progress,
    'aria-valuemin': 0,
    'aria-valuemax': 100,
    'aria-label': label,
    children: within(props, (children) => createElement('div', { 'aria-hidden': true }, children)),
  }),
)

export type CommandDialogProps = DialogProps &
  CommandProps & {
    overlayClassName?: string | undefined
    contentClassName?: string | undefined
    container?: HTMLElement | undefined
  }
export const CommandDialog: Part<CommandDialogProps> = /* @__PURE__ */ part('CommandDialog', ({ open, onOpenChange, overlayClassName, contentClassName, container, ...props }) =>
  createElement(
    Root,
    { open, onOpenChange } as DialogProps,
    createElement(
      Portal,
      { container } as Props,
      createElement(Overlay, { 'cmdk-overlay': '', className: overlayClassName } as Props),
      createElement(Content, { 'aria-label': props.label, 'cmdk-dialog': '', className: contentClassName } as Props, createElement(CommandRoot, props)),
    ),
  ),
)

type Parts = Part<CommandProps> & {
  List: typeof CommandList
  Item: typeof CommandItem
  Input: typeof CommandInput
  Group: typeof CommandGroup
  Separator: typeof CommandSeparator
  Dialog: typeof CommandDialog
  Empty: typeof CommandEmpty
  Loading: typeof CommandLoading
}
export const Command: Parts = /* @__PURE__ */ Object.assign((props: CommandProps) => createElement(CommandRoot, props), {
  displayName: 'Command',
  List: CommandList,
  Item: CommandItem,
  Input: CommandInput,
  Group: CommandGroup,
  Separator: CommandSeparator,
  Dialog: CommandDialog,
  Empty: CommandEmpty,
  Loading: CommandLoading,
}) as unknown as Parts
