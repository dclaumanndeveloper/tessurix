import { type ConfigType, type Inside, type OpUnitType, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    isSameOrAfter(date?: ConfigType, unit?: OpUnitType): boolean
  }
}
export default plugin((proto) => {
  Object.assign(proto, {
    isSameOrAfter(this: Inside, date?: unknown, unit?: string) {
      return this.isSame(date, unit) || this.isAfter(date, unit)
    },
  })
})
