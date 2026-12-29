// Breton [br]
import { counted, language, times } from '../words.js'

export default language({
  name: 'br',
  weekdays: 'Sul_Lun_Meurzh_Mercʼher_Yaou_Gwener_Sadorn',
  weekdaysShort: 'Sul_Lun_Meu_Mer_Yao_Gwe_Sad',
  weekdaysMin: 'Su_Lu_Me_Mer_Ya_Gw_Sa',
  months: 'Genver_Cʼhwevrer_Meurzh_Ebrel_Mae_Mezheven_Gouere_Eost_Gwengolo_Here_Du_Kerzu',
  monthsShort: 'Gen_Cʼhwe_Meu_Ebr_Mae_Eve_Gou_Eos_Gwe_Her_Du_Ker',
  weekStart: 1,
  meridiem: times('1200a.m._2400g.m.'),
  formats: {
    LT: 'h[e]mm A',
    LTS: 'h[e]mm:ss A',
    L: 'DD/MM/YYYY',
    LL: 'D [a viz] MMMM YYYY',
    LLL: 'D [a viz] MMMM YYYY h[e]mm A',
    LLLL: 'dddd, D [a viz] MMMM YYYY h[e]mm A',
  },
  relativeTime: {
    future: 'a-benn %s',
    past: '%s ʼzo',
    s: 'un nebeud segondennoù',
    m: 'ur vunutenn',
    h: 'un eur',
    hh: '%d eur',
    d: 'un devezh',
    M: 'ur miz',
    y: 'ur bloaz',
    ...counted({
      mm: '%d munutenn_%d vunutenn',
      dd: '%d devezh_%d zevezh',
      MM: '%d miz_%d viz',
      yy: '%d bloaz_%d vloaz',
    }, (value, key) => (key === 'yy' ? ([1, 3, 4, 5, 9].includes(value % 10) ? 0 : 1) : value === 2 ? 1 : 0)),
  },
})
