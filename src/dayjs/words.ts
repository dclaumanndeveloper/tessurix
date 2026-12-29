// How the files of ./locale say the words of each language.
import dayjs, { type Dayjs, type ILocale } from './index.js'

const list = (names: string) => names.split('_')
interface Words extends Omit<ILocale, 'weekdays' | 'weekdaysShort' | 'weekdaysMin' | 'months' | 'monthsShort' | 'ordinal'> {
  weekdays: string
  weekdaysShort?: string
  weekdaysMin?: string
  months: string | NonNullable<ILocale['months']>
  monthsShort?: string | NonNullable<ILocale['months']>
  /** '%dº', a function, or nothing for the number alone. */
  ordinal?: string | NonNullable<ILocale['ordinal']>
}
/** Puts the language in dayjs, without choosing it. */
export function language({ weekdays, weekdaysShort, weekdaysMin, months, monthsShort, ordinal, ...rest }: Words): ILocale {
  const names = (value: Words['months']) => (typeof value === 'string' ? list(value) : value)
  const words: ILocale = {
    ...rest,
    weekdays: list(weekdays),
    ...(weekdaysShort && { weekdaysShort: list(weekdaysShort) }),
    ...(weekdaysMin && { weekdaysMin: list(weekdaysMin) }),
    months: names(months),
    ...(monthsShort && { monthsShort: names(monthsShort) }),
    ordinal: typeof ordinal === 'string' ? (value) => ordinal.replace('%d', String(value)) : (ordinal ?? ((value) => value)),
  }
  dayjs.locale(words, null, true)
  return words
}

/** The months alone and the ones that go after a day. */
export function inDate(alone: string, after: string, format: RegExp = /D[oD]?(\[[^[\]]*\]|\s)+MMMM?/): NonNullable<ILocale['months']> {
  const names = { s: list(alone), f: list(after) }
  return Object.assign((date: Dayjs, template: string) => names[format.test(template) ? 'f' : 's'][date.month()] ?? '', names)
}

/** '1200AM_2400PM' is AM until noon. */
export const times = (texts: string): NonNullable<ILocale['meridiem']> => {
  const parts = list(texts).map((text) => [Number.parseInt(text, 10), text.replace(/^\d+/, '')] as const)
  return (hour, minute) => (parts.find(([until]) => hour * 100 + minute < until) ?? parts.at(-1))?.[1] ?? ''
}

/** The digits of the language, from 0 to 9, and its comma. */
export const digits = (own: string, comma?: string): Required<Pick<ILocale, 'preparse' | 'postformat'>> => ({
  preparse: (text) => {
    const plain = text.replace(new RegExp(`[${own}]`, 'g'), (digit) => String(own.indexOf(digit)))
    return comma ? plain.replaceAll(comma, ',') : plain
  },
  postformat: (text) => {
    const shown = text.replace(/\d/g, (digit) => own[Number(digit)] as string)
    return comma ? shown.replaceAll(',', comma) : shown
  },
})

/** 1 is the first form, 2 to 4 the second and the others the third, in each ten but the one of 11. */
export const slavic = (value: number): number => {
  const ten = value % 100 > 9 && value % 100 < 20
  return value % 10 === 1 && !ten ? 0 : value % 10 > 1 && value % 10 < 5 && !ten ? 1 : 2
}
/** Words that change with the number: 'alone/future/past', each one with the forms that `form` chooses, as in 'one_many'. */
export function counted(words: Record<string, string>, form: (value: number, key: string) => number = () => 0, numbers?: string): Record<string, (value: number | string, alone: boolean, key: string, isFuture: boolean) => string> {
  const at = (text: string, alone: boolean, isFuture: boolean) => {
    const cases = text.split('/')
    return list(cases[alone ? 0 : isFuture ? 1 : 2] ?? (cases.at(-1) as string))
  }
  const say = (value: number | string, alone: boolean, key: string, isFuture: boolean) => {
    const forms = at(words[key] as string, alone, isFuture)
    return (forms[form(Number(value), key)] ?? (forms.at(-1) as string)).replace('%d', (numbers && at(numbers, alone, isFuture)[Number(value)]) || String(value))
  }
  return Object.fromEntries(Object.keys(words).map((key) => [key, say]))
}
