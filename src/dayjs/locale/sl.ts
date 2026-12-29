// Slovenian [sl]
import { counted, language } from '../words.js'

export default language({
  name: 'sl',
  weekdays: 'nedelja_ponedeljek_torek_sreda_četrtek_petek_sobota',
  weekdaysShort: 'ned._pon._tor._sre._čet._pet._sob.',
  weekdaysMin: 'ne_po_to_sr_če_pe_so',
  months: 'januar_februar_marec_april_maj_junij_julij_avgust_september_oktober_november_december',
  monthsShort: 'jan._feb._mar._apr._maj._jun._jul._avg._sep._okt._nov._dec.',
  weekStart: 1,
  ordinal: '%d.',
  formats: {
    LT: 'H:mm',
    LTS: 'H:mm:ss',
    L: 'DD.MM.YYYY',
    LL: 'D. MMMM YYYY',
    LLL: 'D. MMMM YYYY H:mm',
    LLLL: 'dddd, D. MMMM YYYY H:mm',
    l: 'D. M. YYYY',
  },
  relativeTime: {
    future: 'čez %s',
    past: 'pred %s',
    ...counted({
      s: 'nekaj sekund/nekaj sekund/nekaj sekundami',
      m: 'ena minuta/eno minuto',
      mm: '%d minuti_%d minute_%d minut/%d minuti_%d minute_%d minut/%d minutama_%d minutami',
      h: 'ena ura/eno uro',
      hh: '%d uri_%d ure_%d ur/%d uri_%d ure_%d ur/%d urama_%d urami',
      d: 'en dan/en dan/enim dnem',
      dd: '%d dneva_%d dni/%d dneva_%d dni/%d dnevoma_%d dnevi',
      M: 'en mesec/en mesec/enim mesecem',
      MM: '%d meseca_%d mesece_%d mesecev/%d meseca_%d mesece_%d mesecev/%d mesecema_%d meseci',
      y: 'eno leto/eno leto/enim letom',
      yy: '%d leti_%d leta_%d let/%d leti_%d leta_%d let/%d letoma_%d leti',
    }, (value) => (value % 100 === 2 ? 0 : value % 100 === 3 || value % 100 === 4 ? 1 : 2)),
  },
})
