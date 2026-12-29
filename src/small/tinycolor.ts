// Colours of the web: reads, changes and writes them. The names of the tinycolor2 package.
export type ColorInputWithoutInstance = string | ColorFormats.PRGB | ColorFormats.PRGBA | ColorFormats.RGB | ColorFormats.RGBA | ColorFormats.HSL | ColorFormats.HSLA | ColorFormats.HSV | ColorFormats.HSVA
export type ColorInput = ColorInputWithoutInstance | Instance
export declare namespace ColorFormats {
  interface Alpha {
    a: number
  }
  interface PRGB {
    r: string
    g: string
    b: string
  }
  interface PRGBA extends PRGB, Alpha {}
  interface RGB {
    r: number
    g: number
    b: number
  }
  interface RGBA extends RGB, Alpha {}
  interface HSL {
    h: number
    s: number
    l: number
  }
  interface HSLA extends HSL, Alpha {}
  interface HSV {
    h: number
    s: number
    v: number
  }
  interface HSVA extends HSV, Alpha {}
}
export interface ConstructorOptions {
  format?: string | undefined
  gradientType?: boolean | undefined
}
export interface WCAG2Options {
  level?: 'AA' | 'AAA' | undefined
  size?: 'large' | 'small' | undefined
}
export interface MostReadableArgs extends WCAG2Options {
  includeFallbackColors?: boolean | undefined
}
export interface Constructor {
  new (color?: ColorInput, opts?: ConstructorOptions): Instance
  (color?: ColorInput, opts?: ConstructorOptions): Instance
  fromRatio(ratio?: ColorInputWithoutInstance, opts?: ConstructorOptions): Instance
  equals(color1?: ColorInput, color2?: ColorInput): boolean
  random(): Instance
  mix(color1: ColorInput, color2: ColorInput, amount?: number): Instance
  readability(color1: ColorInput, color2: ColorInput): number
  isReadable(color1: ColorInput, color2: ColorInput, wcag2?: WCAG2Options): boolean
  mostReadable(baseColor: ColorInput, colorList: ColorInput[], args?: MostReadableArgs): Instance
  names: Record<string, string>
  hexNames: Record<string, string>
}
export type Instance = TinyColor

type Value = string | number
type Three = [number, number, number]
interface Loose extends Partial<Record<'r' | 'g' | 'b' | 'h' | 's' | 'l' | 'v' | 'a', Value>> {
  format?: string
}

const names = /* @__PURE__ */ Object.fromEntries(
  /* @__PURE__ */ 'aliceblue f0f8ff antiquewhite faebd7 aqua 0ff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000 blanchedalmond ffebcd blue 00f blueviolet 8a2be2 brown a52a2a burlywood deb887 burntsienna ea7e5d cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 0ff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia f0f gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 789 lightslategrey 789 lightsteelblue b0c4de lightyellow ffffe0 lime 0f0 limegreen 32cd32 linen faf0e6 magenta f0f maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red f00 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white fff whitesmoke f5f5f5 yellow ff0 yellowgreen 9acd32'
    .match(/\w+ \w+/g)
    ?.map((pair) => pair.split(' ')) as [string, string][],
) as Record<string, string>
const hexNames = /* @__PURE__ */ Object.fromEntries(/* @__PURE__ */ Object.entries(names).map(([name, hex]) => [hex, name]))

