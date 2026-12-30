/** The calendar of the date picker: the months, the years, the hours and the header. */
import { type ChangeEvent, cloneElement, Component, createElement as h, createRef, type CSSProperties, type ElementType, type FocusEvent as ReactFocusEvent, Fragment, type HTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, memo, type MouseEvent as ReactMouseEvent, type ReactElement, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { clsx } from '../../classes.js'
import { addMinutes, addMonths, addQuarters, addWeeks, addYears, differenceInDays, endOfMonth, getISOWeek, getQuarter, isAfter, isBefore, setMonth, setQuarter, setYear, startOfDay, startOfMonth, startOfQuarter, startOfYear, subMonths, subQuarters, subYears } from '../../date.js'
import { addDays, between, ends, firstDate, hoursOf, isDayDisabled, isDayExcluded, isDayInRange, isEqual, isMonthClosed, isMonthDisabled, isMonthInRange, isQuarterDisabled, isQuarterInRange, isSameDay, isSameMinute, isSameMonth, isSameQuarter, isSameYear, isTimeOff, isValid, isYearDisabled, isYearInRange, keyOf, lastDate, type Limits, type Locale, monthName, newDate, pad, quarterName, safeDate, type TimeLimits, weekOf, writer, yearsOf } from './datepicker-dates.js'

type Maybe = Date | null | undefined
export type Pressed = ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLElement>
type Keyed = ReactKeyboardEvent<HTMLElement>
type Loose<T> = { [K in keyof T]?: T[K] | undefined }
export interface CustomHeaderProps {
  date: Date
  customHeaderCount: number
  monthDate: Date
  changeMonth: (month: number) => void
  changeYear: (year: number) => void
  decreaseMonth: VoidFunction
  increaseMonth: VoidFunction
  decreaseYear: VoidFunction
  increaseYear: VoidFunction
  prevMonthButtonDisabled: boolean
  nextMonthButtonDisabled: boolean
  prevYearButtonDisabled: boolean
  nextYearButtonDisabled: boolean
  visibleYearsRange?: { startYear: number; endYear: number }
}
export interface CustomDayNameProps {
  day: Date
  shortName: string
  fullName: string
  locale?: Locale
  customDayNameCount: number
}
/** What the page may choose about the calendar. */
export interface CalendarOptions extends Limits, TimeLimits {
  adjustDateOnChange?: boolean
  calendarStartDay?: 0 | 1 | 2 | 3 | 4 | 5 | 6
  children?: ReactNode
  chooseDayAriaLabelPrefix?: string | undefined
  customTimeInput?: ReactElement<{ date?: Date; value: string; onChange: (time: string) => void }> | null
  date?: Date
  dayClassName?: (date: Date) => string
  dayNamesHeader?: ReactNode
  disabledDayAriaLabelPrefix?: string | undefined
  disabledKeyboardNavigation?: boolean
  endDate?: Date | null
  fixedHeight?: boolean
  forceShowMonthNavigation?: boolean
  formatWeekDay?: (date: string) => string
  formatWeekNumber?: (date: Date) => number
  injectTimes?: Date[]
  inline?: boolean
  isWeekDisabled?: boolean
  locale?: Locale
  monthAriaLabelPrefix?: string | undefined
  monthClassName?: (date: Date) => string
  monthFooter?: ReactNode
  monthHeader?: ReactNode
  monthHeaderPosition?: 'top' | 'middle' | 'bottom'
  monthsShown?: number
  nextMonthAriaLabel?: string
  nextMonthButtonLabel?: ReactNode
  nextYearAriaLabel?: string
  nextYearButtonLabel?: ReactNode
  onDayMouseEnter?: (date: Date) => void
  onMonthChange?: (date: Date) => void
  onMonthMouseLeave?: VoidFunction
  onMonthSelectedInChange?: (monthSelectedIn: number) => void
  onWeekSelect?: (day: Date, weekNumber: number, event: ReactMouseEvent<HTMLDivElement>) => void
  onYearChange?: (date: Date) => void
  onYearMouseEnter?: (event: ReactMouseEvent<HTMLDivElement>, year: number) => void
  onYearMouseLeave?: (event: ReactMouseEvent<HTMLDivElement>, year: number) => void
  openToDate?: Date
  outsideClickIgnoreClass?: string
  peekNextMonth?: boolean
  previousMonthAriaLabel?: string
  previousMonthButtonLabel?: ReactNode
  previousYearAriaLabel?: string
  previousYearButtonLabel?: ReactNode
  renderCustomDayName?: (props: CustomDayNameProps) => ReactNode
  renderCustomHeader?: (props: CustomHeaderProps) => ReactElement
  renderDayContents?: (day: number, date: Date) => ReactNode
  renderMonthContent?: (month: number, shortMonthText: string, fullMonthText: string, day: Date) => ReactNode
  renderQuarterContent?: (quarter: number, shortQuarter: string) => ReactNode
  renderYearContent?: (year: number) => ReactNode
  scrollableMonthYearDropdown?: boolean
  scrollableYearDropdown?: boolean
  selected?: Date | null
  selectedDates?: Date[]
  selectingDate?: Date
  selectsDisabledDaysInRange?: boolean
  selectsEnd?: boolean
  selectsStart?: boolean
  shouldCloseOnSelect?: boolean
  showDisabledMonthNavigation?: boolean
  showFourColumnMonthYearPicker?: boolean
  showFullMonthYearPicker?: boolean
  showMonthDropdown?: boolean
  showMonthYearDropdown?: boolean | undefined
  showMonthYearPicker?: boolean
  showPreviousMonths?: boolean
  showQuarterYearPicker?: boolean
  showTimeCaption?: boolean
  showTimeInput?: boolean
  showTimeSelect?: boolean
  showTimeSelectOnly?: boolean
  showTwoColumnMonthYearPicker?: boolean
  showWeekNumbers?: boolean | undefined
  showWeekPicker?: boolean
  showYearDropdown?: boolean
  showYearPicker?: boolean
  startDate?: Date | null
  swapRange?: boolean
  timeCaption?: string
  timeClassName?: (time: Date) => string
  timeFormat?: string | undefined
  timeInputLabel?: string
  timeIntervals?: number | undefined
  todayButton?: ReactNode
  useShortMonthInDropdown?: boolean
  usePointerEvent?: boolean
  useWeekdaysShort?: boolean
  weekAriaLabelPrefix?: string | undefined
  weekClassName?: (date: Date) => string
  weekDayClassName?: (date: Date) => string
  weekLabel?: string
  yearClassName?: (date: Date) => string
  yearDropdownItemNumber?: number
  yearItemNumber?: number
}
/** What comes from the field. */
interface FromField {
  className: string
  container: ElementType
  dateFormat: string
  dropdownMode: 'scroll' | 'select'
  highlightDates: Map<string, string[]>
  holidays: Map<string, string[]>
  monthSelectedIn: number
  preSelection: Date | null
  selectsMultiple: boolean
  selectsRange: boolean
  shouldFocusDayInline: boolean
  handleOnDayKeyDown: (event: Keyed) => void
  handleOnKeyDown: (event: Keyed) => void
  onClickOutside: (event: MouseEvent) => void
  onDropdownFocus: (event: ReactFocusEvent<HTMLDivElement>) => void
  onSelect: (day: Date, event?: Pressed, monthSelectedIn?: number) => void
  onTimeChange: (time: Date, which?: 'start' | 'end') => void
  setOpen: (open: boolean) => void
  setPreSelection: (date?: Date | null) => void
}
export type CalendarProps = Loose<Omit<CalendarOptions, keyof FromField>> & Loose<FromField>

// ---------- Small parts ----------
export const ignored = 'react-datepicker-ignore-onclickoutside'
const contents: CSSProperties = { display: 'contents' }
/** Tells of each press out of it. */
function Outside({ onOutside, className, style, ignore, box, children }: { onOutside: (event: MouseEvent) => void; className?: string; style?: CSSProperties; ignore?: string | undefined; box?: RefObject<HTMLDivElement | null>; children: ReactNode }): ReactElement {
  const own = useRef<HTMLDivElement>(null)
  const ref = box ?? own
  const last = useRef(onOutside)
  useEffect(() => {
    last.current = onOutside
  }, [onOutside])
  useEffect(() => {
    const press = (event: MouseEvent) => {
      const target = event.composedPath().find((one) => one instanceof Node) ?? event.target
      if (!ref.current || ref.current.contains(target as Node) || (ignore && target instanceof HTMLElement && target.classList.contains(ignore))) return
      last.current(event)
    }
    document.addEventListener('mousedown', press)
    return () => document.removeEventListener('mousedown', press)
  }, [ignore, ref])
  return h('div', { className, style, ref }, children)
}
export interface CalendarContainerProps extends HTMLAttributes<HTMLDivElement> {
  showTimeSelectOnly?: boolean | undefined
  showTime?: boolean | undefined
  inline?: boolean | undefined
}
/** The box of the calendar, for a page that makes its own with `calendarContainer`. */
export const CalendarContainer = ({ showTimeSelectOnly, showTime, className, children, inline }: CalendarContainerProps): ReactElement =>
  h('div', { className, 'aria-label': showTimeSelectOnly ? 'Choose Time' : `Choose Date${showTime ? ' and Time' : ''}`, role: inline ? undefined : 'dialog', 'aria-modal': inline ? undefined : 'true', translate: 'no' }, children)
/** The space bar does what Enter does. */
function asEnter(event: Keyed): void {
  if (event.key !== ' ') return
  event.preventDefault()
  event.key = 'Enter'
}
const pointer = (props: CalendarProps, enter: ((event: ReactMouseEvent<HTMLDivElement>) => void) | undefined, leave?: ((event: ReactMouseEvent<HTMLDivElement>) => void) | undefined) =>
  props.usePointerEvent ? { onPointerEnter: enter, onPointerLeave: leave } : { onMouseEnter: enter, onMouseLeave: leave }
/** Where the range goes to: the day under the pointer, or the one of the keys. */
const goingTo = ({ selectingDate, preSelection }: CalendarProps) => selectingDate ?? preSelection
/** The range that is being chosen. */
function choosing(props: CalendarProps): [Date, Date] | undefined {
  const { selectsStart, selectsEnd, selectsRange, startDate, endDate } = props
  const to = goingTo(props)
  if (!to) return
  if (selectsStart && endDate) return [to, endDate]
  if ((selectsEnd && startDate) || (selectsRange && startDate && !endDate)) return [startDate, to]
}
type Same = (a: Maybe, b: Maybe) => boolean
const chosen = ({ selected, selectedDates, selectsMultiple }: CalendarProps, test: (date: Date) => boolean): boolean => (selectsMultiple ? (selectedDates?.some(test) ?? false) : Boolean(selected && test(selected)))
/** The classes of the ranges, for a month, a quarter or a year. */
function rangeClasses(name: string, date: Date, props: CalendarProps, same: Same, within: (start: Date, end: Date) => boolean, withEnds = true): Record<string, unknown> {
  const { startDate, endDate, selectsStart, selectsEnd, selectsRange } = props
  const both = startDate && endDate
  const range = choosing(props)
  const live = range && within(...range)
  const to = goingTo(props)
  return {
    [`${name}--in-selecting-range`]: live,
    [`${name}--in-range`]: both && within(startDate, endDate),
    [`${name}--range-start`]: both && same(date, startDate),
    [`${name}--range-end`]: both && same(date, endDate),
    [`${name}--selecting-range-start`]: withEnds && live && same(date, selectsStart ? to : startDate),
    [`${name}--selecting-range-end`]: withEnds && live && same(date, selectsEnd || selectsRange ? to : endDate),
  }
}

// ---------- The days ----------
interface DayProps {
  day: Date
  className: string
  label: string
  title: string
  tabIndex: number
  disabled: boolean
  today: boolean
  selected: boolean
  usePointer: boolean | undefined
  content: ReactNode
  month: Month
}
/** One day. It is drawn again only when something of it changes. */
const Day = /* @__PURE__ */ memo(
  ({ day, className, label, title, tabIndex, disabled, today, selected, usePointer, content, month }: DayProps): ReactElement => {
    const enter = () => {
      if (!disabled) month.props.onDayMouseEnter?.(day)
    }
    return h(
      'div',
      {
        className,
        onKeyDown: month.key,
        onClick: (event: ReactMouseEvent<HTMLDivElement>) => {
          if (!disabled) month.pick(day, event)
        },
        [usePointer ? 'onPointerEnter' : 'onMouseEnter']: enter,
        tabIndex,
        'aria-label': label,
        role: 'gridcell',
        title,
        'aria-disabled': disabled,
        'aria-current': today ? 'date' : undefined,
        'aria-selected': selected,
      },
      content,
      title !== '' && h('span', { className: 'overlay' }, title),
    )
  },
  (a, b) => (Object.keys(a) as (keyof DayProps)[]).every((name) => (name === 'day' ? a.day.getTime() === b.day.getTime() && a.day.constructor === b.day.constructor : Object.is(a[name], b[name]))),
)

const grids: Record<number, number[]> = { 2: [0, 2, 4, 6, 8, 10], 3: [0, 3, 6, 9], 4: [0, 4, 8] }
const week = [0, 1, 2, 3, 4, 5, 6]
interface MonthProps extends CalendarProps {
  day: Date
  text: (date: Date, text: string, locale?: Locale) => string
  containerRef: RefObject<HTMLDivElement | null>
  onDayClick: (day: Date, event: Pressed, order?: number) => void
  onMouseLeave: VoidFunction
  order: number
  /** The days of the months around are in the next box, or in the one before. */
  noneAfter: boolean
  noneBefore: boolean
}
/** One month: of days, or a year of months or quarters. */
class Month extends Component<MonthProps> {
  body = createRef<HTMLDivElement>()
  /** The place of the day, or of the number of the week, that the keys are in. */
  at: [week: number, column: number] | undefined
  override componentDidMount(): void {
    this.follow()
  }
  override componentDidUpdate(): void {
    this.follow()
  }
  /** The focus goes with the day of the keys. */
  follow(): void {
    const { at, props } = this
    const node = at && (this.body.current?.children[at[0]]?.children[at[1]] as HTMLElement | undefined)
    if (!node) return
    const active = document.activeElement
    const name = props.showWeekNumbers && at[1] === 0 ? 'react-datepicker__week-number' : 'react-datepicker__day'
    const free = !active || active === document.body
    if ((free && (!props.inline || props.shouldFocusDayInline)) || (active && props.containerRef.current?.contains(active) && active.classList.contains(name))) node.focus({ preventScroll: true })
  }
  key = (event: Keyed): void => {
    asEnter(event)
    this.props.handleOnDayKeyDown?.(event)
  }
  pick = (day: Date, event: Pressed): void => this.props.onDayClick(day, event, this.props.order)

  // ----- Days
  weeks(): ReactElement[] {
    const { props } = this
    const { day: shown, text, locale, calendarStartDay, showWeekPicker, disabledKeyboardNavigation, startDate, endDate, selectsRange, selectsStart, selectsEnd, swapRange, holidays, highlightDates, excludeDates } = props
    this.at = undefined
    if (!isValid(shown)) return []
    const whole = (date: Maybe) => (date ? (showWeekPicker ? weekOf(date, locale, calendarStartDay) : date) : undefined)
    const selected = whole(props.selected)
    const pre = whole(props.preSelection)
    const preOff = pre ? isDayDisabled(pre, props) : false
    const month = shown.getMonth()
    const today = newDate()
    const to = props.selectingDate ?? pre
    const { showWeekNumbers: numbered, chooseDayAriaLabelPrefix = 'Choose', disabledDayAriaLabelPrefix = 'Not available' } = props
    const backwards = Boolean(to && startDate && isBefore(to, startDate))
    let range: [Date, Date] | undefined
    if (to) {
      if (selectsStart && endDate && to <= endDate) range = [to, endDate]
      else if (selectsEnd && startDate && to >= startDate) range = [startDate, to]
      else if (selectsRange && startDate && !endDate) range = isEqual(to, startDate) || isAfter(to, startDate) ? [startDate, to] : swapRange && backwards ? [to, startDate] : undefined
    }
    const swapped = selectsRange && swapRange && startDate && to
    const rangeStart = selectsStart ? to : swapped && backwards ? to : startDate
    const rangeEnd = selectsEnd ? to : swapped ? (backwards ? startDate : to) : selectsRange ? to : endDate
    const row = (from: Date, index: number) => {
      const start = weekOf(from, locale, calendarStartDay)
      const held = !disabledKeyboardNavigation && !isSameDay(start, selected) && isSameDay(start, pre)
      const cells = week.map((offset) => {
        const day = addDays(start, offset)
        const off = isDayDisabled(day, props)
        const excluded = isDayExcluded(day, props)
        const same = (date: Maybe) => isSameDay(day, date) || (showWeekPicker && isSameDay(date, start)) || false
        const isChosen = props.selectsMultiple ? (props.selectedDates?.some(same) ?? false) : same(selected)
        const byKeys = !disabledKeyboardNavigation && !isChosen && same(pre) && !preOff
        const after = (month + 1) % 12 === day.getMonth()
        const before = (day.getMonth() + 1) % 12 === month
        const inRange = Boolean(startDate && endDate && isDayInRange(day, startDate, endDate))
        const choosing = Boolean(range && !after && !before && (props.selectsDisabledDaysInRange || !off) && isDayInRange(day, ...range))
        const isToday = isSameDay(day, today)
        const key = highlightDates?.size || holidays?.size ? keyOf(day) : ''
        const names = holidays?.get(key)
        const titles = names ? [...names] : []
        if (excluded) titles.push(((excludeDates ?? []) as (Date | { date: Date; message?: string })[]).filter((one) => isSameDay(one instanceof Date ? one : one?.date, day)).map((one) => (one instanceof Date ? undefined : one.message)).join())
        const tabIndex = !(showWeekPicker && (numbered || offset)) && (byKeys || (isSameDay(day, selected) && isSameDay(pre, selected))) ? 0 : -1
        const none = (props.noneAfter && after) || (props.noneBefore && before)
        if (!tabIndex && isSameDay(day, pre) && !none) this.at = [index, offset + (numbered ? 1 : 0)]
        return h(Day, {
          key: day.getTime(),
          day,
          className: clsx(
            'react-datepicker__day',
            props.dayClassName?.(day),
            `react-datepicker__day--${String(day.getDate()).padStart(3, '0')}`,
            {
              'react-datepicker__day--disabled': off,
              'react-datepicker__day--excluded': excluded,
              'react-datepicker__day--selected': isChosen,
              'react-datepicker__day--keyboard-selected': byKeys,
              'react-datepicker__day--range-start': startDate && endDate && isSameDay(startDate, day),
              'react-datepicker__day--range-end': startDate && endDate && isSameDay(endDate, day),
              'react-datepicker__day--in-range': inRange,
              'react-datepicker__day--in-selecting-range': choosing,
              'react-datepicker__day--selecting-range-start': choosing && isSameDay(day, rangeStart),
              'react-datepicker__day--selecting-range-end': choosing && isSameDay(day, rangeEnd),
              'react-datepicker__day--today': isToday,
              'react-datepicker__day--weekend': day.getDay() % 6 === 0,
              'react-datepicker__day--outside-month': after || before,
            },
            highlightDates?.get(key),
            names && 'react-datepicker__day--holidays',
          ),
          label: `${off || excluded ? disabledDayAriaLabelPrefix : chooseDayAriaLabelPrefix} ${text(day, 'PPPP', locale)}`,
          title: titles.join(', '),
          tabIndex,
          disabled: off,
          today: isToday,
          selected: isChosen || inRange,
          usePointer: props.usePointerEvent,
          content: none ? null : props.renderDayContents ? props.renderDayContents(day.getDate(), day) : day.getDate(),
          month: this,
        })
      })
      return h('div', { key: index, className: clsx({ 'react-datepicker__week': true, 'react-datepicker__week--selected': isSameDay(start, selected), 'react-datepicker__week--keyboard-selected': held }, props.weekClassName?.(start)), role: 'row' }, numbered && this.number(start, index, selected, pre, held), ...cells)
    }
    const list: ReactElement[] = []
    let from = weekOf(startOfMonth(shown), locale, calendarStartDay)
    for (let i = 0, last = false; ; ) {
      list.push(row(from, i++))
      if (last) break
      from = addWeeks(from, 1)
      if (props.fixedHeight ? i < 6 : isSameMonth(from, shown) || isSameMonth(addDays(from, 6), shown)) continue
      if (!props.peekNextMonth) break
      last = true
    }
    return list
  }
  number(start: Date, index: number, selected: Maybe, pre: Maybe, held: boolean): ReactElement {
    const { props } = this
    const { onWeekSelect, showWeekPicker, weekAriaLabelPrefix = 'week ' } = props
    const number = props.formatWeekNumber ? props.formatWeekNumber(start) : getISOWeek(start)
    const limits = { ...props, disabled: false }
    const open = week.map((offset) => addDays(start, offset)).find((day) => !isDayDisabled(day, limits))
    const active = onWeekSelect || showWeekPicker
    const now = isSameDay(start, selected)
    const tabIndex = showWeekPicker && (held || (now && isSameDay(pre, selected))) ? 0 : -1
    if (!tabIndex && isSameDay(start, pre)) this.at = [index, 0]
    const click = (event: ReactMouseEvent<HTMLDivElement>) => {
      const day = open ?? new Date(start)
      if (typeof onWeekSelect === 'function') onWeekSelect(day, number, event)
      if (showWeekPicker) this.pick(day, event)
      if (props.shouldCloseOnSelect ?? true) props.setOpen?.(false)
    }
    return h(
      'div',
      { key: 'W', className: clsx('react-datepicker__week-number', { 'react-datepicker__week-number--clickable': active && open, 'react-datepicker__week-number--selected': active && now }), 'aria-label': `${weekAriaLabelPrefix} ${number}`, onClick: active ? click : undefined, onKeyDown: this.key, tabIndex, role: 'gridcell' },
      number,
    )
  }

  // ----- Months of a year
  isMonthOff(date: Date): boolean {
    const { props } = this
    return props.disabled || (Boolean(props.minDate || props.maxDate || props.excludeDates || props.includeDates) && isMonthDisabled(date, props))
  }
  get columns(): 2 | 3 | 4 {
    return this.props.showFourColumnMonthYearPicker ? 4 : this.props.showTwoColumnMonthYearPicker ? 2 : 3
  }
  focusOn = (name: string): void => this.body.current?.querySelector<HTMLElement>(`.react-datepicker__${name}`)?.focus()
  pickMonth(event: Pressed, month: number): void {
    const date = setMonth(this.props.day, month)
    if (!this.isMonthOff(date)) this.pick(startOfMonth(date), event)
  }
  monthKey = (event: Keyed, month: number): void => {
    const { props } = this
    asEnter(event)
    if (event.key !== 'Tab') event.preventDefault()
    if (!props.disabledKeyboardNavigation && props.preSelection) {
      if (event.key === 'Enter') {
        if (!this.isMonthOff(setMonth(props.day, month))) {
          this.pickMonth(event, month)
          props.setPreSelection?.(props.selected)
        }
      } else this.moveMonth(event.key, month, props.preSelection)
    }
    props.handleOnKeyDown?.(event)
  }
  moveMonth(key: string, month: number, from: Date): void {
    const { props } = this
    const { minDate, maxDate } = props
    let by = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -this.columns, ArrowDown: this.columns }[key]
    if (!by) return
    let [date, moved] = [addMonths(from, by), month + by]
    const step = (next: number) => {
      by = next
      date = addMonths(date, next)
      moved += next
    }
    for (let i = 0; ; i++) {
      if (i >= 40) {
        date = from
        moved = month
        break
      }
      if (minDate && date < minDate) step(1)
      if (maxDate && date > maxDate) step(-1)
      if (!isMonthClosed(date, props)) break
      step(by)
    }
    props.setPreSelection?.(date)
    this.focusOn(`month-${((moved % 12) + 12) % 12}`)
  }
  months(): ReactElement[] {
    const { props, columns } = this
    const { day, locale, text, selected, preSelection: pre, disabledKeyboardNavigation, chooseDayAriaLabelPrefix = 'Choose', disabledDayAriaLabelPrefix = 'Not available' } = props
    const today = newDate()
    const preOff = pre ? this.isMonthOff(setMonth(day, pre.getMonth())) : true
    const self = chosen(props, (date) => isSameMonth(date, day))
    return (grids[columns] as number[]).map((first, row) =>
      h(
        'div',
        { className: 'react-datepicker__month-wrapper', key: row },
        week.slice(0, columns).map((column) => {
          const month = first + column
          const date = setMonth(day, month)
          const off = this.isMonthOff(date)
          const isMonth = (other: Date) => other.getMonth() === month && other.getFullYear() === day.getFullYear()
          const enter = () => {
            if (!off) props.onDayMouseEnter?.(startOfMonth(date))
          }
          const [short, full] = [monthName(month, true, locale), monthName(month, false, locale)]
          return h(
            'div',
            {
              key: column,
              onClick: (event: ReactMouseEvent<HTMLDivElement>) => this.pickMonth(event, month),
              onKeyDown: (event: Keyed) => this.monthKey(event, month),
              ...pointer(props, enter),
              tabIndex: pre && month === pre.getMonth() && !preOff && !disabledKeyboardNavigation ? 0 : -1,
              className: clsx('react-datepicker__month-text', `react-datepicker__month-${month}`, props.monthClassName?.(date), {
                'react-datepicker__month-text--disabled': off,
                'react-datepicker__month-text--selected': chosen(props, isMonth),
                'react-datepicker__month-text--keyboard-selected': !disabledKeyboardNavigation && pre && isMonth(pre) && !self && !off,
                ...rangeClasses('react-datepicker__month-text', date, props, isSameMonth, (start, end) => isMonthInRange(start, end, month, day)),
                'react-datepicker__month-text--today': isMonth(today),
              }),
              'aria-disabled': off,
              role: 'option',
              'aria-label': `${isDayDisabled(date, props) || isDayExcluded(date, props) ? disabledDayAriaLabelPrefix : chooseDayAriaLabelPrefix} ${text(date, 'MMMM yyyy', locale)}`,
              'aria-current': isMonth(today) ? 'date' : undefined,
              'aria-selected': selected ? isMonth(selected) : undefined,
            },
            props.renderMonthContent ? props.renderMonthContent(month, short, full, day) : props.showFullMonthYearPicker ? full : short,
          )
        }),
      ),
    )
  }

  // ----- Quarters of a year
  pickQuarter(event: Pressed, quarter: number): void {
    const date = setQuarter(this.props.day, quarter)
    if (!isQuarterDisabled(date, this.props)) this.pick(startOfQuarter(date), event)
  }
  quarterKey = (event: Keyed, quarter: number): void => {
    const { props } = this
    if (props.disabledKeyboardNavigation) return
    if (event.key === 'Enter') {
      this.pickQuarter(event, quarter)
      props.setPreSelection?.(props.selected)
      return
    }
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!by || !props.preSelection) return
    const date = by > 0 ? addQuarters(props.preSelection, 1) : subQuarters(props.preSelection, 1)
    if (isDayDisabled(date, props) || isDayExcluded(date, props)) return
    props.setPreSelection?.(date)
    this.focusOn(`quarter-${((quarter + by + 3) % 4) + 1}`)
  }
  quarters(): ReactElement {
    const { props } = this
    const { day, locale, selected, preSelection: pre, disabledKeyboardNavigation } = props
    const today = newDate()
    const dayOff = isQuarterDisabled(day, props)
    const self = chosen(props, (date) => isSameQuarter(date, day))
    return h(
      'div',
      { className: 'react-datepicker__quarter-wrapper' },
      [1, 2, 3, 4].map((quarter) => {
        const date = setQuarter(day, quarter)
        const off = isQuarterDisabled(date, props)
        const isQuarter = (other: Date) => getQuarter(other) === quarter && other.getFullYear() === day.getFullYear()
        const enter = () => {
          if (!off) props.onDayMouseEnter?.(startOfQuarter(date))
        }
        const short = quarterName(quarter, locale)
        return h(
          'div',
          {
            key: quarter,
            role: 'option',
            onClick: (event: ReactMouseEvent<HTMLDivElement>) => this.pickQuarter(event, quarter),
            onKeyDown: (event: Keyed) => this.quarterKey(event, quarter),
            ...pointer(props, enter),
            className: clsx('react-datepicker__quarter-text', `react-datepicker__quarter-${quarter}`, {
              'react-datepicker__quarter-text--disabled': off,
              'react-datepicker__quarter-text--selected': chosen(props, isQuarter),
              'react-datepicker__quarter-text--keyboard-selected': !disabledKeyboardNavigation && pre && isQuarter(pre) && !self && !off,
              ...rangeClasses('react-datepicker__quarter-text', date, props, isSameQuarter, (start, end) => isQuarterInRange(start, end, quarter, day), false),
              'react-datepicker__quarter-text--today': isQuarter(today),
            }),
            'aria-selected': selected ? isQuarter(selected) : undefined,
            tabIndex: pre && quarter === getQuarter(pre) && !dayOff && !disabledKeyboardNavigation ? 0 : -1,
            'aria-current': isQuarter(today) ? 'date' : undefined,
          },
          props.renderQuarterContent?.(quarter, short) ?? short,
        )
      }),
    )
  }
  override render(): ReactElement {
    const { props } = this
    const { day, monthAriaLabelPrefix = 'Month ', showMonthYearPicker, showQuarterYearPicker } = props
    const list = showMonthYearPicker || showQuarterYearPicker
    const body = h(
      'div',
      {
        ref: this.body,
        className: clsx('react-datepicker__month', {
          'react-datepicker__month--selecting-range': props.selectingDate && (props.selectsStart || props.selectsEnd),
          'react-datepicker__monthPicker': showMonthYearPicker,
          'react-datepicker__quarterPicker': showQuarterYearPicker,
          'react-datepicker__weekPicker': props.showWeekPicker,
        }),
        ...pointer(props, undefined, props.onMouseLeave),
        'aria-label': isValid(day) ? (monthAriaLabelPrefix && `${monthAriaLabelPrefix.trim()} `) + props.text(day, 'MMMM, yyyy', props.locale) : '',
        role: list ? 'listbox' : 'rowgroup',
      },
      showMonthYearPicker ? this.months() : showQuarterYearPicker ? this.quarters() : this.weeks(),
    )
    if (list) {
      this.at = undefined
      return body
    }
    const group = (node: ReactNode) => node && h('div', { role: 'rowgroup' }, node)
    return h('div', { role: 'table' }, group(props.dayNamesHeader), group(props.monthHeader), body, group(props.monthFooter))
  }
}

