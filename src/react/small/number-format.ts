// Numbers and patterns that are formatted while the person writes: the fields of the react-number-format package.
import { type ChangeEvent, type ComponentType, createElement, type FocusEvent, Fragment, type InputHTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode, type Ref, type SyntheticEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

// biome-ignore lint/suspicious/noExplicitAny: the types of the package are open where the names of the project go
type Any = any

export interface NumberFormatValues {
  floatValue: number | undefined
  formattedValue: string
  value: string
}
export interface SourceInfo {
  event?: SyntheticEvent<HTMLInputElement>
  /** 'event' when the person wrote it, 'prop' when the page did. */
  source: 'event' | 'prop'
}
type Range = { start: number; end: number }
export type ChangeMeta = { from: Range; to: Range; lastValue: string }
export type InputAttributes = Omit<InputHTMLAttributes<HTMLInputElement>, 'defaultValue' | 'value' | 'children'>
type Props<Own, BaseType = InputAttributes> = Own & Omit<InputAttributes, keyof BaseType> & Omit<BaseType, keyof Own | 'ref'> & { customInput?: ComponentType<BaseType> }
export type OnValueChange = (values: NumberFormatValues, sourceInfo: SourceInfo) => void
type IsCharacterSame = (compareProps: { currentValue: string; lastValue: string; formattedValue: string; currentValueIndex: number; formattedValueIndex: number }) => boolean
type Common = {
  type?: 'text' | 'tel' | 'password'
  displayType?: 'input' | 'text'
  inputMode?: InputAttributes['inputMode']
  renderText?: (formattedValue: string, otherProps: Partial<Base>) => ReactNode
  getInputRef?: ((el: HTMLInputElement) => void) | Ref<Any>
  value?: number | string | null
  defaultValue?: number | string | null
  valueIsNumericString?: boolean
  onValueChange?: OnValueChange
  isAllowed?: (values: NumberFormatValues) => boolean
  onKeyDown?: InputAttributes['onKeyDown']
  onMouseUp?: InputAttributes['onMouseUp']
  onChange?: InputAttributes['onChange']
  onFocus?: InputAttributes['onFocus']
  onBlur?: InputAttributes['onBlur']
}
type Base = Common & {
  format?: (inputValue: string) => string
  removeFormatting?: (inputValue: string, changeMeta?: ChangeMeta) => string
  /** The places where the cursor may be, one for each sign and one for the end. */
  getCaretBoundary?: (formattedValue: string) => boolean[]
  isValidInputCharacter?: (character: string) => boolean
  isCharacterSame?: IsCharacterSame
}
export type NumberFormatBaseProps<BaseType = InputAttributes> = Props<Base, BaseType>
type Numeric = {
  thousandSeparator?: boolean | string
  decimalSeparator?: string
  allowedDecimalSeparators?: Array<string>
  thousandsGroupStyle?: 'thousand' | 'lakh' | 'wan' | 'none'
  decimalScale?: number
  fixedDecimalScale?: boolean
  allowNegative?: boolean
  allowLeadingZeros?: boolean
  suffix?: string
  prefix?: string
}
export type NumericFormatProps<BaseType = InputAttributes> = Props<Common & Numeric, BaseType>
type Pattern = {
  format: string
  mask?: string | string[]
  allowEmptyFormatting?: boolean
  patternChar?: string
}
export type PatternFormatProps<BaseType = InputAttributes> = Props<Common & Pattern, BaseType>

const noop = () => {}
const isDigit = (sign?: string) => /\d/.test(sign || '')
const isNil = (value: unknown): value is null | undefined => value === null || value === undefined
const isNothing = (value: unknown) => isNil(value) || (typeof value === 'number' && !Number.isFinite(value))
const plain = (text: string) => text.replace(/[-[\]/{}()*+?.\\^$|]/g, '\\$&')

function split(text: string, allowNegative = true) {
  const negative = text[0] === '-'
  const [before, after] = text.replace('-', '').split('.')
  return { before: before!, after: after || '', negative, sign: negative && allowNegative }
}
/** The digits up to the scale. It is made with text, because a big number loses digits. */
const upTo = (text: string, scale: number, fixed: boolean) => {
  const cut = scale > 0 ? text.slice(0, Math.ceil(scale)) : ''
  return fixed ? cut.padEnd(scale, '0') : cut
}
/** 1e-7 is 0.0000001. */
function digitsOf(number: number | string): string {
  const text = String(number)
  const sign = text[0] === '-' ? '-' : ''
  const [first, power] = (sign ? text.slice(1) : text).split(/e/i)
  const exponent = Number(power)
  if (!exponent) return sign + first
  const digits = first!.replace('.', '')
  const place = 1 + exponent
  if (place < 0) return `${sign}0.${'0'.repeat(-place)}${digits}`
  if (place >= digits.length) return sign + digits.padEnd(place, '0')
  return `${sign}${digits.slice(0, place) || '0'}.${digits.slice(place)}`
}
function roundTo(text: string, scale: number, fixed: boolean): string {
  if (text === '' || text === '-') return text
  const { before, after, negative } = split(text)
  const rounded = after.length <= scale ? `0.${after}` : Number.parseFloat(`0.${after || '0'}`).toFixed(scale)
  const [carry, decimals] = rounded.split('.')
  let whole = before
  if (before && Number(carry)) {
    whole = carry!
    const digits = before.split('').reverse()
    digits.forEach((digit, index) => {
      whole = whole.length > index ? String(Number(whole[0]) + Number(digit)) + whole.slice(1) : digit + whole
    })
  }
  return `${negative ? '-' : ''}${whole}${(text.includes('.') || fixed) && scale ? '.' : ''}${upTo(decimals || '', scale, fixed)}`
}
function noZeros(text: string): string {
  if (!text) return text
  const { before, after, negative } = split(text)
  return `${negative ? '-' : ''}${before.replace(/^0+/, '') || '0'}${after ? `.${after}` : ''}`
}

function setCaret(input: HTMLInputElement, at: number) {
  // To write the same value again takes the selection out.
  const { value } = input
  input.value = value
  input.focus()
  if (input.selectionStart !== null) input.setSelectionRange(at, at)
}
/** A phone may tell a wrong start. */
const caretOf = (input: HTMLInputElement) => Math.max(input.selectionStart!, input.selectionEnd!)

/** What changed between two values, if the change is in one place. */
function changeOf(before: string, after: string): { from: Range; to: Range } {
  let start = 0
  let same = 0
  while (before[start] === after[start] && start < before.length) start++
  while (before[before.length - 1 - same] === after[after.length - 1 - same] && after.length - same > start && before.length - same > start) same++
  return { from: { start, end: before.length - same }, to: { start, end: after.length - same } }
}
const whole = (value: string): ChangeMeta => ({ from: { start: 0, end: 0 }, to: { start: 0, end: value.length }, lastValue: '' })

/** The nearest place to a side where the cursor may be. */
function placeIn(value: string, at: number, places: boolean[], side?: 'left' | 'right'): number {
  const end = value.length
  let caret = Math.min(Math.max(at, 0), end)
  if (side === 'left') {
    while (caret >= 0 && !places[caret]) caret--
    if (caret === -1) caret = places.indexOf(true)
  } else {
    while (caret <= end && !places[caret]) caret++
    if (caret > end) caret = places.lastIndexOf(true)
  }
  return caret === -1 ? end : caret
}
/** Where the cursor goes in the formatted text: next to the same signs that were around it. */
function followCaret(next: string, last: string, typed: string, at: number, places: boolean[], isValid: (sign: string) => boolean, isSame?: IsCharacterSame): number {
  let lastValue = last
  let current = typed
  let caret = at
  // In an empty field, the first sign may be the same as one of the prefix.
  const prefix = next.slice(0, places.indexOf(true))
  if (!last && !typed.startsWith(prefix)) {
    lastValue = prefix
    current = prefix + typed
    caret += prefix.length
  }
  const used = new Set<number>()
  const map = Array.from(current.split(''), (sign, currentValueIndex) => {
    for (let index = 0; index < next.length; index++) {
      const same = isSame ? isSame({ currentValue: current, lastValue, formattedValue: next, currentValueIndex, formattedValueIndex: index }) : sign === next[index]
      if (!same || used.has(index)) continue
      used.add(index)
      return index
    }
    return -1
  })
  let right = caret
  while (right < current.length && (map[right] === -1 || !isValid(current[right]!))) right++
  const end = right === current.length || map[right] === -1 ? next.length : map[right]!
  let left = caret - 1
  while (left > 0 && map[left] === -1) left--
  const start = left === -1 || map[left] === -1 ? 0 : map[left]! + 1
  if (start > end) return end
  return caret - start < end - caret ? start : end
}

type Inside = { formattedValue: string; numAsString: string }
function useSteady<T extends (...args: Any[]) => Any>(callback: T): T {
  const last = useRef(callback)
  last.current = callback
  return useRef(((...args) => last.current(...args)) as T).current
}
function useValues(value: Common['value'], defaultValue: Common['value'], isNumeric: boolean, format: (value: string) => string, removeFormatting: NonNullable<Base['removeFormatting']>, onValueChange: OnValueChange = noop): [Inside, OnValueChange] {
  const valuesOf = useSteady((value: Common['value'], isNumeric: boolean): Inside => {
    if (isNothing(value)) return { formattedValue: '', numAsString: '' }
    const numAsString = typeof value === 'number' ? digitsOf(value) : isNumeric ? value! : removeFormatting(value!, undefined)
    return { formattedValue: format(numAsString), numAsString }
  })
  const [values, setValues] = useState(() => valuesOf(isNil(value) ? defaultValue : value, isNumeric))
  const change = useSteady<OnValueChange>((next, info) => {
    if (next.formattedValue !== values.formattedValue) setValues({ formattedValue: next.formattedValue, numAsString: next.value })
    onValueChange(next, info)
  })
  // Without a value of the page, the one that is here gets the format of now.
  const next = isNil(value) ? valuesOf(values.numAsString, true) : valuesOf(value, isNumeric)
  useMemo(() => setValues(next), [next.formattedValue])
  // The page does not know yet how its first value became.
  useEffect(() => {
    if (!isNil(defaultValue) && isNil(value) && values.formattedValue !== '') change(about(values.formattedValue, values.numAsString), { event: undefined, source: 'prop' } as Any)
  }, [])
  return [values, change]
}
function about(formattedValue: string, value: string): NumberFormatValues {
  const number = Number.parseFloat(value)
  return { formattedValue, value, floatValue: Number.isNaN(number) ? undefined : number }
}

const onlyDigits = (value: string) => value.replace(/[^0-9]/g, '')
const same = (value: string) => value
/** Before or after each digit. */
const aroundDigits = (value: string) => Array.from({ length: value.length + 1 }, (_, index) => isDigit(value[index]) || isDigit(value[index - 1]))
// It is not a warning of the server.
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function NumberFormatBase<BaseType = InputAttributes>(props: NumberFormatBaseProps<BaseType>): ReactElement {
  const {
    type = 'text',
    displayType = 'input',
    customInput,
    renderText,
    getInputRef,
    format = same,
    removeFormatting = onlyDigits,
    defaultValue,
    valueIsNumericString,
    onValueChange,
    isAllowed,
    onChange = noop,
    onKeyDown = noop,
    onMouseUp = noop,
    onFocus = noop,
    onBlur = noop,
    value: given,
    getCaretBoundary = aroundDigits,
    isValidInputCharacter = isDigit,
    isCharacterSame,
    ...rest
  } = props as unknown as NumberFormatBaseProps
  const [{ formattedValue, numAsString }, changed] = useValues(given, defaultValue, Boolean(valueIsNumericString), format, removeFormatting, onValueChange)
  const before = useRef<Range>(undefined)
  const told = useRef<Inside>({ formattedValue, numAsString })
  const tell: OnValueChange = (values, info) => {
    told.current = { formattedValue: values.formattedValue, numAsString: values.value }
    changed(values, info)
  }
  const [mounted, setMounted] = useState(false)
  const focused = useRef<HTMLInputElement>(null)
  const timers = useRef<{ caret?: ReturnType<typeof setTimeout>; focus?: ReturnType<typeof setTimeout> }>({})
  const stop = () => {
    clearTimeout(timers.current.caret)
    clearTimeout(timers.current.focus)
  }
  useEffect(() => {
    setMounted(true)
    return stop
  }, [])

  const putCaret = (input: HTMLInputElement, at: number, value: string) => {
    if (input.selectionStart === 0 && input.selectionEnd === input.value.length) return
    setCaret(input, at)
    // Chrome of the phone moves it back after the event.
    timers.current.caret = setTimeout(() => {
      if (input.value === value && input.selectionStart !== at) setCaret(input, at)
    })
  }
  const placeOf = (value: string, at: number, side?: 'left' | 'right') => placeIn(value, at, getCaretBoundary(value), side)
  const nextCaret = (typed: string, next: string, at: number) => {
    const places = getCaretBoundary(next)
    return placeIn(next, followCaret(next, formattedValue, typed, at, places, isValidInputCharacter, isCharacterSame), places)
  }

  useEffect(() => {
    if (formattedValue !== told.current.formattedValue || numAsString !== told.current.numAsString) tell(about(formattedValue, numAsString), { event: undefined, source: 'prop' } as Any)
  }, [formattedValue, numAsString])
  // The page changed the value of the field where the person is.
  const at = focused.current ? caretOf(focused.current) : undefined
  useLayout(() => {
    const input = focused.current
    if (formattedValue === told.current.formattedValue || !input) return
    const caret = nextCaret(told.current.formattedValue, formattedValue, at!)
    input.value = formattedValue
    putCaret(input, caret, formattedValue)
  }, [formattedValue])

  const remember = (input: HTMLInputElement, more = 0) => {
    before.current = { start: input.selectionStart!, end: input.selectionEnd! + more }
  }
  const all = {
    inputMode: mounted && !/iPhone|iPod/.test(navigator.platform || '') ? 'numeric' : undefined,
    ...rest,
    type,
    value: formattedValue,
    onChange(event: ChangeEvent<HTMLInputElement>) {
      const input = event.target
      const typed = input.value
      const caret = caretOf(input)
      let range: { from: Range; to: Range }
      if (before.current) {
        const start = Math.min(before.current.start, input.selectionEnd!)
        range = { from: { start, end: before.current.end }, to: { start, end: input.selectionEnd! } }
      } else range = changeOf(formattedValue, typed)
      const next = format(removeFormatting(typed, { ...range, lastValue: formattedValue }))
      // The format may take out some of the digits.
      const number = removeFormatting(next, undefined)
      const allowed = !isAllowed || isAllowed(about(next, number))
      const shown = allowed ? next : formattedValue
      input.value = shown
      putCaret(input, nextCaret(typed, shown, caret), shown)
      if (allowed) {
        if (next !== formattedValue) tell(about(next, number), { event, source: 'event' })
        onChange(event)
      }
      before.current = undefined
    },
    onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
      const input = event.target as HTMLInputElement
      const { key } = event
      const { selectionStart, selectionEnd, value = '' } = input
      const start = selectionStart!
      const none = selectionStart === selectionEnd
      const arrow = key === 'ArrowLeft' || key === 'ArrowRight'
      // Delete takes the sign after the cursor, and the selection does not show it.
      const more = key === 'Delete' && none ? 1 : 0
      const expected = key === 'ArrowLeft' || key === 'Backspace' ? Math.max(start - 1, 0) : key === 'ArrowRight' ? Math.min(start + 1, value.length) : key === 'Delete' ? start : undefined
      if (expected !== undefined && (none || arrow)) {
        let caret = expected
        if (arrow) {
          caret = placeOf(value, expected, key === 'ArrowLeft' ? 'left' : 'right')
          if (caret !== expected) event.preventDefault()
        } else if (!isValidInputCharacter(value[expected]!)) caret = placeOf(value, expected, key === 'Delete' ? 'right' : 'left')
        if (caret !== expected) putCaret(input, caret, value)
      }
      onKeyDown(event)
      remember(input, more)
    },
    onMouseUp(event: MouseEvent<HTMLInputElement>) {
      const input = event.target as HTMLInputElement
      const correct = () => {
        const { selectionStart, selectionEnd, value = '' } = input
        if (selectionStart !== selectionEnd) return
        const caret = placeOf(value, selectionStart!)
        if (caret !== selectionStart) putCaret(input, caret, value)
      }
      correct()
      // A click on a selection takes it out only after this event.
      requestAnimationFrame(correct)
      onMouseUp(event)
      remember(input)
    },
    onFocus(event: FocusEvent<HTMLInputElement>) {
      const input = event.target
      const { currentTarget } = event
      focused.current = input
      // Chrome and Safari say that the selection starts at 0 until the next task.
      timers.current.focus = setTimeout(() => {
        const { selectionStart, selectionEnd, value = '' } = input
        const caret = placeOf(value, selectionStart!)
        if (caret !== selectionStart && !(selectionStart === 0 && selectionEnd === value.length)) putCaret(input, caret, value)
        onFocus({ ...event, currentTarget })
      })
    },
    onBlur(event: FocusEvent<HTMLInputElement>) {
      focused.current = null
      stop()
      onBlur(event)
    },
  }
  if (displayType === 'text') return renderText ? createElement(Fragment, null, renderText(formattedValue, rest as Any) || null) : createElement('span', { ...rest, ref: getInputRef as Ref<HTMLSpanElement> }, formattedValue)
  return createElement((customInput ?? 'input') as Any, { ...all, ref: getInputRef })
}

