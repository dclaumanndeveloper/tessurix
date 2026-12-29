// Estonian [et]
import { counted, language } from '../words.js'

export default language({
  name: 'et',
  weekdays: 'pühapäev_esmaspäev_teisipäev_kolmapäev_neljapäev_reede_laupäev',
  weekdaysShort: 'P_E_T_K_N_R_L',
  weekdaysMin: 'P_E_T_K_N_R_L',
  months: 'jaanuar_veebruar_märts_aprill_mai_juuni_juuli_august_september_oktoober_november_detsember',
  monthsShort: 'jaan_veebr_märts_apr_mai_juuni_juuli_aug_sept_okt_nov_dets',
  weekStart: 1,
  ordinal: '%d.',
  formats: {
    LT: 'H:mm',
    LTS: 'H:mm:ss',
    L: 'DD.MM.YYYY',
    LL: 'D. MMMM YYYY',
    LLL: 'D. MMMM YYYY H:mm',
    LLLL: 'dddd, D. MMMM YYYY H:mm',
  },
  relativeTime: {
    future: '%s pärast',
    past: '%s tagasi',
    dd: '%d päeva',
    ...counted({
      s: 'paar sekundit/mõne sekundi/mõni sekund',
      m: 'üks minut/ühe minuti/üks minut',
      mm: '%d minutit/%d minuti/%d minutit',
      h: 'üks tund/ühe tunni/tund aega',
      hh: '%d tundi/%d tunni/%d tundi',
      d: 'üks päev/ühe päeva/üks päev',
      M: 'üks kuu/kuu aja/kuu aega',
      MM: '%d kuud/%d kuu/%d kuud',
      y: 'üks aasta/ühe aasta/aasta',
      yy: '%d aastat/%d aasta/%d aastat',
    }),
  },
})
