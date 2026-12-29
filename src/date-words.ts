// The words that a language uses in dates. The languages are in date-locale.ts.
export type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6
export type Quarter = 1 | 2 | 3 | 4
export type Month = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11
export type Era = 0 | 1
export type FirstWeekContainsDate = 1 | 4
export type LocaleWidth = 'narrow' | 'short' | 'abbreviated' | 'wide'
export type LocaleUnit = 'second' | 'minute' | 'hour' | 'day' | 'dayOfYear' | 'date' | 'week' | 'month' | 'quarter' | 'year'
export type LocaleDayPeriod = 'am' | 'pm' | 'midnight' | 'noon' | 'morning' | 'afternoon' | 'evening' | 'night'
type AmountOf = 'Seconds' | 'Minutes' | 'Hours' | 'Days' | 'Weeks' | 'Months' | 'Years'
export type FormatDistanceToken = 'halfAMinute' | `${'lessThanX' | 'x' | 'aboutX' | 'overX' | 'almostX'}${AmountOf}`
export type FormatRelativeToken = 'lastWeek' | 'yesterday' | 'today' | 'tomorrow' | 'nextWeek' | 'other'
export interface FormatPart {
  isToken: boolean
  value: string
}
interface Found<Value> {
  value: Value
  rest: string
}
type Write<Value> = (value: Value, options?: { width?: LocaleWidth; context?: 'formatting' | 'standalone' }) => string
type Read<Value> = (text: string, options?: { width?: LocaleWidth; context?: string }) => Found<Value> | null
/** The same parts of a language as in date-fns. */
export interface Locale {
  code: string
  formatDistance: (token: FormatDistanceToken, count: number, options?: { addSuffix?: boolean; comparison?: -1 | 0 | 1 }) => string
  formatRelative: (token: FormatRelativeToken, date: Date, baseDate: Date, options?: { weekStartsOn?: Day }) => string
  localize: {
    preprocessor?: (date: Date, parts: FormatPart[]) => FormatPart[]
    ordinalNumber: (value: number, options?: { unit?: LocaleUnit }) => string
    era: Write<Era>
    quarter: Write<Quarter>
    month: Write<Month>
    day: Write<Day>
    dayPeriod: Write<LocaleDayPeriod>
  }
  formatLong: Record<'date' | 'time' | 'dateTime', (options?: { width?: 'full' | 'long' | 'medium' | 'short' }) => string>
  match: {
    ordinalNumber: (text: string, options?: { unit?: LocaleUnit }) => Found<number> | null
    era: Read<Era>
    quarter: Read<Quarter>
    month: Read<Month>
    day: Read<Day>
    dayPeriod: Read<LocaleDayPeriod>
  }
  options?: { weekStartsOn?: Day; firstWeekContainsDate?: FirstWeekContainsDate }
}

type Kind = 'era' | 'quarter' | 'month' | 'day' | 'dayPeriod'
type Patterns<Item> = Partial<Record<LocaleWidth | 'any', Item>>
/** For each width, what the text may be. Then what tells one value from another, and the widths that count when there is no other. */
type Reading = [Patterns<RegExp>, Patterns<RegExp[] | Record<string, RegExp>>, (LocaleWidth | 'any')?, (LocaleWidth | 'any')?]
interface Words {
  /** The first day of the week, and the day of January that the first week always has. */
  week: [Day, FirstWeekContainsDate]
  /** Which form of the word goes with a number. */
  rule?: (count: number) => number
  /** The numbers that the language writes with letters, from zero. */
  numbers?: string
  /** The distances in the order of `distances`: alone, in the future and in the past. '#' is the one alone. The fourth is for the same moment, when it isn't as in the past. */
  distance: [string, string, string, string?]
  relative: string
  /** Of the date, of the time and of both, from the longest. */
  long: [string, string, string]
  ordinal: string | Record<string, string> | ((count: number, unit: string) => string)
  before?: (date: Date, parts: FormatPart[]) => FormatPart[]
  /** Wide, abbreviated, narrow and short. With two, the second is for a word inside of a date. */
  words: (string | [string, string])[]
  /** Of an ordinal, what the text may be, where its number is, and how the ones with letters start. */
  match: () => Record<Kind, Reading> & { ordinal: [RegExp, RegExp, string?] }
}
const distances = 'lessThanXSeconds xSeconds halfAMinute lessThanXMinutes xMinutes aboutXHours xHours xDays aboutXWeeks xWeeks aboutXMonths xMonths aboutXYears xYears overXYears almostXYears'
const periods = 'am pm midnight noon morning afternoon evening night'
const forms = (text: string, at: number) => (text.split('|')[at] ?? '').split('~')
const singular = (count: number) => (count === 1 ? 0 : 1)
/** 1st, 2nd and 3rd, but 11th. */
export const ending = (other: string, last: Record<number, string>) => (count: number) => count + (count % 100 > 20 || count % 100 < 10 ? (last[count % 10] ?? other) : other)

