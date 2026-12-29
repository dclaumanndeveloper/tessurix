// Bosnian [bs]
import { language } from '../words.js'

export default language({
  name: 'bs',
  weekdays: 'nedjelja_ponedjeljak_utorak_srijeda_četvrtak_petak_subota',
  weekdaysShort: 'ned._pon._uto._sri._čet._pet._sub.',
  weekdaysMin: 'ne_po_ut_sr_če_pe_su',
  months: 'januar_februar_mart_april_maj_juni_juli_august_septembar_oktobar_novembar_decembar',
  monthsShort: 'jan._feb._mar._apr._maj._jun._jul._aug._sep._okt._nov._dec.',
  weekStart: 1,
  formats: {
    LT: 'H:mm',
    LTS: 'H:mm:ss',
    L: 'DD.MM.YYYY',
    LL: 'D. MMMM YYYY',
    LLL: 'D. MMMM YYYY H:mm',
    LLLL: 'dddd, D. MMMM YYYY H:mm',
  },
})
