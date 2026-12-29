import { type ConfigType, type DayjsFactory, type Inside, plugin } from '../index.js'
import utc from './utc.js'
declare module '../index.js' {
  interface Dayjs {
    tz(timezone?: string, keepLocalTime?: boolean): Dayjs
    offsetName(type?: 'short' | 'long'): string | undefined
  }
  interface DayjsTimezone {
    (date?: ConfigType, timezone?: string): Dayjs
    (date: ConfigType, format: string, timezone?: string): Dayjs
    guess(): string
    setDefault(timezone?: string): void
  }
  interface DayjsFactory {
    tz: DayjsTimezone
  }
}
interface Zoned extends Inside {
  tz(timezone?: string, keepLocalTime?: boolean): Zoned
  utcOffset(): number
  utcOffset(offset: number, keepLocalTime?: boolean): Zoned
}
type Fields = [year: number, month: number, day: number, hour: number, minute: number, second: number]
const formats = new Map<string, Intl.DateTimeFormat>()
/** The parts of a moment in a time zone. Each format is made once, since that is the slow part. */
function partsAt(time: number, timeZone: string | undefined, timeZoneName: 'short' | 'long' = 'short') {
  const key = `${timeZone}|${timeZoneName}`
  let format = formats.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', { hour12: false, timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName })
    formats.set(key, format)
  }
  return format.formatToParts(new Date(time))
}
/** The clock of a time zone and its minutes from UTC. */
function clock(time: number, timezone: string | undefined): { fields: Fields; offset: number } {
  const at: Record<string, number> = {}
  for (const { type, value } of partsAt(time, timezone)) at[type] = Number.parseInt(value, 10)
  const fields = [at.year, (at.month as number) - 1, at.day, (at.hour as number) % 24, at.minute, at.second] as Fields
  return { fields, offset: (Date.UTC(...fields) - (time - (time % 1000))) / 60_000 }
}
export default plugin((proto, dayjs, _, create) => {
  // The dates of a time zone have an offset, which is from the plugin utc.
  ;(dayjs as unknown as DayjsFactory).extend(utc)
  const { startOf } = proto
  let preferred: string | undefined
  const offsetAt = (time: number, timezone: string | undefined) => clock(time, timezone).offset
  /** The moment when the clock of the time zone has the local time. */
  function moment(local: number, guess: number, timezone: string | undefined): [time: number, offset: number] {
    const time = local - guess * 60_000
    const offset = offsetAt(time, timezone)
    if (guess === offset) return [time, guess]
    const next = time - (offset - guess) * 60_000
    const other = offsetAt(next, timezone)
    if (offset === other) return [next, offset]
    // The hour that does not exist, when the clock goes forward.
    return [local - Math.min(offset, other) * 60_000, Math.max(offset, other)]
  }
  Object.assign(proto, {
    tz(this: Zoned, timezone = preferred, keep?: boolean) {
      if (!this.isValid()) return this
      const before = this.utcOffset()
      const { fields, offset } = clock(this.toDate().getTime(), timezone)
      let date: Zoned
      if (offset) {
        date = (dayjs(new Date(...fields), { locale: this.$L }).$set('millisecond', this.$ms) as Zoned).utcOffset(offset, true)
        if (keep) date = date.add(before - date.utcOffset(), 'minute') as Zoned
      } else date = this.utcOffset(0, keep)
      date.$x.$timezone = timezone
      return date
    },
    offsetName(this: Inside, type?: 'short' | 'long') {
      return partsAt(this.valueOf(), this.$x.$timezone || guess(), type).find((part) => part.type === 'timeZoneName')?.value
    },
    startOf(this: Zoned, unit?: string, start?: boolean) {
      if (!this.$x?.$timezone) return startOf.call(this, unit, start)
      const plain = dayjs(this.format('YYYY-MM-DD HH:mm:ss:SSS'), { locale: this.$L })
      return (startOf.call(plain, unit, start) as Zoned).tz(this.$x.$timezone, true)
    },
  })
  const tz = (input?: unknown, second?: string, third?: string) => {
    const timezone = third || second || preferred
    const guessed = offsetAt(Date.now(), timezone)
    if (typeof input !== 'string') return (dayjs(input) as Zoned).tz(timezone)
    const format = third && second
    const local = new create({ date: input, utc: true, args: [input, format] }).valueOf()
    let date: Inside
    if (Number.isNaN(local)) date = dayjs(Number.NaN)
    else {
      const [time, offset] = moment(local, guessed, timezone)
      date = (dayjs(time) as Zoned).utcOffset(offset)
    }
    date.$x.$timezone = timezone
    return date
  }
  Object.assign(dayjs, {
    tz: Object.assign(tz, {
      guess,
      setDefault: (timezone?: string) => {
        preferred = timezone
      },
    }),
  })
})
const guess = () => new Intl.DateTimeFormat().resolvedOptions().timeZone
