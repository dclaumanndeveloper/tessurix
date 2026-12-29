// Texts for addresses and for people: the slug of a title, and a length of time such as "2 days".
export type Unit = 'Years' | 'Year' | 'Yrs' | 'Yr' | 'Y' | 'Weeks' | 'Week' | 'W' | 'Days' | 'Day' | 'D' | 'Hours' | 'Hour' | 'Hrs' | 'Hr' | 'H' | 'Minutes' | 'Minute' | 'Mins' | 'Min' | 'M' | 'Seconds' | 'Second' | 'Secs' | 'Sec' | 's' | 'Milliseconds' | 'Millisecond' | 'Msecs' | 'Msec' | 'Ms'
export type UnitAnyCase = Unit | Uppercase<Unit> | Lowercase<Unit>
export type StringValue = `${number}` | `${number}${UnitAnyCase}` | `${number} ${UnitAnyCase}`
export declare namespace ms {
  export type { StringValue, Unit, UnitAnyCase }
}

const sizes = { y: 31557600000, w: 604800000, d: 86400000, h: 3600000, m: 60000, s: 1000 }
const names = { d: 'day', h: 'hour', m: 'minute', s: 'second' }
/** ms('2 days') gives milliseconds, and ms(172800000) gives '2d', or '2 days' with long. */
export function ms(value: StringValue): number
export function ms(value: number, options?: { long: boolean }): string
export function ms(value: StringValue | number, options?: { long: boolean }): number | string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const long = options?.long
    const size = Math.abs(value)
    for (const unit of ['d', 'h', 'm', 's'] as const)
      if (size >= sizes[unit]) return Math.round(value / sizes[unit]) + (long ? ' ' + names[unit] + (size >= sizes[unit] * 1.5 ? 's' : '') : unit)
    return value + (long ? ' ms' : 'ms')
  }
  if (typeof value !== 'string' || !value) throw Error('val is not a non-empty string or a valid number. val=' + JSON.stringify(value))
  if (value.length > 100) return
  const [, amount, unit = 'ms'] = /^(-?\d*\.?\d+) *(milliseconds?|msecs?|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|years?|yrs?|y)?$/i.exec(value) ?? []
  if (!amount) return
  return Number.parseFloat(amount) * (/^m(s|illi)/i.test(unit) ? 1 : sizes[(unit[0] as string).toLowerCase() as keyof typeof sizes])
}

export interface SlugOptions {
  /** Between the words: '-'. */
  replacement?: string
  /** What goes away, in place of the signs that an address does not take. */
  remove?: RegExp
  lower?: boolean
  /** Only letters, numbers and the replacement. */
  strict?: boolean
  /** The language of the words for &, % and other signs, and of some letters. */
  locale?: string
  trim?: boolean
}
// "a àá" is: à and á become a. The table is the one of the slugify package, so an address that exists stays the same.
const letters = 
  '0 ٠۰/1 ١۱/2 ٢۲/3 Ξξ٣۳/4 ٤۴/5 ٥۵/6 ٦۶/7 ٧۷/8 Θθ٨۸/9 ٩۹/dollar $/percent %/and &/less </greater >/or |/cent ¢/pound £/currency ¤/yen ¥円/(c) ©/' +
  'a ªàáâãäåāăąάαаءأاعى\u064eაạảấầẩẫậắằẳẵặ/(r) ®/o ºòóôõöøōőơ˚οόоოọỏốồổỗộớờởỡợ/A ÀÁÂÃÄÅĀĂĄΆΑАԱẠẢẤẦẨẪẬẮẰẲẴẶ/AE ÆӘ/C ÇĆČЋЦՑ/E ÈÉÊËĒĖĚƏΈΕЕЭԵẸẺẼẾỀỂỄỆ/' +
  'I ÌÍÎÏĨĮİΊΙΪІИԻỈỊ/D ÐĎΔДԴ/N ÑŃŅŇΝНՆ/O ÒÓÔÕÖØŌŐƠΌΟОỌỎỐỒỔỖỘỚỜỞỠỢ/U ÙÚÛÜŨŮŰŲƯУЪҰỤỦỨỪỬỮỰ/Y ÝŶŸΎΥΫЫՅỲỴỶỸ/TH Þ/ss ß/ae æә/c çćčцћ/' +
  'e èéêëēėĘęěəέεеэئ\u0650ეẹẻẽếềểễệ/i ìíîïĩĪīįıΐίιϊиіإიỉị/d ðďδдدდ∂/n ñńņňνнنნ/u ùúûüũŪūůűųưуъѝұؤ\u064fუụủứừửữự/y ýÿŷΰυϋύыيیỳỵỷỹ/th þثذ/DJ ĐЂ/dj đђ/G ĞĢΓГҐԳ/' +
  'g ğģγгґگგ/k Ķķκкكکკქ/L ĻĽŁΛЛԼ/l ļľłλлلლ/OE ŒӨ/oe œө/R ŔŘΡРՐ/r ŕřρрرრ/S ŚŞŠȘΣСՍṢ/s śşšșςσсسصსṣ/T ŢŤȚΤТՏ/t ţťțτтتطთტ/W ŴΏΩẀẂẄ/w ŵωώوẁẃẅ/Z ŹŻŽΖЗԶ/' +
  'z źżžζзزظზ/f ƒφфفფ/LJ ǈЉ/lj ǉљ/NJ ǋЊ/nj ǌњ/H ΉΗХҺՀ/B ΒБԲ/K ΚКԿ/M ΜМՄ/P ΠПՊ/F ΦФՖ/X ΧԽ/PS Ψ/h ήηхһةحهჰ/b βбبბ/m μмمმ/p πпپპ/x χ/ps ψ/Yo Ё/Ye Є/Yi Ї/' +
  'J ЈЙՋ/DZ Џ/V ВՎ/Zh Ж/Ch Ч/Sh ШЩ/ Ьь\u0652/Yu Ю/Ya Я/v вვ/zh жژჟ/j йјجჯ/ch чچჩჭ/sh шщشშ/yu ю/ya я/yo ё/ye є/yi ї/dz џძ/GH ҒՂ/gh ғغღ/KH Қ/kh қخხ/NG Ң/ng ң/' +
  'UE Ү/ue ү/E\' Է/Y\' Ը/T\' Թ/JH Ժ/C\' Ծ/D\' Ձ/TW Ճ/SH Շ/CH Չ/R\' Ռ/P\' Փ/Q\' Ք/O\'\' Օ/EV և/aa آ/dh ض/q قყ/an \u064b/on \u064c/en \u064d/baht ฿/ts ცწ/SS ẞ/- –/\' ‘’/" “”„/+ †/' +
  '* •/... …/ecu ₠/cruzeiro ₢/french franc ₣/lira ₤/mill ₥/naira ₦/peseta ₧/rupee ₨/won ₩/new shequel ₪/dong ₫/euro €/kip ₭/tugrik ₮/drachma ₯/penny ₰/' +
  'peso ₱/guarani ₲/austral ₳/hryvnia ₴/cedi ₵/kazakhstani tenge ₸/indian rupee ₹/turkish lira ₺/russian ruble ₽/bitcoin ₿/sm ℠/tm ™/delta ∆/sum ∑/' +
  'infinity ∞/love ♥/yuan 元/rial ﷼/laa ﻵﻷ/lai ﻹ/la ﻻ'
