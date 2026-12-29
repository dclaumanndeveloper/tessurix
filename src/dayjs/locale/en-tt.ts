// English (Trinidad & Tobago) [en-tt]
import { english } from '../index.js'
import { language } from '../words.js'

export default language({
  name: 'en-tt',
  weekdays: 'Sunday_Monday_Tuesday_Wednesday_Thursday_Friday_Saturday',
  weekdaysShort: 'Sun_Mon_Tue_Wed_Thu_Fri_Sat',
  weekdaysMin: 'Su_Mo_Tu_We_Th_Fr_Sa',
  months: 'January_February_March_April_May_June_July_August_September_October_November_December',
  monthsShort: 'Jan_Feb_Mar_Apr_May_Jun_Jul_Aug_Sep_Oct_Nov_Dec',
  weekStart: 1,
  yearStart: 4,
  ordinal: english,
  formats: {
    LT: 'HH:mm',
    LTS: 'HH:mm:ss',
    L: 'DD/MM/YYYY',
    LL: 'D MMMM YYYY',
    LLL: 'D MMMM YYYY HH:mm',
    LLLL: 'dddd, D MMMM YYYY HH:mm',
  },
  relativeTime: {
    future: 'in %s',
    past: '%s ago',
    s: 'a few seconds',
    m: 'a minute',
    mm: '%d minutes',
    h: 'an hour',
    hh: '%d hours',
    d: 'a day',
    dd: '%d days',
    M: 'a month',
    MM: '%d months',
    y: 'a year',
    yy: '%d years',
  },
})