// ---------- The years ----------
interface YearsProps extends CalendarProps {
  date: Date
  yearItemNumber: number
  onDayClick: (day: Date, event: Pressed) => void
  onLeave: VoidFunction
}
class Years extends Component<YearsProps> {
  box = createRef<HTMLDivElement>()
  pick(event: Pressed, year: number): void {
    this.props.onDayClick(startOfYear(setYear(this.props.date, year)), event)
  }
  move(year: number, by: number): void {
    const { props } = this
    const { yearItemNumber: many, preSelection } = props
    const [first] = yearsOf(props.date, many)
    const next = addYears(preSelection as Date, by)
    const limits = { minDate: props.minDate, maxDate: props.maxDate, excludeDates: props.excludeDates, includeDates: props.includeDates, filterDate: props.filterDate }
    if (isDayDisabled(next, limits) || isDayExcluded(next, { excludeDates: props.excludeDates })) return
    props.setPreSelection?.(next)
    const place = year + by - first
    const focus = (index: number) => (this.box.current?.children[index] as HTMLElement | undefined)?.focus()
    if (place < 0) requestAnimationFrame(() => focus(many + place))
    else if (place >= many) requestAnimationFrame(() => focus(place - many))
    else focus(place)
  }
  key(event: Keyed, year: number): void {
    const { props } = this
    asEnter(event)
    const { key } = event
    if (key !== 'Tab') event.preventDefault()
    if (!props.disabledKeyboardNavigation) {
      const many = props.yearItemNumber
      const [first, last] = yearsOf(props.date, many)
      const extra = many % 3
      if (key === 'Enter') {
        if (props.selected != null) {
          this.pick(event, year)
          props.setPreSelection?.(props.selected)
        }
      } else if (props.preSelection != null) {
        if (key === 'ArrowRight') this.move(year, 1)
        else if (key === 'ArrowLeft') this.move(year, -1)
        else if (key === 'ArrowUp') this.move(year, year - 3 >= first ? -3 : year < first + extra ? -extra : -3 - extra)
        else if (key === 'ArrowDown') this.move(year, year + 3 <= last ? 3 : year > last - extra ? extra : 3 + extra)
      }
    }
    props.handleOnKeyDown?.(event)
  }
  override render(): ReactElement {
    const { props } = this
    const { date, disabledKeyboardNavigation, preSelection: pre, selected } = props
    const [first, last] = yearsOf(date, props.yearItemNumber)
    const list: ReactElement[] = []
    const now = newDate()
    const limited = props.minDate || props.maxDate || props.excludeDates || props.includeDates || props.filterDate
    for (let year = first; year <= last; year++) {
      const off = isYearDisabled(year, props)
      const at = setYear(now, year)
      const today = year === now.getFullYear()
      list.push(
        h(
          'div',
          {
            key: year,
            onClick: (event: ReactMouseEvent<HTMLDivElement>) => this.pick(event, year),
            onKeyDown: (event: Keyed) => this.key(event, year),
            tabIndex: !disabledKeyboardNavigation && pre != null && year === pre.getFullYear() && !off ? 0 : -1,
            className: clsx('react-datepicker__year-text', `react-datepicker__year-${year}`, props.yearClassName?.(setYear(date, year)), {
              'react-datepicker__year-text--selected': chosen(props, (one) => one.getFullYear() === year),
              'react-datepicker__year-text--disabled': off,
              'react-datepicker__year-text--keyboard-selected': !disabledKeyboardNavigation && pre != null && !props.inline && selected?.getFullYear() !== year && pre.getFullYear() === year && !(limited && off),
              ...rangeClasses('react-datepicker__year-text', at, props, isSameYear, (start, end) => isYearInRange(year, start, end)),
              'react-datepicker__year-text--today': today,
            }),
            ...pointer(
              props,
              (event) => props.onYearMouseEnter?.(event, year),
              (event) => props.onYearMouseLeave?.(event, year),
            ),
            'aria-current': today ? 'date' : undefined,
          },
          props.renderYearContent ? props.renderYearContent(year) : year,
        ),
      )
    }
    return h('div', { className: 'react-datepicker__year' }, h('div', { ref: this.box, className: 'react-datepicker__year-wrapper', ...pointer(props, undefined, props.onLeave) }, list))
  }
}

