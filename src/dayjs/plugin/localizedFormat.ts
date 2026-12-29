import { defaultFormat, plugin } from '../index.js'
import { english, long } from '../long-format.js'
/** L LL LLL LLLL LT LTS and the short ones, l to llll. */
export default plugin((proto, dayjs) => {
  const { format } = proto
  dayjs.en.formats = english
  proto.format = function (template = defaultFormat) {
    return format.call(this, long(template, this.$locale().formats))
  }
})
