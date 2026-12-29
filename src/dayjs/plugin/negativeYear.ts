import { type Inside, plugin } from '../index.js'
/** dayjs('-2020-01-01') */
export default plugin((proto, dayjs) => {
  const { parse } = proto
  proto.parse = function (config) {
    const { date, utc } = config
    if (typeof date === 'string' && date.startsWith('-')) {
      const other = utc ? (dayjs as unknown as { utc(date: string): Inside }).utc(date.slice(1)) : dayjs(date.slice(1))
      const year = other.year()
      if (date.includes(`-${year}`)) config.date = dayjs(other).subtract(year * 2, 'year').toDate()
    }
    parse.call(this, config)
  }
})
