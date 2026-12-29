// A calendar to choose a day, some days or a range, with the names, the elements and the classes of React DayPicker 10. What only existed until version 9 also works.
import {
  type ButtonHTMLAttributes, type Context, type CSSProperties, createContext, createElement, type FocusEvent, type HTMLAttributes, type JSX, type KeyboardEvent, type MouseEvent, type MouseEventHandler, type OptionHTMLAttributes, type PointerEvent, type ReactNode, type Ref, type RefObject, type SelectHTMLAttributes, type TableHTMLAttributes, type ThHTMLAttributes, type TouchEvent,
  useContext, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react'
import {
  addToRange, atNoon, CalendarDay, CalendarMonth, CalendarWeek, DateLib, type DateLibOptions, type DateRange, type DayPickerLocale, dateMatchModifiers, defaultLocale, formatCaption, formatDay, formatMonthDropdown, formatWeekdayName, formatWeekNumber, formatWeekNumberHeader, formatYearDropdown, inZone, isDateRange, type Labels, labelDayButton, labelGrid, labelGridcell, labelMonthDropdown, labelNav, labelNext, labelPrevious, labelWeekday, labelWeekNumber, labelWeekNumberHeader, labelYearDropdown, type Matcher, type Mode, type Modifiers, type Numerals, rangeContainsModifiers, rangeIncludesDate, toTimeZone,
} from './calendar-dates.js'

export {
  addToRange, CalendarDay, CalendarMonth, CalendarWeek, type CalendarWords, type DateAfter, type DateBefore, type DateFnsMonth, type DateInterval, DateLib, type DateLibOptions, type DateRange, type DayOfWeek, type DayPickerLocale, type DayPickerLocaleLabels, dateMatchModifiers, defaultDateLib, defaultLocale, formatCaption, formatDay, formatMonthDropdown, formatWeekdayName, formatWeekNumber, formatWeekNumberHeader, formatYearDropdown, isDateAfterType, isDateBeforeType, isDateInterval, isDateRange, isDatesArray, isDayOfWeekType, type Labels, type Locale, labelDayButton, labelGrid, labelGridcell, labelMonthDropdown, labelNav, labelNext, labelPrevious, labelWeekday, labelWeekNumber, labelWeekNumberHeader, labelYearDropdown, type Matcher, type Mode, type Modifiers, type MonthYearOrder, type Numerals, rangeContainsDayOfWeek, rangeContainsModifiers, rangeIncludesDate, rangeOverlaps, TZDate, withLabels,
} from './calendar-dates.js'

// ---------- names ----------
/** The elements of the calendar. Each name is also a component, a class and a style. */
export const UI = {
  Root: 'root', Chevron: 'chevron', Day: 'day', DayButton: 'day_button', CaptionLabel: 'caption_label', Dropdowns: 'dropdowns', Dropdown: 'dropdown', DropdownRoot: 'dropdown_root', Footer: 'footer', MonthGrid: 'month_grid', MonthCaption: 'month_caption', MonthsDropdown: 'months_dropdown', Month: 'month', Months: 'months', Nav: 'nav', NextMonthButton: 'button_next', PreviousMonthButton: 'button_previous', Week: 'week', Weeks: 'weeks', Weekday: 'weekday', Weekdays: 'weekdays', WeekNumber: 'week_number', WeekNumberHeader: 'week_number_header', YearsDropdown: 'years_dropdown',
} as const
export type UI = (typeof UI)[keyof typeof UI]
export const DayFlag = { disabled: 'disabled', hidden: 'hidden', outside: 'outside', focused: 'focused', today: 'today' } as const
export type DayFlag = keyof typeof DayFlag
export const SelectionState = { range_end: 'range_end', range_middle: 'range_middle', range_start: 'range_start', selected: 'selected' } as const
export type SelectionState = keyof typeof SelectionState
export const Animation = {
  weeks_before_enter: 'weeks_before_enter', weeks_before_exit: 'weeks_before_exit', weeks_after_enter: 'weeks_after_enter', weeks_after_exit: 'weeks_after_exit', caption_after_enter: 'caption_after_enter', caption_after_exit: 'caption_after_exit', caption_before_enter: 'caption_before_enter', caption_before_exit: 'caption_before_exit',
} as const
export type Animation = keyof typeof Animation

export type ClassNames = Record<UI | SelectionState | DayFlag | Animation, string>
export type Styles = Record<UI | SelectionState | DayFlag, CSSProperties | undefined>
export type ModifiersStyles = Record<string, CSSProperties>
export type ModifiersClassNames = Record<string, string>
export type MoveFocusDir = 'after' | 'before'
export type MoveFocusBy = 'day' | 'week' | 'startOfWeek' | 'endOfWeek' | 'month' | 'year'
export type DayEventHandler<EventType> = (date: Date, modifiers: Modifiers, e: EventType) => void
export type MonthChangeEventHandler = (month: Date) => void
/** The classes of calendar.css. */
export const getDefaultClassNames = (): ClassNames => Object.fromEntries([UI, DayFlag, SelectionState, Animation].flatMap((names) => Object.values(names).map((name) => [name, 'rdp-' + name]))) as ClassNames

// ---------- context ----------
type Kind = { mode?: Mode | undefined; required?: boolean | undefined }
type Needed = { required?: boolean | undefined }
type Chosen<T extends Needed, V> = T['required'] extends true ? V : V | undefined
type Chooses<V> = (triggerDate: Date, modifiers: Modifiers, e: MouseEvent | KeyboardEvent) => V
export type SelectedSingle<T extends Needed> = Chosen<T, Date>
export type SelectedMulti<T extends Needed> = Chosen<T, Date[]>
export type SelectedRange<T extends Needed> = Chosen<T, DateRange>
export type SelectedValue<T> = T extends { mode: 'single' } & Needed ? SelectedSingle<T> : T extends { mode: 'multiple' } & Needed ? SelectedMulti<T> : T extends { mode: 'range' } & Needed ? SelectedRange<T> : undefined
export type SelectHandlerSingle<T extends Needed> = Chooses<SelectedSingle<T>>
export type SelectHandlerMulti<T extends Needed> = Chooses<SelectedMulti<T>>
export type SelectHandlerRange<T extends Needed> = Chooses<SelectedRange<T>>
export type SelectHandler<T extends Kind> = T extends { mode: 'single' } ? SelectHandlerSingle<T> : T extends { mode: 'multiple' } ? SelectHandlerMulti<T> : T extends { mode: 'range' } ? SelectHandlerRange<T> : undefined
export type Selection<T extends Kind = Kind> = { selected: SelectedValue<T> | undefined; select: SelectHandler<T> | undefined; isSelected: (date: Date) => boolean }
export interface DayPickerContext<T extends Kind = Kind> {
  months: CalendarMonth[]
  nextMonth: Date | undefined
  previousMonth: Date | undefined
  goToMonth: (month: Date) => void
  getModifiers: (day: CalendarDay) => Modifiers
  selected: SelectedValue<T> | undefined
  select: SelectHandler<T> | undefined
  isSelected: ((date: Date) => boolean) | undefined
  components: CustomComponents
  classNames: ClassNames
  styles: Partial<Styles> | undefined
  labels: Labels
  formatters: Formatters
  dayPickerProps: DayPickerProps
}
export const dayPickerContext: Context<DayPickerContext | undefined> = /* @__PURE__ */ createContext<DayPickerContext | undefined>(undefined)
/** What the calendar knows, inside one of its components. */
export function useDayPicker<T extends Kind = Kind>(): DayPickerContext<T> {
  const context = useContext(dayPickerContext)
  if (!context) throw new Error('useDayPicker() must be used within a custom component.')
  return context as unknown as DayPickerContext<T>
}

// ---------- components ----------
type Div = HTMLAttributes<HTMLDivElement>
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>
export type RootProps = { rootRef?: Ref<HTMLDivElement> | undefined } & Div
export type DayProps = { day: CalendarDay; modifiers: Modifiers } & Div
export type DayButtonProps = { day: CalendarDay; modifiers: Modifiers } & ButtonProps
export type MonthProps = { calendarMonth: CalendarMonth; displayIndex: number } & Div
export type MonthCaptionProps = MonthProps
export type WeekProps = { week: CalendarWeek } & HTMLAttributes<HTMLTableRowElement>
export type WeekNumberProps = { week: CalendarWeek } & ThHTMLAttributes<HTMLTableCellElement>
export type ChevronProps = { className?: string | undefined; style?: CSSProperties | undefined; size?: number | undefined; disabled?: boolean | undefined; orientation?: 'up' | 'down' | 'left' | 'right' | undefined }
export interface DropdownOption {
  value: number
  label: string
  disabled: boolean
}
export type DropdownProps = { options?: DropdownOption[] | undefined } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'>
export type NavProps = { onPreviousClick?: MouseEventHandler<HTMLButtonElement> | undefined; onNextClick?: MouseEventHandler<HTMLButtonElement> | undefined; previousMonth?: Date | undefined; nextMonth?: Date | undefined } & HTMLAttributes<HTMLElement>
export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>
export type OptionProps = OptionHTMLAttributes<HTMLOptionElement>
export type WeekdayProps = ThHTMLAttributes<HTMLTableCellElement>
export type CaptionLabelProps = HTMLAttributes<HTMLSpanElement>
export type DropdownNavProps = Div
export type FooterProps = Div
export type MonthsProps = Div
export type MonthGridProps = TableHTMLAttributes<HTMLTableElement>
export type WeekdaysProps = HTMLAttributes<HTMLTableRowElement>
export type WeekNumberHeaderProps = WeekdayProps
export type WeeksProps = HTMLAttributes<HTMLTableSectionElement>
export type PreviousMonthButtonProps = ButtonProps
export type NextMonthButtonProps = ButtonProps

export const Root = ({ rootRef, ...props }: RootProps): JSX.Element => createElement('div', rootRef ? { ...props, ref: rootRef } : props)
export const Months = (props: Div): JSX.Element => createElement('div', props)
export const Month = ({ calendarMonth, displayIndex, ...props }: MonthProps): JSX.Element => createElement('div', props)
export const MonthCaption = ({ calendarMonth, displayIndex, ...props }: MonthCaptionProps): JSX.Element => createElement('div', props)
export const CaptionLabel = (props: HTMLAttributes<HTMLSpanElement>): JSX.Element => createElement('span', props)
export const DropdownNav = (props: Div): JSX.Element => createElement('div', props)
export const Footer = (props: Div): JSX.Element => createElement('div', props)
export const MonthGrid = (props: TableHTMLAttributes<HTMLTableElement>): JSX.Element => createElement('table', props)
export const Weekdays = (props: HTMLAttributes<HTMLTableRowElement>): JSX.Element => createElement('thead', { 'aria-hidden': true }, createElement('tr', props))
export const Weekday = (props: WeekdayProps): JSX.Element => createElement('th', props)
export const WeekNumberHeader = (props: WeekdayProps): JSX.Element => createElement('th', props)
export const Weeks = (props: HTMLAttributes<HTMLTableSectionElement>): JSX.Element => createElement('tbody', props)
export const Week = ({ week, ...props }: WeekProps): JSX.Element => createElement('tr', props)
export const WeekNumber = ({ week, ...props }: WeekNumberProps): JSX.Element => createElement('th', props)
export const Day = ({ day, modifiers, ...props }: DayProps): JSX.Element => createElement('td', props as HTMLAttributes<HTMLTableCellElement>)
export function DayButton({ day, modifiers, ...props }: DayButtonProps): JSX.Element {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])
  return createElement('button', { ref, type: 'button', ...props })
}
export const Select = (props: SelectProps): JSX.Element => createElement('select', props)
export const Option = (props: OptionProps): JSX.Element => createElement('option', props)
const shapes = {
  up: '6.77 17 12.5 11.43 18.24 17 20 15.28 12.5 8 5 15.28',
  down: '6.77 8 12.5 13.57 18.24 8 20 9.72 12.5 17 5 9.72',
  left: '16 18.112 9.81111111 12 16 5.87733333 14.0888889 4 6 12 14.0888889 20',
  right: '8 18.112 14.18888889 12 8 5.87733333 9.91111111 4 18 12 9.91111111 20',
}
export const Chevron = ({ size = 24, orientation = 'left', className, style }: ChevronProps): JSX.Element =>
  createElement('svg', { className, style, width: size, height: size, viewBox: '0 0 24 24' }, createElement('polygon', { points: shapes[orientation] }))
