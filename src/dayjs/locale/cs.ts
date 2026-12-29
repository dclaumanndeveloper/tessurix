// Czech [cs]
import { counted, language } from '../words.js'

export default language({
  name: 'cs',
  weekdays: 'neděle_pondělí_úterý_středa_čtvrtek_pátek_sobota',
  weekdaysShort: 'ne_po_út_st_čt_pá_so',
  weekdaysMin: 'ne_po_út_st_čt_pá_so',
  months: 'leden_únor_březen_duben_květen_červen_červenec_srpen_září_říjen_listopad_prosinec',
  monthsShort: 'led_úno_bře_dub_kvě_čvn_čvc_srp_zář_říj_lis_pro',
  weekStart: 1,
  yearStart: 4,
  ordinal: '%d.',
  formats: {
    LT: 'H:mm',
    LTS: 'H:mm:ss',
    L: 'DD.MM.YYYY',
    LL: 'D. MMMM YYYY',
    LLL: 'D. MMMM YYYY H:mm',
    LLLL: 'dddd D. MMMM YYYY H:mm',
    l: 'D. M. YYYY',
  },
  relativeTime: {
    future: 'za %s',
    past: 'před %s',
    ...counted({
      s: 'pár sekund/pár sekund/pár sekundami',
      m: 'minuta/minutu/minutou',
      mm: '%d minuty_%d minut/%d minuty_%d minut/%d minutami',
      h: 'hodina/hodinu/hodinou',
      hh: '%d hodiny_%d hodin/%d hodiny_%d hodin/%d hodinami',
      d: 'den/den/dnem',
      dd: '%d dny_%d dní/%d dny_%d dní/%d dny',
      M: 'měsíc/měsíc/měsícem',
      MM: '%d měsíce_%d měsíců/%d měsíce_%d měsíců/%d měsíci',
      y: 'rok/rok/rokem',
      yy: '%d roky_%d let/%d roky_%d let/%d lety',
    }, (value) => (value > 1 && value < 5 ? 0 : 1)),
  },
})
