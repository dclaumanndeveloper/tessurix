// Slovak [sk]
import { counted, language } from '../words.js'

export default language({
  name: 'sk',
  weekdays: 'nedeľa_pondelok_utorok_streda_štvrtok_piatok_sobota',
  weekdaysShort: 'ne_po_ut_st_št_pi_so',
  weekdaysMin: 'ne_po_ut_st_št_pi_so',
  months: 'január_február_marec_apríl_máj_jún_júl_august_september_október_november_december',
  monthsShort: 'jan_feb_mar_apr_máj_jún_júl_aug_sep_okt_nov_dec',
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
    past: 'pred %s',
    ...counted({
      s: 'pár sekúnd/pár sekúnd/pár sekundami',
      m: 'minúta/minútu/minútou',
      mm: '%d minúty_%d minút/%d minúty_%d minút/%d minútami',
      h: 'hodina/hodinu/hodinou',
      hh: '%d hodiny_%d hodín/%d hodiny_%d hodín/%d hodinami',
      d: 'deň/deň/dňom',
      dd: '%d dni_%d dní/%d dni_%d dní/%d dňami',
      M: 'mesiac/mesiac/mesiacom',
      MM: '%d mesiace_%d mesiacov/%d mesiace_%d mesiacov/%d mesiacmi',
      y: 'rok/rok/rokom',
      yy: '%d roky_%d rokov/%d roky_%d rokov/%d rokmi',
    }, (value) => (value > 1 && value < 5 ? 0 : 1)),
  },
})
