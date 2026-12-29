// Serbian Cyrillic [sr-cyrl]
import { counted, language, slavic } from '../words.js'

export default language({
  name: 'sr-cyrl',
  weekdays: 'Недеља_Понедељак_Уторак_Среда_Четвртак_Петак_Субота',
  weekdaysShort: 'Нед._Пон._Уто._Сре._Чет._Пет._Суб.',
  weekdaysMin: 'не_по_ут_ср_че_пе_су',
  months: 'Јануар_Фебруар_Март_Април_Мај_Јун_Јул_Август_Септембар_Октобар_Новембар_Децембар',
  monthsShort: 'Јан._Феб._Мар._Апр._Мај_Јун_Јул_Авг._Сеп._Окт._Нов._Дец.',
  weekStart: 1,
  ordinal: '%d.',
  formats: {
    LT: 'H:mm',
    LTS: 'H:mm:ss',
    L: 'D. M. YYYY.',
    LL: 'D. MMMM YYYY.',
    LLL: 'D. MMMM YYYY. H:mm',
    LLLL: 'dddd, D. MMMM YYYY. H:mm',
  },
  relativeTime: {
    future: 'за %s',
    past: 'пре %s',
    s: 'неколико секунди',
    ...counted({
      m: 'један минут/један минут/једног минута',
      mm: '%d минут_%d минута',
      h: 'један сат/један сат/једног сата',
      hh: '%d сат_%d сата_%d сати',
      d: 'један дан/један дан/једног дана',
      dd: '%d дан_%d дана',
      M: 'један месец/један месец/једног месеца',
      MM: '%d месец_%d месеца_%d месеци',
      y: 'једна година/једну годину/једне године',
      yy: '%d година_%d године_%d година/%d годину_%d године_%d година',
    }, slavic),
  },
})