/** Any of the two buttons that change the month. The page of version 9 may have its own. */
export const Button = (props: ButtonProps): JSX.Element => createElement('button', { type: 'button', ...props })
function MonthButton(props: ButtonProps): JSX.Element {
  return createElement(useContext(dayPickerContext)?.components.Button ?? Button, props)
}
export const PreviousMonthButton = (props: PreviousMonthButtonProps): JSX.Element => createElement(MonthButton, props)
export const NextMonthButton = (props: NextMonthButtonProps): JSX.Element => createElement(MonthButton, props)

/** The class and the style that the page gave to an element. */
const look = ({ classNames, styles }: Pick<DayPickerContext, 'classNames' | 'styles'>, name: UI) => ({ className: classNames[name], style: styles?.[name] })
/** One of the two buttons. It isn't `disabled`, so that the focus stays in it when the last month comes. */
function arrow(context: DayPickerContext, way: 'previous' | 'next', side: 'left' | 'right', onClick: MouseEventHandler<HTMLButtonElement> | undefined, month: Date | undefined, animated?: boolean): JSX.Element {
  const { components, labels } = context
  const next = way === 'next'
  return createElement(
    next ? components.NextMonthButton : components.PreviousMonthButton,
    { type: 'button', ...look(context, next ? UI.NextMonthButton : UI.PreviousMonthButton), tabIndex: month ? undefined : -1, 'aria-disabled': month ? undefined : true, 'aria-label': next ? labels.labelNext(month) : labels.labelPrevious(month), onClick, ...(animated && { 'data-animated-button': 'true' }) } as ButtonProps,
    createElement(components.Chevron, { disabled: month ? undefined : true, ...look(context, UI.Chevron), orientation: side }),
  )
}
export function Nav({ onPreviousClick, onNextClick, previousMonth, nextMonth, ...props }: NavProps): JSX.Element {
  const context = useDayPicker()
  return createElement(
    'nav',
    props,
    arrow(context, 'previous', 'left', (event) => previousMonth && onPreviousClick?.(event), previousMonth),
    arrow(context, 'next', 'right', (event) => nextMonth && onNextClick?.(event), nextMonth),
  )
}
export function Dropdown({ options, className, ...props }: DropdownProps): JSX.Element {
  const context = useDayPicker()
  const { classNames, components } = context
  return createElement(
    'span',
    { 'data-disabled': props.disabled, ...look(context, UI.DropdownRoot) } as HTMLAttributes<HTMLSpanElement>,
    createElement(components.Select, { className: [classNames[UI.Dropdown], className].join(' '), ...props }, options?.map(({ value, label, disabled }) => createElement(components.Option, { key: value, value, disabled }, label))),
    createElement('span', { ...look(context, UI.CaptionLabel), 'aria-hidden': true }, options?.find(({ value }) => value === props.value)?.label, createElement(components.Chevron, { orientation: 'down', size: 18, ...look(context, UI.Chevron) })),
  )
}
function AnyDropdown(props: DropdownProps): JSX.Element {
  return createElement(useDayPicker().components.Dropdown, props)
}
export const MonthsDropdown = (props: DropdownProps): JSX.Element => createElement(AnyDropdown, props)
export const YearsDropdown = (props: DropdownProps): JSX.Element => createElement(AnyDropdown, props)

