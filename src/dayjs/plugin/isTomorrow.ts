import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    isTomorrow(): boolean
  }
}
export default plugin((proto, dayjs) => {
  Object.assign(proto, {
    isTomorrow(this: Inside) {
      const day = 'YYYY-MM-DD'
      return this.format(day) === dayjs().add(1, 'day').format(day)
    },
  })
})
