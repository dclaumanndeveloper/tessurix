import { type Inside, plugin } from '../index.js'
declare module '../index.js' {
  interface Dayjs {
    toArray(): number[]
  }
}
export default plugin((proto) => {
  Object.assign(proto, {
    toArray(this: Inside) {
      return [this.$y, this.$M, this.$D, this.$H, this.$m, this.$s, this.$ms]
    },
  })
})