const parts = { Button, CaptionLabel, Chevron, Day, DayButton, Dropdown, DropdownNav, Footer, Month, MonthCaption, MonthGrid, Months, MonthsDropdown, Nav, NextMonthButton, Option, PreviousMonthButton, Root, Select, Week, Weekday, Weekdays, WeekNumber, WeekNumberHeader, Weeks, YearsDropdown }
export type CustomComponents = typeof parts
const writers = { formatCaption, formatDay, formatMonthDropdown, formatWeekNumber, formatWeekNumberHeader, formatWeekdayName, formatYearDropdown }
export type Formatters = typeof writers
const speakers: Labels = { labelNav, labelGrid, labelGridcell, labelMonthDropdown, labelYearDropdown, labelNext, labelPrevious, labelDayButton, labelWeekday, labelWeekNumber, labelWeekNumberHeader }

// ---------- props ----------
export interface PropsBase {
  mode?: Mode | undefined
  /** The selection can't be empty after the first click. */
  required?: boolean | undefined
  className?: string | undefined
  classNames?: Partial<ClassNames> | undefined
  modifiersClassNames?: ModifiersClassNames | undefined
  style?: CSSProperties | undefined
  styles?: Partial<Styles> | undefined
  modifiersStyles?: ModifiersStyles | undefined
  id?: string | undefined
  /** The first month to appear. The calendar changes it on its own. */
  defaultMonth?: Date | undefined
  /** The month that appears. The page changes it, in onMonthChange. */
  month?: Date | undefined
  numberOfMonths?: number | undefined
  /** The first month that the buttons reach. */
  startMonth?: Date | undefined
  /** The last month that the buttons reach. */
  endMonth?: Date | undefined
  /** The buttons move by numberOfMonths. */
  pagedNavigation?: boolean | undefined
  reverseMonths?: boolean | undefined
  hideNavigation?: boolean | undefined
  disableNavigation?: boolean | undefined
  /** The month and the year in text, or in a list to choose. With the list of years, they are the last 100 unless startMonth and endMonth say others. */
  captionLayout?: 'label' | 'dropdown' | 'dropdown-months' | 'dropdown-years' | undefined
  reverseYears?: boolean | undefined
  navLayout?: 'around' | 'after' | undefined
  /** Always six weeks in each month. */
  fixedWeeks?: boolean | undefined
  hideWeekdays?: boolean | undefined
  showOutsideDays?: boolean | undefined
  showWeekNumber?: boolean | undefined
  animate?: boolean | undefined
  broadcastCalendar?: boolean | undefined
  ISOWeek?: boolean | undefined
  /** The zone where the days are. The dates that come out are of that zone. */
  timeZone?: string | undefined
  noonSafe?: boolean | undefined
  components?: Partial<CustomComponents> | undefined
  footer?: ReactNode
  autoFocus?: boolean | undefined
  /** The days that can't be selected. */
  disabled?: Matcher | Matcher[] | undefined
  hidden?: Matcher | Matcher[] | undefined
  today?: Date | undefined
  modifiers?: Record<string, Matcher | Matcher[] | undefined> | undefined
  labels?: Partial<Labels> | undefined
  formatters?: Partial<Formatters> | undefined
  dir?: string | undefined
  'aria-label'?: string | undefined
  'aria-labelledby'?: string | undefined
  role?: 'application' | 'dialog' | undefined
  nonce?: string | undefined
  title?: string | undefined
  lang?: string | undefined
  /** The language of the dates. With the ones of calendar-locale.js, the screen reader also speaks it. */
  locale?: Partial<DayPickerLocale> | undefined
  numerals?: Numerals | undefined
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | undefined
  firstWeekContainsDate?: 1 | 4 | undefined
  useAdditionalWeekYearTokens?: boolean | undefined
  useAdditionalDayOfYearTokens?: boolean | undefined
  onMonthChange?: MonthChangeEventHandler | undefined
  onNextClick?: MonthChangeEventHandler | undefined
  onPrevClick?: MonthChangeEventHandler | undefined
  onDayClick?: DayEventHandler<MouseEvent> | undefined
  onDayFocus?: DayEventHandler<FocusEvent> | undefined
  onDayBlur?: DayEventHandler<FocusEvent> | undefined
  onDayKeyDown?: DayEventHandler<KeyboardEvent> | undefined
  onDayMouseEnter?: DayEventHandler<MouseEvent> | undefined
  onDayMouseLeave?: DayEventHandler<MouseEvent> | undefined
  /** Other math of dates, as the one of another calendar. */
  dateLib?: Partial<DateLib> | undefined
  /** @deprecated It is startMonth. */
  fromMonth?: Date | undefined
  /** @deprecated It is startMonth. */
  fromYear?: number | undefined
  /** @deprecated It is endMonth. */
  toMonth?: Date | undefined
  /** @deprecated It is endMonth. */
  toYear?: number | undefined
}
export type OnSelectHandler<T> = (selected: T, triggerDate: Date, modifiers: Modifiers, e: MouseEvent | KeyboardEvent) => void
export interface PropsSingle {
  mode: 'single'
  required?: false | undefined
  selected?: Date | undefined
  onSelect?: OnSelectHandler<Date | undefined> | undefined
}
export interface PropsSingleRequired {
  mode: 'single'
  required: true
  selected: Date | undefined
  onSelect?: OnSelectHandler<Date> | undefined
}
interface Limits {
  min?: number | undefined
  max?: number | undefined
}
export interface PropsMulti extends Limits {
  mode: 'multiple'
  required?: false | undefined
  selected?: Date[] | undefined
  onSelect?: OnSelectHandler<Date[] | undefined> | undefined
}
export interface PropsMultiRequired extends Limits {
  mode: 'multiple'
  required: true
  selected: Date[] | undefined
  onSelect?: OnSelectHandler<Date[]> | undefined
}
interface RangeRules extends Limits {
  /** A range with a disabled day starts again in the day of the click. */
  excludeDisabled?: boolean | undefined
  /** A click with the range complete starts another one. */
  resetOnSelect?: boolean | undefined
}
export interface PropsRange extends RangeRules {
  mode: 'range'
  required?: false | undefined
  selected?: DateRange | undefined
  onSelect?: OnSelectHandler<DateRange | undefined> | undefined
}
export interface PropsRangeRequired extends RangeRules {
  mode: 'range'
  required: true
  selected: DateRange | undefined
  onSelect?: OnSelectHandler<DateRange> | undefined
}
export type DayPickerProps = PropsBase & (PropsSingle | PropsSingleRequired | PropsMulti | PropsMultiRequired | PropsRange | PropsRangeRequired | { mode?: undefined; required?: undefined })