const locales: Record<string, string> = {
  bg: 'Y ЙЬ/Ts Ц/Sht Щ/A Ъ/y йь/ts ц/sht щ/a ъ',
  de: 'AE Ä/ae ä/OE Ö/oe ö/UE Ü/ue ü/ss ß/prozent %/und &/oder |/summe ∑/unendlich ∞/liebe ♥',
  es: 'por ciento %/y &/menor que </mayor que >/o |/centavos ¢/libras £/moneda ¤/francos ₣/suma ∑/infinito ∞/amor ♥',
  fr: 'pourcent %/et &/plus petit </plus grand >/ou |/centime ¢/livre £/devise ¤/franc ₣/somme ∑/infini ∞/amour ♥',
  pt: 'porcento %/e &/menor </maior >/ou |/centavo ¢/soma ∑/libra £/infinito ∞/amor ♥',
  uk: 'Y ИЙ/y ий/Ts Ц/ts ц/Kh Х/kh х/Shch Щ/shch щ/H Г/h г',
  vi: 'D Đ/d đ',
  da: 'OE Ø/oe ø/AA Å/aa å/procent %/og &/eller |/dollar $/mindre end </større end >',
  nb: 'og &/AA Å/AE Æ/OE Ø/aa å/ae æ/oe ø',
  it: 'e &',
  nl: 'en &',
  sv: 'och &/AA Å/AE Ä/OE Ö/aa å/ae ä/oe ö',
}
const tables = new Map<string, Map<string, string>>()
function tableOf(name: string): Map<string, string> {
  const ready = tables.get(name)
  if (ready) return ready
  const table = new Map<string, string>()
  for (const line of (name ? (Object.hasOwn(locales, name) ? (locales[name] as string) : '') : letters).split('/')) {
    const at = line.lastIndexOf(' ')
    for (const letter of line.slice(at + 1)) table.set(letter, line.slice(0, Math.max(at, 0)))
  }
  tables.set(name, table)
  return table
}
/** The address of a title: slugify('Ação & Reação', { lower: true }) is 'acao-and-reacao'. */
export const slugify = /* @__PURE__ */ Object.assign(
  (text: string, options?: SlugOptions | string): string => {
    if (typeof text !== 'string') throw Error('slugify: string argument expected')
    const { replacement = '-', remove, lower, strict, locale, trim = true } = typeof options === 'string' ? { replacement: options } as SlugOptions : (options ?? {})
    const words = locale ? tableOf(locale) : undefined
    const all = tableOf('')
    let slug = ''
    for (const letter of text.normalize().split('')) {
      const found = words?.get(letter) ?? all.get(letter) ?? letter
      slug += (found === replacement ? ' ' : found).replace(remove ?? /[^\w\s$*_+~.()'"!\-:@]+/g, '')
    }
    if (strict) slug = slug.replace(/[^A-Za-z0-9\s]/g, '')
    if (trim) slug = slug.trim()
    slug = slug.replace(/\s+/g, replacement)
    return lower ? slug.toLowerCase() : slug
  },
  {
    /** Other letters and signs, for every slug from now on. */
    extend(more: Record<string, string>): void {
      for (const [letter, word] of Object.entries(more)) tableOf('').set(letter, word)
    },
  },
)
