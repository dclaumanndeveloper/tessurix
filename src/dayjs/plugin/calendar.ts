import { type ConfigType, type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    calendar(referenceTime?: ConfigType, formats?: object): string
  }
}
const time = 'h:mm A'
const english: Record<string, unknown> = {
  lastDay: `[Yesterday at] ${time}`,
  sameDay: `[Today at] ${time}`,
  nextDay: `[Tomorrow at] ${time}`,
  nextWeek: `dddd [at] ${time}`,
  lastWeek: `[Last] dddd [at] ${time}`,
  sameElse: 'MM/DD/YYYY',
}
/** Today at 2:30 AM */
export default plugin((proto, dayjs) => {
  Object.assign(proto, {
    calendar(this: Inside, from?: unknown, formats?: Record<string, unknown>) {
      const days = this.diff(dayjs(from || undefined).startOf('day'), 'day', true)
      const name = days < -6 ? 'sameElse' : days < -1 ? 'lastWeek' : days < 0 ? 'lastDay' : days < 1 ? 'sameDay' : days < 2 ? 'nextDay' : days < 7 ? 'nextWeek' : 'sameElse'
      const format = (formats || this.$locale().calendar || english)[name] || english[name]
      return typeof format === 'function' ? format.call(this, dayjs()) : this.format(format as string)
    },
  })
})
