import { type Dayjs, plugin } from '../index.js'
declare module '../index.js' {
  interface ConfigTypeMap {
    bigIntSupport: bigint
  }
  interface DayjsFactory {
    unix(seconds: number | bigint): Dayjs
  }
}
const plain = (value: unknown) => (typeof value === 'bigint' ? Number(value) : value)
export default plugin((proto, dayjs) => {
  const { parse } = proto
  const { unix } = dayjs
  proto.parse = function (config) {
    config.date = plain(config.date)
    parse.call(this, config)
  }
  dayjs.unix = (seconds) => unix(plain(seconds) as number)
})
