// Faroese [fo]
import { language } from '../words.js'

export default language({
  name: 'fo',
  weekdays: 'sunnudagur_mánadagur_týsdagur_mikudagur_hósdagur_fríggjadagur_leygardagur',
  weekdaysShort: 'sun_mán_týs_mik_hós_frí_ley',
  weekdaysMin: 'su_má_tý_mi_hó_fr_le',
  months: 'januar_februar_mars_apríl_mai_juni_juli_august_september_oktober_november_desember',
  monthsShort: 'jan_feb_mar_apr_mai_jun_jul_aug_sep_okt_nov_des',
  weekStart: 1,
  formats: {
    LT: 'HH:mm',
    LTS: 'HH:mm:ss',
    L: 'DD/MM/YYYY',
    LL: 'D MMMM YYYY',
    LLL: 'D MMMM YYYY HH:mm',
    LLLL: 'dddd D. MMMM, YYYY HH:mm',
  },
  relativeTime: {
    future: 'um %s',
    past: '%s síðani',
    s: 'fá sekund',
    m: 'ein minuttur',
    mm: '%d minuttir',
    h: 'ein tími',
    hh: '%d tímar',
    d: 'ein dagur',
    dd: '%d dagar',
    M: 'ein mánaður',
    MM: '%d mánaðir',
    y: 'eitt ár',
    yy: '%d ár',
  },
})
