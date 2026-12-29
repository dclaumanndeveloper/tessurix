// Bulgarian [bg]
import { language } from '../words.js'

export default language({
  name: 'bg',
  weekdays: 'неделя_понеделник_вторник_сряда_четвъртък_петък_събота',
  weekdaysShort: 'нед_пон_вто_сря_чет_пет_съб',
  weekdaysMin: 'нд_пн_вт_ср_чт_пт_сб',
  months: 'януари_февруари_март_април_май_юни_юли_август_септември_октомври_ноември_декември',
  monthsShort: 'яну_фев_мар_апр_май_юни_юли_авг_сеп_окт_ное_дек',
  weekStart: 1,
  ordinal: (value) => `${value}-${value % 100 > 10 && value % 100 < 20 ? 'ти' : ({ 1: 'ви', 2: 'ри', 7: 'ми', 8: 'ми' }[value % 10] ?? 'ти')}`,
  formats: {
    LT: 'H:mm',
    LTS: 'H:mm:ss',
    L: 'D.MM.YYYY',
    LL: 'D MMMM YYYY',
    LLL: 'D MMMM YYYY H:mm',
    LLLL: 'dddd, D MMMM YYYY H:mm',
  },
  relativeTime: {
    future: 'след %s',
    past: 'преди %s',
    s: 'няколко секунди',
    m: 'минута',
    mm: '%d минути',
    h: 'час',
    hh: '%d часа',
    d: 'ден',
    dd: '%d дена',
    M: 'месец',
    MM: '%d месеца',
    y: 'година',
    yy: '%d години',
  },
})
