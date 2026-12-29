import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    isYesterday(): boolean
  }
}
export default plugin((proto, dayjs) => {
  Object.assign(proto, {
    isYesterday(this: Inside) {
      const day = 'YYYY-MM-DD'
      return this.format(day) === dayjs().subtract(1, 'day').format(day)
    },
  })
})
