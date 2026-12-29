import { type Dayjs, type ILocale, type Inside, plugin } from '../index.js'
import { short } from '../long-format.js'
export type WeekdayNames = [string, string, string, string, string, string, string]
export type MonthNames = [string, string, string, string, string, string, string, string, string, string, string, string]
interface Common {
  firstDayOfWeek(): number
  longDateFormat(format: string): string
  meridiem(hour?: number, minute?: number, isLower?: boolean): string
  ordinal(value: number): string
}
export interface InstanceLocaleDataReturn extends Common {
  weekdays(instance?: Dayjs): WeekdayNames
  weekdaysShort(instance?: Dayjs): WeekdayNames
  weekdaysMin(instance?: Dayjs): WeekdayNames
  months(instance?: Dayjs): MonthNames
  monthsShort(instance?: Dayjs): MonthNames
}
export interface GlobalLocaleDataReturn extends Common {
  weekdays(): WeekdayNames
  weekdaysShort(): WeekdayNames
  weekdaysMin(): WeekdayNames
  months(): MonthNames
  monthsShort(): MonthNames
}
declare module '../index.js' {
  interface Dayjs {
    localeData(): InstanceLocaleDataReturn
  }
  interface DayjsFactory {
    weekdays(localOrder?: boolean): WeekdayNames
    weekdaysShort(localOrder?: boolean): WeekdayNames
    weekdaysMin(localOrder?: boolean): WeekdayNames
    monthsShort(): MonthNames
    months(): MonthNames
    localeData(): GlobalLocaleDataReturn
  }
}
type Field = 'months' | 'monthsShort' | 'weekdays' | 'weekdaysMin' | 'weekdaysShort'
const listOf = (names: ILocale['months']) => (typeof names === 'function' ? names.s : names)
const names = (words: ILocale, field: Field, ordered?: boolean) => {
  const list = listOf(words[field]) ?? listOf(field.startsWith('m') ? words.months : words.weekdays)?.map((name) => name.slice(0, field === 'weekdaysMin' ? 2 : 3)) ?? []
  return ordered ? list.map((_, index) => list[(index + (words.weekStart || 0)) % 7]) : list
}
const common = (words: ILocale) => ({
  firstDayOfWeek: () => words.weekStart || 0,
  longDateFormat: (format: string) => words.formats?.[format] || short(words.formats?.[format.toUpperCase()] as string),
  meridiem: words.meridiem,
  ordinal: words.ordinal,
})
/** The names of the months and of the days in the language. */
export default plugin((proto, dayjs) => {
  Object.assign(proto, {
    localeData(this: Inside) {
      const words = this.$locale()
      const from = (field: Field, letters: string) => (date?: Inside) => (date ? date.format(letters) : names(words, field))
      return { ...common(words), months: from('months', 'MMMM'), monthsShort: from('monthsShort', 'MMM'), weekdays: from('weekdays', 'dddd'), weekdaysMin: from('weekdaysMin', 'dd'), weekdaysShort: from('weekdaysShort', 'ddd') }
    },
  })
  const now = () => dayjs.Ls[dayjs.locale()] as ILocale
  const from = (field: Field) => (ordered?: boolean) => names(now(), field, ordered)
  const all = { months: () => names(now(), 'months'), monthsShort: () => names(now(), 'monthsShort'), weekdays: from('weekdays'), weekdaysMin: from('weekdaysMin'), weekdaysShort: from('weekdaysShort') }
  Object.assign(dayjs, all, {
    localeData: () => ({ ...common(now()), months: () => all.months(), monthsShort: () => all.monthsShort(), weekdays: () => all.weekdays(), weekdaysMin: () => all.weekdaysMin(), weekdaysShort: () => all.weekdaysShort() }),
  })
})
