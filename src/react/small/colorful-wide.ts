// The colors of the OKLCH and OKLab pickers: their math, and the gradients that draw them. Of the react-colorful package.
// Inside they are Okhsv, a hue with a saturation and a value like HSV, but built on OKLab, so that both look even
// (https://bottosson.github.io/posts/colorpicker/). It uses the exact gamut of the screen, sRGB or Display P3.
export type ColorGamut = 'srgb' | 'p3'
export interface Okhsva {
  h: number
  s: number
  v: number
  a: number
}
type Pair = [number, number]
/** The four numbers of a + bx + cx² + dx³. */
type Cubic = number[]

export const clamp = (value: number, min = 0, max = 1): number => Math.min(Math.max(value, min), max)
export const round = (value: number, digits = 0): number => {
  const base = 10 ** digits
  return Math.round(base * value) / base
}
export function parseHue(value: string | number, unit = 'deg'): number {
  const name = unit.toLowerCase()
  const hue = Number(value) * (name === 'grad' ? 0.9 : name === 'turn' ? 360 : name === 'rad' ? 360 / (Math.PI * 2) : 1)
  // 360 stays: it is the right end of the slider.
  return hue < 0 || hue > 360 ? ((hue % 360) + 360) % 360 : hue
}

const radian = 0.017453292519943295
const toLms = [[0.3963377773761749, 0.2158037573099136], [-0.1055613458156586, -0.0638541728258133], [-0.0894841775298119, -1.2914855480194092]] as const
type Row = readonly [number, number, number]
const toRgb: readonly Row[] = [[4.076741636075958, -3.3077115392580616, 0.2309699031821043], [-1.2684379732850317, 2.6097573492876887, -0.3413193760026573], [-0.0041960761386756, -0.7034186179359363, 1.7076146940746117]]
const toP3: readonly Row[] = [[0.8224619687143625, 0.17753803128563805, 0], [0.03319419885096158, 0.9668058011490385, 0], [0.017082630721120033, 0.07239744066396339, 0.9105199286149165]]
/** More than the saturation of any color of P3. */
const limit = 2

const at = ([a, b, c, d]: Cubic, x: number) => a! + x * (b! + x * (c! + x * d!))
const mix = (matrix: readonly Row[], [x, y, z]: number[][]) => matrix.map(([u, v, w]) => x!.map((_, i) => u * x![i]! + v * y![i]! + w * z![i]!))
const inGamut = (rgb: number[][], gamut: ColorGamut) => (gamut === 'p3' ? mix(toP3, rgb) : rgb)

/** From white to a hue, each channel of the light is a cubic of the saturation. */
function channels(h: number, gamut: ColorGamut): Cubic[] {
  const cos = Math.cos(h * radian)
  const sin = Math.sin(h * radian)
  const lms = toLms.map(([u, v]) => {
    const k = u * cos + v * sin
    return [1, 3 * k, 3 * k * k, k * k * k]
  })
  return inGamut(mix(toRgb, lms), gamut)
}
/** How far a color is out of the gamut, as a part of its brightest channel. */
function outBy(rgb: Cubic[], s: number) {
  const values = rgb.map((channel) => at(channel, s))
  const worst = -Math.min(...values) / Math.max(...values)
  return worst > 1e-9 ? worst : 0
}
/** Where a cubic turns up or down. */
function turns([, b, c, d]: Cubic): number[] {
  if (Math.abs(d!) < 1e-12) return Math.abs(c!) < 1e-12 ? [] : [-b! / (2 * c!)]
  const inside = c! * c! - 3 * b! * d!
  if (inside <= 0) return []
  const root = Math.sqrt(inside)
  return [(-c! - root) / (3 * d!), (-c! + root) / (3 * d!)].sort((x, y) => x - y)
}
/** The saturation where a channel first goes below 0. */
function leaves(rgb: Cubic[], from = 0): number {
  let edge = limit
  for (const channel of rgb) {
    const outside = (x: number) => at(channel, x) < 0
    const bounds = [from, ...turns(channel).filter((x) => x > from && x < edge), edge]
    const index = bounds.findIndex(outside)
    if (index === 0) edge = from
    else if (index > 0) {
      let low = bounds[index - 1]!
      let high = bounds[index]!
      for (let step = 0; step < 40; step++) {
        const middle = (low + high) / 2
        if (outside(middle)) high = middle
        else low = middle
      }
      edge = low
    }
  }
  return edge
}
/**
 * The saturation of the most vivid color of a hue: where it leaves the gamut. Next to the blue of sRGB it leaves the
 * gamut for a very short part and comes back. To stop there would make #0000ff impossible, so it goes over that part,
 * little by little, so that the color never jumps.
 */
