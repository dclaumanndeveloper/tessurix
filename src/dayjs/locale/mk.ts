// Macedonian [mk]
import { language } from '../words.js'

export default language({
  name: 'mk',
  weekdays: 'недела_понеделник_вторник_среда_четврток_петок_сабота',
  weekdaysShort: 'нед_пон_вто_сре_чет_пет_саб',
  weekdaysMin: 'нe_пo_вт_ср_че_пе_сa',
  months: 'јануари_февруари_март_април_мај_јуни_јули_август_септември_октомври_ноември_декември',
  monthsShort: 'јан_фев_мар_апр_мај_јун_јул_авг_сеп_окт_ное_дек',
  weekStart: 1,
  formats: {
    LT: 'H:mm',
    LTS: 'H:mm:ss',
    L: 'D.MM.YYYY',
    LL: 'D MMMM YYYY',
    LLL: 'D MMMM YYYY H:mm',
    LLLL: 'dddd, D MMMM YYYY H:mm',
  },
  relativeTime: {
    future: 'после %s',
    past: 'пред %s',
    s: 'неколку секунди',
    m: 'минута',
    mm: '%d минути',
    h: 'час',
    hh: '%d часа',
    d: 'ден',
    dd: '%d дена',
    M: 'месец',
    MM: '%d месеци',
    y: 'година',
    yy: '%d години',
  },
})