function signsOf({ decimalSeparator = '.', thousandSeparator, allowedDecimalSeparators }: Numeric) {
  return { decimal: decimalSeparator, thousand: thousandSeparator === true ? ',' : thousandSeparator, allowed: allowedDecimalSeparators || [decimalSeparator, '.'] }
}

export function numericFormatter<BaseType = InputAttributes>(numStr: string, props: NumericFormatProps<BaseType>): string {
  const { decimalScale, fixedDecimalScale, prefix = '', suffix = '', allowNegative, thousandsGroupStyle = 'thousand' } = props as Numeric
  if (numStr === '' || numStr === '-') return numStr
  const { decimal, thousand } = signsOf(props as Numeric)
  const parts = split(numStr, allowNegative)
  const point = (decimalScale !== 0 && numStr.includes('.')) || (decimalScale && fixedDecimalScale)
  const after = decimalScale === undefined ? parts.after : upTo(parts.after, decimalScale, !!fixedDecimalScale)
  let { before } = parts
  if (thousand) {
    const groups = thousandsGroupStyle === 'lakh' ? /(\d+?)(?=(\d\d)+(\d)(?!\d))(\.\d+)?/g : thousandsGroupStyle === 'wan' ? /(\d)(?=(\d{4})+(?!\d))/g : /(\d)(?=(\d{3})+(?!\d))/g
    const zeros = before.search(/[1-9]/)
    const index = zeros === -1 ? before.length : zeros
    before = before.slice(0, index) + before.slice(index).replace(groups, `$1${thousand}`)
  }
  return `${parts.sign ? '-' : ''}${prefix}${before}${(point && decimal) || ''}${after}${suffix}`
}

