import { type ConfigType, type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    utc(keepLocalTime?: boolean): Dayjs
    local(): Dayjs
    isUTC(): boolean
    utcOffset(offset: number | string, keepLocalTime?: boolean): Dayjs
  }
  interface DayjsFactory {
    utc(config?: ConfigType, format?: string, strict?: boolean): Dayjs
  }
}
interface Zoned extends Inside {
  utc(keepLocalTime?: boolean): Inside
  local(): Inside
}
/** -03:00, +0530 and +03 in minutes. */
function minutesOf(text: string): number | null {
  const found = /([+-])(\d\d)(?::?(\d\d))?/.exec(text)
  if (!found) return null
  const minutes = Number(found[2]) * 60 + Number(found[3] ?? 0)
  return found[1] === '-' && minutes ? -minutes : minutes
}
export default plugin((proto, dayjs, _, create) => {
  const { parse, init, utcOffset, format, toDate, diff } = proto
  Object.assign(dayjs, { utc: (...args: unknown[]) => new create({ date: args[0], utc: true, args }) })
  Object.assign(proto, {
    utc(this: Inside, keep?: boolean) {
      const date = dayjs(this.toDate(), { locale: this.$L, utc: true })
      return keep ? date.add(this.utcOffset(), 'minute') : date
    },
    local(this: Inside) {
      return dayjs(this.toDate(), { locale: this.$L, utc: false })
    },
    isUTC(this: Inside) {
      return !!this.$u
    },
    utcOffset(this: Zoned, input?: number | string, keep?: boolean) {
      if (input === undefined) return this.$u ? 0 : (this.$offset ?? utcOffset.call(this))
      const value = typeof input === 'string' ? minutesOf(input) : input
      if (value === null) return this
      const offset = Math.abs(value) <= 16 ? value * 60 : value
      if (offset === 0) return this.utc(keep)
      if (keep) {
        const date = this.clone()
        date.$offset = offset
        date.$u = false
        return date
      }
      const here = this.$u ? this.toDate().getTimezoneOffset() : -1 * this.utcOffset()
      const date = this.local().add(offset + here, 'minute')
      date.$offset = offset
      date.$x.$localOffset = here
      return date
    },
  })
  proto.parse = function (config) {
    if (config.utc) this.$u = true
    if (config.$offset !== undefined) this.$offset = config.$offset
    parse.call(this, config)
  }
  proto.init = function () {
    if (!this.$u) return init.call(this)
    const date = this.$d
    this.$y = date.getUTCFullYear()
    this.$M = date.getUTCMonth()
    this.$D = date.getUTCDate()
    this.$W = date.getUTCDay()
    this.$H = date.getUTCHours()
    this.$m = date.getUTCMinutes()
    this.$s = date.getUTCSeconds()
    this.$ms = date.getUTCMilliseconds()
  }
  proto.format = function (template) {
    return format.call(this, template || (this.$u ? 'YYYY-MM-DDTHH:mm:ss[Z]' : ''))
  }
  proto.valueOf = function () {
    const added = this.$offset === undefined ? 0 : this.$offset + (this.$x.$localOffset || this.$d.getTimezoneOffset())
    return this.$d.valueOf() - added * 60_000
  }
  proto.toISOString = function () {
    return this.toDate().toISOString()
  }
  proto.toString = function () {
    return this.toDate().toUTCString()
  }
  proto.toDate = function (type) {
    // The hours of its own offset, as if they were from here.
    if (type === 's' && this.$offset) return dayjs(this.format('YYYY-MM-DD HH:mm:ss:SSS')).toDate()
    return toDate.call(this)
  }
  proto.diff = function (input, unit, float) {
    if (input && this.$u === (input as Inside).$u) return diff.call(this, input, unit, float)
    return diff.call((this as Zoned).local(), (dayjs(input) as Zoned).local(), unit, float)
  }
})
