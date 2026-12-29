// A textarea that grows with its text.
import { type ChangeEvent, createElement, type JSX, type Ref, type TextareaHTMLAttributes, useCallback, useEffect, useLayoutEffect, useRef } from 'react'

type Attributes = TextareaHTMLAttributes<HTMLTextAreaElement>
export interface TextareaHeightChangeMeta {
  rowHeight: number
}
export interface TextareaAutosizeProps extends Omit<Attributes, 'style'> {
  /** After it, the text scrolls. */
  maxRows?: number | undefined
  minRows?: number | undefined
  onHeightChange?: ((height: number, meta: TextareaHeightChangeMeta) => void) | undefined
  /** Reads the style only once. */
  cacheMeasurements?: boolean | undefined
  /** The height is of maxRows and minRows. */
  style?: (Omit<NonNullable<Attributes['style']>, 'maxHeight' | 'minHeight'> & { height?: number }) | undefined
  ref?: Ref<HTMLTextAreaElement> | undefined
}
/** What changes the size of a text. */
const copied = ['box-sizing', 'width', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'font-family', 'font-size', 'font-style', 'font-weight', 'font-stretch', 'font-variant', 'font-feature-settings', 'letter-spacing', 'line-height', 'tab-size', 'text-indent', 'text-rendering', 'text-transform', 'white-space', 'word-break', 'overflow-wrap', 'word-spacing', 'scrollbar-gutter']
const hidden = { 'min-height': '0', 'max-height': 'none', height: '0', visibility: 'hidden', overflow: 'hidden', position: 'absolute', 'z-index': '-1000', top: '0', right: '0', display: 'block', transition: 'none' }
type Style = [name: string, value: string][]
let probe: HTMLTextAreaElement | undefined

/** The height is of another textarea, so the one of the person does not move while it is measured. */
function measure(style: Style, text: string, minRows: number, maxRows: number): [height: number, row: number] {
  if (!probe) {
    probe = document.createElement('textarea')
    probe.tabIndex = -1
    probe.setAttribute('aria-hidden', 'true')
  }
  if (!probe.isConnected) document.body.append(probe)
  for (const [name, value] of [...style, ...Object.entries(hidden)]) probe.style.setProperty(name, value, 'important')
  const sizes = Object.fromEntries(style)
  const sum = (...names: string[]) => names.reduce((all, name) => all + (Number.parseFloat(sizes[name] ?? '') || 0), 0)
  const padding = sum('padding-top', 'padding-bottom')
  const around = sizes['box-sizing'] === 'border-box' ? padding + sum('border-top-width', 'border-bottom-width') : 0
  const inside = (value: string) => {
    ;(probe as HTMLTextAreaElement).value = value
    return (probe as HTMLTextAreaElement).scrollHeight - padding
  }
  const all = inside(text)
  const row = inside('x')
  return [Math.min(Math.max(all, row * minRows), row * maxRows) + around, row]
}

/** The same props as textarea, with minRows and maxRows. */
export function TextareaAutosize({ minRows = 1, maxRows = Number.POSITIVE_INFINITY, cacheMeasurements, onHeightChange, onChange, ref, ...props }: TextareaAutosizeProps): JSX.Element {
  const node = useRef<HTMLTextAreaElement>(null)
  const seen = useRef<{ style?: Style; height?: number }>({})
  const resize = () => {
    const el = node.current
    if (!el) return
    if (!cacheMeasurements || !seen.current.style) {
      const now = getComputedStyle(el)
      // Outside of the page there is no size.
      if (!now.boxSizing) return
      seen.current.style = copied.map((name) => [name, now.getPropertyValue(name)])
    }
    const [height, rowHeight] = measure(seen.current.style, el.value || el.placeholder || 'x', minRows, maxRows)
    if (seen.current.height === height) return
    seen.current.height = height
    el.style.setProperty('height', height + 'px', 'important')
    onHeightChange?.(height, { rowHeight })
  }
  const latest = useRef(resize)
  useLayoutEffect(() => {
    latest.current = resize
    resize()
  })
  useEffect(() => {
    const again = () => latest.current()
    // The fields go back to their first values after the event.
    const reset = (event: Event) => {
      if (event.target === node.current?.form) requestAnimationFrame(again)
    }
    addEventListener('resize', again)
    document.fonts?.addEventListener('loadingdone', again)
    document.addEventListener('reset', reset)
    return () => {
      removeEventListener('resize', again)
      document.fonts?.removeEventListener('loadingdone', again)
      document.removeEventListener('reset', reset)
    }
  }, [])
  const both = useCallback(
    (el: HTMLTextAreaElement | null) => {
      node.current = el
      const end = typeof ref === 'function' ? ref(el) : undefined
      if (ref && typeof ref === 'object') ref.current = el
      return () => {
        node.current = null
        if (typeof end === 'function') end()
        else if (typeof ref === 'function') ref(null)
        if (ref && typeof ref === 'object') ref.current = null
      }
    },
    [ref],
  )
  return createElement('textarea', {
    ...props,
    ref: both,
    onChange(event: ChangeEvent<HTMLTextAreaElement>) {
      if (props.value === undefined) resize()
      onChange?.(event)
    },
  })
}
