import { defaultFormat, type Inside, plugin } from '../index.js'
interface WithWeeks extends Inside {
  week(): number
  weekYear(): number
  isoWeek(): number
  isoWeekYear(): number
  offsetName(type?: string): string
}
/** Q Do k kk X x, w ww wo gggg (weekOfYear, weekYear), W WW GGGG (isoWeek) and z zzz (timezone). */
export default plugin((proto) => {
  const { format } = proto
  proto.format = function (template) {
    if (!this.isValid()) return format.call(this, template)
    const date = this as WithWeeks
    const { s: pad } = this.$utils()
    const ordinal = (value: number, period?: string) => String(this.$locale().ordinal?.(value, period))
    const text = (template || defaultFormat).replace(/\[([^\]]+)]|Q|wo|ww|w|WW|W|zzz|z|gggg|GGGG|Do|X|x|k{1,2}|S/g, (match) => {
      if (match === 'Q') return String(Math.ceil((this.$M + 1) / 3))
      if (match === 'Do') return ordinal(this.$D)
      if (match === 'gggg') return String(date.weekYear())
      if (match === 'GGGG') return String(date.isoWeekYear())
      if (match === 'wo') return ordinal(date.week(), 'W')
      if (match === 'w' || match === 'ww') return String(pad(date.week(), match.length, '0'))
      if (match === 'W' || match === 'WW') return String(pad(date.isoWeek(), match.length, '0'))
      if (match === 'k' || match === 'kk') return String(pad(this.$H || 24, match.length, '0'))
      if (match === 'X') return String(Math.floor(this.$d.getTime() / 1000))
      if (match === 'x') return String(this.$d.getTime())
      if (match === 'z') return `[${date.offsetName()}]`
      if (match === 'zzz') return `[${date.offsetName('long')}]`
      return match
    })
    return format.call(this, text)
  }
})