function vividSaturation(h: number, gamut: ColorGamut): number {
  const rgb = channels(h, gamut)
  const exit = leaves(rgb)
  const channel = rgb.reduce((a, b) => (at(b, exit) < at(a, exit) ? b : a))
  const [bottom] = turns(channel).filter((x) => x > exit && x < limit)
  if (bottom === undefined) return exit
  const peak = outBy(rgb, bottom)
  let end = bottom
  while (end < limit && outBy(rgb, end) <= peak) end += 0.005
  let low = bottom
  let high = Math.min(end, limit)
  for (let step = 0; step < 60; step++) {
    const a = low + 0.381966 * (high - low)
    const b = high - 0.381966 * (high - low)
    if (outBy(rgb, a) < outBy(rgb, b)) high = b
    else low = a
  }
  const back = (low + high) / 2
  const least = outBy(rgb, back)
  if (!least) return leaves(rgb, back)
  return exit + (back - exit) * clamp(1.5 - (2 * least) / peak) * clamp(2 - peak / 1e-3)
}

// A picker asks for thousands of colors of one hue, so the last one of each gamut stays.
const vivid: Partial<Record<ColorGamut, { hue: number; color: Pair }>> = {}
/** The lightness and the chroma of the most vivid color of a hue. */
function vividOf(h: number, gamut: ColorGamut): Pair {
  const last = vivid[gamut]
  if (last && last.hue === h) return last.color
  const s = vividSaturation(h, gamut)
  const l = Math.cbrt(1 / Math.max(...channels(h, gamut).map((channel) => at(channel, s))))
  const color: Pair = [l, l * s]
  vivid[gamut] = { hue: h, color }
  return color
}

const k1 = 0.206
const k3 = 1.206 / 1.03
/** The lightness of OKLab as the eye sees it in the dark, and back. */
const toe = (x: number) => 0.5 * (k3 * x - k1 + Math.sqrt((k3 * x - k1) * (k3 * x - k1) + 0.12 * k3 * x))
const toeBack = (x: number) => (x * x + k1 * x) / (k3 * (x + 0.03))
/** The sides of the triangle of a hue: white, the vivid color, black. */
function triangle(h: number, gamut: ColorGamut) {
  const [l, c] = vividOf(h, gamut)
  return { side: c / (1 - l), k: 1 - (0.5 * l) / c }
}
function topScale(h: number, lv: number, cv: number, gamut: ColorGamut) {
  const l = toeBack(lv)
  const c = (cv * l) / lv
  const a = c * Math.cos(h * radian)
  const b = c * Math.sin(h * radian)
  const rgb = inGamut(mix(toRgb, toLms.map(([u, v]) => [(l + u * a + v * b) ** 3])), gamut)
  return Math.cbrt(1 / Math.max(rgb[0]![0]!, rgb[1]![0]!, rgb[2]![0]!, 0))
}
/** Okhsv to the lightness and the chroma of OKLCH. */
export function toOklch(h: number, s: number, v: number, gamut: ColorGamut): Pair {
  const { side, k } = triangle(h, gamut)
  const d = 0.5 + side - side * k * s
  const lv = 1 - (s * 0.5) / d
  const cv = (s * side * 0.5) / d
  const l = toeBack(v * lv)
  const scale = topScale(h, lv, cv, gamut)
  return [l * scale, ((l * cv) / lv) * scale]
}
/** The lightness and the chroma of OKLCH to the saturation and the value of Okhsv. */
function fromOklch(l: number, c: number, h: number, gamut: ColorGamut): Pair {
  if (l <= 0) return [0, 0]
  if (c <= 0) return [0, toe(l)]
  const { side, k } = triangle(h, gamut)
  const t = side / (c + l * side)
  const lv = t * l
  const cv = t * c
  return [((0.5 + side) * cv) / (side * 0.5 + side * k * cv), toe(l / topScale(h, lv, cv, gamut)) / lv]
}
/** The highest chroma of a hue at a lightness. */
function edgeChroma(l: number, h: number, gamut: ColorGamut): number {
  const [vividL, vividC] = vividOf(h, gamut)
  if (l <= vividL) return (l * vividC) / vividL
  let low = 0
  let high = 1
  for (let step = 0; step < 30; step++) {
    const middle = (low + high) / 2
    if (toOklch(h, middle, 1, gamut)[0] > l) low = middle
    else high = middle
  }
  return toOklch(h, low, 1, gamut)[1]
}

