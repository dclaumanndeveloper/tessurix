import { type ConfigType, type Inside, type OpUnitType, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    isSameOrBefore(date?: ConfigType, unit?: OpUnitType): boolean
  }
}
export default plugin((proto) => {
  Object.assign(proto, {
    isSameOrBefore(this: Inside, date?: unknown, unit?: string) {
      return this.isSame(date, unit) || this.isBefore(date, unit)
    },
  })
})