/** Makes a language from its words. */
export function locale(code: string, words: Words): Locale {
  let patterns: ReturnType<Words['match']> | undefined
  const match = () => (patterns ??= words.match())
  const write =
    <Value>(at: number, place: (value: Value) => number): Write<Value> =>
    (value, { width = 'wide', context } = {}) => {
      const given = words.words[at] ?? ''
      const widths = (typeof given === 'string' ? given : given[context === 'formatting' ? 1 : 0]).split('~')
      return ((widths[['wide', 'abbreviated', 'narrow', 'short'].indexOf(width)] || widths[0]) as string).split('|')[place(value)] as string
    }
  const read =
    <Value>(kind: Kind): Read<Value> =>
    (text, { width } = {}) => {
      const [whole, parts, other = 'wide', otherPart = 'any'] = match()[kind]
      const found = ((width && whole[width]) ?? (whole[other] as RegExp)).exec(text)?.[0]
      if (found === undefined) return null
      const [name] = Object.entries((width && parts[width]) ?? parts[otherPart] ?? {}).find(([, pattern]) => pattern.test(found)) ?? []
      return { value: (kind === 'quarter' ? Number(name) + 1 : kind === 'dayPeriod' || name === undefined ? name : Number(name)) as Value, rest: text.slice(found.length) }
    }
  const long = (at: number) => ({ width = 'full' }: { width?: string } = {}) => ((words.long[at] as string).split('|')[['full', 'long', 'medium', 'short'].indexOf(width)] as string).replace('{0}', '{{date}}').replace('{1}', '{{time}}')
  const counted = (list: string, at: number, count: number) => {
    const all = forms(list, at)
    const word = all[(words.rule ?? singular)(count)] || (all.length === 1 ? all[0] : '') || ''
    return word.replace('%', words.numbers?.split(' ')[count] ?? String(count))
  }
  return {
    code,
    formatDistance(token, count, options) {
      const at = distances.split(' ').indexOf(token)
      const alone = counted(words.distance[0], at, count)
      if (!options?.addSuffix) return alone
      const side = options.comparison ?? 0
      const list = (side === 0 && words.distance[3]) || words.distance[side > 0 ? 1 : 2]
      return list.includes('#') ? list.replace('#', alone) : counted(list, at, count)
    },
    formatRelative(token, date, baseDate, options) {
      const all = forms(words.relative, 'lastWeek yesterday today tomorrow nextWeek other'.split(' ').indexOf(token))
      if (all.length === 1) return all[0] as string
      const first = options?.weekStartsOn ?? words.week[0]
      const week = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate() - ((day.getDay() - first + 7) % 7)).getTime()
      return all[date.getDay() + (all.length > 7 && week(date) !== week(baseDate) ? 7 : 0)] as string
    },
    localize: {
      ...(words.before && { preprocessor: words.before }),
      ordinalNumber(value, options) {
        const { ordinal } = words
        const unit = options?.unit ?? 'other'
        return typeof ordinal === 'function' ? ordinal(Number(value), unit) : (typeof ordinal === 'string' ? ordinal : (ordinal[unit] ?? (ordinal.other as string))).replace('%', String(Number(value)))
      },
      era: write<Era>(0, Number),
      quarter: write<Quarter>(1, (value) => value - 1),
      month: write<Month>(2, Number),
      day: write<Day>(3, Number),
      dayPeriod: write<LocaleDayPeriod>(4, (value) => periods.split(' ').indexOf(value)),
    },
    formatLong: { date: long(0), time: long(1), dateTime: long(2) },
    match: {
      ordinalNumber(text) {
        const [whole, digits, letters] = match().ordinal
        const found = whole.exec(text)?.[0]
        const number = found === undefined ? undefined : digits.exec(text)?.[0]
        if (found === undefined || number === undefined) return null
        return { value: Number.parseInt(number, 10) || (letters ? letters.split('|').indexOf(number) + 1 : Number.parseInt(number, 10)), rest: text.slice(found.length) }
      },
      era: read('era'),
      quarter: read('quarter'),
      month: read('month'),
      day: read('day'),
      dayPeriod: read('dayPeriod'),
    },
    options: { weekStartsOn: words.week[0], firstWeekContainsDate: words.week[1] },
  }
}

