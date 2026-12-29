import { type ComponentPropsWithRef, createElement, type FormEvent, Fragment, type FunctionComponent, type KeyboardEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { attribute, type Direction, el, inOrder, type Of, on, type Orientation, part, type Part, parts, type Props, useControlled, useDirection, useLast, useRefs } from './base.js'
import { onReset, useFieldset, useSize } from './field.js'

/** Where the thumbs stop, and how they follow the pointer: edge and edge-proportional stay inside of the slider, center goes half a thumb out of it. */
type ThumbAlignment = 'edge' | 'edge-proportional' | 'center'
type Side = 'left' | 'right' | 'top' | 'bottom'
type Size = { width: number; height: number } | undefined
interface State {
  name: string | undefined
  form: string | undefined
  disabled: boolean
  min: number
  max: number
  values: number[]
  orientation: Orientation
  align: ThumbAlignment
  /** The value 0% is there. */
  start: Side
  end: Side
  /** -1 when it grows to the left or down the page. */
  way: 1 | -1
  size: 'width' | 'height'
  thumbs: Set<HTMLElement>
  /** Only for the alignment to the edge, where the range ends in the middle of a thumb. */
  sizes: Size[]
  setSize: (index: number, size: Size) => void
  setCurrent: (index: number) => void
  /** What the person asked for. A change without it came from the page. */
  asked: number[] | null
}
const [provide, useSlider] = /* @__PURE__ */ parts<State>('Slider')

// ---------- Numbers ----------
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const decimals = (value: number) => {
  if (!Number.isFinite(value)) return 0
  const [digits = '', power = '0'] = String(value).split('e')
  return Math.max(0, (digits.split('.')[1]?.length ?? 0) - Number(power))
}
const round = (value: number, places: number) => {
  const scaled = value * 10 ** places
  return Number.isFinite(scaled) ? Math.round(scaled) / 10 ** places : value
}
/** 0.1 + 0.2 = 0.3, while the number still has room for these decimals. */
const exact = (value: number, places: number, magnitude: number) => (magnitude * 10 ** places >= 1e15 ? value : round(value, places))
const sum = (a: number, b: number) => exact(a + b, Math.max(decimals(a), decimals(b)), Math.abs(a) + Math.abs(b))
const percentOf = (value: number, min: number, max: number) => clamp((100 / (max - min)) * (value - min), 0, 100)
const scale = (value: number, [a, b]: readonly [number, number], [from, to]: readonly [number, number]) => (a === b || from === to ? from : from + ((to - from) / (b - a)) * (value - a))
/** From a value between two steps, the first key goes to the next step. */
function stepFrom(value: number, min: number, step: number, move: number): number {
  const places = Math.max(decimals(min), decimals(step))
  const steps = (value - min) / step
  const near = Math.round(steps)
  const magnitude = Math.max(Math.abs(value), Math.abs(min), step)
  const there = round(near * step + min, places)
  const aligned = Math.abs(there - value) <= magnitude * Number.EPSILON * 4 && exact(value, places, magnitude) === there
  return round((aligned ? near + move : move > 0 ? Math.ceil(steps) : Math.floor(steps)) * step + min, places)
}

// ---------- The slider ----------
const opposite = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' } as const
const centered = { left: 'translateX(-50%)', right: 'translateX(50%)', bottom: 'translateY(50%)', top: 'translateY(-50%)' }
const moves = /^(Page(Up|Down)|Arrow(Up|Down|Left|Right))$/
const backwards = { left: /Down$|Left$/, right: /Down$|Right$/, bottom: /Down$|Left$/, top: /^PageDown$|^ArrowUp$|Left$/ }

export interface SliderProps extends Omit<Of<'span'>, 'defaultValue' | 'dir'> {
  name?: string | undefined
  form?: string | undefined
  disabled?: boolean | undefined
  orientation?: Orientation | undefined
  dir?: Direction | undefined
  min?: number | undefined
  max?: number | undefined
  step?: number | undefined
  minStepsBetweenThumbs?: number | undefined
  /** A thumb stops at the next one, and does not change places with it. */
  preserveThumbOrder?: boolean | undefined
  value?: number[] | undefined
  defaultValue?: number[] | undefined
  onValueChange?(value: number[]): void
  /** When the person stops moving it. */
  onValueCommit?(value: number[]): void
  inverted?: boolean | undefined
  thumbAlignment?: ThumbAlignment | undefined
}
export const Slider: Part<SliderProps> = /* @__PURE__ */ part(
  'Slider',
  ({ name, form, min = 0, max = 100, step = 1, orientation = 'horizontal', dir, disabled: off = false, minStepsBetweenThumbs = 0, preserveThumbOrder = false, defaultValue, value, onValueChange, onValueCommit, inverted = false, thumbAlignment: align = 'edge-proportional', ...props }) => {
    const [node, setNode] = useState<HTMLElement | null>(null)
    const inFieldset = useFieldset(node)
    const disabled = off || inFieldset
    const [thumbs] = useState<State['thumbs']>(() => new Set())
    const [sizes, setSizes] = useState<Size[]>([])
    const [asked, ask] = useState<number[] | null>(null)
    const current = useRef(0)
    const by = useRef<'key' | 'pointer'>(null)
    const commits = useRef(false)
    const [values, setValues] = useControlled<number[]>(value, defaultValue ?? [min], (next) => {
      if (by.current) inOrder(thumbs)[current.current]?.focus({ preventScroll: true, focusVisible: by.current === 'key' } as FocusOptions)
      onValueChange?.(next)
      if (commits.current) onValueCommit?.(next)
      commits.current = false
    })
    const before = useRef(values)
    const [initial] = useState(values)
    const back = (value === undefined && defaultValue) || initial
    const reset = useLast(() => {
      by.current = null
      setValues((now) => (String(now) === String(back) ? now : back))
    })
    useEffect(() => {
      const owner = form && node ? node.ownerDocument.getElementById(form) : node?.closest('form')
      if (owner instanceof HTMLFormElement) return onReset(owner, reset)
    }, [node, form, reset])

    const change = (wanted: number, index: number, commit = false) => {
      const next = clamp(round(Math.round((wanted - min) / step) * step + min, Math.max(decimals(min), decimals(step))), min, max)
      const gap = exact(minStepsBetweenThumbs * step, decimals(minStepsBetweenThumbs) + decimals(step), Math.abs(minStepsBetweenThumbs * step))
      const apply = (now: number[]) => {
        const [low, high] = [now[index - 1], now[index + 1]]
        const at = preserveThumbOrder ? clamp(next, low === undefined ? min : sum(low, gap), high === undefined ? max : sum(high, -gap)) : next
        const all = [...now]
        all[index] = at
        all.sort((a, b) => a - b)
        const tolerance = Math.max(...all.map(Math.abs), gap) * Number.EPSILON * 4
        if (gap > 0 && all.some((one, i) => i > 0 && one - (all[i - 1] as number) < gap - tolerance)) return
        return { all, index: preserveThumbOrder ? index : clamp(index, all.indexOf(at), all.lastIndexOf(at)), changed: String(all) !== String(now) }
      }
      const now = apply(values)
      if (now?.changed) {
        ask(now.all)
        commits.current = commit
      }
      setValues((last) => {
        const then = apply(last)
        if (!then) return last
        current.current = then.index
        return then.changed ? then.all : last
      })
    }

    // ---------- Pointer ----------
    const direction = useDirection(dir)
    const across = orientation === 'horizontal'
    const usual: Side = across ? 'left' : 'bottom'
    const start = (across && direction === 'rtl' ? inverted : !inverted) ? usual : opposite[usual]
    const end = opposite[start]
    const size = across ? 'width' : 'height'
    const bounds = useRef<[number, number]>(null)
    const held = useRef<HTMLElement>(null)
    /** How far from the middle of the thumb it was taken. */
    const grab = useRef(0)
    const dragging = useRef(false)
    const at = (event: PointerEvent) => (across ? event.clientX : event.clientY)
    const lengthOf = (thumb: HTMLElement | null | undefined) => (across ? thumb?.offsetWidth : thumb?.offsetHeight) ?? 0
    /** Where the middle of a thumb goes, and what of the page counts for the pointer. */
    const travel = (thumb: HTMLElement | null | undefined) => {
      if (!bounds.current && node) {
        const { left, top, width, height } = node.getBoundingClientRect()
        const edges = { left, top, right: left + width, bottom: top + height }
        bounds.current = [edges[start], edges[end]]
      }
      const [from, to] = bounds.current ?? [0, 0]
      const half = (lengthOf(thumb) / 2) * Math.sign(to - from)
      const full = [from, to] as const
      const inner = [from + half, to - half] as const
      return { middle: align === 'center' ? full : inner, pointer: align === 'edge' ? inner : full }
    }
    const valueAt = (event: PointerEvent) => scale(at(event) - grab.current, travel(held.current).pointer, [min, max])
    const closest = (position: number, all: HTMLElement[]) => {
      const places = values.map((value, index) => {
        const { middle, pointer } = travel(all[index])
        const there = scale(position, pointer, [min, max])
        return {
          index,
          far: align === 'edge-proportional' ? Math.abs(there - value) : Math.abs(position - scale(value, [min, max], middle)) - lengthOf(all[index]) / 2,
          // Without going over another thumb.
          free: there >= (values[index - 1] ?? Number.NEGATIVE_INFINITY) && there <= (values[index + 1] ?? Number.POSITIVE_INFINITY),
        }
      })
      const free = places.filter((place) => place.free)
      const line = free.length ? free : places
      return line.length ? line.reduce((best, place) => (place.far < best.far ? place : best)).index : -1
    }
    const finish = () => {
      bounds.current = held.current = null
      grab.current = 0
      dragging.current = false
      if (!disabled && String(values) !== String(before.current)) onValueCommit?.(values)
    }
    const release = (event: PointerEvent) => {
      ;(event.target as Element).releasePointerCapture(event.pointerId)
      finish()
    }
    const setSize = useCallback((index: number, next: Size) => setSizes((now) => (now[index]?.width === next?.width && now[index]?.height === next?.height ? now : Object.assign([...now], { [index]: next }))), [])
    const [setCurrent] = useState(() => (index: number) => void (current.current = index))
    return provide(
      { name, form, disabled, min, max, values, orientation, align, start, end, way: start === usual ? 1 : -1, size, thumbs, sizes, setSize, setCurrent, asked },
      el('span', {
        dir: across ? direction : dir,
        'data-orientation': orientation,
        'aria-disabled': disabled || undefined,
        'data-disabled': attribute(disabled),
        ...props,
        ref: useRefs(props.ref, setNode),
        // A finger moves the thumb, and not the page.
        style: { touchAction: disabled ? undefined : 'none', ...props.style, '--radix-slider-thumb-transform': centered[align === 'center' ? start : usual] },
        onKeyDown: on(props.onKeyDown, (event: KeyboardEvent<HTMLSpanElement>) => {
          const { key, shiftKey } = event
          const edge = key === 'Home' ? min : key === 'End' ? max : undefined
          if (edge === undefined && !moves.test(key)) return
          event.preventDefault()
          if (disabled) return
          by.current = 'key'
          const index = current.current
          change(edge ?? stepFrom(values[index] as number, min, step, (backwards[start].test(key) ? -1 : 1) * (shiftKey || key.startsWith('Page') ? 10 : 1)), index, true)
        }),
        onPointerDown: on(props.onPointerDown, (event: PointerEvent<HTMLSpanElement>) => {
          if (!disabled) {
            before.current = values
            by.current = 'pointer'
          }
          if (event.button) return
          const target = event.target as HTMLElement
          target.setPointerCapture(event.pointerId)
          dragging.current = true
          event.preventDefault()
          const all = inOrder(thumbs)
          const thumb = all.find((one) => one.contains(target))
          if (thumb) {
            const value = values[all.indexOf(thumb)]
            held.current = thumb
            grab.current = value === undefined || align === 'edge-proportional' ? 0 : at(event) - scale(clamp(value, min, max), [min, max], travel(thumb).pointer)
            return thumb.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
          }
          const index = closest(at(event), all)
          held.current = all[index] ?? null
          grab.current = 0
          if (!disabled) change(valueAt(event), index)
        }),
        onPointerMove: on(props.onPointerMove, (event: PointerEvent<HTMLSpanElement>) => {
          if (!(event.target as Element).hasPointerCapture(event.pointerId)) return
          // The button came up where nobody saw it.
          if (event.buttons > 0 && !(event.buttons & 1)) return release(event)
          if (disabled) return
          by.current = 'pointer'
          change(valueAt(event), current.current)
        }),
        onPointerUp: on(props.onPointerUp, (event: PointerEvent<HTMLSpanElement>) => (event.target as Element).hasPointerCapture(event.pointerId) && release(event)),
        onLostPointerCapture: on(props.onLostPointerCapture, () => dragging.current && finish()),
      }),
    )
  },
)
export type SliderTrackProps = Of<'span'>
export const SliderTrack: Part<SliderTrackProps> = /* @__PURE__ */ part('SliderTrack', (props) => {
  const { disabled, orientation } = useSlider('SliderTrack')
  return el('span', { 'data-disabled': attribute(disabled), 'data-orientation': orientation, ...props })
})
export interface SliderRangeProps extends Of<'span'> {
  /** With one thumb, the value where the range starts: 0 from -100 to 100. */
  origin?: number | undefined
}
export const SliderRange: Part<SliderRangeProps> = /* @__PURE__ */ part('SliderRange', ({ origin, ...props }) => {
  const { disabled, orientation, values, min, max, align, sizes, size, start, end } = useSlider('SliderRange')
  const ends = values.map((value, index) => {
    const percent = percentOf(value, min, max)
    return { percent, offset: align === 'edge' ? ((sizes[index]?.[size] ?? 0) * (50 - percent)) / 100 : 0 }
  })
  if (ends.length < 2) ends.push({ percent: percentOf(origin ?? min, min, max), offset: 0 })
  const percents = ends.map(({ percent }) => percent)
  const places = ends.map(({ percent, offset }) => (offset ? `${percent}% + ${offset}px` : percent + '%')).join(', ')
  const moved = ends.some(({ offset }) => offset)
  return el('span', {
    'data-orientation': orientation,
    'data-disabled': attribute(disabled),
    ...props,
    style: { ...props.style, [start]: moved ? `min(${places})` : Math.min(...percents) + '%', [end]: moved ? `calc(100% - max(${places}))` : 100 - Math.max(...percents) + '%' },
  })
})

// ---------- The thumb ----------
interface Thumb {
  value: number | undefined
  name: string | undefined
  index: number
  percent: number
  size: Size
  setNode: (node: HTMLElement | null) => (() => void) | undefined
  inForm: boolean
}
const [provideThumb, useThumb] = /* @__PURE__ */ parts<Thumb>('SliderThumb')
interface SliderThumbProviderProps {
  name?: string | undefined
  children?: ReactNode
}
const SliderThumbProvider: FunctionComponent<SliderThumbProviderProps> = /* @__PURE__ */ part('SliderThumbProvider', ({ name, children }) => {
  const slider = useSlider('SliderThumbProvider')
  const { thumbs, align, setSize, values } = slider
  const [node, setNode] = useState<HTMLElement | null>(null)
  // With the ref, all of them are there before the first one asks for its place.
  const arrive = useCallback(
    (element: HTMLElement | null) => {
      setNode(element)
      if (!element) return
      thumbs.add(element)
      return () => {
        thumbs.delete(element)
        setNode(null)
      }
    },
    [thumbs],
  )
  const index = useMemo(() => (node ? inOrder(thumbs).indexOf(node) : -1), [node, thumbs])
  const size = useSize(node)
  useLayoutEffect(() => {
    if (index < 0 || align !== 'edge') return
    setSize(index, size)
    return () => setSize(index, undefined)
  }, [index, size, align, setSize])
  const value = values[index]
  return provideThumb(
    {
      value,
      index,
      size,
      setNode: arrive,
      name: name ?? (slider.name && slider.name + (values.length > 1 ? '[]' : '')),
      percent: value === undefined ? 0 : percentOf(value, slider.min, slider.max),
      inForm: !node || !!slider.form || !!node.closest('form'),
    },
    children,
  )
})
type SliderThumbTriggerProps = Of<'span'>
const SliderThumbTrigger: Part<SliderThumbTriggerProps> = /* @__PURE__ */ part('SliderThumbTrigger', (props) => {
  const { values, disabled, min, max, orientation, size: length, align, start, way, setCurrent } = useSlider('SliderThumbTrigger')
  const { index, value, percent, size, setNode } = useThumb('SliderThumbTrigger')
  const half = align === 'center' ? 0 : (size?.[length] ?? 0) / 2
  const label = values.length > 2 ? `Value ${index + 1} of ${values.length}` : values.length === 2 ? ['Minimum', 'Maximum'][index] : undefined
  return createElement(
    'span',
    { style: { transform: 'var(--radix-slider-thumb-transform)', position: 'absolute', [start]: `calc(${percent}% + ${half ? (half - (half / 50) * percent * way) * way : 0}px)` } },
    el('span', {
      'data-radix-collection-item': '',
      role: 'slider',
      'aria-valuemin': min,
      'aria-valuenow': value,
      'aria-valuemax': max,
      'aria-orientation': orientation,
      'data-orientation': orientation,
      'data-disabled': attribute(disabled),
      tabIndex: disabled ? undefined : 0,
      ...props,
      'aria-label': props['aria-label'] || label,
      ref: useRefs(props.ref, setNode),
      // Until it knows which value is its own.
      style: value === undefined ? { display: 'none' } : props.style,
      onFocus: on(props.onFocus, () => setCurrent(index)),
    }),
  )
})
type SliderBubbleInputProps = Omit<ComponentPropsWithRef<'input'>, 'value'>
/** onChange of the form comes from it, but only for what the person changed. */
const SliderBubbleInput: Part<SliderBubbleInputProps> = /* @__PURE__ */ part('SliderBubbleInput', ({ onInput, ...props }) => {
  const { index, value, name } = useThumb('SliderBubbleInput')
  const { disabled, asked, form } = useSlider('SliderBubbleInput')
  const input = useRef<HTMLInputElement>(null)
  const quiet = useRef(false)
  const before = useRef(value)
  const seen = useRef(asked)
  const handled = useRef(asked)
  useEffect(() => {
    const element = input.current
    if (!element) return
    const last = before.current
    before.current = value
    const now = asked !== seen.current
    seen.current = asked
    if (last === value) return
    const waiting = asked !== handled.current
    handled.current = asked
    quiet.current = !(waiting && ((now && asked?.[index] !== last) || asked?.[index] === value))
    // The setter of the browser. The one of the element belongs to React, which would not see the change.
    Object.getOwnPropertyDescriptor((element.ownerDocument.defaultView ?? window).HTMLInputElement.prototype, 'value')?.set?.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
    quiet.current = false
  }, [index, value, asked])
  return el('input', {
    style: { display: 'none' },
    name,
    disabled,
    form,
    ...props,
    ref: useRefs(props.ref, input),
    defaultValue: value,
    onInput: on(onInput, (event: FormEvent<HTMLInputElement>) => {
      if (quiet.current) event.stopPropagation()
    }),
  })
})
const Input = () => {
  const { index, inForm } = useThumb('SliderThumb')
  return inForm ? createElement(SliderBubbleInput, { key: index }) : null
}
export interface SliderThumbProps extends Of<'span'> {
  name?: string | undefined
}
export const SliderThumb: Part<SliderThumbProps> = /* @__PURE__ */ part('SliderThumb', ({ name, ...props }: Props) => createElement(SliderThumbProvider, { name }, createElement(Fragment, null, createElement(SliderThumbTrigger, props), createElement(Input))))
export {
  Slider as Root, SliderBubbleInput as unstable_BubbleInput, SliderBubbleInput as unstable_SliderBubbleInput, SliderRange as Range, SliderThumb as Thumb, SliderThumbProvider as unstable_SliderThumbProvider,
  SliderThumbProvider as unstable_ThumbProvider, SliderThumbTrigger as unstable_SliderThumbTrigger, SliderThumbTrigger as unstable_ThumbTrigger, SliderTrack as Track,
}
export type { SliderBubbleInputProps as unstable_SliderBubbleInputProps, SliderThumbProviderProps as unstable_SliderThumbProviderProps, SliderThumbTriggerProps as unstable_SliderThumbTriggerProps }
