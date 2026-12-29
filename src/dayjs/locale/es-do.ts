// Spanish (Dominican Republic) [es-do]
import { language } from '../words.js'

export default language({
  name: 'es-do',
  weekdays: 'domingo_lunes_martes_miércoles_jueves_viernes_sábado',
  weekdaysShort: 'dom._lun._mar._mié._jue._vie._sáb.',
  weekdaysMin: 'do_lu_ma_mi_ju_vi_sá',
  months: 'enero_febrero_marzo_abril_mayo_junio_julio_agosto_septiembre_octubre_noviembre_diciembre',
  monthsShort: 'ene_feb_mar_abr_may_jun_jul_ago_sep_oct_nov_dic',
  weekStart: 1,
  ordinal: '%dº',
  formats: {
    LT: 'h:mm A',
    LTS: 'h:mm:ss A',
    L: 'DD/MM/YYYY',
    LL: 'D [de] MMMM [de] YYYY',
    LLL: 'D [de] MMMM [de] YYYY h:mm A',
    LLLL: 'dddd, D [de] MMMM [de] YYYY h:mm A',
  },
  relativeTime: {
    future: 'en %s',
    past: 'hace %s',
    s: 'unos segundos',
    m: 'un minuto',
    mm: '%d minutos',
    h: 'una hora',
    hh: '%d horas',
    d: 'un día',
    dd: '%d días',
    M: 'un mes',
    MM: '%d meses',
    y: 'un año',
    yy: '%d años',
  },
})
