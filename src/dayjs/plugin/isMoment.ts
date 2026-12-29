import { type DayjsFactory, plugin } from '../index.js'
declare module '../index.js' {
  interface DayjsFactory {
    isMoment(value: unknown): boolean
  }
}
export default plugin((_, dayjs) => {
  Object.assign(dayjs, { isMoment: (dayjs as unknown as DayjsFactory).isDayjs })
})