// ---------- which days appear ----------
type Settings = PropsBase & Kind & RangeRules & { selected?: Date | Date[] | DateRange | undefined; onSelect?: OnSelectHandler<never> | undefined }
type Edges = [start: Date | undefined, end: Date | undefined]
function edges(props: Settings, lib: DateLib): Edges {
  const { fromMonth, fromYear, toMonth, toYear, captionLayout } = props
  const years = captionLayout === 'dropdown' || captionLayout === 'dropdown-years'
  const today = props.today ?? lib.today()
  const start = props.startMonth ?? fromMonth ?? (fromYear ? lib.newDate(fromYear, 0, 1) : undefined)
  const end = props.endMonth ?? toMonth ?? (toYear ? lib.newDate(toYear, 11, 31) : undefined)
  return [
    start ? lib.startOfDay(lib.startOfMonth(start)) : years ? lib.startOfDay(lib.startOfYear(lib.addYears(today, -100))) : undefined,
    end ? lib.startOfDay(lib.endOfMonth(end)) : years ? lib.startOfDay(lib.endOfYear(today)) : undefined,
  ]
}
function firstOf(props: Settings, [start, end]: Edges, lib: DateLib): Date {
  const { numberOfMonths = 1 } = props
  let month = props.month || props.defaultMonth || props.today || lib.today()
  if (end && lib.differenceInCalendarMonths(end, month) < numberOfMonths - 1) month = lib.addMonths(end, 1 - numberOfMonths)
  if (start && lib.differenceInCalendarMonths(month, start) < 0) month = start
  return lib.startOfMonth(month)
}
/** From the first to the last day of the weeks of that month. */
function weeksOf(month: Date, props: Settings, lib: DateLib): [Date, Date] {
  if (props.broadcastCalendar) return [lib.startOfBroadcastWeek(month, lib), lib.endOfBroadcastWeek(month)]
  const end = lib.endOfMonth(month)
  return props.ISOWeek ? [lib.startOfISOWeek(month), lib.endOfISOWeek(end)] : [lib.startOfWeek(month), lib.endOfWeek(end)]
}
function monthsOf(first: Date, last: Date | undefined, props: Settings, lib: DateLib): CalendarMonth[] {
  const { numberOfMonths = 1, fixedWeeks, broadcastCalendar } = props
  const shown: Date[] = []
  for (let i = 0; i < numberOfMonths; i++) {
    const month = lib.addMonths(first, i)
    if (last && month > last) break
    shown.push(month)
  }
  if (!shown.length) return []
  const months = shown.map((month) => {
    const [start, end] = weeksOf(month, props, lib)
    const weeks: CalendarWeek[] = []
    const total = fixedWeeks ? (broadcastCalendar ? 35 : 42) : lib.differenceInCalendarDays(end, start) + 1
    let week: CalendarWeek | undefined
    for (let i = 0; i < total; i++) {
      const date = i ? lib.addDays(start, i) : start
      if (i % 7 === 0) {
        week = new CalendarWeek(props.ISOWeek ? lib.getISOWeek(date) : lib.getWeek(date), [])
        weeks.push(week)
      }
      week?.days.push(new CalendarDay(date, month, lib))
    }
    return new CalendarMonth(month, weeks)
  })
  return props.reverseMonths ? months.reverse() : months
}
const daysOf = (months: CalendarMonth[]) => months.flatMap((month) => month.weeks.flatMap((week) => week.days))

function useCalendar(props: Settings, lib: DateLib) {
  const [start, end] = edges(props, lib)
  const initial = firstOf(props, [start, end], lib)
  const [own, setFirst] = useState(initial)
  const zone = useRef(props.timeZone)
  useEffect(() => {
    if (zone.current === props.timeZone) return
    zone.current = props.timeZone
    setFirst(initial)
  }, [props.timeZone])
  const first = props.month ? initial : own
  const { numberOfMonths = 1, disableNavigation } = props
  const { months, days, previousMonth, nextMonth } = useMemo(() => {
    const months = monthsOf(first, end, props, lib)
    const month = lib.startOfMonth(first)
    const by = props.pagedNavigation ? numberOfMonths : 1
    const back = !disableNavigation && (!start || lib.differenceInCalendarMonths(month, start) > 0)
    const on = !disableNavigation && (!end || lib.differenceInCalendarMonths(end, first) >= numberOfMonths)
    return { months, days: daysOf(months), previousMonth: back ? lib.addMonths(month, -by) : undefined, nextMonth: on ? lib.addMonths(month, by) : undefined }
  }, [lib, +first, end && +end, start && +start, disableNavigation, props.broadcastCalendar, props.endMonth && +props.endMonth, props.fixedWeeks, props.ISOWeek, numberOfMonths, props.pagedNavigation, props.reverseMonths])
  const goToMonth = (date: Date) => {
    if (disableNavigation) return
    let month = lib.startOfMonth(date)
    if (start && month < lib.startOfMonth(start)) month = lib.startOfMonth(start)
    if (end && month > lib.startOfMonth(end)) month = lib.startOfMonth(end)
    setFirst(month)
    props.onMonthChange?.(month)
  }
  return { months, days, start, end, previousMonth, nextMonth, goToMonth }
}
type Shown = ReturnType<typeof useCalendar>

