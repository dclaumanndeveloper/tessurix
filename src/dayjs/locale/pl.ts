// Polish [pl]
import { counted, inDate, language } from '../words.js'

export default language({
  name: 'pl',
  weekdays: 'niedziela_poniedziałek_wtorek_środa_czwartek_piątek_sobota',
  weekdaysShort: 'ndz_pon_wt_śr_czw_pt_sob',
  weekdaysMin: 'Nd_Pn_Wt_Śr_Cz_Pt_So',
  months: inDate('styczeń_luty_marzec_kwiecień_maj_czerwiec_lipiec_sierpień_wrzesień_październik_listopad_grudzień', 'stycznia_lutego_marca_kwietnia_maja_czerwca_lipca_sierpnia_września_października_listopada_grudnia', /D MMMM/),
  monthsShort: 'sty_lut_mar_kwi_maj_cze_lip_sie_wrz_paź_lis_gru',
  weekStart: 1,
  yearStart: 4,
  ordinal: '%d.',
  formats: {
    LT: 'HH:mm',
    LTS: 'HH:mm:ss',
    L: 'DD.MM.YYYY',
    LL: 'D MMMM YYYY',
    LLL: 'D MMMM YYYY HH:mm',
    LLLL: 'dddd, D MMMM YYYY HH:mm',
  },
  relativeTime: {
    future: 'za %s',
    past: '%s temu',
    s: 'kilka sekund',
    d: '1 dzień',
    dd: '%d dni',
    M: 'miesiąc',
    y: 'rok',
    ...counted({
      m: 'minuta/minutę',
      mm: '%d minuty_%d minut',
      h: 'godzina/godzinę',
      hh: '%d godziny_%d godzin',
      MM: '%d miesiące_%d miesięcy',
      yy: '%d lata_%d lat',
    }, (value) => (value % 10 > 1 && value % 10 < 5 && Math.trunc(value / 10) % 10 !== 1 ? 0 : 1)),
  },
})
