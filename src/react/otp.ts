// A code of a message or of an app, in boxes that the page draws. There is one real field over them, so paste, autofill and screen readers work.
import {
  type ChangeEvent, type ComponentPropsWithRef, createContext, createElement, type CSSProperties, type Context, Fragment, type InputHTMLAttributes, type ReactNode, type SyntheticEvent, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState,
} from 'react'
import { type Part, part, type Props } from './primitives/base.js'
import { useSheet } from './sheet.js'

export const REGEXP_ONLY_DIGITS = '^\\d+$'
export const REGEXP_ONLY_CHARS = '^[a-zA-Z]+$'
export const REGEXP_ONLY_DIGITS_AND_CHARS = '^[a-zA-Z0-9]+$'

export interface SlotProps {
  isActive: boolean
  char: string | null
  placeholderChar: string | null
  hasFakeCaret: boolean
}
export interface RenderProps {
  slots: SlotProps[]
  isFocused: boolean
  isHovering: boolean
}
interface Options {
  value?: string | undefined
  onChange?: ((value: string) => unknown) | undefined
  maxLength: number
  textAlign?: 'left' | 'center' | 'right' | undefined
  /** When the last box is filled. */
  // biome-ignore lint/suspicious/noExplicitAny: the page may give a function of a form
  onComplete?: ((...args: any[]) => unknown) | undefined
  /** Makes the field wider than the boxes, for the button of a password manager to stay out of them. */
  pushPasswordManagerStrategy?: 'increase-width' | 'none' | undefined
  pasteTransformer?: ((pasted: string) => string) | undefined
  containerClassName?: string | undefined
  /** The CSS that shows the field in a browser without scripts. null for none. */
  noScriptCSSFallback?: string | null | undefined
  nonce?: string | undefined
}
export type OTPInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, keyof Options> & Options & ({ render: (props: RenderProps) => ReactNode; children?: never } | { render?: never; children: ReactNode }) & Pick<ComponentPropsWithRef<'input'>, 'ref'>

export const OTPInputContext: Context<RenderProps> = /* @__PURE__ */ createContext({} as RenderProps)

const none = 'background: transparent !important; color: transparent !important; border-color: transparent !important; opacity: 0 !important; box-shadow: none !important; -webkit-text-fill-color: transparent !important;'
const css = () => `[data-input-otp]::selection { background: transparent !important; color: transparent !important; }
[data-input-otp]:autofill { ${none} }
[data-input-otp]:-webkit-autofill { ${none} }
@supports (-webkit-touch-callout: none) { [data-input-otp] { letter-spacing: -.6em !important; font-weight: 100 !important; font-stretch: ultra-condensed; font-optical-sizing: none !important; left: -1px !important; right: 1px !important; } }
[data-input-otp] + * { pointer-events: all !important; }`
const plain = `
[data-input-otp] {
  --nojs-bg: white !important;
  --nojs-fg: black !important;

  background-color: var(--nojs-bg) !important;
  color: var(--nojs-fg) !important;
  caret-color: var(--nojs-fg) !important;
  letter-spacing: .25em !important;
  text-align: center !important;
  border: 1px solid var(--nojs-fg) !important;
  border-radius: 4px !important;
  width: 100% !important;
}
@media (prefers-color-scheme: dark) {
  [data-input-otp] {
    --nojs-bg: black !important;
    --nojs-fg: white !important;
  }
}`

type Range = [start: number | null, end: number | null]
const away: Range = [null, null]
/** The size of the button of a password manager. */
const button = 40
const over: CSSProperties = { position: 'absolute', inset: 0, pointerEvents: 'none' }

/** Is there place for the button at the right of the boxes? */
function hasRoom(box: Element): boolean {
  const { right } = box.getBoundingClientRect()
  for (let at: Element | null = box; at; at = at.parentElement) if (getComputedStyle(at).overflowX !== 'visible') return at.getBoundingClientRect().left + at.clientLeft + at.clientWidth - right >= button
  return document.documentElement.clientWidth - right >= button
}

