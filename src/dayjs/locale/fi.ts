// Finnish [fi]
import { counted, language } from '../words.js'

export default language({
  name: 'fi',
  weekdays: 'sunnuntai_maanantai_tiistai_keskiviikko_torstai_perjantai_lauantai',
  weekdaysShort: 'su_ma_ti_ke_to_pe_la',
  weekdaysMin: 'su_ma_ti_ke_to_pe_la',
  months: 'tammikuu_helmikuu_maaliskuu_huhtikuu_toukokuu_kesäkuu_heinäkuu_elokuu_syyskuu_lokakuu_marraskuu_joulukuu',
  monthsShort: 'tammi_helmi_maalis_huhti_touko_kesä_heinä_elo_syys_loka_marras_joulu',
  weekStart: 1,
  yearStart: 4,
  ordinal: '%d.',
  formats: {
    LT: 'HH.mm',
    LTS: 'HH.mm.ss',
    L: 'DD.MM.YYYY',
    LL: 'D. MMMM[ta] YYYY',
    LLL: 'D. MMMM[ta] YYYY, [klo] HH.mm',
    LLLL: 'dddd, D. MMMM[ta] YYYY, [klo] HH.mm',
    l: 'D.M.YYYY',
    ll: 'D. MMM YYYY',
    lll: 'D. MMM YYYY, [klo] HH.mm',
    llll: 'ddd, D. MMM YYYY, [klo] HH.mm',
  },
  relativeTime: {
    future: '%s päästä',
    past: '%s sitten',
    ...counted({
      s: 'muutama sekunti/muutaman sekunnin/muutama sekunti',
      m: 'minuutti/minuutin/minuutti',
      mm: '%d minuuttia/%d minuutin/%d minuuttia',
      h: 'tunti/tunnin/tunti',
      hh: '%d tuntia/%d tunnin/%d tuntia',
      d: 'päivä/päivän/päivä',
      dd: '%d päivää/%d päivän/%d päivää',
      M: 'kuukausi/kuukauden/kuukausi',
      MM: '%d kuukautta/%d kuukauden/%d kuukautta',
      y: 'vuosi/vuoden/vuosi',
      yy: '%d vuotta/%d vuoden/%d vuotta',
    }, undefined, 'nolla_yksi_kaksi_kolme_neljä_viisi_kuusi_seitsemän_kahdeksan_yhdeksän/nollan_yhden_kahden_kolmen_neljän_viiden_kuuden_seitsemän_kahdeksan_yhdeksän/nolla_yksi_kaksi_kolme_neljä_viisi_kuusi_seitsemän_kahdeksan_yhdeksän'),
  },
})