export function removeNumericFormat<BaseType = InputAttributes>(value: string, changeMeta: ChangeMeta = whole(value), props: NumericFormatProps<BaseType>): string {
  const { allowNegative, prefix = '', suffix = '', decimalScale } = props as Numeric
  const { from, to, lastValue } = changeMeta
  const { decimal, allowed } = signsOf(props as Numeric)
  const beforePoint = value[to.end] === decimal
  // The first digit of an empty field, which is the same as the prefix.
  if (isDigit(value) && (value === prefix || value === suffix) && lastValue === '') return value
  let text = value
  if (to.end - to.start === 1 && allowed.includes(value[to.start]!)) text = value.slice(0, to.start) + (decimalScale === 0 ? '' : decimal) + value.slice(to.start + 1)
  // The sign goes before the prefix. Two of them are none.
  const noSign = (text: string, { start, end }: Range) => {
    const two = !prefix.startsWith('-') && text.startsWith('--')
    const negative = !prefix.startsWith('-') && !two && !(suffix.startsWith('-') && text.length === suffix.length) && text[0] === '-'
    const signs = two ? 2 : negative ? 1 : 0
    return { text: text.slice(signs), start: start - signs, end: end - signs, negative }
  }
  const now = noSign(text, to)
  const last = noSign(lastValue, from)
  let { text: rest, end } = now
  const added = rest.substring(now.start, end)
  // Only the prefix or the suffix changed: the value stays.
  if (rest.length && last.text.length && (last.start > last.text.length - suffix.length || last.end < prefix.length) && !(added && suffix.startsWith(added))) rest = last.text
  const start = rest.startsWith(prefix) ? prefix.length : now.start < prefix.length ? now.start : 0
  rest = rest.substring(start)
  end -= start
  const stop = rest.length - suffix.length
  rest = rest.substring(0, rest.endsWith(suffix) ? stop : end > stop ? end : rest.length)
  const signed = now.negative ? `-${rest}` : rest
  const negative = signed.includes('-') && !/-.*-/.test(signed) && allowNegative
  rest = ((negative ? '-' : '') + signed.replace(/-/g, '')).match(new RegExp(`(^-)|[0-9]|${plain(decimal)}`, 'g'))?.join('') ?? ''
  const point = rest.indexOf(decimal)
  rest = rest.replace(new RegExp(plain(decimal), 'g'), (_, index) => (index === point ? '.' : ''))
  // Nothing is left but the zeros after the point.
  const parts = split(rest, allowNegative)
  if (to.end - to.start < from.end - from.start && parts.before === '' && beforePoint && !Number.parseFloat(parts.after)) return parts.sign ? '-' : ''
  return rest
}