const clamp = (value: number) => Math.min(1, Math.max(0, value))
/** From 0 to 1. The text '1.0' is all of it, and the text '1' is one. */
function part(value: Value | undefined, max: number): number {
  const text = typeof value === 'string' && value.includes('.') && Number.parseFloat(value) === 1 ? '100%' : value
  let number = Math.min(max, Math.max(0, Number.parseFloat(text as string)))
  if (typeof text === 'string' && text.includes('%')) number = Math.trunc(number * max) / 100
  return Math.abs(number - max) < 0.000001 ? 1 : (number % max) / max
}
const alphaOf = (value: unknown) => {
  const alpha = Number.parseFloat(value as string)
  return alpha >= 0 && alpha <= 1 ? alpha : 1
}
const percent = (value: Value | undefined) => ((value as number) <= 1 ? (value as number) * 100 + '%' : value)
const isUnit = (value: unknown) => /[-+]?\d*\.\d+%?|[-+]?\d+%?/.test(String(value))
const hex2 = (value: number) => Math.round(value).toString(16).padStart(2, '0')
const hexOf = (parts: number[], short?: boolean) => {
  const all = parts.map(hex2)
  return (short && all.every((two) => two[0] === two[1]) ? all.map((two) => two[0]) : all).join('')
}

/** The hue is the same in HSL and in HSV. */
function hueOf(r: number, g: number, b: number): [hue: number, max: number, min: number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const size = max - min
  const hue = !size ? 0 : max === r ? (g - b) / size + (g < b ? 6 : 0) : max === g ? (b - r) / size + 2 : (r - g) / size + 4
  return [hue / 6, max, min]
}
const parts = (color: TinyColor): Three => [part(color._r, 255), part(color._g, 255), part(color._b, 255)]
function toHsl(color: TinyColor): Three {
  const [hue, max, min] = hueOf(...parts(color))
  const light = (max + min) / 2
  const size = max - min
  return [hue, size ? size / (light > 0.5 ? 2 - max - min : max + min) : 0, light]
}
function toHsv(color: TinyColor): Three {
  const [hue, max, min] = hueOf(...parts(color))
  return [hue, max && (max - min) / max, max]
}
function fromHsl(hue: Value, saturation: Value | undefined, lightness: Value | undefined): Three {
  const h = part(hue, 360)
  const s = part(saturation, 100)
  const l = part(lightness, 100)
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const one = (turn: number) => {
    const t = turn < 0 ? turn + 1 : turn > 1 ? turn - 1 : turn
    return s === 0 ? l : t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p
  }
  return [one(h + 1 / 3) * 255, one(h) * 255, one(h - 1 / 3) * 255]
}
function fromHsv(hue: Value, saturation: Value | undefined, value: Value | undefined): Three {
  const h = part(hue, 360) * 6
  const s = part(saturation, 100)
  const v = part(value, 100)
  const i = Math.floor(h)
  const p = v * (1 - s)
  const q = v * (1 - (h - i) * s)
  const t = v * (1 - (1 - (h - i)) * s)
  const at = i % 6
  const pick = (list: number[]) => (list[at] as number) * 255
  return [pick([v, q, p, p, t, v]), pick([t, v, v, q, p, p]), pick([p, p, t, v, v, q])]
}
function readText(text: string): Loose | false {
  const color = text.trim().toLowerCase()
  const known = Object.hasOwn(names, color) ? names[color] : undefined
  if (color === 'transparent') return { r: 0, g: 0, b: 0, a: 0, format: 'name' }
  const found = /(rgb|hs[lv])(a?)[\s|(]+(.*)/s.exec(color)
  if (found && !known) {
    const [, kind = '', alpha, rest = ''] = found
    const unit = '([-+]?\\d*\\.\\d+%?|[-+]?\\d+%?)'
    const values = new RegExp('^' + Array(alpha ? 4 : 3).fill(unit).join('[,|\\s]+')).exec(rest)
    if (values) return { [kind[0] as string]: values[1], [kind[1] as string]: values[2], [kind[2] as string]: values[3], ...(alpha && { a: values[4] }) }
  }
  const [, hex = ''] = /^#?((?:[\da-f]{3,4}){1,2})$/.exec(known ?? color) ?? []
  if (!hex) return false
  const size = hex.length > 4 ? 2 : 1
  const at = (index: number) => Number.parseInt(hex.slice(index * size, (index + 1) * size).repeat(3 - size), 16)
  const alpha = hex.length === 4 * size
  return { r: at(0), g: at(1), b: at(2), ...(alpha && { a: at(3) / 255 }), format: known ? 'name' : alpha ? 'hex8' : 'hex' }
}

class TinyColor {
  /** @internal */ _r: number
  /** @internal */ _g: number
  /** @internal */ _b: number
  /** @internal */ _a: number
  /** @internal */ _roundA: number
  /** @internal */ _format: string | false
  /** @internal */ _ok = true
  /** @internal */ _originalInput: ColorInput
  /** @internal */ _gradientType: boolean | undefined

  constructor(input: ColorInput, options: ConstructorOptions) {
    const color = (typeof input === 'string' ? readText(input) : input) as Loose
    const { r, g, b, h, s, l, v } = color
    let format: string | false = false
    let rgb: Three = [0, 0, 0]
    if (isUnit(r) && isUnit(g) && isUnit(b)) {
      rgb = [part(r, 255) * 255, part(g, 255) * 255, part(b, 255) * 255]
      format = String(r).endsWith('%') ? 'prgb' : 'rgb'
    } else if (isUnit(h) && isUnit(s) && isUnit(v)) {
      rgb = fromHsv(h as Value, percent(s), percent(v))
      format = 'hsv'
    } else if (isUnit(h) && isUnit(s) && isUnit(l)) {
      rgb = fromHsl(h as Value, percent(s), percent(l))
      format = 'hsl'
    } else this._ok = false
    // Less than 1 is almost nothing, and it is not the 1 of 100%.
    const [red, green, blue] = rgb.map((one) => (one < 1 ? Math.round(one) : Math.min(255, one))) as Three
    this._originalInput = input
    this._r = red
    this._g = green
    this._b = blue
    this._a = alphaOf(color.a)
    this._roundA = Math.round(100 * this._a) / 100
    this._format = options.format || color.format || format
    this._gradientType = options.gradientType
  }
  isDark(): boolean {
    return this.getBrightness() < 128
  }
  isLight(): boolean {
    return !this.isDark()
  }
  isValid(): boolean {
    return this._ok
  }
  getOriginalInput(): ColorInput {
    return this._originalInput
  }
  getFormat(): string {
    return this._format as string
  }
  getAlpha(): number {
    return this._a
  }
  getBrightness(): number {
    const { r, g, b } = this.toRgb()
    return (r * 299 + g * 587 + b * 114) / 1000
  }
  getLuminance(): number {
    const { r, g, b } = this.toRgb()
    const light = (value: number) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4)
    return 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b)
  }
  setAlpha(alpha: number): this {
    this._a = alphaOf(alpha)
    this._roundA = Math.round(100 * this._a) / 100
    return this
  }
  toHsv(): ColorFormats.HSVA {
    const [h, s, v] = toHsv(this)
    return { h: h * 360, s, v, a: this._a }
  }
  toHsl(): ColorFormats.HSLA {
    const [h, s, l] = toHsl(this)
    return { h: h * 360, s, l, a: this._a }
  }
  private write(name: string, values: (number | string)[]): string {
    return this._a === 1 ? `${name}(${values.join(', ')})` : `${name}a(${values.join(', ')}, ${this._roundA})`
  }
  toHsvString(): string {
    const [h, s, v] = toHsv(this)
    return this.write('hsv', [Math.round(h * 360), Math.round(s * 100) + '%', Math.round(v * 100) + '%'])
  }
  toHslString(): string {
    const [h, s, l] = toHsl(this)
    return this.write('hsl', [Math.round(h * 360), Math.round(s * 100) + '%', Math.round(l * 100) + '%'])
  }
  toHex(allow3Char?: boolean): string {
    return hexOf([this._r, this._g, this._b], allow3Char)
  }
  toHexString(allow3Char?: boolean): string {
    return '#' + this.toHex(allow3Char)
  }
  toHex8(allow4Char?: boolean): string {
    return hexOf([this._r, this._g, this._b, this._a * 255], allow4Char)
  }
  toHex8String(allow4Char?: boolean): string {
    return '#' + this.toHex8(allow4Char)
  }
  toRgb(): ColorFormats.RGBA {
    return { r: Math.round(this._r), g: Math.round(this._g), b: Math.round(this._b), a: this._a }
  }
  toRgbString(): string {
    const { r, g, b } = this.toRgb()
    return this.write('rgb', [r, g, b])
  }
  toPercentageRgb(): ColorFormats.PRGBA {
    const [r, g, b] = parts(this).map((value) => Math.round(value * 100) + '%') as [string, string, string]
    return { r, g, b, a: this._a }
  }
  toPercentageRgbString(): string {
    const { r, g, b } = this.toPercentageRgb()
    return this.write('rgb', [r, g, b])
  }
  toName(): string | false {
    if (this._a === 0) return 'transparent'
    return this._a === 1 && (hexNames[this.toHex(true)] ?? false)
  }
  toFilter(secondColor?: ColorInput): string {
    const code = (color: TinyColor) => '#' + hexOf([color._a * 255, color._r, color._g, color._b])
    return `progid:DXImageTransform.Microsoft.gradient(${this._gradientType ? 'GradientType = 1, ' : ''}startColorstr=${code(this)},endColorstr=${code(secondColor ? tinycolor(secondColor) : this)})`
  }
  toString(format?: 'rgb' | 'prgb' | 'hex' | 'hex6' | 'hex3' | 'hex4' | 'hex8' | 'name' | 'hsl' | 'hsv'): string {
    const kind = format || this._format
    // These do not have a place for the transparency.
    if (!format && this._a < 1 && /^(hex\d?|name)$/.test(kind as string)) return kind === 'name' && this._a === 0 ? 'transparent' : this.toRgbString()
    if (kind === 'rgb') return this.toRgbString()
    if (kind === 'prgb') return this.toPercentageRgbString()
    if (kind === 'hex3') return this.toHexString(true)
    if (kind === 'hex4' || kind === 'hex8') return this.toHex8String(kind === 'hex4')
    if (kind === 'hsl') return this.toHslString()
    if (kind === 'hsv') return this.toHsvString()
    return (kind === 'name' && this.toName()) || this.toHexString()
  }
  clone(): Instance {
    return tinycolor(this.toString())
  }
  private become(color: ColorInput): this {
    const { _r, _g, _b, _a } = tinycolor(color)
    Object.assign(this, { _r, _g, _b })
    return this.setAlpha(_a)
  }
  private more(name: 's' | 'l', amount: number): this {
    const hsl = this.toHsl()
    hsl[name] = clamp(hsl[name] + amount / 100)
    return this.become(hsl)
  }
  lighten(amount?: number): this {
    return this.more('l', amountOf(amount))
  }
  darken(amount?: number): this {
    return this.more('l', -amountOf(amount))
  }
  saturate(amount?: number): this {
    return this.more('s', amountOf(amount))
  }
  desaturate(amount?: number): this {
    return this.more('s', -amountOf(amount))
  }
  greyscale(): this {
    return this.desaturate(100)
  }
  brighten(amount?: number): this {
    const { r, g, b, a } = this.toRgb()
    const add = Math.round(255 * -(amountOf(amount) / 100))
    const one = (value: number) => Math.max(0, Math.min(255, value - add))
    return this.become({ r: one(r), g: one(g), b: one(b), a })
  }
  spin(amount: number): this {
    const hsl = this.toHsl()
    const hue = (hsl.h + amount) % 360
    return this.become({ ...hsl, h: hue < 0 ? 360 + hue : hue })
  }
  private turned(degrees: number): Instance {
    const { h, s, l } = this.toHsl()
    return tinycolor({ h: (h + degrees) % 360, s, l })
  }
  complement(): Instance {
    const hsl = this.toHsl()
    return tinycolor({ ...hsl, h: (hsl.h + 180) % 360 })
  }
  splitcomplement(): [Instance, Instance, Instance] {
    return [this, this.turned(72), this.turned(216)]
  }
  triad(): [Instance, Instance, Instance] {
    return [this, this.turned(120), this.turned(240)]
  }
  tetrad(): [Instance, Instance, Instance, Instance] {
    return [this, this.turned(90), this.turned(180), this.turned(270)]
  }
  analogous(results?: number, slices?: number): Instance[] {
    const step = 360 / (slices || 30)
    const hsl = this.toHsl()
    const list: Instance[] = [this]
    let left = results || 6
    hsl.h = (hsl.h - ((step * left) >> 1) + 720) % 360
    while (--left) {
      hsl.h = (hsl.h + step) % 360
      list.push(tinycolor(hsl))
    }
    return list
  }
  monochromatic(results?: number): Instance[] {
    const count = results || 6
    const { h, s, v } = this.toHsv()
    let light = v
    return Array.from({ length: count }, () => {
      const color = tinycolor({ h, s, v: light })
      light = (light + 1 / count) % 1
      return color
    })
  }
}
const amountOf = (amount: number | undefined, normal = 10) => (amount === 0 ? 0 : amount || normal)

