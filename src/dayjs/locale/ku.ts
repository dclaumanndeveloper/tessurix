// Kurdish [ku]
import { digits, language, times } from '../words.js'

export default language({
  name: 'ku',
  weekdays: 'یەکشەممە_دووشەممە_سێشەممە_چوارشەممە_پێنجشەممە_هەینی_شەممە',
  weekdaysShort: 'یەکشەم_دووشەم_سێشەم_چوارشەم_پێنجشەم_هەینی_شەممە',
  weekdaysMin: 'ی_د_س_چ_پ_هـ_ش',
  months: 'کانوونی دووەم_شوبات_ئادار_نیسان_ئایار_حوزەیران_تەممووز_ئاب_ئەیلوول_تشرینی یەکەم_تشرینی دووەم_کانوونی یەکەم',
  monthsShort: 'کانوونی دووەم_شوبات_ئادار_نیسان_ئایار_حوزەیران_تەممووز_ئاب_ئەیلوول_تشرینی یەکەم_تشرینی دووەم_کانوونی یەکەم',
  weekStart: 6,
  meridiem: times('1200پ.ن_2400د.ن'),
  ...digits('٠١٢٣٤٥٦٧٨٩', '،'),
  formats: {
    LT: 'HH:mm',
    LTS: 'HH:mm:ss',
    L: 'DD/MM/YYYY',
    LL: 'D MMMM YYYY',
    LLL: 'D MMMM YYYY HH:mm',
    LLLL: 'dddd, D MMMM YYYY HH:mm',
  },
  relativeTime: {
    future: 'لە %s',
    past: 'لەمەوپێش %s',
    s: 'چەند چرکەیەک',
    m: 'یەک خولەک',
    mm: '%d خولەک',
    h: 'یەک کاتژمێر',
    hh: '%d کاتژمێر',
    d: 'یەک ڕۆژ',
    dd: '%d ڕۆژ',
    M: 'یەک مانگ',
    MM: '%d مانگ',
    y: 'یەک ساڵ',
    yy: '%d ساڵ',
  },
})
