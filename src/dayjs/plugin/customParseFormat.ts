import { type ILocale, type Inside, plugin } from '../index.js'
import { long } from '../long-format.js'
export interface PluginOptions {
  parseTwoDigitYear?: (year: string) => number
}
interface Found {
  year?: number
  month?: number
  day?: number
  week?: number
  hours?: number
  minutes?: number
  seconds?: number
  milliseconds?: number
  afternoon?: boolean
  offset?: number
}
type Reader = [RegExp, (found: Found, text: string, words: ILocale) => void]
const word = /\d*[^-_:/,()\s\d]+/
const two = /\d\d?/
const listOf = (names: ILocale['months']) => (typeof names === 'function' ? [...(names.s ?? []), ...(names.f ?? [])] : names)
const put =
  (name: Exclude<keyof Found, 'afternoon'>, times = 1) =>
  (found: Found, text: string) => {
    found[name] = Number(text) * times
  }
const half = (small: boolean): Reader => [
  word,
  (found, text, { meridiem }) => {
    if (!meridiem) found.afternoon = text === (small ? 'pm' : 'PM')
    else
      for (let hour = 1; hour <= 24; hour++)
        if (text.includes(meridiem(hour, 0, small))) {
          found.afternoon = hour > 12
          break
        }
  },
]
const month = (short: boolean): Reader => [
  word,
  (found, text, words) => {
    const long = listOf(words.months) ?? []
    const index = ((short && (listOf(words.monthsShort) ?? long.map((name) => name.slice(0, 3)))) || long).indexOf(text) + 1
    if (!index) throw new Error(text)
    found.month = index % 12 || index
  },
]
const zone: Reader = [
  /[+-]\d\d:?(\d\d)?|Z/,
  (found, text) => {
    const [, sign, hours, minutes] = /([+-])(\d\d):?(\d\d)?/.exec(text) ?? []
    found.offset = (Number(hours ?? 0) * 60 + Number(minutes ?? 0)) * (sign === '+' ? -1 : 1)
  },
]
const readers: Record<string, Reader> = {
  A: half(false),
  a: half(true),
  Q: [
    /\d/,
    (found, text) => {
      found.month = (Number(text) - 1) * 3 + 1
    },
  ],
  S: [/\d/, put('milliseconds', 100)],
  SS: [/\d\d/, put('milliseconds', 10)],
  SSS: [/\d{3}/, put('milliseconds')],
  s: [two, put('seconds')],
  ss: [two, put('seconds')],
  m: [two, put('minutes')],
  mm: [two, put('minutes')],
  H: [two, put('hours')],
  HH: [two, put('hours')],
  h: [two, put('hours')],
  hh: [two, put('hours')],
  D: [two, put('day')],
  DD: [/\d\d/, put('day')],
  Do: [
    word,
    (found, text, { ordinal }) => {
      found.day = Number((/\d+/.exec(text) as RegExpExecArray)[0])
      if (ordinal) for (let day = 1; day <= 31; day++) if (String(ordinal(day)).replace(/\[|\]/g, '') === text) found.day = day
    },
  ],
  w: [two, put('week')],
  ww: [/\d\d/, put('week')],
  M: [two, put('month')],
  MM: [/\d\d/, put('month')],
  MMM: month(true),
  MMMM: month(false),
  Y: [/[+-]?\d+/, put('year')],
  YYYY: [/\d{4}/, put('year')],
  Z: zone,
  ZZ: zone,
}
/** The parts of a text written in a format. */
function partsOf(text: string, format: string, words: ILocale, century: (year: string) => number): Found {
  const found: Found = {}
  let rest = text
  let start = 0
  for (const token of long(format, words.formats).match(/(\[[^[]*\])|([-_:/.,()\s]+)|(A|a|Q|YYYY|YY?|ww?|MM?M?M?|Do|DD?|hh?|HH?|mm?|ss?|S{1,3}|z|ZZ?)/g) as RegExpMatchArray) {
    if (token === 'YY') readers.YY = [/\d\d/, (into, value) => (into.year = century(value))]
    const reader = Object.hasOwn(readers, token) ? readers[token] : undefined
    if (!reader) start += token.replace(/^\[|\]$/g, '').length
    else {
      const value = (reader[0].exec(rest.slice(start)) as RegExpExecArray)[0]
      reader[1](found, value, words)
      rest = rest.replace(value, '')
    }
  }
  if (found.afternoon !== undefined && found.hours !== undefined) {
    if (found.afternoon && found.hours < 12) found.hours += 12
    else if (!found.afternoon && found.hours === 12) found.hours = 0
  }
  return found
}
/** dayjs('31/12/2024', 'DD/MM/YYYY') */
export default plugin<PluginOptions>((proto, dayjs, option) => {
  dayjs.p.customParseFormat = true
  const century = option?.parseTwoDigitYear ?? ((year: string) => Number(year) + (Number(year) > 68 ? 1900 : 2000))
  const { parse } = proto
  function read(text: string, format: string, utc: boolean | undefined, words: ILocale): Date {
    try {
      if (format === 'x' || format === 'X') return new Date((format === 'X' ? 1000 : 1) * (text as unknown as number))
      const { year, month, day, hours, minutes, seconds, milliseconds, offset, week } = partsOf(text, format, words, century)
      const now = new Date()
      const parts = [year || now.getFullYear(), year && !month ? 0 : month && month > 0 ? month - 1 : now.getMonth(), day || (!year && !month ? now.getDate() : 1), hours || 0, minutes || 0, seconds || 0, milliseconds || 0] as const
      if (offset !== undefined) return new Date(Date.UTC(...parts) + offset * 60_000)
      if (utc) return new Date(Date.UTC(...parts))
      const date = new Date(...parts)
      return week ? (dayjs(date) as Inside & { week(value: number): Inside }).week(week).toDate() : date
    } catch {
      return new Date(Number.NaN)
    }
  }
  proto.parse = function (config) {
    const { date, utc, args = [] } = config
    this.$u = utc
    const [, format, third, fourth] = args
    if (typeof format === 'string') {
      // dayjs(text, format, strict) or dayjs(text, format, language, strict)
      const name = third === true ? undefined : (third as string | undefined)
      this.$d = read(date as string, format, utc, (name ? dayjs.Ls[name] : this.$locale()) ?? { name: '' })
      this.init()
      if (name) this.$L = this.locale(name).$L
      // biome-ignore lint/suspicious/noDoubleEquals: 2024 and '2024' are the same date
      if ((third === true || fourth === true) && date != this.format(format)) this.$d = new Date(Number.NaN)
    } else if (Array.isArray(format)) {
      this.$d = new Date(Number.NaN)
      for (const one of format) {
        const found = dayjs(date, one, third, fourth)
        if (!found.isValid()) continue
        this.$d = found.$d
        this.$L = found.$L
        this.init()
        break
      }
    } else parse.call(this, config)
  }
})