/** What each day is. The rules run once for each day, and only the focus and the selection are asked at each draw. */
function modifiersOf({ days, start, end }: Shown, props: Settings, lib: DateLib): (day: CalendarDay) => Modifiers {
  const { disabled, hidden, modifiers, showOutsideDays, broadcastCalendar, today = lib.today() } = props
  const first = start && lib.startOfMonth(start)
  const last = end && lib.endOfMonth(end)
  const outsideHidden = broadcastCalendar ? showOutsideDays === false : !showOutsideDays
  const known = new Map<CalendarDay, Modifiers>()
  const custom = Object.entries(modifiers ?? {}).filter(([, matcher]) => matcher) as [string, Matcher | Matcher[]][]
  const seen = new Set<string>()
  for (const day of days) {
    const { date, outside } = day
    const own: Modifiers = {
      focused: false,
      disabled: Boolean(disabled && dateMatchModifiers(date, disabled, lib)),
      hidden: Boolean(hidden && dateMatchModifiers(date, hidden, lib)) || Boolean(first && lib.isBefore(date, first)) || Boolean(last && lib.isAfter(date, last)) || (outsideHidden && outside),
      outside,
      today: lib.isSameDay(date, today),
    }
    for (const [name, matcher] of custom)
      if (dateMatchModifiers(date, matcher, lib)) {
        own[name] = true
        seen.add(name)
      }
    known.set(day, own)
  }
  return (day) => {
    const own = known.get(day)
    const all: Modifiers = { focused: false, disabled: false, hidden: false, outside: false, today: false }
    for (const name of [...Object.keys(all), ...seen]) all[name] = own?.[name] ?? false
    return all
  }
}

// ---------- focus ----------
const moves = {
  day: 'addDays',
  week: 'addWeeks',
  month: 'addMonths',
  year: 'addYears',
} as const
function nextDay(by: MoveFocusBy, way: MoveFocusDir, from: CalendarDay, { start, end }: Shown, props: Settings, lib: DateLib): CalendarDay | undefined {
  const { broadcastCalendar, disabled, hidden } = props
  const iso = props.ISOWeek || broadcastCalendar
  let day = from
  // The days that can't have the focus are jumped, for at most a year.
  for (let i = 0; i <= 365; i++) {
    let date: Date
    if (by === 'startOfWeek') date = iso ? lib.startOfISOWeek(day.date) : lib.startOfWeek(day.date)
    else if (by === 'endOfWeek') date = iso ? lib.endOfISOWeek(day.date) : lib.endOfWeek(day.date)
    else date = lib[moves[by]](day.date, way === 'after' ? 1 : -1)
    const least = broadcastCalendar && props.showOutsideDays === false && by === 'startOfWeek' ? lib.startOfMonth(day.displayMonth) : start
    if (way === 'before' && least) date = lib.max([least, date])
    else if (way === 'after' && end) date = lib.min([end, date])
    day = new CalendarDay(date, broadcastCalendar && /Week/.test(by) ? day.displayMonth : date, lib)
    if (!(disabled && dateMatchModifiers(date, disabled, lib)) && !(hidden && dateMatchModifiers(date, hidden, lib))) return day
  }
  return undefined
}
function useFocus(props: Settings, shown: Shown, modifiers: (day: CalendarDay) => Modifiers, isSelected: (date: Date) => boolean, lib: DateLib) {
  const { days, goToMonth } = shown
  const [last, setLast] = useState<CalendarDay>()
  const pick = (now?: CalendarDay) => {
    const able = days.filter((day) => {
      const { disabled, hidden, outside } = modifiers(day)
      return !disabled && !hidden && !outside
    })
    const same = (one: CalendarDay | undefined) => one && able.find((day) => day.isEqualTo(one))
    // Where Tab enters: the day that had the focus, a selected one, today or the first.
    return same(now) || same(last) || able.find((day) => isSelected(day.date)) || able.find((day) => modifiers(day).today) || able[0]
  }
  const [focused, setFocused] = useState(() => (props.autoFocus ? pick() : undefined))
  const target = pick(focused)
  useEffect(() => {
    if (focused && target && !days.some((day) => day.isEqualTo(focused))) setFocused(target)
  }, [days, focused, target])
  const moveFocus = (by: MoveFocusBy, way: MoveFocusDir) => {
    if (!focused) return
    let next = nextDay(by, way, focused, shown, props, lib)
    if (!next) return
    if (props.broadcastCalendar && props.showOutsideDays !== false && (by === 'day' || by === 'week')) {
      const { date } = next
      const found = days.filter((day) => lib.isSameDay(day.date, date))
      const here = found.find((day) => lib.isSameMonth(day.displayMonth, focused.displayMonth)) ?? found[0]
      if (here) return setFocused(here)
      const month = lib.startOfMonth(date)
      if (lib.isAfter(date, lib.endOfBroadcastWeek(month))) next = new CalendarDay(date, lib.addMonths(month, 1), lib)
    }
    const inside = days.some((day) => day.isEqualTo(next))
    if (!inside && props.disableNavigation) return
    if (!inside) goToMonth(next.displayMonth)
    setFocused(next)
  }
  const blur = () => {
    setLast(focused)
    setFocused(undefined)
  }
  return { focused, setFocused, blur, moveFocus, isTarget: (day: CalendarDay) => Boolean(target?.isEqualTo(day)) }
}

// ---------- selection ----------
type Selected = Date | Date[] | DateRange | undefined
type Select = (date: Date, modifiers: Modifiers, event: MouseEvent | KeyboardEvent) => Selected
function useSelection(props: Settings, lib: DateLib): { selected: Selected; select: Select; isSelected: (date: Date) => boolean } | undefined {
  const { mode, required, min, max, onSelect } = props
  // With onSelect, what is selected is always what the page says.
  const [own, setOwn] = useState<Selected>(props.selected)
  const selected = onSelect ? props.selected : own
  if (!mode) return undefined
  const { isSameDay: same } = lib
  const isSelected = (date: Date): boolean => {
    if (!selected) return false
    if (mode === 'single') return same(selected as Date, date)
    if (mode === 'multiple') return (selected as Date[]).some((one) => same(one, date))
    return rangeIncludesDate(selected as DateRange, date, false, lib)
  }
  const select: Select = (date, modifiers, event) => {
    let next: Selected
    if (mode === 'single') next = !required && isSelected(date) ? undefined : date
    else if (mode === 'multiple') {
      const dates = (selected ?? []) as Date[]
      if (isSelected(date)) {
        if (dates.length === min || (required && dates.length === 1)) return undefined
        next = dates.filter((one) => !same(one, date))
      } else next = dates.length === max ? [date] : [...dates, date]
    } else {
      const range = selected as DateRange | undefined
      const { from, to } = range ?? {}
      if (props.resetOnSelect && (!from || to)) next = !required && from && to && same(from, to) && same(date, from) ? undefined : { from: date, to: undefined }
      else next = addToRange(date, range, min, max, required, lib)
      if (props.excludeDisabled && props.disabled && next?.from && next.to && rangeContainsModifiers(next as { from: Date; to: Date }, props.disabled, lib)) next = { from: date, to: undefined }
    }
    if (onSelect) (onSelect as OnSelectHandler<Selected>)(next, date, modifiers, event)
    else setOwn(next)
    return next
  }
  return { selected, select, isSelected }
}