export function getNumericCaretBoundary<BaseType = InputAttributes>(formattedValue: string, props: NumericFormatProps<BaseType>): boolean[] {
  const { prefix = '', suffix = '' } = props as Numeric
  const end = formattedValue.length
  return Array.from<boolean>({ length: end + 1 })
    .fill(true)
    .fill(false, 0, Math.min(prefix.length + (formattedValue[0] === '-' ? 1 : 0), end))
    .fill(false, end - suffix.length + 1, end + 1)
}

export function useNumericFormat<BaseType = InputAttributes>(given: NumericFormatProps<BaseType>): NumberFormatBaseProps<BaseType> {
  const props = { ...given } as unknown as NumericFormatProps
  const { decimal, thousand, allowed } = signsOf(props)
  if (thousand === decimal) {
    throw new Error(`
        Decimal separator can't be same as thousand separator.
        thousandSeparator: ${thousand} (thousandSeparator = {true} is same as thousandSeparator = ",")
        decimalSeparator: ${decimal} (default value for decimalSeparator is .)
     `)
  }
  if (props.allowNegative === undefined) props.allowNegative = true
  if (props.prefix?.startsWith('-') && props.allowNegative) {
    console.error(`
      Prefix can't start with '-' when allowNegative is true.
      prefix: ${props.prefix}
      allowNegative: ${props.allowNegative}
    `)
    props.allowNegative = false
  }
  const {
    decimalSeparator: _decimal,
    allowedDecimalSeparators: _allowed,
    thousandsGroupStyle: _style,
    thousandSeparator: _thousand,
    suffix,
    allowNegative,
    allowLeadingZeros,
    onKeyDown = noop,
    onBlur = noop,
    decimalScale,
    fixedDecimalScale,
    prefix = '',
    defaultValue,
    value,
    valueIsNumericString,
    onValueChange,
    ...rest
  } = props
  const format = (text: string) => numericFormatter(text, props)
  const removeFormatting = (text: string, change?: ChangeMeta) => removeNumericFormat(text, change, props)
  const first = isNil(value) ? defaultValue : value
  const isNumeric = (valueIsNumericString ?? (first === '' || (!isDigit(prefix) && !isDigit(suffix) && typeof first === 'string' && !Number.isNaN(Number(first))))) || typeof first === 'number'
  // Only what comes from the page is rounded. What the person writes is cut.
  const rounded = (value: Common['value']) => {
    if (isNothing(value)) return value
    const text = typeof value === 'number' ? digitsOf(value) : value!
    return isNumeric && typeof decimalScale === 'number' ? roundTo(text, decimalScale, Boolean(fixedDecimalScale)) : text
  }
  const [{ numAsString, formattedValue }, change] = useValues(rounded(value), rounded(defaultValue), Boolean(isNumeric), format, removeFormatting, onValueChange)
  return {
    ...rest,
    value: formattedValue,
    valueIsNumericString: false,
    isValidInputCharacter: (sign: string) => sign === decimal || isDigit(sign),
    isCharacterSame({ currentValue, lastValue, formattedValue, currentValueIndex, formattedValueIndex }: Parameters<IsCharacterSame>[0]) {
      const now = currentValue[currentValueIndex]!
      const next = formattedValue[formattedValueIndex]
      const { to } = changeOf(lastValue, currentValue)
      const pointOf = (value: string) => removeFormatting(value).indexOf('.') + prefix.length
      if (value === 0 && fixedDecimalScale && decimalScale && currentValue[to.start] === decimal && pointOf(currentValue) < currentValueIndex && pointOf(formattedValue) > formattedValueIndex) return false
      // Another sign for the point, which the format changed.
      return (currentValueIndex >= to.start && currentValueIndex < to.end && allowed.includes(now) && next === decimal) || now === next
    },
    onValueChange: change,
    format,
    removeFormatting,
    getCaretBoundary: (value: string) => getNumericCaretBoundary(value, props),
    onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
      const input = event.target as HTMLInputElement
      const { key } = event
      const { selectionStart, selectionEnd, value = '' } = input
      const start = selectionStart!
      const back = key === 'Backspace'
      // A part of the prefix does not go out. The sign alone does.
      if ((back || key === 'Delete') && selectionEnd! < prefix.length && value !== '-') return event.preventDefault()
      if (selectionStart === selectionEnd) {
        if (back && value[0] === '-' && start === prefix.length + 1 && allowNegative) setCaret(input, 1)
        if (decimalScale && fixedDecimalScale) {
          if (back && value[start - 1] === decimal) {
            setCaret(input, start - 1)
            event.preventDefault()
          } else if (key === 'Delete' && value[start] === decimal) event.preventDefault()
        }
        if (allowed.includes(key) && value[start] === decimal) setCaret(input, start + 1)
        if (back && value[start - 1] === thousand) setCaret(input, start - 1)
        if (key === 'Delete' && value[start] === thousand) setCaret(input, start + 1)
      }
      onKeyDown(event)
    },
    onBlur(event: FocusEvent<HTMLInputElement>) {
      let text = isDigit(numAsString) ? numAsString : ''
      if (!allowLeadingZeros) text = noZeros(text)
      if (fixedDecimalScale && decimalScale) text = roundTo(text, decimalScale, fixedDecimalScale)
      if (text !== numAsString) change({ formattedValue: format(text), value: text, floatValue: Number.parseFloat(text) }, { event, source: 'event' })
      onBlur(event)
    },
  } as Any
}
export function NumericFormat<BaseType = InputAttributes>(props: NumericFormatProps<BaseType>): ReactElement {
  return createElement(NumberFormatBase as Any, useNumericFormat(props) as Any)
}