/** English of the United States, when nobody says another. */
export const enUS = /* @__PURE__ */ locale('en-US', {
  week: [0, 1],
  distance: ['less than a second~less than % seconds|1 second~% seconds|half a minute|less than a minute~less than % minutes|1 minute~% minutes|about 1 hour~about % hours|1 hour~% hours|1 day~% days|about 1 week~about % weeks|1 week~% weeks|about 1 month~about % months|1 month~% months|about 1 year~about % years|1 year~% years|over 1 year~over % years|almost 1 year~almost % years', 'in #', '# ago'],
  relative: '\'last\' eeee \'at\' p|\'yesterday at\' p|\'today at\' p|\'tomorrow at\' p|eeee \'at\' p|P',
  long: ['EEEE, MMMM do, y|MMMM do, y|MMM d, y|MM/dd/yyyy', 'h:mm:ss a zzzz|h:mm:ss a z|h:mm:ss a|h:mm a', '{0} \'at\' {1}|{0} \'at\' {1}|{0}, {1}|{0}, {1}'],
  ordinal: /* @__PURE__ */ ending('th', { 1: 'st', 2: 'nd', 3: 'rd' }),
  words: [
    'Before Christ|Anno Domini~BC|AD~B|A',
    '1st quarter|2nd quarter|3rd quarter|4th quarter~Q1|Q2|Q3|Q4~1|2|3|4',
    'January|February|March|April|May|June|July|August|September|October|November|December~Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec~J|F|M|A|M|J|J|A|S|O|N|D',
    'Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday~Sun|Mon|Tue|Wed|Thu|Fri|Sat~S|M|T|W|T|F|S~Su|Mo|Tu|We|Th|Fr|Sa',
    ['a.m.|p.m.|midnight|noon|morning|afternoon|evening|night~AM|PM|midnight|noon|morning|afternoon|evening|night~a|p|mi|n|morning|afternoon|evening|night', 'a.m.|p.m.|midnight|noon|in the morning|in the afternoon|in the evening|at night~AM|PM|midnight|noon|in the morning|in the afternoon|in the evening|at night~a|p|mi|n|in the morning|in the afternoon|in the evening|at night'],
  ],
  match: () => ({
    ordinal: [/^(\d+)(th|st|nd|rd)?/i, /\d+/i],
    era: [{ narrow: /^(b|a)/i, abbreviated: /^(b\.?\s?c\.?|b\.?\s?c\.?\s?e\.?|a\.?\s?d\.?|c\.?\s?e\.?)/i, wide: /^(before christ|before common era|anno domini|common era)/i }, { any: [/^b/i, /^(a|c)/i] }],
    quarter: [{ narrow: /^[1234]/i, abbreviated: /^q[1234]/i, wide: /^[1234](th|st|nd|rd)? quarter/i }, { any: [/1/i, /2/i, /3/i, /4/i] }],
    month: [{ narrow: /^[jfmasond]/i, abbreviated: /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i, wide: /^(january|february|march|april|may|june|july|august|september|october|november|december)/i }, { narrow: [/^j/i, /^f/i, /^m/i, /^a/i, /^m/i, /^j/i, /^j/i, /^a/i, /^s/i, /^o/i, /^n/i, /^d/i], any: [/^ja/i, /^f/i, /^mar/i, /^ap/i, /^may/i, /^jun/i, /^jul/i, /^au/i, /^s/i, /^o/i, /^n/i, /^d/i] }],
    day: [{ narrow: /^[smtwf]/i, short: /^(su|mo|tu|we|th|fr|sa)/i, abbreviated: /^(sun|mon|tue|wed|thu|fri|sat)/i, wide: /^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)/i }, { narrow: [/^s/i, /^m/i, /^t/i, /^w/i, /^t/i, /^f/i, /^s/i], any: [/^su/i, /^m/i, /^tu/i, /^w/i, /^th/i, /^f/i, /^sa/i] }],
    dayPeriod: [{ narrow: /^(a|p|mi|n|(in the|at) (morning|afternoon|evening|night))/i, any: /^([ap]\.?\s?m\.?|midnight|noon|(in the|at) (morning|afternoon|evening|night))/i }, { any: { am: /^a/i, pm: /^p/i, midnight: /^mi/i, noon: /^no/i, morning: /morning/i, afternoon: /afternoon/i, evening: /evening/i, night: /night/i } }, 'any', 'any'],
  }),
})
