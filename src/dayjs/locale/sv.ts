// Swedish [sv]
import { language } from '../words.js'

export default language({
  name: 'sv',
  weekdays: 'söndag_måndag_tisdag_onsdag_torsdag_fredag_lördag',
  weekdaysShort: 'sön_mån_tis_ons_tor_fre_lör',
  weekdaysMin: 'sö_må_ti_on_to_fr_lö',
  months: 'januari_februari_mars_april_maj_juni_juli_augusti_september_oktober_november_december',
  monthsShort: 'jan_feb_mar_apr_maj_jun_jul_aug_sep_okt_nov_dec',
  weekStart: 1,
  yearStart: 4,
  ordinal: (value) => `[${value}${value % 10 === 1 || value % 10 === 2 ? 'a' : 'e'}]`,
  formats: {
    LT: 'HH:mm',
    LTS: 'HH:mm:ss',
    L: 'YYYY-MM-DD',
    LL: 'D MMMM YYYY',
    LLL: 'D MMMM YYYY [kl.] HH:mm',
    LLLL: 'dddd D MMMM YYYY [kl.] HH:mm',
    lll: 'D MMM YYYY HH:mm',
    llll: 'ddd D MMM YYYY HH:mm',
  },
  relativeTime: {
    future: 'om %s',
    past: 'för %s sedan',
    s: 'några sekunder',
    m: 'en minut',
    mm: '%d minuter',
    h: 'en timme',
    hh: '%d timmar',
    d: 'en dag',
    dd: '%d dagar',
    M: 'en månad',
    MM: '%d månader',
    y: 'ett år',
    yy: '%d år',
  },
})
