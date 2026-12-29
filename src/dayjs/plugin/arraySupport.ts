import { plugin } from '../index.js'
declare module '../index.js' {
  interface ConfigTypeMap {
    arraySupport: [number?, number?, number?, number?, number?, number?, number?]
  }
}
/** dayjs([2024, 0, 31]) */
export default plugin((proto, dayjs) => {
  const { parse } = proto
  proto.parse = function (config) {
    const { date, utc } = config
    if (Array.isArray(date)) {
      const parts = date as unknown as [number, number]
      config.date = utc ? (date.length ? new Date(Date.UTC(...parts)) : new Date()) : date.length === 1 ? dayjs(String(date[0])).toDate() : new Date(...parts)
    }
    parse.call(this, config)
  }
})