function create(color?: ColorInput, options?: ConstructorOptions): Instance {
  return color instanceof TinyColor ? color : new TinyColor(color || '', options || {})
}
const helpers = {
  /** The numbers go from 0 to 1. */
  fromRatio(ratio?: ColorInputWithoutInstance, options?: ConstructorOptions): Instance {
    if (!ratio || typeof ratio !== 'object') return tinycolor(ratio, options)
    return tinycolor(Object.fromEntries(Object.entries(ratio).map(([name, value]) => [name, name === 'a' ? value : percent(value)])) as unknown as ColorInput, options)
  },
  equals(color1?: ColorInput, color2?: ColorInput): boolean {
    return !!color1 && !!color2 && tinycolor(color1).toRgbString() === tinycolor(color2).toRgbString()
  },
  random(): Instance {
    return helpers.fromRatio({ r: Math.random(), g: Math.random(), b: Math.random() })
  },
  mix(color1: ColorInput, color2: ColorInput, amount?: number): Instance {
    const one = tinycolor(color1).toRgb()
    const two = tinycolor(color2).toRgb()
    const between = (name: 'r' | 'g' | 'b' | 'a') => (two[name] - one[name]) * (amountOf(amount, 50) / 100) + one[name]
    return tinycolor({ r: between('r'), g: between('g'), b: between('b'), a: between('a') })
  },
  /** The contrast of the accessibility rules, from 1 to 21. */
  readability(color1: ColorInput, color2: ColorInput): number {
    const one = tinycolor(color1).getLuminance()
    const two = tinycolor(color2).getLuminance()
    return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05)
  },
  isReadable(color1: ColorInput, color2: ColorInput, options?: WCAG2Options): boolean {
    const strict = options?.level?.toUpperCase() === 'AAA'
    const large = options?.size?.toLowerCase() === 'large'
    return helpers.readability(color1, color2) >= (strict ? (large ? 4.5 : 7) : large ? 3 : 4.5)
  },
  mostReadable(baseColor: ColorInput, colorList: ColorInput[], options: MostReadableArgs = {}): Instance {
    let best: Instance | null = null
    let most = 0
    for (const color of colorList) {
      const contrast = helpers.readability(baseColor, color)
      if (contrast > most) {
        most = contrast
        best = tinycolor(color)
      }
    }
    return helpers.isReadable(baseColor, best as unknown as ColorInput, options) || !options.includeFallbackColors ? (best as unknown as Instance) : helpers.mostReadable(baseColor, ['#fff', '#000'], { ...options, includeFallbackColors: false })
  },
  names,
  hexNames,
}
const tinycolor = /* @__PURE__ */ Object.assign(create, helpers, { prototype: TinyColor.prototype }) as unknown as Constructor
export default tinycolor