const maskAt = (mask: string | string[] = ' ', index: number) => (typeof mask === 'string' ? mask : mask[index] || ' ')

export function patternFormatter<BaseType = InputAttributes>(numStr: string, props: PatternFormatProps<BaseType>): string {
  const { format, allowEmptyFormatting, mask, patternChar = '#' } = props as Pattern
  if (numStr === '' && !allowEmptyFormatting) return ''
  let count = 0
  return Array.from({ length: format.length }, (_, index) => {
    if (format[index] !== patternChar) return format[index]
    const sign = numStr[count] || maskAt(mask, count)
    count++
    return sign
  }).join('')
}
export function removePatternFormat<BaseType = InputAttributes>(value: string, changeMeta: ChangeMeta = whole(value), props: PatternFormatProps<BaseType>): string {
  const { format, patternChar = '#' } = props as Pattern
  const { from, to, lastValue = '' } = changeMeta
  const isPlace = (index: number) => format[index] === patternChar
  if (!isDigit(format)) return onlyDigits(value)
  const digitsAt = (text: string, first: number) => {
    let digits = ''
    for (let index = 0; index < text.length; index++) if (isPlace(first + index) && isDigit(text[index])) digits += text[index]
    return digits
  }
  // The whole text at once, maybe with the format.
  if ((lastValue === '' || from.end - from.start === lastValue.length) && value.length === format.length) {
    for (let index = 0; index < value.length; index++) if (!isPlace(index) && value[index] !== format[index]) return onlyDigits(value)
    return digitsAt(value, 0)
  }
  // Around the change it is still the last value, which has the places of the format.
  return digitsAt(lastValue.substring(0, from.start), 0) + onlyDigits(value.substring(to.start, to.end)) + digitsAt(lastValue.substring(from.end), from.end)
}
export function getPatternCaretBoundary<BaseType = InputAttributes>(formattedValue: string, props: PatternFormatProps<BaseType>): boolean[] {
  const { format, mask, patternChar = '#' } = props as Pattern
  let count = 0
  let empty = -1
  // Where a digit already is.
  const full = Array.from({ length: format.length }, (_, index) => {
    if (format[index] !== patternChar) return false
    const free = formattedValue[index] === maskAt(mask, count++)
    if (free && empty === -1) empty = index
    return !free
  })
  const places = Array.from({ length: formattedValue.length + 1 }, (_, index) => index === empty || !!full[index] || !!full[index - 1])
  places[format.indexOf(patternChar)] = true
  return places
}
export function usePatternFormat<BaseType = InputAttributes>(props: PatternFormatProps<BaseType>): NumberFormatBaseProps<BaseType> {
  const { mask, allowEmptyFormatting: _empty, format, inputMode = 'numeric', onKeyDown = noop, patternChar = '#', value, defaultValue, valueIsNumericString, ...rest } = props as unknown as PatternFormatProps
  if (mask && isDigit(mask.toString())) throw new Error(`Mask ${mask} should not contain numeric character;`)
  const placesOf = (value: string) => getPatternCaretBoundary(value, props)
  const first = isNil(value) ? defaultValue : value
  return {
    ...rest,
    value,
    defaultValue,
    valueIsNumericString: valueIsNumericString ?? (first === '' || (!isDigit(format) && typeof first === 'string' && /^\d+$/.test(first))),
    inputMode,
    format: (text: string) => patternFormatter(text, props),
    removeFormatting: (text: string, change?: ChangeMeta) => removePatternFormat(text, change, props),
    getCaretBoundary: placesOf,
    onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
      const input = event.target as HTMLInputElement
      const { key } = event
      const { selectionStart, selectionEnd, value } = input
      const start = selectionStart!
      if (selectionStart === selectionEnd) {
        let caret = start
        // The cursor goes over the signs of the format to the next digit.
        if (key === 'Backspace') {
          while (caret > 0 && format[caret - 1] !== patternChar) caret--
          caret = placeIn(value, caret, placesOf(value), 'left')
        } else if (key === 'Delete') {
          while (caret < format.length && format[caret] !== patternChar) caret++
          caret = placeIn(value, caret, placesOf(value), 'right')
        } else if (format[caret] !== patternChar && key !== 'ArrowLeft' && key !== 'ArrowRight') caret = placeIn(value, caret + 1, placesOf(value), 'right')
        if (caret !== start) setCaret(input, caret)
      }
      onKeyDown(event)
    },
  } as Any
}
export function PatternFormat<BaseType = InputAttributes>(props: PatternFormatProps<BaseType>): ReactElement {
  return createElement(NumberFormatBase as Any, usePatternFormat(props) as Any)
}
