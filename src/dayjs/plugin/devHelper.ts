import { plugin } from '../index.js'
declare const process: { env: { NODE_ENV?: string } } | undefined
/** Warnings about common mistakes, only in development. */
export default plugin((proto, dayjs) => {
  if (typeof process === 'object' && process.env.NODE_ENV === 'production') return
  const { parse, diff } = proto
  const { locale } = dayjs
  const site = 'https://day.js.org/docs/en/'
  proto.parse = function (config) {
    const { date, args = [] } = config
    if (typeof date === 'string' && date.length === 13) console.warn(`To parse a Unix timestamp like ${date}, you should pass it as a Number. ${site}parse/unix-timestamp-milliseconds`)
    if (typeof date === 'number' && String(date).length === 4) console.warn(`Guessing you may want to parse the Year ${date}, you should pass it as a String ${date}, not a Number. Otherwise, ${date} will be treated as a Unix timestamp`)
    if (args.length >= 2 && !dayjs.p.customParseFormat) console.warn(`To parse a date-time string like ${date} using the given format, you should enable customParseFormat plugin first. ${site}parse/string-format`)
    parse.call(this, config)
  }
  dayjs.locale = (preset, object, isLocal) => {
    if (object === undefined && typeof preset === 'string' && !dayjs.Ls[preset]) console.warn(`Guessing you may want to use locale ${preset}, you have to load it before using it. ${site}i18n/loading-into-nodejs`)
    return locale(preset, object, isLocal)
  }
  proto.diff = function (date, unit, float) {
    if (!date || !dayjs(date).isValid()) console.warn(`Invalid usage: diff() requires a valid comparison date as the first argument. ${site}display/difference`)
    return diff.call(this, date, unit, float)
  }
})
