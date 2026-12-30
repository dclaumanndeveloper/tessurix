/**
 * A field with a calendar: a day, a range, many days, months, quarters, years, weeks and hours.
 * The names, the properties, the classes and the behaviour are the ones of `react-datepicker`.
 */
import { cloneElement, Component, type ComponentType, createElement as h, createRef, type ElementType, type FocusEvent as ReactFocusEvent, Fragment, isValidElement, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactElement, type ReactNode, type ReactPortal, type RefObject, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { clsx } from '../../classes.js'
import { addMinutes, addMonths, addWeeks, addYears, endOfDay, endOfWeek, isAfter, isBefore, startOfDay, subMonths, subWeeks, subYears } from '../../date.js'
import { Calendar, type CalendarOptions, type CalendarProps, type CustomDayNameProps, type CustomHeaderProps, ignored, live, type Pressed } from './datepicker-calendar.js'
import { addDays, firstDate, formatDate, fromZone, type HighlightDate, highlights, holidayNames, isDate, isDayBefore, isDayDisabled, isDayInRange, isEqual, isMonthDisabled, isSameDay, isSameMinute, isYearDisabled, lastDate, monthOfText, newDate, parseDate, safeDate, setTime, toZone, weekOf, write, writeMany, writeRange } from './datepicker-dates.js'
import { Arrow, type FloatingOptions, type Middleware, type Placement, useFloating } from './datepicker-place.js'

export { CalendarContainer } from './datepicker-calendar.js'
export { getDefaultLocale, registerLocale, setDefaultLocale } from './datepicker-dates.js'
export type ReactDatePickerCustomHeaderProps = CustomHeaderProps
export type ReactDatePickerCustomDayNameProps = CustomDayNameProps

type Keyed = ReactKeyboardEvent<HTMLElement>
type Maybe = Date | null | undefined
type Range = [Date | null, Date | null]
interface FieldOptions extends CalendarOptions {
  allowSameDay?: boolean
  'aria-describedby'?: string
  'aria-invalid'?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-required'?: string
  ariaDescribedBy?: string
  ariaInvalid?: string
  ariaLabel?: string
  ariaLabelClose?: string
  ariaLabelledBy?: string
  ariaRequired?: string
  autoComplete?: string
  autoFocus?: boolean
  calendarClassName?: string | undefined
  calendarContainer?: ElementType | undefined
  calendarIconClassName?: string
  /** @deprecated use `calendarIconClassName` */
  calendarIconClassname?: never
  className?: string
  clearButtonClassName?: string
  clearButtonTitle?: string
  closeOnScroll?: boolean | ((event: Event) => boolean)
  customInput?: ReactElement
  customInputRef?: string
  dateFormat?: string | string[]
  dateFormatCalendar?: string
  disabled?: boolean
  dropdownMode?: 'scroll' | 'select'
  enableTabLoop?: boolean
  excludeScrollbar?: boolean
  focusSelectedMonth?: boolean
  form?: string
  highlightDates?: (Date | HighlightDate)[]
  holidays?: { date: string; holidayName: string }[]
  icon?: ReactNode
  id?: string
  isClearable?: boolean
  name?: string
  onBlur?: (event: ReactFocusEvent<HTMLElement>) => void
  onCalendarClose?: VoidFunction
  onCalendarOpen?: VoidFunction
  onChangeRaw?: (event?: Pressed, selectionMeta?: { date: Date; formattedDate: string }) => void
  onClickOutside?: (event: MouseEvent) => void
  onFocus?: (event: ReactFocusEvent<HTMLElement>) => void
  onInputClick?: VoidFunction
  onInputError?: (error: { code: 1; msg: string }) => void
  onKeyDown?: (event: Keyed) => void
  onSelect?: (date: Date | null, event?: Pressed) => void
  open?: boolean
  placeholderText?: string
  popperClassName?: string | undefined
  popperContainer?: ComponentType<{ children?: ReactNode }>
  popperModifiers?: Middleware[]
  popperPlacement?: Placement
  popperProps?: FloatingOptions
  popperTargetRef?: RefObject<HTMLElement | null>
  portalHost?: ShadowRoot
  portalId?: string
  preventOpenOnFocus?: boolean
  rangeSeparator?: string
  readOnly?: boolean
  required?: boolean
  showDateSelect?: boolean
  showIcon?: boolean
  showPopperArrow?: boolean | undefined
  startOpen?: boolean
  strictParsing?: boolean
  tabIndex?: number
  timeZone?: string
  title?: string
  toggleCalendarOnIconClick?: boolean
  value?: string
  withPortal?: boolean
  wrapperClassName?: string
}
export type DatePickerProps = FieldOptions &
  (
    | { selectsRange?: false | undefined; selectsMultiple?: false | undefined; formatMultipleDates?: never; onChange?: (date: Date | null, event?: Pressed) => void }
    | { selectsRange?: true; selectsMultiple?: false | undefined; formatMultipleDates?: never; onChange?: (date: Range, event?: Pressed) => void }
    | { selectsRange?: false | undefined; selectsMultiple?: true; formatMultipleDates?: (dates: Date[], formatDate: (date: Date) => string) => string; onChange?: (dates: Date[] | null, event?: Pressed) => void }
  )
interface DatePickerState {
  open: boolean
  wasHidden: boolean
  lastPreSelectChange?: 'input' | 'navigate'
  inputValue: string | null
  preventFocus: boolean
  preSelection?: Date | null | undefined
  shouldFocusDayInline?: boolean
  monthSelectedIn?: number | undefined
  focused?: boolean
  highlightDates: Map<string, string[]>
  isRenderAriaLiveMessage?: boolean
}

// ---------- Around the calendar ----------
const icon = 'M96 32V64H48C21.5 64 0 85.5 0 112v48H448V112c0-26.5-21.5-48-48-48H352V32c0-17.7-14.3-32-32-32s-32 14.3-32 32V64H160V32c0-17.7-14.3-32-32-32S96 14.3 96 32zM448 192H0V464c0 26.5 21.5 48 48 48H400c26.5 0 48-21.5 48-48V192z'
function iconOf(own: ReactNode, className: string, onClick: ((event?: ReactMouseEvent) => void) | undefined): ReactElement {
  const base = 'react-datepicker__calendar-icon'
  if (typeof own === 'string') return h('i', { className: `${base} ${own} ${className}`, 'aria-hidden': 'true', onClick })
  if (isValidElement<{ className?: string; onClick?: (event: ReactMouseEvent) => void }>(own)) {
    const { props } = own
    const click = (event: ReactMouseEvent) => {
      if (typeof props.onClick === 'function') props.onClick(event)
      onClick?.(event)
    }
    return cloneElement(own, { className: `${props.className || ''} ${base} ${className}`, onClick: click })
  }
  return h('svg', { className: `${base} ${className}`, xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 448 512', onClick }, h('path', { d: icon }))
}
/** The Tab key goes from the last element of the calendar to the first one. */
class TabLoop extends Component<{ on: boolean | undefined; children?: ReactNode }> {
  box = createRef<HTMLDivElement>()
  focus(place: 0 | -1): void {
    const all = [...(this.box.current?.querySelectorAll<HTMLElement>('[tabindex], a, button, input, select, textarea') ?? [])].slice(1, -1)
    const inside = all.filter((one) => one.tabIndex !== -1 && (one instanceof HTMLAnchorElement || !(one as HTMLButtonElement).disabled))
    if (inside.length > 1) inside.at(place)?.focus()
  }
  toLast = (): void => this.focus(-1)
  toFirst = (): void => this.focus(0)
  override render(): ReactNode {
    const base = 'react-datepicker__tab-loop'
    if (this.props.on === false) return this.props.children
    return h('div', { className: base, ref: this.box }, h('div', { className: `${base}__start`, tabIndex: 0, onFocus: this.toLast }), this.props.children, h('div', { className: `${base}__end`, tabIndex: 0, onFocus: this.toFirst }))
  }
}
/** The calendar in another place of the page. */
class Portal extends Component<{ id: string; host: ShadowRoot | undefined; children?: ReactNode }> {
  box: HTMLElement | undefined = typeof document === 'undefined' ? undefined : document.createElement('div')
  override componentDidMount(): void {
    const { id, host } = this.props
    let root = (host || document).getElementById(id)
    if (!root) {
      root = document.createElement('div')
      root.id = id
      ;(host || document.body).appendChild(root)
    }
    root.appendChild(this.box as HTMLElement)
  }
  override componentWillUnmount(): void {
    this.box?.remove()
  }
  override render(): ReactPortal | null {
    return this.box ? createPortal(this.props.children, this.box) : null
  }
}
interface PopperProps {
  own: DatePickerProps
  hidden: boolean
  field: ReactNode
  calendar: ReactNode
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void
}
function Popper({ own, hidden, field, calendar, onKeyDown }: PopperProps): ReactElement {
  const { popperTargetRef, showPopperArrow, monthHeaderPosition: header, portalId } = own
  const at = useFloating(hidden, own.popperPlacement, own.popperModifiers, own.popperProps)
  const { setTarget } = at
  useEffect(() => {
    if (popperTargetRef?.current) setTarget(popperTargetRef.current)
  }, [popperTargetRef, setTarget])
  const base = 'react-datepicker-popper'
  let popper: ReactElement | undefined
  if (!hidden) {
    const className = clsx(base, !showPopperArrow && `${base}-offset`, (header === 'middle' || header === 'bottom') && `${base}--header-${header}`, own.popperClassName)
    popper = h(TabLoop, { on: own.enableTabLoop }, h('div', { ref: at.setBox, style: at.style, className, 'data-placement': at.placement, onKeyDown }, calendar, showPopperArrow && h(Arrow, { at })))
  }
  if (own.popperContainer) popper = h(own.popperContainer, {}, popper)
  if (portalId && !hidden) popper = h(Portal, { id: portalId, host: own.portalHost }, popper)
  return h(Fragment, null, h('div', { ref: at.setReference, className: clsx('react-datepicker-wrapper', own.wrapperClassName) }, field), popper)
}

// ---------- The field ----------
const otherMonth = (a: Maybe, b: Maybe): boolean => (a && b ? a.getMonth() !== b.getMonth() || a.getFullYear() !== b.getFullYear() : a !== b)
const timeOf = (date: Date, from: Date, seconds = false): Date => setTime(date, from.getHours(), from.getMinutes(), seconds ? from.getSeconds() : 0)
const isInput = (target: unknown): target is HTMLInputElement => target instanceof HTMLInputElement
const textOf = (event: Pressed | undefined): string | null => (isInput(event?.target) ? event.target.value : null)

export class DatePicker extends Component<DatePickerProps, DatePickerState> {
  static get defaultProps() {
    return {
      allowSameDay: false,
      dateFormat: 'MM/dd/yyyy',
      dateFormatCalendar: 'LLLL yyyy',
      disabled: false,
      disabledKeyboardNavigation: false,
      dropdownMode: 'scroll' as const,
      preventOpenOnFocus: false,
      monthsShown: 1,
      outsideClickIgnoreClass: ignored,
      readOnly: false,
      rangeSeparator: ' - ',
      withPortal: false,
      selectsDisabledDaysInRange: false,
      shouldCloseOnSelect: true,
      showTimeSelect: false,
      showTimeInput: false,
      showPreviousMonths: false,
      showMonthYearPicker: false,
      showFullMonthYearPicker: false,
      showTwoColumnMonthYearPicker: false,
      showFourColumnMonthYearPicker: false,
      showYearPicker: false,
      showQuarterYearPicker: false,
      showWeekPicker: false,
      strictParsing: false,
      swapRange: false,
      timeIntervals: 30,
      timeCaption: 'Time',
      previousMonthAriaLabel: 'Previous Month',
      previousMonthButtonLabel: 'Previous Month',
      nextMonthAriaLabel: 'Next Month',
      nextMonthButtonLabel: 'Next Month',
      previousYearAriaLabel: 'Previous Year',
      previousYearButtonLabel: 'Previous Year',
      nextYearAriaLabel: 'Next Year',
      nextYearButtonLabel: 'Next Year',
      timeInputLabel: 'Time',
      enableTabLoop: true,
      yearItemNumber: 12,
      focusSelectedMonth: false,
      showPopperArrow: true,
      excludeScrollbar: true,
      customTimeInput: null,
      calendarStartDay: undefined,
      toggleCalendarOnIconClick: false,
      usePointerEvent: false,
    }
  }
  /** The calendar, while it is open. */
  calendar: Calendar | null = null
  /** The field. */
  input: HTMLElement | null = null
  preventFocusTimeout: ReturnType<typeof setTimeout> | undefined
  inputFocusTimeout: ReturnType<typeof setTimeout> | undefined
  constructor(props: DatePickerProps) {
    super(props)
    this.state = this.calcInitialState()
  }
  override componentDidMount(): void {
    window.addEventListener('scroll', this.onScroll, true)
    document.addEventListener('visibilitychange', this.setHiddenStateOnVisibilityHidden)
  }
  override componentDidUpdate(before: DatePickerProps, { open, focused }: DatePickerState): void {
    const { props, state } = this
    if (props.selectsRange && otherMonth(before.startDate, props.startDate)) this.setPreSelection(props.startDate)
    else if (otherMonth(before.selected, props.selected)) this.setPreSelection(props.selected)
    const opened = !open && state.open
    if ((state.monthSelectedIn !== undefined && before.monthsShown !== props.monthsShown) || (props.selectsRange && opened && state.monthSelectedIn !== 0)) this.setState({ monthSelectedIn: 0 })
    if (before.highlightDates !== props.highlightDates) this.setState({ highlightDates: highlights(props.highlightDates) })
    if (!focused && !isEqual(before.selected, props.selected)) this.setState({ inputValue: null })
    if (opened) props.onCalendarOpen?.()
    if (open && !state.open) props.onCalendarClose?.()
  }
  override componentWillUnmount(): void {
    clearTimeout(this.preventFocusTimeout)
    window.removeEventListener('scroll', this.onScroll, true)
    document.removeEventListener('visibilitychange', this.setHiddenStateOnVisibilityHidden)
  }

  // ----- What is chosen
  getPreSelection = (): Date => {
    const { openToDate, selectsEnd, selectsStart, startDate, endDate, timeZone } = this.props
    return toZone(openToDate || (selectsEnd && startDate) || (selectsStart && endDate) || newDate(), timeZone)
  }
  calcInitialState = (): DatePickerState => {
    const { props } = this
    const near = this.getPreSelection()
    const [low, high] = [firstDate(props), lastDate(props)]
    const bounded = low && isBefore(near, startOfDay(low)) ? low : high && isAfter(near, endOfDay(high)) ? high : near
    const own = props.selectsRange ? props.startDate : props.selected
    return { open: props.startOpen || false, preventFocus: false, inputValue: null, preSelection: own ? toZone(own, props.timeZone) : bounded, highlightDates: highlights(props.highlightDates), focused: false, shouldFocusDayInline: false, isRenderAriaLiveMessage: false, wasHidden: false }
  }
  get dateFormat(): string | string[] {
    return this.props.dateFormat ?? 'MM/dd/yyyy'
  }
  getInputValue = (): string => {
    const { props } = this
    const { inputValue } = this.state
    const how = { dateFormat: this.dateFormat, locale: props.locale }
    if (typeof props.value === 'string') return props.value
    if (typeof inputValue === 'string') return inputValue
    if (props.selectsRange) return writeRange(props.startDate, props.endDate, how, props.rangeSeparator || ' - ')
    if (!props.selectsMultiple) return write(props.selected, how)
    const dates = props.selectedDates ?? []
    return props.formatMultipleDates ? props.formatMultipleDates(dates, (date) => write(date, how)) : writeMany(dates, how)
  }
  /** Gives the page a value: a day, a range or a list of days. */
  tell(value: Date | null | Range | Date[], event?: Pressed): void {
    ;(this.props.onChange as ((value: Date | null | Range | Date[], event?: Pressed) => void) | undefined)?.(value, event)
  }
  setHiddenStateOnVisibilityHidden = (): void => {
    if (document.visibilityState === 'hidden') this.setState({ wasHidden: true })
  }

  // ----- Focus
  setFocus = (): void => {
    this.input?.focus?.({ preventScroll: true })
  }
  setBlur = (): void => {
    this.input?.blur?.()
    this.cancelFocusInput()
  }
  deferBlur = (): void => {
    requestAnimationFrame(this.setBlur)
  }
  cancelFocusInput = (): void => {
    clearTimeout(this.inputFocusTimeout)
    this.inputFocusTimeout = undefined
  }
  deferFocusInput = (): void => {
    this.cancelFocusInput()
    this.inputFocusTimeout = setTimeout(this.setFocus, 1)
  }
  /** The field has the focus again, and that does not open the calendar. */
  focusLater = (): void => {
    this.preventFocusTimeout = setTimeout(() => {
      this.setFocus()
      this.setState({ preventFocus: false })
    })
  }
  sendFocusBackToInput = (): void => {
    clearTimeout(this.preventFocusTimeout)
    this.setState({ preventFocus: true }, this.focusLater)
  }
  setOpen = (open: boolean, skipSetBlur = false): void => {
    this.setState({ open, preSelection: open && this.state.open ? this.state.preSelection : this.calcInitialState().preSelection, lastPreSelectChange: 'navigate' }, () => {
      if (open) return
      this.setState(
        ({ focused = false }) => ({ focused: skipSetBlur && focused }),
        () => {
          if (!skipSetBlur) this.deferBlur()
          this.setState({ inputValue: null })
        },
      )
    })
  }
  isCalendarOpen = (): boolean => {
    const { open, disabled, readOnly } = this.props
    return open === undefined ? this.state.open && !disabled && !readOnly : open
  }
  toggleCalendar = (): void => this.setOpen(!this.state.open)
  handleFocus = (event: ReactFocusEvent<HTMLElement>): void => {
    const { props, state } = this
    // The browser gives the focus back after another tab: that alone does not open it.
    const may = state.wasHidden ? state.open : true
    if (state.wasHidden) this.setState({ wasHidden: false })
    if (!state.preventFocus) {
      props.onFocus?.(event)
      if (may && !props.preventOpenOnFocus && !props.readOnly) this.setOpen(true)
    }
    this.setState({ focused: true })
  }
  handleBlur = (event: ReactFocusEvent<HTMLElement>): void => {
    const { props, state } = this
    if (!state.open || props.withPortal || props.showTimeInput) props.onBlur?.(event)
    // Only what a mask leaves: the field was emptied.
    if (state.inputValue && !/[a-zA-Z0-9]/.test(state.inputValue) && props.selected) this.setSelected(null, undefined, true)
    this.setState({ inputValue: null })
    if (this.state.open && this.props.open === false) this.setOpen(false)
    this.setState({ focused: false })
  }
  handleCalendarClickOutside = (event: MouseEvent): void => {
    this.props.onClickOutside?.(event)
    if (!this.props.inline && !event.defaultPrevented) this.setOpen(false)
    if (this.props.withPortal) event.preventDefault()
  }

  // ----- Typed
  handleChange = (...all: [event?: Pressed, selectionMeta?: { date: Date; formattedDate: string }]): void => {
    const { props, dateFormat } = this
    const [event] = all
    if (props.onChangeRaw) {
      props.onChangeRaw.apply(this, all)
      if (!event || typeof event.isDefaultPrevented !== 'function' || event.isDefaultPrevented()) return
    }
    const written = textOf(event)
    this.setState({ inputValue: written, lastPreSelectChange: 'input' })
    const { locale, strictParsing: strict = false } = props
    const value = written ?? ''
    if (props.selectsRange) {
      const separator = props.rangeSeparator as string
      const short = separator.trim()
      const [from = '', to = ''] = value.split(dateFormat.includes(short) ? separator : short, 2).map((part) => part.trim())
      const start = parseDate(from, dateFormat, locale, strict)
      const end = start ? parseDate(to, dateFormat, locale, strict) : null
      if (safeDate(props.startDate)?.getTime() === start?.getTime() && safeDate(props.endDate)?.getTime() === end?.getTime()) return
      if ((start && isDayDisabled(start, props)) || (end && isDayDisabled(end, props))) return
      if (start) this.setState({ preSelection: start })
      this.tell([start, end], event)
      return
    }
    const date = parseDate(value, dateFormat, locale, strict, props.selected ?? undefined)
    if (date || !value) this.setSelected(date, event, true)
    else if (!props.inline) {
      const month = monthOfText(value, this.state.preSelection ?? newDate())
      if (month && !(props.minDate && isBefore(month, props.minDate)) && !(props.maxDate && isAfter(month, props.maxDate))) this.setState({ preSelection: month })
    }
  }

  // ----- Chosen in the calendar
  handleSelect = (date: Date, event?: Pressed, monthSelectedIn?: number): void => {
    const { props } = this
    if (props.readOnly) return
    const { startDate, shouldCloseOnSelect: close } = props
    const complete = !props.selectsRange || (startDate && !props.endDate && (props.swapRange || !isDayBefore(date, startDate)))
    if (close && !props.showTimeSelect && complete) this.sendFocusBackToInput()
    props.onChangeRaw?.(event, { date, formattedDate: write(date, { dateFormat: this.dateFormat, locale: props.locale }) })
    this.setSelected(date, event, false, monthSelectedIn)
    if (props.showDateSelect) this.setState({ isRenderAriaLiveMessage: true })
    if (!close || props.showTimeSelect) this.setPreSelection(date)
    else if (complete) this.setOpen(false)
  }
  setSelected = (date: Date | null, event?: Pressed, keepInput?: boolean, monthSelectedIn?: number): void => {
    const { props } = this
    const { selected, minTime } = props
    let next = date && fromZone(date, props.timeZone)
    if (next && (props.showYearPicker ? isYearDisabled(next.getFullYear(), props) : props.showMonthYearPicker ? isMonthDisabled(next, props) : isDayDisabled(next, props))) return
    if (!isEqual(selected, next) || props.allowSameDay || props.selectsRange || props.selectsMultiple) {
      if (next) {
        const hours = props.showTimeSelect || props.showTimeSelectOnly
        if (selected && !(keepInput && (hours || props.showTimeInput))) next = timeOf(next, selected, true)
        if (!keepInput && hours && minTime) next = timeOf(next, minTime, true)
        if (!props.inline) this.setState({ preSelection: next })
        if (!props.focusSelectedMonth) this.setState({ monthSelectedIn })
      }
      if (props.selectsRange) this.tell(this.rangeWith(next), event)
      else if (!props.selectsMultiple) this.tell(next, event)
      else if (next) {
        const dates = props.selectedDates ?? []
        const others = dates.filter((one) => !isSameDay(one, next))
        this.tell(others.length < dates.length ? others : [...dates, next], event)
      }
    }
    if (keepInput) return
    props.onSelect?.(next, event)
    this.setState({ inputValue: null })
  }
  /** The range after one more day is chosen. */
  rangeWith(day: Date | null): Range {
    const { startDate, endDate, swapRange } = this.props
    if (startDate && !endDate) {
      if (!day) return [null, null]
      if (!isDayBefore(day, startDate)) return [startDate, day]
      return [day, swapRange ? startDate : null]
    }
    return [day, !startDate && endDate && day && isDayBefore(day, endDate) ? endDate : null]
  }
  setPreSelection = (date?: Date | null): void => {
    const { minDate, maxDate, readOnly } = this.props
    if (readOnly) return
    if (date) {
      const [low, high] = [isDate(minDate) ? minDate : undefined, isDate(maxDate) ? maxDate : undefined]
      if (low && high ? !isDayInRange(date, low, high) : (low && !(date >= startOfDay(low))) || (high && !(date < endOfDay(high)))) return
    }
    this.setState({ preSelection: date })
  }
  handleTimeChange = (time: Date, which?: 'start' | 'end'): void => {
    const { props } = this
    if (props.selectsMultiple) return
    const { startDate, endDate, selected, timeZone: zone } = props
    const zoned = (date: Maybe) => (date ? fromZone(date, zone) : null)
    if (!props.selectsRange) {
      const next = selected ? time : timeOf(this.getPreSelection(), time)
      this.setState({ preSelection: next })
      this.tell(zoned(next))
    } else {
      const side = which ?? (startDate ? (endDate ? 'end' : 'start') : undefined)
      const old = side === 'start' ? startDate : side && endDate
      if (old || !side) {
        const next = timeOf(old || this.getPreSelection(), time)
        this.setState({ preSelection: next })
        if (side) this.tell(side === 'start' ? [zoned(next), zoned(endDate)] : [zoned(startDate), zoned(next)])
      }
    }
    if (props.showTimeInput) this.setOpen(true)
    else if (props.shouldCloseOnSelect) {
      this.sendFocusBackToInput()
      this.setOpen(false)
    }
    if (props.showTimeSelectOnly || props.showTimeSelect) this.setState({ isRenderAriaLiveMessage: true })
    this.setState({ inputValue: null })
  }
  onInputClick = (): void => {
    if (!this.props.disabled && !this.props.readOnly) this.setOpen(true)
    this.props.onInputClick?.()
  }

  // ----- Keys
  find(selector: string): HTMLElement | null {
    return this.calendar?.containerRef.current?.querySelector<HTMLElement>(selector) ?? null
  }
  /** Up and down in the field, when only the hour is chosen. */
  handleTimeOnlyArrowKey = (key: string): void => {
    const { props, dateFormat } = this
    const now = safeDate(props.selected) || this.state.preSelection || newDate()
    const step = props.timeIntervals ?? 30
    const minutes = now.getHours() * 60 + now.getMinutes()
    const next = addMinutes(startOfDay(now), key === 'ArrowUp' ? Math.max(0, minutes - step) : Math.min(24 * 60 - step, minutes + step))
    this.setState({ preSelection: next, inputValue: formatDate(next, (Array.isArray(dateFormat) ? dateFormat[0] : dateFormat) || 'MM/dd/yyyy', props.locale) })
    if (props.selectsRange || props.selectsMultiple) return
    this.tell(props.selected ? next : timeOf(this.getPreSelection(), next))
    if (props.showTimeSelectOnly || props.showTimeSelect) this.setState({ isRenderAriaLiveMessage: true })
    requestAnimationFrame(() => this.scrollToTimeOption(next))
  }
  handleTimeOnlyEnterKey = (event: Keyed): void => {
    const { props } = this
    const near = this.state.preSelection || safeDate(props.selected) || newDate()
    const typed = parseDate((event.target as HTMLInputElement).value, this.dateFormat, props.locale, props.strictParsing ?? false, near)
    const item = typed ? '' : this.find(".react-datepicker__time-list-item[tabindex='0']")?.textContent?.trim()
    this.handleTimeChange(typed ?? ((item && this.hourOf(item, near)) || near))
    this.setOpen(false)
    this.sendFocusBackToInput()
  }
  hourOf(text: string, near: Date): Date | null {
    return parseDate(text, this.props.timeFormat || 'p', this.props.locale, false, near)
  }
  scrollToTimeOption = (time: Date): void => {
    const items = [...(this.calendar?.containerRef.current?.querySelectorAll<HTMLElement>('.react-datepicker__time-list-item') ?? [])]
    let found: HTMLElement | undefined
    let nearest = Number.POSITIVE_INFINITY
    for (const item of items) {
      const text = item.textContent?.trim()
      const hour = text ? this.hourOf(text, time) : null
      if (!hour) continue
      const far = isSameMinute(hour, time) ? -1 : Math.abs(hour.getTime() - time.getTime())
      if (far >= nearest) continue
      nearest = far
      found = item
      if (far < 0) break
    }
    if (!found) return
    for (const item of items) item.tabIndex = -1
    found.tabIndex = 0
    found.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  complain(): void {
    this.props.onInputError?.({ code: 1, msg: 'Date input not valid.' })
  }
  inputOk = (): boolean => isDate(this.state.preSelection)
  onInputKeyDown = (event: Keyed): void => {
    const { props } = this
    props.onKeyDown?.(event)
    const { key } = event
    const { open } = this.state
    const arrow = key === 'ArrowDown' || key === 'ArrowUp'
    if (!open) {
      if (!props.inline && !props.preventOpenOnFocus && (arrow || key === 'Enter')) this.onInputClick()
      return
    }
    if (props.showTimeSelectOnly && (arrow || key === 'Enter')) {
      event.preventDefault()
      if (arrow) this.handleTimeOnlyArrowKey(key)
      else this.handleTimeOnlyEnterKey(event)
      return
    }
    if (arrow) {
      event.preventDefault()
      const name = props.showWeekPicker && props.showWeekNumbers ? 'week-number' : props.showFullMonthYearPicker || props.showMonthYearPicker ? 'month-text' : 'day'
      this.find(`.react-datepicker__${name}[tabindex="0"]`)?.focus({ preventScroll: true })
      return
    }
    if (key === 'Enter' || key === 'Escape') {
      const day = newDate(this.state.preSelection)
      event.preventDefault()
      ;(event.target as HTMLElement).blur()
      if (key === 'Enter' && this.inputOk() && this.state.lastPreSelectChange === 'navigate') {
        this.handleSelect(day, event)
        if (!props.shouldCloseOnSelect) this.setPreSelection(day)
      } else {
        if (key === 'Escape') this.sendFocusBackToInput()
        this.setOpen(false)
      }
    } else if (key === 'Tab') this.setOpen(false)
    if (!this.inputOk()) this.complain()
  }
  onPortalKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    this.setState({ preventFocus: true }, () => {
      this.setOpen(false)
      this.focusLater()
    })
  }
  onPopperKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    this.sendFocusBackToInput()
    this.setOpen(false)
  }
  /** The day that a key goes to, or nothing when the key does not move. */
  dayAfter(key: string, date: Date, shift: boolean): Date | undefined {
    const { showWeekPicker, locale, calendarStartDay } = this.props
    if (key === 'ArrowRight') return showWeekPicker ? addWeeks(date, 1) : addDays(date, 1)
    if (key === 'ArrowLeft') return showWeekPicker ? subWeeks(date, 1) : addDays(date, -1)
    if (key === 'ArrowUp') return subWeeks(date, 1)
    if (key === 'ArrowDown') return addWeeks(date, 1)
    if (key === 'PageUp') return shift ? subYears(date, 1) : subMonths(date, 1)
    if (key === 'PageDown') return shift ? addYears(date, 1) : addMonths(date, 1)
    if (key === 'Home') return weekOf(date, locale, calendarStartDay)
    if (key === 'End') return endOfWeek(date)
  }
  /** The same, without the days that may not be chosen. */
  openDayAfter(pressed: string, from: Date, shift: boolean): Date | undefined {
    const { props } = this
    const { minDate, maxDate } = props
    let key = pressed
    const go = (date: Date) => this.dayAfter(key, date, shift) as Date
    let day = this.dayAfter(key, from, shift)
    if (!day) return
    for (let i = 0; i < 40; i++) {
      if (minDate && day < minDate) {
        key = 'ArrowRight'
        day = isDayDisabled(minDate, props) ? go(day) : minDate
      }
      if (maxDate && day > maxDate) {
        key = 'ArrowLeft'
        day = isDayDisabled(maxDate, props) ? go(day) : maxDate
      }
      if (!isDayDisabled(day, props)) return day
      if (key === 'PageUp' || key === 'Home') key = 'ArrowRight'
      if (key === 'PageDown' || key === 'End') key = 'ArrowLeft'
      day = go(day)
    }
    return from
  }
  onDayKeyDown = (event: Keyed): void => {
    const { props } = this
    props.onKeyDown?.(event)
    if (props.disabledKeyboardNavigation) return
    const { key } = event
    const now = newDate(this.state.preSelection)
    if (key === 'Enter') {
      event.preventDefault()
      this.handleSelect(now, event)
      if (!props.shouldCloseOnSelect) this.setPreSelection(now)
      return
    }
    if (key === 'Escape') {
      event.preventDefault()
      this.setOpen(false)
      if (!this.inputOk()) this.complain()
      return
    }
    const next = this.openDayAfter(key, now, event.shiftKey)
    if (!next) {
      this.complain()
      return
    }
    event.preventDefault()
    this.setState({ lastPreSelectChange: 'navigate' })
    if (props.adjustDateOnChange) this.setSelected(next)
    this.setPreSelection(next)
    if (props.inline) this.setState({ shouldFocusDayInline: true })
  }
  onClearClick = (event?: ReactMouseEvent<HTMLButtonElement>): void => {
    event?.preventDefault?.()
    this.sendFocusBackToInput()
    this.tell(this.props.selectsRange ? [null, null] : null, event)
    this.setState({ inputValue: null })
  }
  clear = (): void => this.onClearClick()
  onScroll = (event: Event): void => {
    const { closeOnScroll: close } = this.props
    const { target } = event
    if (typeof close === 'function' ? close(event) : close === true && (target === document || target === document.documentElement || target === document.body)) this.setOpen(false)
  }
  handleMonthSelectedInChange = (monthSelectedIn: number): void => this.setState({ monthSelectedIn })

  // ----- Drawn
  keepCalendar = (calendar: Calendar | null): void => {
    this.calendar = calendar
  }
  keepInput = (input: HTMLElement | null): void => {
    this.input = input
  }
  holidays: { from?: DatePickerProps['holidays']; names?: Map<string, string[]> } = {}
  renderCalendar = (): ReactElement | null => {
    const { props } = this
    if (!props.inline && !this.isCalendarOpen()) return null
    if (!this.holidays.names || this.holidays.from !== props.holidays) this.holidays = { from: props.holidays, names: holidayNames(props.holidays) }
    return h(Calendar, {
      ...props,
      ...this.state,
      ref: this.keepCalendar,
      setOpen: this.setOpen,
      dateFormat: props.dateFormatCalendar ?? 'LLLL yyyy',
      onSelect: this.handleSelect,
      onClickOutside: this.handleCalendarClickOutside,
      holidays: this.holidays.names,
      onDropdownFocus: this.cancelFocusInput,
      onTimeChange: this.handleTimeChange,
      className: props.calendarClassName,
      container: props.calendarContainer,
      handleOnKeyDown: props.onKeyDown,
      handleOnDayKeyDown: this.onDayKeyDown,
      setPreSelection: this.setPreSelection,
      dropdownMode: props.dropdownMode ?? 'scroll',
      onMonthSelectedInChange: this.handleMonthSelectedInChange,
    } as unknown as CalendarProps)
  }
  /** Said by a screen reader after a choice. */
  renderAriaLiveRegion = (): ReactElement => {
    const { props } = this
    const long = props.showTimeInput || props.showTimeSelect ? 'PPPPp' : 'PPPP'
    const text = (date: Maybe, dateFormat: string | string[]) => write(date, { dateFormat, locale: props.locale })
    if (props.selectsRange) return live(`Selected start date: ${text(props.startDate, long)}. ${props.endDate ? `End date: ${text(props.endDate, long)}` : ''}`)
    const [name, how] = props.showTimeSelectOnly ? (['time', this.dateFormat] as const) : props.showYearPicker ? ['year', 'yyyy'] : props.showMonthYearPicker ? ['month', 'MMMM yyyy'] : props.showQuarterYearPicker ? ['quarter', 'yyyy, QQQ'] : ['date', long]
    return live(`Selected ${name}: ${text(props.selected, how)}`)
  }
  renderDateInput = (): ReactElement => {
    const { props } = this
    const field = (props.customInput || h('input', { type: 'text' })) as ReactElement<{ className?: string }>
    const aria: Record<string, string> = {}
    const about = { describedby: props.ariaDescribedBy, invalid: props.ariaInvalid, label: props.ariaLabel, labelledby: props.ariaLabelledBy, required: props.ariaRequired }
    for (const name of Object.keys(about) as (keyof typeof about)[]) {
      const value = props[`aria-${name}`] ?? about[name]
      if (value != null) aria[`aria-${name}`] = value
    }
    return cloneElement(field, {
      [props.customInputRef || 'ref']: this.keepInput,
      value: this.getInputValue(),
      onBlur: this.handleBlur,
      onChange: this.handleChange,
      onClick: this.onInputClick,
      onFocus: this.handleFocus,
      onKeyDown: this.onInputKeyDown,
      id: props.id,
      name: props.name,
      form: props.form,
      autoFocus: props.autoFocus,
      placeholder: props.placeholderText,
      disabled: props.disabled,
      autoComplete: props.autoComplete,
      className: clsx(field.props.className, props.className, this.state.open && (props.outsideClickIgnoreClass || ignored)),
      title: props.title,
      readOnly: props.readOnly,
      required: props.required,
      tabIndex: props.tabIndex,
      ...aria,
    } as object)
  }
  renderClearButton = (): ReactElement | null => {
    const { props } = this
    if (!props.isClearable || props.readOnly || !(props.selected != null || props.startDate != null || props.endDate != null || props.selectedDates?.length)) return null
    const base = 'react-datepicker__close-icon'
    return h('button', { type: 'button', className: clsx(base, props.clearButtonClassName, props.disabled && `${base}--disabled`), disabled: props.disabled, 'aria-label': props.ariaLabelClose ?? 'Close', onClick: this.onClearClick, title: props.clearButtonTitle, tabIndex: -1 })
  }
  renderInputContainer(): ReactElement {
    const { props, state } = this
    const { calendarIconClassname: old, calendarIconClassName: name } = props as { calendarIconClassname?: string; calendarIconClassName?: string }
    if (old) console.warn('calendarIconClassname props is deprecated. should use calendarIconClassName props.')
    return h(
      'div',
      { className: `react-datepicker__input-container${props.showIcon ? ' react-datepicker__view-calendar-icon' : ''}` },
      props.showIcon && iconOf(props.icon, clsx(name || old, state.open && ignored), props.toggleCalendarOnIconClick ? this.toggleCalendar : undefined),
      state.isRenderAriaLiveMessage && this.renderAriaLiveRegion(),
      this.renderDateInput(),
      this.renderClearButton(),
    )
  }
  override render(): ReactElement | null {
    const { props } = this
    const calendar = this.renderCalendar()
    if (props.inline) return calendar
    const field = this.renderInputContainer()
    if (!props.withPortal) return h(Popper, { own: props, hidden: !this.isCalendarOpen(), field, calendar, onKeyDown: this.onPopperKeyDown })
    if (!this.state.open) return h(Fragment, null, field, null)
    const over = h(TabLoop, { on: props.enableTabLoop }, h('div', { className: 'react-datepicker__portal', tabIndex: -1, onKeyDown: this.onPortalKeyDown }, calendar))
    return h(Fragment, null, field, props.portalId ? h(Portal, { id: props.portalId, host: props.portalHost }, over) : over)
  }
}
export default DatePicker