// ---------- animation ----------
const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect
const inside = (element: Element | null | undefined, name: string) => element?.querySelector<HTMLElement>(`[data-animated-${name}]`) ?? null
const monthsIn = (element: Element) => [...element.querySelectorAll<HTMLElement>('[data-animated-month]')]
/** A copy of the month that left goes over the one that came, and both have the class of their side. */
function useAnimation(root: RefObject<HTMLDivElement | null>, enabled: boolean, classNames: ClassNames, months: CalendarMonth[], focused: boolean, lib: DateLib): void {
  const copy = useRef<HTMLElement[]>([])
  const before = useRef(months)
  const running = useRef(false)
  useBeforePaint(() => {
    const old = before.current[0]?.date
    const now = months[0]?.date
    const count = before.current.length
    before.current = months
    const element = root.current
    if (!enabled || !element || !old || !now || count !== months.length) return
    const on = lib.isAfter(now, old)
    const add = (node: HTMLElement | null, name: string) => node?.classList.add(...name.split(' ').filter(Boolean))
    const drop = (node: HTMLElement | null, name: string) => node?.classList.remove(...name.split(' ').filter(Boolean))
    const enter = on ? [classNames.caption_after_enter, classNames.weeks_after_enter] : [classNames.caption_before_enter, classNames.weeks_before_enter]
    const exit = on ? [classNames.caption_before_exit, classNames.weeks_before_exit] : [classNames.caption_after_exit, classNames.weeks_after_exit]
    const left = copy.current
    copy.current = monthsIn(element.cloneNode(true) as HTMLElement)
      .filter((month) => !month.parentElement?.closest('[data-animated-month]'))
      .map((month) => {
        inside(month, 'month')?.remove()
        drop(inside(month, 'caption'), enter[0] as string)
        drop(inside(month, 'weeks'), enter[1] as string)
        return month
      })
    if (running.current || focused || lib.isSameMonth(now, old)) return
    running.current = true
    element.style.isolation = 'isolate'
    const nav = inside(element, 'nav')
    if (nav) nav.style.zIndex = '1'
    for (const [i, month] of monthsIn(element).entries()) {
      const gone = left[i]
      if (!gone) continue
      Object.assign(month.style, { position: 'relative', overflow: 'hidden' })
      const [caption, weeks] = [inside(month, 'caption'), inside(month, 'weeks')]
      add(caption, enter[0] as string)
      add(weeks, enter[1] as string)
      Object.assign(gone.style, { pointerEvents: 'none', position: 'absolute', overflow: 'hidden' })
      gone.setAttribute('aria-hidden', 'true')
      const weekdays = inside(gone, 'weekdays')
      if (weekdays) weekdays.style.opacity = '0'
      const title = inside(gone, 'caption')
      add(title, exit[0] as string)
      add(inside(gone, 'weeks'), exit[1] as string)
      const end = () => {
        running.current = false
        element.style.isolation = ''
        if (nav) nav.style.zIndex = ''
        drop(caption, enter[0] as string)
        drop(weeks, enter[1] as string)
        Object.assign(month.style, { position: '', overflow: '' })
        gone.remove()
      }
      month.insertBefore(gone, month.firstChild)
      // Without the animation of the CSS, as for who asked for less motion, nothing would take the copy away.
      const moving = title && getComputedStyle(title).animationName !== 'none'
      if (moving) title.addEventListener('animationend', end)
      else end()
    }
  })
}

// ---------- the calendar ----------
const quiet: CSSProperties = { border: 0, clip: 'rect(0 0 0 0)', height: '1px', margin: '-1px', overflow: 'hidden', padding: 0, position: 'absolute', width: '1px', whiteSpace: 'nowrap', wordWrap: 'normal' }
type Old = Partial<Formatters> & { formatMonthCaption?: Formatters['formatCaption']; formatYearCaption?: Formatters['formatYearDropdown'] }
/** The props with all their dates in the clock of the zone. */
function zoned(props: Settings, zone: string): Settings {
  const at = (date: Date | undefined) => date && toTimeZone(date, zone)
  const { selected } = props
  return {
    ...props,
    today: at(props.today),
    month: at(props.month),
    defaultMonth: at(props.defaultMonth),
    startMonth: at(props.startMonth),
    endMonth: at(props.endMonth),
    selected: props.mode ? (inZone(selected as Matcher, zone) as Selected) : selected,
    disabled: inZone(props.disabled, zone),
    hidden: inZone(props.hidden, zone),
    modifiers: props.modifiers && Object.fromEntries(Object.entries(props.modifiers).map(([name, matcher]) => [name, inZone(matcher, zone)])),
  }
}
function settle(props: Settings) {
  const locale = { ...defaultLocale, ...props.locale } as DayPickerLocale
  const weekStartsOn = props.broadcastCalendar ? 1 : props.weekStartsOn
  const noon = props.noonSafe && props.timeZone ? atNoon(props.timeZone, weekStartsOn, locale) : undefined
  const { firstWeekContainsDate, useAdditionalWeekYearTokens, useAdditionalDayOfYearTokens, timeZone, numerals } = props
  const lib = new DateLib({ locale, weekStartsOn, firstWeekContainsDate, useAdditionalWeekYearTokens, useAdditionalDayOfYearTokens, timeZone, numerals } as DateLibOptions, noon ? { ...noon, ...props.dateLib } : props.dateLib)
  const { formatMonthCaption, formatYearCaption, ...formatters } = (props.formatters ?? {}) as Old
  const given = Object.fromEntries(Object.entries(props.labels ?? {}).filter(([, label]) => label))
  const spoken = Object.fromEntries(Object.entries(locale.labels ?? {}).flatMap(([name, label]) => (label ? [[name, typeof label === 'function' ? label : () => label]] : [])))
  return {
    lib,
    locale,
    components: { ...parts, ...props.components },
    formatters: { ...writers, ...(formatMonthCaption && { formatCaption: formatMonthCaption }), ...(formatYearCaption && { formatYearDropdown: formatYearCaption }), ...formatters },
    labels: { ...speakers, ...spoken, ...given } as Labels,
    classNames: { ...getDefaultClassNames(), ...props.classNames },
  }
}
const keys: Record<string, [MoveFocusBy, MoveFocusDir, MoveFocusBy?]> = {
  ArrowLeft: ['day', 'before', 'month'],
  ArrowRight: ['day', 'after', 'month'],
  ArrowDown: ['week', 'after', 'year'],
  ArrowUp: ['week', 'before', 'year'],
  PageUp: ['month', 'before', 'year'],
  PageDown: ['month', 'after', 'year'],
  Home: ['startOfWeek', 'before'],
  End: ['endOfWeek', 'after'],
}

