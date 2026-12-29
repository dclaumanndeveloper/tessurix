import { defaultFormat, plugin } from '../index.js'
/** BBBB and BB, the year 543 years ahead. */
export default plugin((proto) => {
  const { format } = proto
  proto.format = function (template) {
    const year = String(this.$y + 543)
    const { s: pad } = this.$utils()
    return format.call(
      this,
      (template || defaultFormat).replace(/(\[[^\]]+])|BBBB|BB/g, (match, plain?: string) => plain || String(match === 'BB' ? pad(year.slice(-2), 2, '0') : pad(year, 4, '0'))),
    )
  }
})
