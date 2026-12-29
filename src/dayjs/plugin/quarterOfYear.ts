import { type ConfigType, type Inside, type OpUnitType, plugin, type QUnitType } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    quarter(): number
    quarter(quarter: number): Dayjs
    add(value: number, unit: QUnitType): Dayjs
    subtract(value: number, unit: QUnitType): Dayjs
    startOf(unit: QUnitType | OpUnitType): Dayjs
    endOf(unit: QUnitType | OpUnitType): Dayjs
    isSame(date?: ConfigType, unit?: QUnitType): boolean
    isBefore(date?: ConfigType, unit?: QUnitType): boolean
    isAfter(date?: ConfigType, unit?: QUnitType): boolean
  }
}
export default plugin((proto) => {
  const { add, startOf } = proto
  Object.assign(proto, {
    quarter(this: Inside, value?: number) {
      return value === undefined ? Math.ceil((this.month() + 1) / 3) : this.month((this.month() % 3) + (value - 1) * 3)
    },
    add(this: Inside, value: unknown, unit?: string) {
      return this.$utils().p(unit) === 'quarter' ? this.add(Number(value) * 3, 'month') : add.call(this, value, unit)
    },
    startOf(this: Inside, unit?: string, start = true) {
      if (this.$utils().p(unit) !== 'quarter') return startOf.call(this, unit, start)
      const first = this.month() - (this.month() % 3)
      return start ? this.month(first).startOf('month').startOf('day') : this.month(first + 2).endOf('month').endOf('day')
    },
  })
})
