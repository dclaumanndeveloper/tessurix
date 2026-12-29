import { type ILocale, type Inside, plugin } from '../index.js'
type FromTo = (input: unknown, withoutSuffix: boolean | undefined, date: Inside, isFrom: boolean | undefined, post?: ILocale['postformat']) => string
/** The digits of the language, when it has preparse and postformat. */
export default plugin((proto) => {
  const { parse, format } = proto
  proto.parse = function (config) {
    if (typeof config.date === 'string') config.date = this.$locale()?.preparse?.(config.date) ?? config.date
    parse.call(this, config)
  }
  proto.format = function (template) {
    const text = format.call(this, template)
    return this.$locale().postformat?.(text) ?? text
  }
  const all = proto as Inside & { fromToBase?: FromTo }
  const { fromToBase } = all
  if (fromToBase)
    all.fromToBase = function (this: Inside, input, withoutSuffix, date, isFrom) {
      return fromToBase.call(this, input, withoutSuffix, date, isFrom, (this.$locale() ?? date.$locale()).postformat)
    }
})
