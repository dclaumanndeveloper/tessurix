// Serbian [sr]
import { counted, language, slavic } from '../words.js'

export default language({
  name: 'sr',
  weekdays: 'Nedelja_Ponedeljak_Utorak_Sreda_Četvrtak_Petak_Subota',
  weekdaysShort: 'Ned._Pon._Uto._Sre._Čet._Pet._Sub.',
  weekdaysMin: 'ne_po_ut_sr_če_pe_su',
  months: 'Januar_Februar_Mart_April_Maj_Jun_Jul_Avgust_Septembar_Oktobar_Novembar_Decembar',
  monthsShort: 'Jan._Feb._Mar._Apr._Maj_Jun_Jul_Avg._Sep._Okt._Nov._Dec.',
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
    future: 'za %s',
    past: 'pre %s',
    s: 'nekoliko sekundi',
    ...counted({
      m: 'jedan minut/jedan minut/jednog minuta',
      mm: '%d minut_%d minuta',
      h: 'jedan sat/jedan sat/jednog sata',
      hh: '%d sat_%d sata_%d sati',
      d: 'jedan dan/jedan dan/jednog dana',
      dd: '%d dan_%d dana',
      M: 'jedan mesec/jedan mesec/jednog meseca',
      MM: '%d mesec_%d meseca_%d meseci',
      y: 'jedna godina/jednu godinu/jedne godine',
      yy: '%d godina_%d godine_%d godina/%d godinu_%d godine_%d godina',
    }, slavic),
  },
})