export const OTPInput: Part<OTPInputProps> = /* @__PURE__ */ part('Input', (props) => {
  const {
    value: given, onChange, maxLength, textAlign = 'left', pattern, placeholder, inputMode = 'numeric', onComplete, pushPasswordManagerStrategy: strategy, pasteTransformer, containerClassName, noScriptCSSFallback = plain, nonce, render, children, ref, ...rest
  } = props
  const [own, setOwn] = useState(typeof rest.defaultValue === 'string' ? rest.defaultValue : '')
  const value = given ?? own
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState(false)
  const [isFocused, setFocused] = useState(false)
  const [[start, end], setRange] = useState(away)
  const [wide, setWide] = useState(false)
  const last = useRef<Range>(away)
  const test = useMemo(() => (pattern ? new RegExp(pattern) : undefined), [pattern])
  const fits = (text: string) => !text || !test || test.test(text)
  useImperativeHandle(ref, () => input.current as HTMLInputElement, [])
  useSheet('input-otp-style', css, nonce)

  const change = (next: string) => {
    onChange?.(next)
    setOwn(next)
  }
  const mark = useCallback((from: number | null, to: number | null) => {
    last.current = [from, to]
    setRange((now) => (now[0] === from && now[1] === to ? now : [from, to]))
  }, [])

  /** The caret is always over one letter, and not between two of them. */
  const follow = useCallback(() => {
    const field = input.current
    if (!field) return
    if (document.activeElement !== field) return setRange(away)
    const { selectionStart: from, selectionEnd: to, maxLength: max, value } = field
    const [first, second] = last.current
    if (!value || from === null || from !== to || (from === value.length && value.length < max)) return mark(from, to)
    let at = from
    let direction: 'forward' | 'backward' | undefined
    if (from === 0) direction = 'forward'
    else if (from === max) {
      at = from - 1
      direction = 'backward'
    } else if (max > 1 && value.length > 1) {
      if (first !== null && second !== null) {
        direction = from < second ? 'backward' : 'forward'
        if (direction === 'backward' && !(first === second && first < max)) at--
      }
    } else return mark(from, to)
    field.setSelectionRange(at, at + 1, direction)
    mark(at, at + 1)
  }, [mark])

  const begin = useRef(() => {
    const field = input.current
    if (!field) return
    // What was written before this code came.
    if (field.value !== value) change(field.value)
    last.current = [field.selectionStart, field.selectionEnd]
    if (document.activeElement === field) setFocused(true)
  })
  useEffect(() => {
    const field = input.current
    if (!field) return
    begin.current()
    document.addEventListener('selectionchange', follow, true)
    follow()
    const measure = () => box.current?.style.setProperty('--root-height', field.clientHeight + 'px')
    measure()
    const watch = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
    watch?.observe(field)
    return () => {
      document.removeEventListener('selectionchange', follow, true)
      watch?.disconnect()
    }
  }, [follow])

  // The browser moves the caret a little after it changes the text.
  useEffect(() => {
    const timers = [0, 10, 50].map((time) =>
      setTimeout(() => {
        const field = input.current
        if (!field) return
        field.dispatchEvent(new Event('input'))
        if (field.selectionStart !== null && field.selectionEnd !== null) mark(field.selectionStart, field.selectionEnd)
      }, time),
    )
    return () => timers.forEach(clearTimeout)
  }, [value, isFocused, mark])

  const before = useRef<string>(undefined)
  useEffect(() => {
    const old = before.current
    before.current = value
    if (old !== undefined && old !== value && old.length < maxLength && value.length === maxLength) onComplete?.(value)
  }, [maxLength, onComplete, value])

  useEffect(() => {
    if (!isFocused || strategy === 'none') return
    const measure = () => box.current && setWide(hasRoom(box.current))
    const timer = setTimeout(measure)
    addEventListener('resize', measure)
    return () => {
      clearTimeout(timer)
      removeEventListener('resize', measure)
    }
  }, [isFocused, strategy])

  const paste = (event: SyntheticEvent<HTMLInputElement, ClipboardEvent>) => {
    const field = event.currentTarget
    const { clipboardData } = event as unknown as { clipboardData: DataTransfer | null }
    // Safari of the iPhone cuts a paste at maxLength before it takes the selection out.
    if (!clipboardData || !(pasteTransformer || CSS.supports('-webkit-touch-callout', 'none'))) return
    event.preventDefault()
    const text = clipboardData.getData('text/plain')
    const next = (value.slice(0, field.selectionStart ?? 0) + (pasteTransformer ? pasteTransformer(text) : text) + value.slice(field.selectionEnd ?? 0)).slice(0, maxLength)
    if (!fits(next)) return
    field.value = next
    change(next)
    const from = Math.min(next.length, maxLength - 1)
    field.setSelectionRange(from, next.length)
    mark(from, next.length)
  }
  const push = wide && strategy !== 'none'
  const state = useMemo<RenderProps>(
    () => ({
      slots: Array.from({ length: maxLength }, (_, at) => {
        const isActive = isFocused && start !== null && end !== null && ((start === end && at === start) || (at >= start && at < end))
        const char = value[at] ?? null
        return { char, placeholderChar: value ? null : (placeholder?.[at] ?? null), isActive, hasFakeCaret: isActive && char === null }
      }),
      isFocused,
      isHovering: hovered && !rest.disabled,
    }),
    [value, maxLength, start, end, isFocused, hovered, placeholder, rest.disabled],
  )
  const style: CSSProperties = {
    position: 'absolute',
    inset: 0,
    width: push ? `calc(100% + ${button}px)` : '100%',
    clipPath: push ? `inset(0 ${button}px 0 0)` : undefined,
    height: '100%',
    display: 'flex',
    textAlign,
    opacity: '1',
    color: 'transparent',
    pointerEvents: 'all',
    background: 'transparent',
    caretColor: 'transparent',
    border: '0 solid transparent',
    outline: '0 solid transparent',
    boxShadow: 'none',
    lineHeight: '1',
    letterSpacing: '-.5em',
    fontSize: 'var(--root-height, 16px)',
    fontFamily: 'monospace',
    fontVariantNumeric: 'tabular-nums',
  }
  const field: Props = {
    ...rest,
    autoComplete: rest.autoComplete || 'one-time-code',
    // React warns of a field with both.
    defaultValue: undefined,
    'data-input-otp': true,
    'data-input-otp-placeholder-shown': value ? undefined : true,
    'data-input-otp-mss': start,
    'data-input-otp-mse': end,
    inputMode,
    pattern: test?.source,
    'aria-placeholder': placeholder,
    style,
    maxLength,
    value,
    ref: input,
    spellCheck: rest.spellCheck ?? false,
    onPaste: (event: never) => {
      paste(event)
      rest.onPaste?.(event)
    },
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const next = event.currentTarget.value.slice(0, maxLength)
      if (!fits(next)) return event.preventDefault()
      // The browser says nothing when a letter goes out.
      if (next.length < value.length) document.dispatchEvent(new Event('selectionchange'))
      change(next)
    },
    onMouseOver: (event: never) => {
      setHovered(true)
      rest.onMouseOver?.(event)
    },
    onMouseLeave: (event: never) => {
      setHovered(false)
      rest.onMouseLeave?.(event)
    },
    onFocus: (event: never) => {
      const field = input.current
      if (field) {
        const from = Math.min(field.value.length, maxLength - 1)
        field.setSelectionRange(from, field.value.length)
        mark(from, field.value.length)
      }
      setFocused(true)
      rest.onFocus?.(event)
    },
    onBlur: (event: never) => {
      setFocused(false)
      rest.onBlur?.(event)
    },
  }
  return createElement(
    Fragment,
    null,
    noScriptCSSFallback !== null && createElement('noscript', null, createElement('style', { nonce }, noScriptCSSFallback)),
    createElement(
      'div',
      { ref: box, 'data-input-otp-container': true, translate: 'no', style: { position: 'relative', cursor: rest.disabled ? 'default' : 'text', userSelect: 'none', WebkitUserSelect: 'none', pointerEvents: 'none' }, className: containerClassName } as Props,
      render ? render(state) : createElement(OTPInputContext.Provider, { value: state }, children),
      createElement('div', { style: over }, createElement('input', field)),
    ),
  )
})
