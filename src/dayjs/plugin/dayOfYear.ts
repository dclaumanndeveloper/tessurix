import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    dayOfYear(): number
    dayOfYear(value: number): Dayjs
  }
}
export default plugin((proto, dayjs) => {
  Object.assign(proto, {
    dayOfYear(this: Inside, value?: number | null) {
      const day = Math.round((dayjs(this).startOf('day').valueOf() - dayjs(this).startOf('year').valueOf()) / 864e5) + 1
      return value == null ? day : this.add(value - day, 'day')
    },
  })
})