const alphaText = (a: number | undefined) => (a === undefined ? '' : ` / ${round(a, 3)}`)
export const oklchText = (l: number, c: number, h: number, a?: number): string => `oklch(${round(l, 5)} ${round(c, 5)} ${round(h, 3)}${alphaText(a)})`
export const oklabText = (l: number, a: number, b: number, alpha?: number): string => `oklab(${round(l, 5)} ${round(a, 5)} ${round(b, 5)}${alphaText(alpha)})`

interface Oklcha {
  l: number
  c: number
  h: number
  a: number
}
interface Oklaba {
  l: number
  a: number
  b: number
  alpha: number
}
/** What a color cannot tell stays as it was: the saturation of black, and the 360° of the slider, written as 0°. */
export function oklchaIn(color: Oklcha, gamut: ColorGamut, before?: Okhsva): Okhsva {
  const l = clamp(color.l || 0)
  const hue = parseHue(color.h) || 0
  const c = Math.min(Math.max(0, color.c || 0), edgeChroma(l, hue, gamut))
  const [s, v] = fromOklch(l, c, hue, gamut)
  const h = before && round(before.h, 2) % 360 === hue % 360 ? before.h : hue
  return { h, s: v ? clamp(s) : before ? before.s : 0, v: clamp(v), a: color.a }
}
/** The numbers are the ones that will be written, and the color is still in the gamut with them. */
export function oklchaOut({ h, s, v, a }: Okhsva, gamut: ColorGamut): Oklcha {
  const hue = round(h, 2)
  const [l, c] = toOklch(hue, s, v, gamut)
  const lightness = round(l, 4)
  const edge = Math.floor(edgeChroma(lightness, hue, gamut) * 1e5) / 1e5
  return { l: lightness, c: lightness ? Math.min(round(c, 5), edge) : 0, h: hue % 360, a: round(a, 2) }
}
export function oklabaIn({ l, a, b, alpha }: Oklaba, gamut: ColorGamut, before?: Okhsva): Okhsva {
  const x = a || 0
  const y = b || 0
  const c = Math.hypot(x, y)
  let h = Math.atan2(y, x) / radian
  // A grey has no hue, and the rounding of a and b turns the hue a little.
  if (before && Math.abs(((((h - before.h) % 360) + 540) % 360) - 180) * radian * c <= 1e-5) h = before.h
  return oklchaIn({ l, c, h, a: alpha }, gamut, before)
}
export function oklabaOut({ h, s, v, a: alpha }: Okhsva, gamut: ColorGamut): Oklaba {
  const [l, c] = toOklch(h, s, v, gamut)
  const lightness = round(l, 4)
  const axes = (chroma: number): Pair => [round(chroma * Math.cos(h * radian), 5), round(chroma * Math.sin(h * radian), 5)]
  const past = ([a, b]: Pair) => {
    const [s, v] = fromOklch(lightness, Math.hypot(a, b), Math.atan2(b, a) / radian, gamut)
    return s > 1 + 1e-9 || v > 1 + 1e-9
  }
  let chroma = lightness ? c : 0
  while (chroma > 0 && past(axes(chroma))) chroma -= 1e-5
  const [a, b] = axes(chroma)
  // + 0 makes 0 of -0.
  return { l: lightness, a: a + 0, b: b + 0, alpha: round(alpha, 2) }
}

interface Part {
  value: number
  unit: string | undefined
}
/** The parts of name(x y z) or name(x y z / alpha). `units` are the units of x, y and z. */
function partsOf(name: string, text: string, units: [string, string, string]): [Part, Part, Part, Part?] | undefined {
  const part = (units: string) => `(none(?![%a-z])|[-+]?(?:\\d+\\.|\\.)?\\d+(?:e[-+]?\\d+)?)(${units})?`
  const [x, y, z] = units.map(part)
  const found = new RegExp(`${name}\\(\\s*${x}\\s+${y}\\s+${z}\\s*(?:/\\s*${part('%')}\\s*)?\\)`, 'i').exec(text)
  if (!found) return
  const read = (index: number): Part => ({ value: Number(found[index]) || 0, unit: found[index + 1] })
  return found[7] === undefined ? [read(1), read(3), read(5)] : [read(1), read(3), read(5), read(7)]
}
const share = ({ value, unit }: Part, whole = 1) => (unit === '%' ? (value * whole) / 100 : value)
export function oklchaOf(text: string): Oklcha {
  const parts = partsOf('oklch', text, ['%', '%', 'deg|rad|grad|turn'])
  if (!parts) return { l: 0, c: 0, h: 0, a: 1 }
  const [l, c, h, a] = parts
  return { l: clamp(share(l)), c: Math.max(0, share(c, 0.4)), h: parseHue(h.value, h.unit) || 0, a: a ? clamp(share(a)) : 1 }
}
export function oklabaOf(text: string): Oklaba {
  const parts = partsOf('oklab', text, ['%', '%', '%'])
  if (!parts) return { l: 0, a: 0, b: 0, alpha: 1 }
  const [l, a, b, alpha] = parts
  return { l: clamp(share(l)), a: share(a, 0.4), b: share(b, 0.4), alpha: alpha ? clamp(share(alpha)) : 1 }
}

