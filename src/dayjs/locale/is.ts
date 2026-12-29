// Icelandic [is]
import { counted, language } from '../words.js'

export default language({
  name: 'is',
  weekdays: 'sunnudagur_mánudagur_þriðjudagur_miðvikudagur_fimmtudagur_föstudagur_laugardagur',
  weekdaysShort: 'sun_mán_þri_mið_fim_fös_lau',
  weekdaysMin: 'Su_Má_Þr_Mi_Fi_Fö_La',
  months: 'janúar_febrúar_mars_apríl_maí_júní_júlí_ágúst_september_október_nóvember_desember',
  monthsShort: 'jan_feb_mar_apr_maí_jún_júl_ágú_sep_okt_nóv_des',
  weekStart: 1,
  formats: {
    LT: 'H:mm',
    LTS: 'H:mm:ss',
    L: 'DD.MM.YYYY',
    LL: 'D. MMMM YYYY',
    LLL: 'D. MMMM YYYY [kl.] H:mm',
    LLLL: 'dddd, D. MMMM YYYY [kl.] H:mm',
  },
  relativeTime: {
    future: 'eftir %s',
    past: 'fyrir %s síðan',
    ...counted({
      s: 'nokkrar sekúndur/nokkrar sekúndur/nokkrum sekúndum',
      m: 'mínúta/mínútu',
      mm: '%d mínútur_%d mínúta/%d mínútur_%d mínútu/%d mínútum_%d mínútu',
      h: 'klukkustund',
      hh: '%d klukkustundir_%d klukkustund/%d klukkustundir_%d klukkustund/%d klukkustundum_%d klukkustund',
      d: 'dagur/dag/degi',
      dd: '%d dagar_%d dagur/%d daga_%d dag/%d dögum_%d degi',
      M: 'mánuður/mánuð/mánuði',
      MM: '%d mánuðir_%d mánuður/%d mánuði_%d mánuð/%d mánuðum_%d mánuði',
      y: 'ár/ár/ári',
      yy: '%d ár/%d ár/%d árum_%d ári',
    }, (value) => (value % 10 === 1 ? 1 : 0)),
  },
})