// ---------- The hours ----------
interface TimeProps extends CalendarProps {
  monthRef: HTMLDivElement | undefined
}
class Time extends Component<TimeProps, { height: number | null }> {
  override state: { height: number | null } = { height: null }
  text = writer()
  watch: ResizeObserver | undefined
  header = createRef<HTMLDivElement>()
  list = createRef<HTMLUListElement>()
  override componentDidMount(): void {
    const { monthRef } = this.props
    requestAnimationFrame(() => {
      const list = this.list.current
      if (!list) return
      const item = list.querySelector<HTMLElement>('[tabindex="0"]')
      const height = monthRef ? monthRef.clientHeight - (this.header.current?.clientHeight ?? 0) : list.clientHeight
      list.scrollTop = item ? item.offsetTop - (height / 2 - item.clientHeight / 2) : 0
    })
    this.fit()
    if (!monthRef) return
    this.watch = new ResizeObserver(() => this.fit())
    this.watch.observe(monthRef)
  }
  override componentWillUnmount(): void {
    this.watch?.disconnect()
  }
  /** As tall as the month. */
  fit(): void {
    if (!this.props.monthRef || !this.header.current) return
    const height = this.props.monthRef.clientHeight - this.header.current.clientHeight
    if (height !== this.state.height) this.setState({ height })
  }
  key(event: ReactKeyboardEvent<HTMLLIElement>, time: Date): void {
    asEnter(event)
    const target = event.target as HTMLElement
    const next = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? target.previousSibling : event.key === 'ArrowDown' || event.key === 'ArrowRight' ? target.nextSibling : null
    if (next) {
      event.preventDefault()
      if (next instanceof HTMLElement) next.focus()
    }
    if (event.key === 'Enter') this.pick(time)
    this.props.handleOnKeyDown?.(event)
  }
  pick(time: Date): void {
    if (!isTimeOff(time, this.props)) this.props.onTimeChange?.(time)
  }
  items(): ReactElement[] {
    const { props } = this
    const { timeIntervals: step = 30, injectTimes, timeFormat, locale } = props
    const selected = safeDate(props.selected)
    const active = selected ?? safeDate(props.openToDate) ?? newDate()
    const start = startOfDay(active)
    const extra = injectTimes && [...injectTimes].sort((a, b) => a.getTime() - b.getTime())
    const times: Date[] = []
    for (let i = 0; i < (60 * hoursOf(active)) / step; i++) {
      const time = addMinutes(start, i * step)
      times.push(time)
      if (extra) times.push(...between(start, time, addMinutes(start, (i + 1) * step), extra))
    }
    const focused = times.filter((time) => time.getTime() <= active.getTime()).at(-1) ?? times[0]
    return times.map((time) => {
      const now = selected && isSameMinute(selected, time)
      const off = isTimeOff(time, props)
      const classes = ['react-datepicker__time-list-item', props.timeClassName?.(time)]
      if (now) classes.push('react-datepicker__time-list-item--selected')
      if (off) classes.push('react-datepicker__time-list-item--disabled')
      if (injectTimes && (time.getHours() * 3600 + time.getMinutes() * 60 + time.getSeconds()) % (step * 60)) classes.push('react-datepicker__time-list-item--injected')
      return h(
        'li',
        { key: time.getTime(), onClick: () => this.pick(time), className: classes.join(' '), onKeyDown: (event: ReactKeyboardEvent<HTMLLIElement>) => this.key(event, time), tabIndex: time === focused ? 0 : -1, role: 'option', 'aria-selected': now ? 'true' : undefined, 'aria-disabled': off ? 'true' : undefined },
        this.text(time, typeof timeFormat === 'string' ? timeFormat : 'p', locale),
      )
    })
  }
  override render(): ReactElement {
    const { props } = this
    const { height } = this.state
    return h(
      'div',
      { className: `react-datepicker__time-container ${props.todayButton ? 'react-datepicker__time-container--with-today-button' : ''}` },
      props.showTimeCaption !== false && h('div', { className: `react-datepicker__header react-datepicker__header--time ${props.showTimeSelectOnly ? 'react-datepicker__header--time--only' : ''}`, ref: this.header }, h('div', { className: 'react-datepicker-time__header' }, props.timeCaption)),
      h('div', { className: 'react-datepicker__time' }, h('div', { className: 'react-datepicker__time-box' }, h('ul', { className: 'react-datepicker__time-list', ref: this.list, style: height ? { height } : {}, role: 'listbox', 'aria-label': props.timeCaption }, this.items()))),
    )
  }
}
/** A field for the hour. */
function TimeField({ value, label, custom, onChange }: { value: Maybe; label: ReactNode; custom: CalendarProps['customTimeInput']; onChange: (time: Date) => void }): ReactElement {
  const ref = useRef<HTMLInputElement>(null)
  const date = value ? new Date(value) : undefined
  const written = date && isValid(date) ? `${pad(date.getHours())}:${pad(date.getMinutes())}` : ''
  const change = (text: string) => {
    const next = date && isValid(date) ? date : new Date()
    if (text?.includes(':')) {
      const [hour, minute] = text.split(':')
      next.setHours(Number(hour))
      next.setMinutes(Number(minute))
    }
    onChange(next)
  }
  const field = custom
    ? cloneElement(custom, { ...(date && { date }), value: written, onChange: change })
    : h('input', { type: 'time', className: 'react-datepicker-time__input', placeholder: 'Time', name: 'time-input', ref, onClick: () => ref.current?.focus(), required: true, value: written, onChange: (event) => change(event.target.value || written) })
  return h('div', { className: 'react-datepicker__input-time-container' }, h('div', { className: 'react-datepicker-time__caption' }, label), h('div', { className: 'react-datepicker-time__input-container' }, h('div', { className: 'react-datepicker-time__input' }, field)))
}