export function DayPicker(given: DayPickerProps): JSX.Element {
  let props = given as Settings
  if (props.timeZone) props = zoned(props, props.timeZone)
  const { lib, locale, components: C, formatters, labels, classNames } = useMemo(
    () => settle(props),
    [props.locale, props.broadcastCalendar, props.weekStartsOn, props.firstWeekContainsDate, props.useAdditionalWeekYearTokens, props.useAdditionalDayOfYearTokens, props.timeZone, props.numerals, props.dateLib, props.noonSafe, props.components, props.formatters, props.labels, props.classNames],
  )
  if (!props.today) props = { ...props, today: lib.today() }
  const { captionLayout, mode, navLayout, numberOfMonths = 1, showWeekNumber, styles, hideNavigation, dir, animate, today, reverseMonths } = props
  const shown = useCalendar(props, lib)
  const { months, start, end, previousMonth, nextMonth, goToMonth } = shown
  const getModifiers = modifiersOf(shown, props, lib)
  const { selected, select, isSelected } = useSelection(props, lib) ?? {}
  const { focused, setFocused, blur, moveFocus, isTarget } = useFocus(props, shown, getModifiers, isSelected ?? (() => false), lib)
  const root = useRef<HTMLDivElement>(null)
  useAnimation(root, Boolean(animate), classNames, months, Boolean(focused), lib)
  const weekdays = useMemo(() => {
    const day = today ?? lib.today()
    const first = props.broadcastCalendar ? lib.startOfBroadcastWeek(day, lib) : props.ISOWeek ? lib.startOfISOWeek(day) : lib.startOfWeek(day)
    return Array.from({ length: 7 }, (_, i) => lib.addDays(first, i))
  }, [lib, props.ISOWeek, props.broadcastCalendar, today && +lib.startOfDay(today)])
  const interactive = mode !== undefined || props.onDayClick !== undefined
  const context = { dayPickerProps: props, selected, select, isSelected, months, nextMonth, previousMonth, goToMonth, getModifiers, components: C, classNames, styles, labels, formatters } as unknown as DayPickerContext
  const styled = (name: UI) => look(context, name)
  const moving = (name: string) => ({ [`data-animated-${name}`]: animate ? 'true' : undefined })
  const toPrevious = () => {
    if (!previousMonth) return
    goToMonth(previousMonth)
    props.onPrevClick?.(previousMonth)
  }
  const toNext = () => {
    if (!nextMonth) return
    goToMonth(nextMonth)
    props.onNextClick?.(nextMonth)
  }
  const nav = (key?: string) => createElement(C.Nav, { key, ...moving('nav'), ...styled(UI.Nav), 'aria-label': labels.labelNav(), onPreviousClick: toPrevious, onNextClick: toNext, previousMonth, nextMonth } as NavProps)

  // The two lists of the caption, in the order of the language.
  const lists = (date: Date, index: number) => {
    const disabled = Boolean(props.disableNavigation)
    const at = reverseMonths ? months.length - 1 - index : index
    const list = (name: 'MonthsDropdown' | 'YearsDropdown', label: string, options: DropdownOption[] | undefined, value: number, move: (date: Date, value: number) => Date) =>
      createElement(C[name], {
        key: name,
        className: classNames[UI[name]],
        'aria-label': label,
        disabled,
        onChange: (event) => goToMonth(lib.addMonths(move(lib.startOfMonth(date), Number(event.target.value)), -at)),
        options,
        style: styles?.[UI.Dropdown] || styles?.[UI[name]] ? { ...styles[UI.Dropdown], ...styles[UI[name]] } : undefined,
        value,
      })
    const from = start && lib.startOfMonth(start)
    const to = end && lib.startOfMonth(end)
    const month =
      captionLayout !== 'dropdown-years'
        ? list(
            'MonthsDropdown',
            labels.labelMonthDropdown(lib.options),
            lib.eachMonthOfInterval({ start: lib.startOfYear(date), end: lib.endOfYear(date) }).map((one) => ({ value: lib.getMonth(one), label: formatters.formatMonthDropdown(one, lib), disabled: Boolean((from && one < from) || (to && one > to)) })),
            lib.getMonth(date),
            lib.setMonth,
          )
        : createElement('span', { key: 'month' }, formatters.formatMonthDropdown(date, lib))
    const years = start && end && lib.eachYearOfInterval({ start: lib.startOfYear(start), end: lib.endOfYear(end) }).map((one) => ({ value: lib.getYear(one), label: formatters.formatYearDropdown(one, lib), disabled: false }))
    const year =
      captionLayout !== 'dropdown-months'
        ? list('YearsDropdown', labels.labelYearDropdown(lib.options), props.reverseYears ? years?.reverse() : years, lib.getYear(date), lib.setYear)
        : createElement('span', { key: 'year' }, formatters.formatYearDropdown(date, lib))
    return lib.getMonthYearOrder() === 'year-first' ? [year, month] : [month, year]
  }

  const cell = (day: CalendarDay) => {
    const { date } = day
    const is = getModifiers(day)
    is.focused = !is.hidden && Boolean(focused?.isEqualTo(day))
    is.selected = isSelected?.(date) || (is.selected as boolean)
    if (isDateRange(selected)) {
      const { from, to } = selected
      is.range_start = Boolean(from && to && lib.isSameDay(date, from))
      is.range_end = Boolean(from && to && lib.isSameDay(date, to))
      is.range_middle = rangeIncludesDate(selected, date, true, lib)
    }
    const names = [classNames.day]
    const style: CSSProperties = { ...styles?.day }
    for (const [name, active] of Object.entries(is)) {
      if (active !== true) continue
      const own = props.modifiersClassNames?.[name] || (name in DayFlag || name in SelectionState ? classNames[name as DayFlag] : '')
      if (own) names.push(own)
      Object.assign(style, props.modifiersStyles?.[name])
    }
    const text = () => formatters.formatDay(date, lib.options, lib)
    const event =
      <E,>(run: ((date: Date, modifiers: Modifiers, event: E) => void) | undefined, first?: (event: E) => void) =>
      (event: E) => {
        first?.(event)
        run?.(date, is, event)
      }
    return createElement(
      C.Day,
      {
        key: day.isoDate + '_' + day.displayMonthId,
        day,
        modifiers: is,
        className: names.join(' '),
        style,
        role: 'gridcell',
        'aria-selected': is.selected || undefined,
        'aria-label': !interactive && !is.hidden ? labels.labelGridcell(date, is, lib.options, lib) : undefined,
        'data-day': day.isoDate,
        'data-month': day.outside ? day.dateMonthId : undefined,
        'data-selected': is.selected || undefined,
        'data-disabled': is.disabled || undefined,
        'data-hidden': is.hidden || undefined,
        'data-outside': day.outside || undefined,
        'data-focused': is.focused || undefined,
        'data-today': is.today || undefined,
      } as DayProps,
      is.hidden
        ? null
        : !interactive
          ? text()
          : createElement(
              C.DayButton,
              {
                ...styled(UI.DayButton),
                type: 'button',
                day,
                modifiers: is,
                // A disabled button would lose the focus.
                disabled: (!is.focused && is.disabled) || undefined,
                'aria-disabled': (is.focused && is.disabled) || undefined,
                tabIndex: isTarget(day) ? 0 : -1,
                'aria-label': labels.labelDayButton(date, is, lib.options, lib),
                onClick: (event: MouseEvent) => {
                  event.preventDefault()
                  event.stopPropagation()
                  setFocused(day)
                  if (is.disabled) return
                  select?.(date, is, event)
                  props.onDayClick?.(date, is, event)
                },
                onBlur: event<FocusEvent>(props.onDayBlur, blur),
                onFocus: event<FocusEvent>(props.onDayFocus, () => setFocused(day)),
                onKeyDown: event<KeyboardEvent>(props.onDayKeyDown, (event) => {
                  const move = keys[event.key]
                  if (!move) return
                  event.preventDefault()
                  event.stopPropagation()
                  const flip = dir === 'rtl' && /Left|Right/.test(event.key)
                  moveFocus((event.shiftKey && move[2]) || move[0], flip ? (move[1] === 'after' ? 'before' : 'after') : move[1])
                }),
                onMouseEnter: event<MouseEvent>(props.onDayMouseEnter),
                onMouseLeave: event<MouseEvent>(props.onDayMouseLeave),
              } as unknown as DayButtonProps,
              text(),
            ),
    )
  }

  const month = (calendarMonth: CalendarMonth, displayIndex: number) => {
    const { date, weeks } = calendarMonth
    const around = navLayout === 'around' && !hideNavigation
    const caption = () => formatters.formatCaption(date, lib.options, lib)
    return createElement(
      C.Month,
      { ...moving('month'), ...styled(UI.Month), key: displayIndex, displayIndex, calendarMonth } as MonthProps,
      around && displayIndex === 0 ? arrow(context, 'previous', dir === 'rtl' ? 'right' : 'left', toPrevious, previousMonth, animate) : null,
      createElement(
        C.MonthCaption,
        { ...moving('caption'), ...styled(UI.MonthCaption), calendarMonth, displayIndex } as MonthCaptionProps,
        captionLayout?.startsWith('dropdown')
          ? createElement(C.DropdownNav, styled(UI.Dropdowns), lists(date, displayIndex), createElement('span', { key: 'live', role: 'status', 'aria-live': 'polite', style: quiet }, caption()))
          : createElement(C.CaptionLabel, { ...styled(UI.CaptionLabel), role: 'status', 'aria-live': 'polite' }, caption()),
      ),
      around && displayIndex === numberOfMonths - 1 ? arrow(context, 'next', dir === 'rtl' ? 'left' : 'right', toNext, nextMonth, animate) : null,
      navLayout === 'after' && !hideNavigation && displayIndex === numberOfMonths - 1 ? nav() : null,
      createElement(
        C.MonthGrid,
        { role: 'grid', 'aria-multiselectable': mode === 'multiple' || mode === 'range', 'aria-label': labels.labelGrid(date, lib.options, lib) || undefined, ...styled(UI.MonthGrid) },
        props.hideWeekdays
          ? null
          : createElement(
              C.Weekdays,
              { ...moving('weekdays'), ...styled(UI.Weekdays) } as HTMLAttributes<HTMLTableRowElement>,
              showWeekNumber ? createElement(C.WeekNumberHeader, { key: 'number', 'aria-label': labels.labelWeekNumberHeader(lib.options), ...styled(UI.WeekNumberHeader), scope: 'col' }, formatters.formatWeekNumberHeader()) : null,
              weekdays.map((day) => createElement(C.Weekday, { key: String(day), 'aria-label': labels.labelWeekday(day, lib.options, lib), ...styled(UI.Weekday), scope: 'col' }, formatters.formatWeekdayName(day, lib.options, lib))),
            ),
        createElement(
          C.Weeks,
          { ...moving('weeks'), ...styled(UI.Weeks) } as HTMLAttributes<HTMLTableSectionElement>,
          weeks.map((week) =>
            createElement(
              C.Week,
              { ...styled(UI.Week), key: week.weekNumber, week },
              showWeekNumber ? createElement(C.WeekNumber, { week, ...styled(UI.WeekNumber), 'aria-label': labels.labelWeekNumber(week.weekNumber, { locale }), scope: 'row', role: 'rowheader' }, formatters.formatWeekNumber(week.weekNumber, lib)) : null,
              week.days.map(cell),
            ),
          ),
        ),
      ),
    )
  }

  const data = Object.fromEntries(Object.entries(props).filter(([name]) => name.startsWith('data-')))
  return createElement(
    dayPickerContext.Provider,
    { value: context },
    createElement(
      C.Root,
      {
        rootRef: animate ? root : undefined,
        className: [classNames.root, props.className].filter(Boolean).join(' '),
        style: { ...styles?.root, ...props.style },
        dir,
        id: props.id,
        lang: props.lang ?? locale.code,
        nonce: props.nonce,
        title: props.title,
        role: props.role,
        'aria-label': props['aria-label'],
        'aria-labelledby': props['aria-labelledby'],
        'data-mode': mode,
        'data-required': props.required,
        'data-multiple-months': numberOfMonths > 1 || undefined,
        'data-week-numbers': showWeekNumber || undefined,
        'data-broadcast-calendar': props.broadcastCalendar || undefined,
        'data-nav-layout': navLayout || undefined,
        ...data,
      } as RootProps,
      createElement(C.Months, styled(UI.Months), !hideNavigation && !navLayout ? nav('nav') : null, months.map(month)),
      props.footer ? createElement(C.Footer, { ...styled(UI.Footer), role: 'status', 'aria-live': 'polite' }, props.footer) : null,
    ),
  )
}