const between = (a: number, b: number, t: number) => a + t * (b - a)
const percent = (t: number) => `${round(t * 100, 3)}%`
/** Cuts 0 to 1 in parts, until each one is a straight line. A gradient has one stop at each cut. */
function cut(value: (t: number) => number[], tolerance: number): [number[], number[][]] {
  const points = [0]
  const values = [value(0)]
  const split = (t0: number, v0: number[], t1: number, v1: number[], depth: number) => {
    const bent = () =>
      [0.25, 0.5, 0.75].some((t) => {
        const real = value(between(t0, t1, t))
        return Math.hypot(...real.map((x, i) => between(v0[i]!, v1[i]!, t) - x)) > tolerance
      })
    if (depth < 4 || (depth < 14 && bent())) {
      const middle = (t0 + t1) / 2
      const color = value(middle)
      split(t0, v0, middle, color, depth + 1)
      split(middle, color, t1, v1, depth + 1)
    } else {
      points.push(t1)
      values.push(v1)
    }
  }
  split(0, values[0]!, 1, value(1), 0)
  return [points, values]
}

export interface Layer {
  background: string
  mask?: string
}
/** The square changes in two directions and a gradient in one: it is one column for each of these, and each covers the one before. */
const columns = [0, 0.2, 0.5, 0.77, 0.91, 0.98, 1]
const drawn: Partial<Record<ColorGamut, { hue: number; layers: Layer[] }>> = {}
export function squareLayers(h: number, gamut: ColorGamut): Layer[] {
  const last = drawn[gamut]
  if (last && last.hue === h) return last.layers
  const layers = columns.map((s, index): Layer => {
    const [ys, colors] = cut((y) => toOklch(h, s, 1 - y, gamut), 0.001)
    const background = `linear-gradient(to bottom in oklab, ${ys.map((y, i) => `${oklchText(colors[i]![0]!, colors[i]![1]!, h)} ${percent(y)}`).join(', ')})`
    return index ? { background, mask: `linear-gradient(to right, transparent ${percent(columns[index - 1]!)}, #000 ${percent(s)})` } : { background }
  })
  drawn[gamut] = { hue: h, layers }
  return layers
}

const lights: Partial<Record<ColorGamut, number[]>> = {}
/**
 * The color of a hue on the bar. The lightness of the vivid colors changes too fast at red, green and blue, so it is
 * the mean of the ones around it, and the chroma is the highest with that lightness.
 */
export function hueColor(h: number, gamut: ColorGamut): Pair {
  let table = lights[gamut]
  if (!table) {
    const all = Array.from({ length: 90 }, (_, i) => vividOf(i * 4, gamut)[0])
    table = lights[gamut] = all.map((_, i) => {
      let sum = 0
      for (let j = -7; j <= 7; j++) sum += all[(i + j + 90) % 90]! * (8 - Math.abs(j))
      return sum / 64
    })
  }
  const t = (((h % 360) + 360) % 360) / 4
  const index = Math.floor(t)
  const l = between(table[index]!, table[(index + 1) % 90]!, t - index)
  return [l, edgeChroma(l, h, gamut)]
}
const bars: Partial<Record<ColorGamut, string>> = {}
export function hueGradient(gamut: ColorGamut): string {
  const last = bars[gamut]
  if (last) return last
  const [points, colors] = cut((t) => {
    const h = t * 360
    const [l, c] = hueColor(h, gamut)
    return [l, c * Math.cos(h * radian), c * Math.sin(h * radian)]
  }, 0.003)
  const stops = points.map((t, i) => `oklab(${colors[i]!.map((v) => round(v, 5)).join(' ')}) ${percent(t)}`)
  const bar = `linear-gradient(to right in oklab, ${stops.join(', ')})`
  bars[gamut] = bar
  return bar
}