// ---------- The lists of months and years ----------
interface Choice {
  value: number
  text: string | number
}
interface DropdownProps {
  name: 'month' | 'year' | 'month-year'
  mode: string | undefined
  value: number
  text: string | number | undefined
  /** All the values, for a `<select>`. */
  all: () => Choice[]
  menu: (pick: (value: number) => void, close: VoidFunction) => ReactElement
  onPick: (value: number) => void
  onToggle?: ((event: ReactMouseEvent<HTMLElement> | undefined) => void) | undefined
}
class Dropdown extends Component<DropdownProps, { open: boolean }> {
  override state: { open: boolean } = { open: false }
  toggle = (event?: ReactMouseEvent<HTMLElement>): void => this.setState({ open: !this.state.open }, () => this.props.onToggle?.(event))
  close = (): void => this.toggle()
  pick = (value: number): void => {
    this.toggle()
    if (value !== this.props.value) this.props.onPick(value)
  }
  override render(): ReactElement {
    const { name, mode, value, text } = this.props
    const { open } = this.state
    const base = `react-datepicker__${name}`
    let inner: ReactNode
    if (mode === 'select')
      inner = h(
        'select',
        { value, className: `${base}-select`, onChange: (event: ChangeEvent<HTMLSelectElement>) => this.pick(Number.parseInt(event.target.value, 10)) },
        this.props.all().map((one) => h('option', { key: one.value, value: one.value }, one.text)),
      )
    else if (mode === 'scroll')
      inner = [
        open && h(Fragment, { key: 'dropdown' }, this.props.menu(this.pick, this.close)),
        h(name === 'month-year' ? 'div' : 'button', { key: 'read', ...(name !== 'month-year' && { type: 'button' }), style: { visibility: open ? 'hidden' : 'visible' }, className: `${base}-read-view`, onClick: this.toggle }, h('span', { className: `${base}-read-view--down-arrow` }), h('span', { className: `${base}-read-view--selected-${name}` }, text)),
      ]
    return h('div', { className: `${base}-dropdown-container ${base}-dropdown-container--${mode}` }, inner)
  }
}
const mark = (name: string) => h('span', { className: `react-datepicker__${name}-option--selected` }, '✓')
interface MenuProps {
  name: 'month' | 'year'
  list: Choice[]
  value: number
  pick: (value: number) => void
  close: VoidFunction
  /** The value that a key goes to. */
  next: (value: number, down: boolean) => number
  scroll?: boolean | undefined
  before?: ReactNode
  after?: ReactNode
}
class Menu extends Component<MenuProps> {
  box = createRef<HTMLDivElement>()
  nodes = new Map<number, HTMLDivElement | null>()
  override componentDidMount(): void {
    const box = this.box.current
    if (!box || this.props.name !== 'year') return
    const item = [...box.children].find((one) => one.ariaSelected) as HTMLElement | undefined
    box.scrollTop = item ? item.offsetTop + (item.clientHeight - box.clientHeight) / 2 : (box.scrollHeight - box.clientHeight) / 2
  }
  key(event: Keyed, value: number): void {
    const { pick, close, next } = this.props
    if (!['Enter', 'Escape', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
    event.preventDefault()
    if (event.key === 'Enter') pick(value)
    else if (event.key === 'Escape') close()
    else this.nodes.get(next(value, event.key === 'ArrowDown'))?.focus()
  }
  override render(): ReactElement {
    const { name, list, value, pick, close, scroll, before, after } = this.props
    const base = `react-datepicker__${name}`
    return h(
      Outside,
      { box: this.box, className: clsx(`${base}-dropdown`, scroll && `${base}-dropdown--scrollable`), onOutside: close, children: undefined },
      before,
      list.map((one) => {
        const now = one.value === value
        return h(
          'div',
          {
            key: one.value,
            ref: (node: HTMLDivElement | null) => {
              this.nodes.set(one.value, node)
              if (now) node?.focus()
            },
            role: 'button',
            tabIndex: 0,
            className: now ? `${base}-option ${base}-option--selected_${name}` : `${base}-option`,
            onClick: () => pick(one.value),
            onKeyDown: (event: Keyed) => this.key(event, one.value),
            'aria-selected': now ? 'true' : undefined,
          },
          now && mark(name),
          one.text,
        )
      }),
      after,
    )
  }
}
interface YearMenuProps extends CalendarProps {
  year: number
  pick: (value: number) => void
  close: VoidFunction
}
class YearMenu extends Component<YearMenuProps, { years: number[] }> {
  constructor(props: YearMenuProps) {
    super(props)
    const { year, minDate, maxDate } = props
    const around = props.yearDropdownItemNumber || (props.scrollableYearDropdown ? 10 : 5)
    const years = Array.from({ length: 2 * around + 1 }, (_, i) => year + around - i)
    this.state = { years: years.filter((one) => (!minDate || minDate.getFullYear() <= one) && (!maxDate || maxDate.getFullYear() >= one)) }
  }
  more(name: 'upcoming' | 'previous', limit: Date | undefined): ReactNode {
    const { years } = this.state
    if (limit && years.includes(limit.getFullYear())) return null
    const move = () => this.setState({ years: years.map((year) => year + (name === 'upcoming' ? 1 : -1)) })
    return h('div', { className: 'react-datepicker__year-option', onClick: move }, h('a', { className: `react-datepicker__navigation react-datepicker__navigation--years react-datepicker__navigation--years-${name}` }))
  }
  override render(): ReactElement {
    const { year, pick, close, scrollableYearDropdown, minDate, maxDate } = this.props
    return h(Menu, { name: 'year', value: year, pick, close, scroll: scrollableYearDropdown, list: this.state.years.map((value) => ({ value, text: value })), next: (value, down) => value + (down ? -1 : 1), before: this.more('upcoming', maxDate), after: this.more('previous', minDate) })
  }
}
/** The first day of each month that may be chosen, five years to each side when there is no limit. */
function monthsAround({ minDate, maxDate }: CalendarProps, date: Date): Date[] {
  const list: Date[] = []
  const last = startOfMonth(maxDate ?? addYears(date, 5))
  for (let month = startOfMonth(minDate ?? subYears(date, 5)); !isAfter(month, last); month = addMonths(month, 1)) list.push(month)
  return list
}
function MonthYearMenu({ list, date, write, scroll, pick, close }: { list: () => Date[]; date: Date; write: (date: Date) => string; scroll: boolean | undefined; pick: (value: number) => void; close: VoidFunction }): ReactElement {
  const [months] = useState(list)
  const base = 'react-datepicker__month-year'
  return h(
    Outside,
    { className: clsx(`${base}-dropdown`, scroll && `${base}-dropdown--scrollable`), onOutside: close, children: undefined },
    months.map((month) => {
      const now = isSameMonth(date, month)
      return h('div', { key: month.getTime(), className: now ? `${base}-option--selected_month-year` : `${base}-option`, onClick: () => pick(month.getTime()), 'aria-selected': now ? 'true' : undefined }, now && mark('month-year'), write(month))
    }),
  )
}

// ---------- The calendar ----------
interface CalendarState {
  date: Date
  selectingDate: Date | undefined
  monthContainer: HTMLDivElement | undefined
  isRenderAriaLiveMessage: boolean
}
const live = (children: ReactNode) => h('span', { role: 'alert', 'aria-live': 'polite', className: 'react-datepicker__aria-live' }, children)
export class Calendar extends Component<CalendarProps, CalendarState> {
  static get defaultProps() {
    return { monthsShown: 1, forceShowMonthNavigation: false, outsideClickIgnoreClass: ignored, timeCaption: 'Time', previousYearButtonLabel: 'Previous Year', nextYearButtonLabel: 'Next Year', previousMonthButtonLabel: 'Previous Month', nextMonthButtonLabel: 'Next Month', yearItemNumber: 12, monthHeaderPosition: 'top' as const }
  }
  containerRef = createRef<HTMLDivElement>()
  monthContainer: HTMLDivElement | undefined
  text = writer()
  constructor(props: CalendarProps) {
    super(props)
    this.state = { date: this.getDateInView(), selectingDate: undefined, monthContainer: undefined, isRenderAriaLiveMessage: false }
  }
  override componentDidMount(): void {
    if (this.props.showTimeSelect) this.setState({ monthContainer: this.monthContainer })
  }
  override componentDidUpdate(before: CalendarProps): void {
    const { preSelection, monthSelectedIn, openToDate } = this.props
    if (preSelection && isValid(preSelection) && (!isSameDay(preSelection, before.preSelection) || monthSelectedIn !== before.monthSelectedIn)) {
      const changed = !isSameMonth(this.state.date, preSelection)
      this.setState({ date: preSelection }, () => {
        if (changed) this.tellMonth(this.state.date)
      })
    } else if (openToDate && !isSameDay(openToDate, before.openToDate)) this.setState({ date: openToDate })
  }
  getDateInView = (): Date => {
    const { preSelection, selected, openToDate } = this.props
    const asked = openToDate || selected || preSelection
    if (asked) return asked
    const now = newDate()
    const [low, high] = [firstDate(this.props), lastDate(this.props)]
    return low && isBefore(now, low) ? low : high && isAfter(now, high) ? high : now
  }

  // ----- Moves
  move(change: (date: Date) => Date, then: (date: Date) => void): void {
    this.setState(
      ({ date }) => ({ date: change(date) }),
      () => then(this.state.date),
    )
  }
  increaseMonth = (): void => this.move((date) => addMonths(date, 1), this.toMonth)
  decreaseMonth = (): void => this.move((date) => subMonths(date, 1), this.toMonth)
  get years(): number {
    return this.props.showYearPicker ? (this.props.yearItemNumber ?? 12) : 1
  }
  increaseYear = (): void => this.move((date) => addYears(date, this.years), this.toYear)
  decreaseYear = (): void => this.move((date) => subYears(date, this.years), this.toYear)
  changeYear = (year: number): void => this.move((date) => setYear(date, Number(year)), this.toYear)
  changeMonth = (month: number): void =>
    this.move(
      (date) => setMonth(date, Number(month)),
      (date) => {
        this.toMonth(date)
        this.props.onMonthSelectedInChange?.(0)
      },
    )
  changeMonthYear = (value: number): void => {
    const to = newDate(value)
    this.move(
      (date) => setYear(setMonth(date, to.getMonth()), to.getFullYear()),
      (date) => {
        this.toYear(date)
        this.toMonth(date)
      },
    )
  }
  toYear = (date: Date): void => {
    const { props } = this
    props.onYearChange?.(date)
    this.setState({ isRenderAriaLiveMessage: true })
    if (props.adjustDateOnChange) {
      props.onSelect?.(date)
      props.setOpen?.(true)
    }
    props.setPreSelection?.(date)
  }
  /** Goes to the same day of the month, or to the first one that may be chosen. */
  toMonth = (date: Date): void => {
    const { props } = this
    let day = date
    if (isDayDisabled(date, props)) {
      const first = startOfMonth(date)
      const days = differenceInDays(endOfMonth(date), first)
      for (let i = 0; i <= days; i++) {
        const next = addDays(first, i)
        if (isDayDisabled(next, props)) continue
        day = next
        break
      }
    }
    this.tellMonth(day)
    if (props.adjustDateOnChange) {
      props.onSelect?.(day)
      props.setOpen?.(true)
    }
    props.setPreSelection?.(day)
  }
  tellMonth(date: Date): void {
    this.props.onMonthChange?.(date)
    this.setState({ isRenderAriaLiveMessage: true })
  }
  pick = (day: Date, event?: Pressed, order?: number): void => {
    this.props.onSelect?.(day, event, order)
    this.props.setPreSelection?.(day)
  }
  enterDay = (day: Date): void => {
    this.setState({ selectingDate: day })
    this.props.onDayMouseEnter?.(day)
  }
  leave = (): void => this.setState({ selectingDate: undefined })
  leaveMonth = (): void => {
    this.leave()
    this.props.onMonthMouseLeave?.()
  }
  enterYear = (event: ReactMouseEvent<HTMLDivElement>, year: number): void => {
    this.setState({ selectingDate: setYear(newDate(), year) })
    this.props.onYearMouseEnter?.(event, year)
  }

  // ----- The header
  get ofYears(): boolean {
    return Boolean(this.props.showMonthYearPicker || this.props.showQuarterYearPicker || this.props.showYearPicker)
  }
  arrow(next: boolean): ReactElement | null {
    const { props, state, ofYears } = this
    if (props.renderCustomHeader) return null
    const back = props.showPreviousMonths ? (props.monthsShown ?? 1) - 1 : 0
    const date = state.date
    let off: boolean
    if (props.disabled) off = true
    else if (props.showMonthYearPicker) off = next ? ends.yearAfter(date, props) : ends.yearBefore(date, props)
    else if (props.showYearPicker) off = next ? ends.yearsAfter(date, props, props.yearItemNumber ?? 12) : ends.yearsBefore(date, props, props.yearItemNumber ?? 12)
    else if (props.showQuarterYearPicker) off = next ? ends.quarterAfter(date, props) : ends.quarterBefore(date, props)
    else off = next ? ends.monthAfter(date, props) : ends.monthBefore(subMonths(date, props.monthSelectedIn ?? back), props)
    const { showDisabledMonthNavigation: always } = props
    if ((!props.forceShowMonthNavigation && !always && off) || props.showTimeSelectOnly) return null
    const name = next ? 'next' : 'previous'
    const word = next ? 'Next' : 'Previous'
    const unit = ofYears ? 'Year' : 'Month'
    const { [`${name}${unit}ButtonLabel` as const]: text = `${word} ${unit}` } = props
    const base = 'react-datepicker__navigation'
    return h(
      'button',
      {
        type: 'button',
        className: clsx(base, `${base}--${name}`, next && props.showTimeSelect && `${base}--next--with-time`, next && props.todayButton && `${base}--next--with-today-button`, off && always && `${base}--${name}--disabled`),
        onClick: off && always ? undefined : next ? (ofYears ? this.increaseYear : this.increaseMonth) : ofYears ? this.decreaseYear : this.decreaseMonth,
        onKeyDown: props.handleOnKeyDown,
        'aria-label': props[`${name}${unit}AriaLabel`] ?? (typeof text === 'string' ? text : `${word} ${unit}`),
      },
      h('span', { className: `react-datepicker__navigation-icon react-datepicker__navigation-icon--${name}` }, text),
    )
  }
  dayNames(date: Date, order: number): ReactElement {
    const { props, text } = this
    const { locale, disabled, renderCustomDayName } = props
    const base = 'react-datepicker__day-name'
    const two = (full: ReactNode, short: ReactNode) => [h('span', { key: 'full', className: 'react-datepicker__sr-only' }, full), h('span', { key: 'short', 'aria-hidden': 'true' }, short)]
    const cells: ReactElement[] = []
    if (isValid(date)) {
      if (props.showWeekNumbers) cells.push(h('div', { key: 'W', className: `${base} ${disabled ? `${base}--disabled` : ''}`, role: 'columnheader' }, two('Week number', props.weekLabel || '#')))
      const start = weekOf(date, locale, props.calendarStartDay)
      for (const offset of week) {
        const day = addDays(start, offset)
        const full = text(day, 'EEEE', locale)
        const short = props.formatWeekDay ? props.formatWeekDay(full) : text(day, props.useWeekdaysShort ? 'EEE' : 'EEEEEE', locale)
        cells.push(h('div', { key: offset, role: 'columnheader', className: clsx(base, props.weekDayClassName?.(day), disabled && `${base}--disabled`) }, renderCustomDayName ? renderCustomDayName({ day, shortName: short, fullName: full, ...(locale !== undefined && { locale }), customDayNameCount: order }) : two(full, short)))
      }
    }
    return h('div', { className: 'react-datepicker__day-names', role: 'row' }, cells)
  }
  lists(): ReactNode[] {
    const { props, text } = this
    const { date } = this.state
    const { locale, dropdownMode: mode, minDate, maxDate, dateFormat = '' } = props
    const names = () => Array.from({ length: 12 }, (_, value) => ({ value, text: monthName(value, props.useShortMonthInDropdown === true, locale) }))
    const [month, year] = [date.getMonth(), date.getFullYear()]
    const write = (one: Date) => text(one, dateFormat, locale)
    const adjust = (event: ReactMouseEvent<HTMLElement> | undefined) => {
      if (!this.props.adjustDateOnChange) return
      this.props.onSelect?.(this.state.date, event)
      this.props.setOpen?.(true)
    }
    return [
      props.showMonthDropdown &&
        h(Dropdown, { key: 'month', name: 'month', mode, value: month, text: monthName(month, props.useShortMonthInDropdown === true, locale), all: names, onPick: this.changeMonth, menu: (pick, close) => h(Menu, { name: 'month', list: names(), value: month, pick, close, next: (value, down) => (value + (down ? 1 : 11)) % 12 }) }),
      props.showMonthYearDropdown &&
        h(Dropdown, { key: 'month-year', name: 'month-year', mode, value: startOfMonth(date).getTime(), text: mode === 'scroll' ? write(date) : '', all: () => monthsAround(props, date).map((one) => ({ value: one.getTime(), text: write(one) })), onPick: this.changeMonthYear, menu: (pick, close) => h(MonthYearMenu, { list: () => monthsAround(props, date), date, write, scroll: props.scrollableMonthYearDropdown, pick, close }) }),
      props.showYearDropdown &&
        h(Dropdown, {
          key: 'year',
          name: 'year',
          mode,
          value: year,
          text: year,
          all: () => {
            const first = minDate ? minDate.getFullYear() : 1900
            return Array.from({ length: Math.max(0, (maxDate ? maxDate.getFullYear() : 2100) - first + 1) }, (_, i) => ({ value: first + i, text: first + i }))
          },
          onPick: this.changeYear,
          onToggle: adjust,
          menu: (pick, close) => h(YearMenu, { ...props, year, pick, close }),
        }),
    ]
  }
  header(monthDate: Date, order: number): ReactElement | null {
    const { props, state } = this
    const base = 'react-datepicker__header'
    if (props.renderCustomHeader !== undefined) {
      if ((props.showTimeSelect && !state.monthContainer) || props.showTimeSelectOnly) return null
      const [startYear, endYear] = yearsOf(monthDate, props.yearItemNumber ?? 12)
      return h(
        'div',
        { className: `${base} ${base}--custom`, onFocus: props.onDropdownFocus },
        props.renderCustomHeader?.({
          ...state,
          ...(props.showYearPicker && { visibleYearsRange: { startYear, endYear } }),
          customHeaderCount: order,
          monthDate,
          changeMonth: this.changeMonth,
          changeYear: this.changeYear,
          decreaseMonth: this.decreaseMonth,
          increaseMonth: this.increaseMonth,
          decreaseYear: this.decreaseYear,
          increaseYear: this.increaseYear,
          prevMonthButtonDisabled: ends.monthBefore(state.date, props),
          nextMonthButtonDisabled: ends.monthAfter(state.date, props),
          prevYearButtonDisabled: ends.yearBefore(state.date, props),
          nextYearButtonDisabled: ends.yearAfter(state.date, props),
        }),
      )
    }
    if (this.ofYears) return h('div', { className: `${base} react-datepicker-year-header` }, props.showYearPicker ? yearsOf(monthDate, props.yearItemNumber ?? 12).join(' - ') : monthDate.getFullYear())
    const { monthHeaderPosition: place } = props
    const now = 'react-datepicker__current-month'
    const focus = (event: ReactFocusEvent<HTMLDivElement>) => {
      if (/(^|\s)react-datepicker__(year|month|month-year)-select(\s|$)/.test(event.target.className)) props.onDropdownFocus?.(event)
    }
    const node = h(
      'div',
      { className: clsx(base, { [`${base}--has-time-select`]: props.showTimeSelect, [`${base}--middle`]: place === 'middle', [`${base}--bottom`]: place === 'bottom' }) },
      h('h2', { className: clsx(now, { [`${now}--hasYearDropdown`]: props.showYearDropdown, [`${now}--hasMonthDropdown`]: props.showMonthDropdown, [`${now}--hasMonthYearDropdown`]: props.showMonthYearDropdown }) }, isValid(monthDate) ? this.text(monthDate, props.dateFormat ?? '', props.locale) : ''),
      h('div', { className: `${base}__dropdown ${base}__dropdown--${props.dropdownMode}`, onFocus: focus }, order === 0 && this.lists()),
    )
    return place === 'top' ? node : h('div', { className: `${base}-wrapper` }, this.arrow(false), this.arrow(true), node)
  }

  // ----- The body
  months(): ReactElement[] | undefined {
    const { props, state } = this
    if (props.showTimeSelectOnly || props.showYearPicker) return
    const { monthHeaderPosition: place } = props
    const many = props.monthsShown ?? 1
    const back = props.showPreviousMonths ? many - 1 : 0
    const years = props.showMonthYearPicker || props.showQuarterYearPicker
    const first = years ? addYears(state.date, back) : subMonths(state.date, back)
    const list: ReactElement[] = []
    for (let i = 0; i < many; i++) {
      const by = i - (props.monthSelectedIn ?? back) + back
      const day = years ? addYears(first, by) : addMonths(first, by)
      const month = h(Month, {
        ...props,
        text: this.text,
        containerRef: this.containerRef,
        day,
        onDayClick: this.pick,
        onDayMouseEnter: this.enterDay,
        onMouseLeave: this.leaveMonth,
        order: i,
        selectingDate: state.selectingDate,
        noneAfter: i < many - 1,
        noneBefore: i > 0,
        dayNamesHeader: years ? undefined : this.dayNames(day, i),
        monthHeader: place === 'middle' ? this.header(day, i) : undefined,
        monthFooter: place === 'bottom' ? this.header(day, i) : undefined,
      })
      list.push(h('div', { key: i, ref: this.keepMonth, className: 'react-datepicker__month-container' }, place === 'top' && this.header(day, i), month))
    }
    return list
  }
  keepMonth = (node: HTMLDivElement | null): void => {
    this.monthContainer = node ?? undefined
  }
  hourFields(): ReactNode {
    const { props } = this
    const { customTimeInput: custom, timeInputLabel, onTimeChange } = props
    if (!props.selectsRange) return h(TimeField, { value: props.selected, label: timeInputLabel, custom, onChange: (time) => onTimeChange?.(time) })
    const label = timeInputLabel ?? 'Time'
    return [h(TimeField, { key: 'start', value: props.startDate, label: `${label} (Start)`, custom, onChange: (time) => onTimeChange?.(time, 'start') }), h(TimeField, { key: 'end', value: props.endDate, label: `${label} (End)`, custom, onChange: (time) => onTimeChange?.(time, 'end') })]
  }
  /** Said by a screen reader after a move. */
  said(): ReactNode {
    const { props } = this
    const { date, isRenderAriaLiveMessage } = this.state
    if (!isValid(date) || !isRenderAriaLiveMessage) return null
    if (props.showYearPicker) return yearsOf(date, props.yearItemNumber ?? 12).join(' - ')
    return this.ofYears ? date.getFullYear() : `${monthName(date.getMonth(), false, props.locale)} ${date.getFullYear()}`
  }
  override render(): ReactElement {
    const { props, state } = this
    const { showTimeSelectOnly: only } = props
    const top = props.monthHeaderPosition === 'top'
    const today = (event: ReactMouseEvent<HTMLDivElement>) => this.pick(startOfDay(newDate()), event)
    return h(
      Outside,
      { onOutside: (event) => props.onClickOutside?.(event), style: contents, ignore: props.outsideClickIgnoreClass, children: undefined },
      h(
        'div',
        { style: contents, ref: this.containerRef },
        h(
          props.container || CalendarContainer,
          { className: clsx('react-datepicker', props.className, only && 'react-datepicker--time-only'), showTime: props.showTimeSelect || props.showTimeInput, showTimeSelectOnly: only, inline: props.inline },
          live(this.said()),
          top && this.arrow(false),
          top && this.arrow(true),
          this.months(),
          !only && props.showYearPicker && h('div', { className: 'react-datepicker__year--container' }, this.header(state.date, 0), h(Years, { ...props, yearItemNumber: props.yearItemNumber ?? 12, selectingDate: state.selectingDate, date: state.date, onDayClick: this.pick, onLeave: this.leave, onYearMouseEnter: this.enterYear })),
          props.todayButton && !only && h('div', { className: 'react-datepicker__today-button', onClick: today }, props.todayButton),
          props.showTimeSelect && (state.monthContainer || only) && h(Time, { ...props, monthRef: state.monthContainer }),
          props.showTimeInput && this.hourFields(),
          props.children && h('div', { className: 'react-datepicker__children-container' }, props.children),
        ),
      ),
    )
  }
}
export { live }
