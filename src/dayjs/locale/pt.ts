// Portuguese [pt]
import { language } from '../words.js'

export default language({
  name: 'pt',
  weekdays: 'domingo_segunda-feira_terça-feira_quarta-feira_quinta-feira_sexta-feira_sábado',
  weekdaysShort: 'dom_seg_ter_qua_qui_sex_sab',
  weekdaysMin: 'Do_2ª_3ª_4ª_5ª_6ª_Sa',
  months: 'janeiro_fevereiro_março_abril_maio_junho_julho_agosto_setembro_outubro_novembro_dezembro',
  monthsShort: 'jan_fev_mar_abr_mai_jun_jul_ago_set_out_nov_dez',
  weekStart: 1,
  yearStart: 4,
  ordinal: '%dº',
  formats: {
    LT: 'HH:mm',
    LTS: 'HH:mm:ss',
    L: 'DD/MM/YYYY',
    LL: 'D [de] MMMM [de] YYYY',
    LLL: 'D [de] MMMM [de] YYYY [às] HH:mm',
    LLLL: 'dddd, D [de] MMMM [de] YYYY [às] HH:mm',
  },
  relativeTime: {
    future: 'em %s',
    past: 'há %s',
    s: 'alguns segundos',
    m: 'um minuto',
    mm: '%d minutos',
    h: 'uma hora',
    hh: '%d horas',
    d: 'um dia',
    dd: '%d dias',
    M: 'um mês',
    MM: '%d meses',
    y: 'um ano',
    yy: '%d anos',
  },
})