// ---------- names of version 9 ----------
/** @deprecated It is MonthCaption. */
export const Caption = MonthCaption
/** @deprecated It is Week. */
export const Row = Week
/** @deprecated It is useDayPicker. */
export const useNavigation = useDayPicker
/** @deprecated It is dateMatchModifiers. */
export const isMatch = dateMatchModifiers
/** @deprecated It is rangeIncludesDate. */
export const isDateInRange = rangeIncludesDate
/** @deprecated It is formatCaption. */
export const formatMonthCaption = formatCaption
/** @deprecated It is formatYearDropdown. */
export const formatYearCaption = formatYearDropdown
/** @deprecated It is labelGrid. */
export const labelCaption = labelGrid
/** @deprecated It is labelDayButton. */
export const labelDay = labelDayButton
/** @deprecated It is defaultDateLib. */
export { defaultDateLib as dateLib } from './calendar-dates.js'
export type { ButtonProps, FormatOptions, LabelOptions }
type FormatOptions = DateLibOptions
type LabelOptions = DateLibOptions
export type CaptionProps = MonthCaptionProps
export type RowProps = WeekProps
export type DayPickerSingleProps = PropsSingle
export type DayPickerMultipleProps = PropsMulti
export type DayPickerRangeProps = PropsRange
export type DayPickerDefaultProps = NonNullable<unknown>
export type DaySelectionMode = Mode
export type Modifier = string
export type InternalModifier = 'disabled' | 'hidden' | 'focused' | SelectionState
export type SelectSingleEventHandler = PropsSingle['onSelect']
export type SelectMultipleEventHandler = PropsMulti['onSelect']
export type SelectRangeEventHandler = PropsRange['onSelect']
export type DayLabel = typeof labelDayButton
export type NavButtonLabel = typeof labelNext
export type WeekdayLabel = typeof labelWeekday
export type WeekNumberLabel = typeof labelWeekNumber
export type DayClickEventHandler = DayEventHandler<MouseEvent>
export type DayFocusEventHandler = DayEventHandler<FocusEvent | KeyboardEvent>
export type DayKeyboardEventHandler = DayEventHandler<KeyboardEvent>
export type DayMouseEventHandler = DayEventHandler<MouseEvent>
export type DayPointerEventHandler = DayEventHandler<PointerEvent>
export type DayTouchEventHandler = DayEventHandler<TouchEvent>
