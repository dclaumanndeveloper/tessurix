// Hungarian [hu]
import { counted, language } from '../words.js'

export default language({
  name: 'hu',
  weekdays: 'vasárnap_hétfő_kedd_szerda_csütörtök_péntek_szombat',
  weekdaysShort: 'vas_hét_kedd_sze_csüt_pén_szo',
  weekdaysMin: 'v_h_k_sze_cs_p_szo',
  months: 'január_február_március_április_május_június_július_augusztus_szeptember_október_november_december',
  monthsShort: 'jan_feb_márc_ápr_máj_jún_júl_aug_szept_okt_nov_dec',
  weekStart: 1,
  ordinal: '%d.',
  formats: {
    LT: 'H:mm',
    LTS: 'H:mm:ss',
    L: 'YYYY.MM.DD.',
    LL: 'YYYY. MMMM D.',
    LLL: 'YYYY. MMMM D. H:mm',
    LLLL: 'YYYY. MMMM D., dddd H:mm',
  },
  relativeTime: {
    future: '%s múlva',
    past: '%s',
    ...counted({
      s: 'néhány másodperc/néhány másodperc/néhány másodperce',
      m: 'egy perc/egy perc/egy perce',
      mm: '%d perc/%d perc/%d perce',
      h: 'egy óra/egy óra/egy órája',
      hh: '%d óra/%d óra/%d órája',
      d: 'egy nap/egy nap/egy napja',
      dd: '%d nap/%d nap/%d napja',
      M: 'egy hónap/egy hónap/egy hónapja',
      MM: '%d hónap/%d hónap/%d hónapja',
      y: 'egy év/egy év/egy éve',
      yy: '%d év/%d év/%d éve',
    }),
  },
})
