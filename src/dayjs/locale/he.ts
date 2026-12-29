// Hebrew [he]
import { counted, language } from '../words.js'

export default language({
  name: 'he',
  weekdays: 'ראשון_שני_שלישי_רביעי_חמישי_שישי_שבת',
  weekdaysShort: 'א׳_ב׳_ג׳_ד׳_ה׳_ו׳_ש׳',
  weekdaysMin: 'א׳_ב׳_ג׳_ד׳_ה׳_ו_ש׳',
  months: 'ינואר_פברואר_מרץ_אפריל_מאי_יוני_יולי_אוגוסט_ספטמבר_אוקטובר_נובמבר_דצמבר',
  monthsShort: 'ינו_פבר_מרץ_אפר_מאי_יונ_יול_אוג_ספט_אוק_נוב_דצמ',
  formats: {
    LT: 'HH:mm',
    LTS: 'HH:mm:ss',
    L: 'DD/MM/YYYY',
    LL: 'D [ב]MMMM YYYY',
    LLL: 'D [ב]MMMM YYYY HH:mm',
    LLLL: 'dddd, D [ב]MMMM YYYY HH:mm',
    l: 'D/M/YYYY',
    ll: 'D MMM YYYY',
    lll: 'D MMM YYYY HH:mm',
    llll: 'ddd, D MMM YYYY HH:mm',
  },
  relativeTime: {
    future: 'בעוד %s',
    past: 'לפני %s',
    ...counted({
      s: 'מספר שניות',
      m: 'דקה',
      mm: '%d דקות',
      h: 'שעה',
      hh: '%d שעות_שעתיים',
      d: 'יום',
      dd: '%d ימים_יומיים',
      M: 'חודש',
      MM: '%d חודשים_חודשיים',
      y: 'שנה',
      yy: '%d שנים_שנתיים',
    }, (value) => (value === 2 ? 1 : 0)),
  },
})
