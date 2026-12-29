// Dutch [nl]
import { language } from '../words.js'

export default language({
  name: 'nl',
  weekdays: 'zondag_maandag_dinsdag_woensdag_donderdag_vrijdag_zaterdag',
  weekdaysShort: 'zo._ma._di._wo._do._vr._za.',
  weekdaysMin: 'zo_ma_di_wo_do_vr_za',
  months: 'januari_februari_maart_april_mei_juni_juli_augustus_september_oktober_november_december',
  monthsShort: 'jan_feb_mrt_apr_mei_jun_jul_aug_sep_okt_nov_dec',
  weekStart: 1,
  yearStart: 4,
  ordinal: (value) => `[${value}${value === 1 || value === 8 || value >= 20 ? 'ste' : 'de'}]`,
  formats: {
    LT: 'HH:mm',
    LTS: 'HH:mm:ss',
    L: 'DD-MM-YYYY',
    LL: 'D MMMM YYYY',
    LLL: 'D MMMM YYYY HH:mm',
    LLLL: 'dddd D MMMM YYYY HH:mm',
  },
  relativeTime: {
    future: 'over %s',
    past: '%s geleden',
    s: 'een paar seconden',
    m: 'een minuut',
    mm: '%d minuten',
    h: 'een uur',
    hh: '%d uur',
    d: 'een dag',
    dd: '%d dagen',
    M: 'een maand',
    MM: '%d maanden',
    y: 'een jaar',
    yy: '%d jaar',
  },
})
