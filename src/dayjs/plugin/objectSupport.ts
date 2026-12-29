import { type Inside, plugin } from '../index.js'
type Part = number | string
declare module '../index.js' {
  interface Dayjs {
    set(argument: object): Dayjs
    add(argument: object): Dayjs
    subtract(argument: object): Dayjs
  }
  interface ConfigTypeMap {
    objectSupport: Partial<Record<'years' | 'year' | 'y' | 'months' | 'month' | 'M' | 'days' | 'day' | 'd' | 'dates' | 'date' | 'D' | 'hours' | 'hour' | 'h' | 'minutes' | 'minute' | 'm' | 'seconds' | 'second' | 's' | 'milliseconds' | 'millisecond' | 'ms', Part>>
  }
}
const isPlain = (value: unknown): value is Record<string, unknown> => (value as object | null | undefined)?.constructor?.name === 'Object'
/** dayjs({ year: 2024, month: 1 }), and the same for set, add and subtract. */
export default plugin((proto, dayjs) => {
  const { parse, set, add, subtract } = proto
  const { p: unitOf } = proto.$utils()
  const each = (date: Inside, parts: Record<string, unknown>, change: (date: Inside, unit: string, value: number) => Inside) => Object.entries(parts).reduce((now, [unit, value]) => change(now, unit, value as number), date)
  proto.parse = function (config) {
    const { date, utc } = config
    if (isPlain(date)) {
      const at: Record<string, number> = {}
      for (const [unit, value] of Object.entries(date)) at[unitOf(unit).replace(/^date$/, 'day')] = value as number
      const now = utc ? (dayjs as unknown as { utc(): Inside }).utc() : dayjs()
      const month = Number(at.month) >= 0
      const parts = [
        at.year || now.year(),
        month ? at.month : at.year || at.day ? 0 : now.month(),
        at.day || (at.year || month ? 1 : now.date()),
        at.hour || 0,
        at.minute || 0,
        at.second || 0,
        at.millisecond || 0,
      ] as [number, number, number, number, number, number, number]
      config.date = !Object.keys(date).length ? new Date() : utc ? new Date(Date.UTC(...parts)) : new Date(...parts)
    }
    parse.call(this, config)
  }
  proto.set = function (unit: unknown, value?: number) {
    return isPlain(unit) ? each(this, unit, (date, name, amount) => set.call(date, name, amount)) : set.call(this, unit as string, value as number)
  }
  proto.add = function (value, unit) {
    return isPlain(value) ? each(this, value, (date, name, amount) => add.call(date, amount, name)) : add.call(this, value, unit)
  }
  proto.subtract = function (value, unit) {
    return isPlain(value) ? each(this, value, (date, name, amount) => add.call(date, amount * -1, name)) : subtract.call(this, value, unit)
  }
})
