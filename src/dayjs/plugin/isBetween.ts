import { type ConfigType, type Inside, type OpUnitType, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    isBetween(a: ConfigType, b: ConfigType, unit?: OpUnitType | null, inclusivity?: '()' | '[]' | '[)' | '(]'): boolean
  }
}
/** Between two dates, in any order. '[]' takes the ends too. */
export default plugin((proto, dayjs) => {
  Object.assign(proto, {
    isBetween(this: Inside, a: unknown, b: unknown, unit?: string, ends = '()') {
      const from = dayjs(a)
      const to = dayjs(b)
      const after = (date: Inside, open: boolean) => (open ? this.isAfter(date, unit) : !this.isBefore(date, unit))
      const before = (date: Inside, open: boolean) => (open ? this.isBefore(date, unit) : !this.isAfter(date, unit))
      const first = ends[0] === '('
      const last = ends[1] === ')'
      return (after(from, first) && before(to, last)) || (before(from, first) && after(to, last))
    },
  })
})
