// The color pickers of the react-colorful package, for each way of writing a color.
import { type ChangeEvent, type CSSProperties, createElement, type FocusEvent, Fragment, type HTMLAttributes, type InputHTMLAttributes, type KeyboardEvent, memo, type MouseEvent as ReactMouse, type ReactElement, type ReactNode, type TouchEvent as ReactTouch, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type ColorGamut, clamp, hueColor, hueGradient, type Okhsva, oklabaIn, oklabaOf, oklabaOut, oklabText, oklchaIn, oklchaOf, oklchaOut, oklchText, parseHue, round, squareLayers, toOklch } from './colorful-wide.js'

export interface RgbColor {
  r: number
  g: number
  b: number
}
export interface RgbaColor extends RgbColor {
  a: number
}
export interface HslColor {
  h: number
  s: number
  l: number
}
export interface HslaColor extends HslColor {
  a: number
}
export interface HsvColor {
  h: number
  s: number
  v: number
}
export interface HsvaColor extends HsvColor {
  a: number
}
export interface OklchColor {
  /** Lightness, 0 to 1 */
  l: number
  /** Chroma, 0 to about 0.37 */
  c: number
  /** Hue in degrees, 0 to 360 */
  h: number
}
export interface OklchaColor extends OklchColor {
  a: number
}
export interface OklabColor {
  /** Lightness, 0 to 1 */
  l: number
  /** Green (below 0) to red (above 0), about -0.4 to 0.4 */
  a: number
  /** Blue (below 0) to yellow (above 0), about -0.4 to 0.4 */
  b: number
}
/** `a` is already one of the axes, so the transparency is `alpha`. */
export interface OklabaColor extends OklabColor {
  alpha: number
}

interface ColorPickerBaseProps<T> extends Omit<HTMLAttributes<HTMLDivElement>, 'color' | 'onChange' | 'onChangeCapture'> {
  color: T
  onChange: (newColor: T) => void
  /** When the person lets the color go. */
  onChangeEnd?: (newColor: T) => void
}
interface GamutPickerProps<T> extends Partial<ColorPickerBaseProps<T>> {
  /** The colors that the picker offers: 'srgb' (the usual) or 'p3'. */
  gamut?: ColorGamut
}
type Picker<T> = (props: Partial<ColorPickerBaseProps<T>>) => ReactElement
type GamutPicker<T> = (props: GamutPickerProps<T>) => ReactElement

/** How a picker reads and writes its colors. */
interface Model<T, I> {
  start: T
  into: (color: T) => I
  out: (inside: I) => T
  same: (a: T, b: T) => boolean
}
interface WideModel<T> {
  start: T
  into: (color: T, gamut: ColorGamut, before?: Okhsva) => Okhsva
  out: (inside: Okhsva, gamut: ColorGamut) => T
  same: (a: T, b: T) => boolean
}

const names = (...list: (string | undefined)[]) => list.filter(Boolean).join(' ')
/** A function that is always the same one, and calls the last one it got. */
function useSteady<T>(handler: ((value: T) => void) | undefined): (value: T) => void {
  const last = useRef(handler)
  last.current = handler
  return useRef((value: T) => last.current?.(value)).current
}
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect

const css = `.react-colorful{position:relative;display:flex;flex-direction:column;width:200px;height:200px;-webkit-user-select:none;user-select:none;cursor:default}.react-colorful__saturation{position:relative;flex-grow:1;border-color:transparent;border-bottom:12px solid #000;border-radius:8px 8px 0 0;background-image:linear-gradient(0deg,#000,transparent),linear-gradient(90deg,#fff,hsla(0,0%,100%,0))}.react-colorful__alpha-gradient,.react-colorful__pointer-fill{content:"";position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;border-radius:inherit}.react-colorful__alpha-gradient,.react-colorful__saturation{box-shadow:inset 0 0 0 1px rgba(0,0,0,.05)}.react-colorful__alpha,.react-colorful__hue{position:relative;height:24px}.react-colorful__hue{background:linear-gradient(90deg,red 0,#ff0 17%,#0f0 33%,#0ff 50%,#00f 67%,#f0f 83%,red)}.react-colorful__last-control{border-radius:0 0 8px 8px}.react-colorful__interactive{position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;outline:none;touch-action:none}.react-colorful__pointer{position:absolute;z-index:1;box-sizing:border-box;width:28px;height:28px;transform:translate(-50%,-50%);background-color:#fff;border:2px solid #fff;border-radius:50%;box-shadow:0 2px 4px rgba(0,0,0,.2)}.react-colorful__interactive:focus .react-colorful__pointer{transform:translate(-50%,-50%) scale(1.1)}.react-colorful__alpha,.react-colorful__alpha-pointer{background-color:#fff;background-image:url('data:image/svg+xml;charset=utf-8,<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill-opacity=".05"><path d="M8 0h8v8H8zM0 8h8v8H0z"/></svg>')}.react-colorful__saturation-pointer{z-index:3}.react-colorful__hue-pointer{z-index:2}`
let nonce: string | undefined
/** The number that a page with a Content-Security-Policy asks of the CSS. Without it, it is the one of the scripts of the page. */
export const setNonce = (hash: string): void => {
  nonce = hash
}
const sheets = /* @__PURE__ */ new WeakMap<Node, HTMLStyleElement>()
/** The CSS goes to the page, or to the shadow root or the frame where the picker is. */
function useSheet(ref: RefObject<HTMLElement | null>): void {
  useLayout(() => {
    const node = ref.current
    if (!node) return
    const above = node.getRootNode()
    const root = 'head' in above || 'host' in above ? (above as Document | ShadowRoot) : node.ownerDocument
    if (sheets.get(root)?.isConnected) return
    const place = 'head' in root ? root.head || root.documentElement : root
    const sheet = place.ownerDocument.createElement('style')
    sheet.textContent = css
    const number = nonce || document.querySelector<HTMLElement>('script[nonce]')?.nonce
    if (number) sheet.setAttribute('nonce', number)
    sheets.set(root, sheet)
    place.append(sheet)
  }, [])
}

interface Move {
  left: number
  top: number
}
type Pointing = MouseEvent | TouchEvent
const isTouch = (event: Pointing): event is TouchEvent => 'touches' in event
const windowOf = (node: Element | null) => node?.ownerDocument.defaultView || self
function placeOf(node: Element, event: Pointing, finger: number | null): Move {
  const box = node.getBoundingClientRect()
  const point = isTouch(event) ? ([...event.touches].find((touch) => touch.identifier === finger) ?? event.touches[0]!) : event
  const view = windowOf(node)
  return { left: clamp((point.pageX - (box.left + view.pageXOffset)) / box.width), top: clamp((point.pageY - (box.top + view.pageYOffset)) / box.height) }
}

interface AreaProps extends HTMLAttributes<HTMLDivElement> {
  onMove: (to: Move) => void
  onKey: (by: Move) => void
  onEnd: () => void
}
/** Where the person moves the pointer, with the mouse, the finger or the arrows. */
const Area = /* @__PURE__ */ memo(({ onMove, onKey, onEnd, ...rest }: AreaProps) => {
  const ref = useRef<HTMLDivElement>(null)
  const move = useSteady(onMove)
  const press = useSteady(onKey)
  const end = useSteady<void>(onEnd)
  const [start, down, up, listen] = useMemo(() => {
    let finger: number | null = null
    // The browser sends events of the mouse just after a touch. They do not count.
    let byTouch = false
    let lastTouch = 0
    const listen = (on?: boolean) => {
      const view = windowOf(ref.current)
      const change = on ? view.addEventListener : view.removeEventListener
      change(byTouch ? 'touchmove' : 'mousemove', moving as EventListener)
      change(byTouch ? 'touchend' : 'mouseup', stop)
      if (byTouch) change('touchcancel', stop)
    }
    const stop = () => {
      if (byTouch) lastTouch = Date.now()
      listen(false)
      end()
    }
    const moving = (event: Pointing) => {
      if (isTouch(event)) lastTouch = Date.now()
      else event.preventDefault()
      // The button may have been let go out of the window, where no event comes.
      if ((isTouch(event) ? event.touches.length > 0 : event.buttons > 0) && ref.current) move(placeOf(ref.current, event, finger))
      else {
        listen(false)
        end()
      }
    }
    const start = ({ nativeEvent: event }: ReactMouse | ReactTouch) => {
      const node = ref.current
      if (!node || (!isTouch(event) && (event.button || Date.now() - lastTouch < 800))) return
      if (!isTouch(event)) event.preventDefault()
      listen(false)
      byTouch = isTouch(event)
      if (isTouch(event)) {
        lastTouch = Date.now()
        const [touch] = event.changedTouches ?? []
        if (touch) finger = touch.identifier
      }
      node.focus()
      listen(true)
      move(placeOf(node, event, finger))
    }
    const code = (event: KeyboardEvent) => event.which || event.keyCode
    const down = (event: KeyboardEvent) => {
      const key = code(event)
      if (key < 37 || key > 40) return
      event.preventDefault()
      press({ left: key === 39 ? 0.05 : key === 37 ? -0.05 : 0, top: key === 40 ? 0.05 : key === 38 ? -0.05 : 0 })
    }
    const up = (event: KeyboardEvent) => {
      const key = code(event)
      if (key >= 37 && key <= 40) end()
    }
    return [start, down, up, listen] as const
  }, [move, press, end])
  useEffect(() => () => listen(false), [listen])
  return createElement('div', { ...rest, onTouchStart: start, onMouseDown: start, className: 'react-colorful__interactive', ref, onKeyDown: down, onKeyUp: up, tabIndex: 0, role: 'slider' })
})

const Pointer = ({ kind, color, left, top = 0.5 }: { kind: string; color: string; left: number; top?: number }) =>
  createElement('div', { className: `react-colorful__pointer react-colorful__${kind}-pointer`, style: { top: `${top * 100}%`, left: `${left * 100}%` } }, createElement('div', { className: 'react-colorful__pointer-fill', style: { backgroundColor: color } }))

/** What a picker holds. The first is the color, the second changes a part of it, and the third is the end of the change. */
function useColor<T, I extends object>(model: Model<T, I>, color: T, onChange: ((color: T) => void) | undefined, onChangeEnd: ((color: T) => void) | undefined): [I, (part: Partial<I>) => void, () => void] {
  const changed = useSteady(onChange)
  const ended = useSteady(onChangeEnd)
  const [inside, setInside] = useState<I>(() => model.into(color))
  const sent = useRef({ color, inside, model })
  const owes = useRef(false)
  // The color of the last event, which `inside` gets only in the next render.
  const latest = useRef(inside)
  const given = useRef(color)
  useEffect(() => {
    const isNew = color !== given.current && !model.same(color, sent.current.color)
    given.current = color
    if (!isNew && model === sent.current.model) return
    const next = isNew ? color : sent.current.color
    latest.current = model.into(next)
    sent.current = { inside: latest.current, color: next, model }
    setInside(latest.current)
    if (isNew) owes.current = false
  }, [color, model])
  const change = useCallback(
    (part: Partial<I>) => {
      const next = { ...latest.current, ...part }
      latest.current = next
      setInside(next)
      if (sameParts(next, sent.current.inside)) return
      const color = model.out(next)
      if (model.same(color, sent.current.color)) return
      sent.current = { inside: next, color, model }
      owes.current = true
      changed(color)
    },
    [model, changed],
  )
  const end = useCallback(() => {
    if (!owes.current) return
    owes.current = false
    ended(sent.current.color)
  }, [ended])
  return [inside, change, end]
}
function sameParts(a: object, b: object): boolean {
  if (a === b) return true
  for (const key in a) if (a[key as never] !== b[key as never]) return false
  return true
}
const sameText = (a: string, b: string) => a.replace(/\s/g, '') === b.replace(/\s/g, '')

function rgbaOfHex(hex: string): RgbaColor {
  const text = hex[0] === '#' ? hex.slice(1) : hex
  const short = text.length < 6
  const part = (index: number) => Number.parseInt(short ? text[index]! + text[index]! : text.slice(index * 2, index * 2 + 2), 16)
  return { r: part(0), g: part(1), b: part(2), a: text.length === (short ? 4 : 8) ? part(3) / 255 : 1 }
}
function hsvaOfRgba({ r, g, b, a }: RgbaColor): HsvaColor {
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  const h = !delta ? 0 : max === r ? (g - b) / delta : max === g ? 2 + (b - r) / delta : 4 + (r - g) / delta
  // It is not round: a round color would not come back the same.
  return { h: 60 * (h < 0 ? h + 6 : h), s: max ? (delta / max) * 100 : 0, v: (max / 255) * 100, a }
}
function rgbaOf({ h, s, v, a }: HsvaColor): RgbaColor {
  const turn = (h / 360) * 6
  const [x, y] = [s / 100, v / 100]
  const whole = Math.floor(turn)
  const low = y * (1 - x)
  const down = y * (1 - (turn - whole) * x)
  const up = y * (1 - (1 - turn + whole) * x)
  const index = whole % 6
  const at = (...list: number[]) => round(list[index]! * 255)
  return { r: at(y, down, low, low, up, y), g: at(up, y, y, down, low, low), b: at(low, low, up, y, y, down), a: round(a, 2) }
}
function hsvaOfHsla({ h, s, l, a }: HslaColor): HsvaColor {
  const x = s * ((l < 50 ? l : 100 - l) / 100)
  return { h, s: x > 0 ? ((2 * x) / (l + x)) * 100 : 0, v: l + x, a }
}
function hslaOf({ h, s, v, a }: HsvaColor): HslaColor {
  const x = ((200 - s) * v) / 100
  return { h: round(h), s: round(x > 0 && x < 200 ? ((s * v) / 100 / (x <= 100 ? x : 200 - x)) * 100 : 0), l: round(x / 2), a: round(a, 2) }
}
const roundHsva = ({ h, s, v, a }: HsvaColor): HsvaColor => ({ h: round(h), s: round(s), v: round(v), a: round(a, 2) })
const hslText = (color: HsvaColor) => {
  const { h, s, l } = hslaOf(color)
  return `hsl(${h}, ${s}%, ${l}%)`
}
const hslaText = (color: HsvaColor) => {
  const { h, s, l, a } = hslaOf(color)
  return `hsla(${h}, ${s}%, ${l}%, ${a})`
}
const number = '(-?(?:\\d+\\.|\\.)?\\d+)'
const alphaEnd = `,?\\s*[/\\s]*${number}?(%)?\\s*\\)?`
/** hsl(), hsla(), hsv() and hsva(). `make` gets the four numbers. */
function readTurn(name: string, text: string, make: (h: number, s: number, x: number, a: number) => HsvaColor): HsvaColor {
  const found = new RegExp(`${name}a?\\(?\\s*${number}(deg|rad|grad|turn)?[,\\s]+${number}%?[,\\s]+${number}%?${alphaEnd}`, 'i').exec(text)
  if (!found) return { h: 0, s: 0, v: 0, a: 1 }
  return make(parseHue(found[1]!, found[2]), Number(found[3]), Number(found[4]), found[5] === undefined ? 1 : Number(found[5]) / (found[6] ? 100 : 1))
}
const hslaRead = (text: string) => readTurn('hsl', text, (h, s, l, a) => hsvaOfHsla({ h, s, l, a }))
const hsvaRead = (text: string) => readTurn('hsv', text, (h, s, v, a) => roundHsva({ h, s, v, a }))
function rgbaRead(text: string): HsvaColor {
  const found = new RegExp(`rgba?\\(?\\s*${number}(%)?[,\\s]+${number}(%)?[,\\s]+${number}(%)?${alphaEnd}`, 'i').exec(text)
  if (!found) return { h: 0, s: 0, v: 0, a: 1 }
  const part = (index: number) => Number(found[index]) / (found[index + 1] ? 100 / 255 : 1)
  return hsvaOfRgba({ r: part(1), g: part(3), b: part(5), a: found[7] === undefined ? 1 : Number(found[7]) / (found[8] ? 100 : 1) })
}

interface PartProps {
  color: HsvaColor
  onChange: (part: Partial<HsvaColor>) => void
  onEnd: () => void
}
const Square = /* @__PURE__ */ memo(({ color: { h, s, v }, onChange, onEnd }: PartProps) =>
  createElement(
    'div',
    { className: 'react-colorful__saturation', style: { backgroundColor: hslText({ h, s: 100, v: 100, a: 1 }) } },
    createElement(
      Area,
      {
        onMove: ({ left, top }) => onChange({ s: left * 100, v: 100 - top * 100 }),
        onKey: ({ left, top }) => onChange({ s: clamp(s + left * 100, 0, 100), v: clamp(v - top * 100, 0, 100) }),
        onEnd,
        'aria-label': 'Color',
        'aria-valuetext': `Saturation ${round(s)}%, Brightness ${round(v)}%`,
        'aria-valuenow': round(s),
      },
      createElement(Pointer, { kind: 'saturation', top: 1 - v / 100, left: s / 100, color: hslText({ h, s, v, a: 1 }) }),
    ),
  ),
)
interface HueProps {
  hue: number
  last: boolean
  onChange: (part: { h: number }) => void
  onEnd: () => void
}
const hueBar = ({ hue, last, onChange, onEnd }: HueProps, color: string, style?: CSSProperties) =>
  createElement(
    'div',
    { className: names('react-colorful__hue', last ? 'react-colorful__last-control' : undefined), style },
    createElement(
      Area,
      {
        onMove: ({ left }) => onChange({ h: 360 * left }),
        onKey: ({ left }) => onChange({ h: clamp(hue + left * 360, 0, 360) }),
        onEnd,
        'aria-label': 'Hue',
        'aria-valuenow': round(hue),
        'aria-valuemax': '360' as unknown as number,
        'aria-valuemin': '0' as unknown as number,
      },
      createElement(Pointer, { kind: 'hue', left: hue / 360, color }),
    ),
  )
const Hue = /* @__PURE__ */ memo((props: HueProps) => hueBar(props, hslText({ h: props.hue, s: 100, v: 100, a: 1 })))
function alphaBar(a: number, from: string, to: string, color: string, onChange: (part: { a: number }) => void, onEnd: () => void) {
  const value = round(a * 100)
  return createElement(
    'div',
    { className: 'react-colorful__alpha react-colorful__last-control' },
    createElement('div', { className: 'react-colorful__alpha-gradient', style: { backgroundImage: `linear-gradient(90deg, ${from}, ${to})` } }),
    createElement(
      Area,
      {
        onMove: ({ left }) => onChange({ a: left }),
        onKey: ({ left }) => onChange({ a: clamp(a + left) }),
        onEnd,
        'aria-label': 'Alpha',
        'aria-valuetext': `${value}%`,
        'aria-valuenow': value,
        'aria-valuemin': '0' as unknown as number,
        'aria-valuemax': '100' as unknown as number,
      },
      createElement(Pointer, { kind: 'alpha', left: a, color }),
    ),
  )
}
function usePicker<T>(model: Model<T, HsvaColor>, { className, color = model.start, onChange, onChangeEnd, ...rest }: Partial<ColorPickerBaseProps<T>>, alpha: boolean): ReactElement {
  const ref = useRef<HTMLDivElement>(null)
  useSheet(ref)
  const [inside, change, end] = useColor(model, color, onChange, onChangeEnd)
  return createElement(
    'div',
    { ...rest, ref, className: names('react-colorful', className) },
    createElement(Square, { color: inside, onChange: change, onEnd: end }),
    createElement(Hue, { hue: inside.h, last: !alpha, onChange: change, onEnd: end }),
    alpha && alphaBar(inside.a, hslaText({ ...inside, a: 0 }), hslaText({ ...inside, a: 1 }), hslaText(inside), change, end),
  )
}

const cover: CSSProperties = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 'inherit', pointerEvents: 'none' }
function wideSquare({ h, s, v }: Okhsva, gamut: ColorGamut, onChange: (part: { s: number; v: number }) => void, onEnd: () => void): ReactNode {
  const [l, c] = toOklch(h, s, v, gamut)
  return createElement(
    'div',
    { className: 'react-colorful__saturation', style: { backgroundImage: 'none' } },
    createElement(
      Fragment,
      null,
      squareLayers(h, gamut).map(({ background, mask }, key) => createElement('div', { key, style: { ...cover, background, maskImage: mask, WebkitMaskImage: mask } })),
      createElement('div', { style: { ...cover, boxShadow: 'inherit' } }),
    ),
    createElement(
      Area,
      {
        onMove: ({ left, top }) => onChange({ s: left, v: 1 - top }),
        onKey: ({ left, top }) => onChange({ s: clamp(s + left), v: clamp(v - top) }),
        onEnd,
        'aria-label': 'Color',
        'aria-valuetext': `Saturation ${round(s * 100)}%, Brightness ${round(v * 100)}%`,
        'aria-valuenow': round(s * 100),
      },
      createElement(Pointer, { kind: 'saturation', top: 1 - v, left: s, color: oklchText(l, c, h) }),
    ),
  )
}
function useWidePicker<T>(model: WideModel<T>, { className, gamut = 'srgb', color = model.start, onChange, onChangeEnd, ...rest }: GamutPickerProps<T>, alpha: boolean): ReactElement {
  const ref = useRef<HTMLDivElement>(null)
  useSheet(ref)
  const current = useRef<Okhsva>(undefined)
  const bound = useMemo<Model<T, Okhsva>>(() => ({ ...model, into: (color) => model.into(color, gamut, current.current), out: (inside) => model.out(inside, gamut) }), [model, gamut])
  const [inside, change, end] = useColor(bound, color, onChange, onChangeEnd)
  current.current = inside
  const { h, s, v, a } = inside
  const [l, c] = toOklch(h, s, v, gamut)
  const [hueL, hueC] = hueColor(h, gamut)
  return createElement(
    'div',
    { ...rest, ref, className: names('react-colorful', className) },
    wideSquare(inside, gamut, change, end),
    hueBar({ hue: h, last: !alpha, onChange: change, onEnd: end }, oklchText(hueL, hueC, h), { background: hueGradient(gamut) }),
    alpha && alphaBar(a, oklchText(l, c, h, 0), oklchText(l, c, h), oklchText(l, c, h, a), change, end),
  )
}

const hexPart = (value: number) => value.toString(16).padStart(2, '0')
function hexOf(color: HsvaColor): string {
  const { r, g, b } = rgbaOf(color)
  // The inner round takes out the noise of the sums, before it takes the byte.
  const byte = round(round(color.a * 255, 12))
  return `#${hexPart(r)}${hexPart(g)}${hexPart(b)}${byte < 255 ? hexPart(byte) : ''}`
}
const sameHex = (a: string, b: string) => a.toLowerCase() === b.toLowerCase() || sameParts(rgbaOfHex(a), rgbaOfHex(b))
const hexIn = (hex: string) => hsvaOfRgba(rgbaOfHex(hex))

const hex: Model<string, HsvaColor> = { start: '000', into: hexIn, out: (color) => hexOf({ ...color, a: 1 }), same: sameHex }
const hexAlpha: Model<string, HsvaColor> = { start: '0001', into: hexIn, out: hexOf, same: sameHex }
const rgb: Model<RgbColor, HsvaColor> = {
  start: { r: 0, g: 0, b: 0 },
  into: ({ r, g, b }) => hsvaOfRgba({ r, g, b, a: 1 }),
  out: (color) => {
    const { r, g, b } = rgbaOf(color)
    return { r, g, b }
  },
  same: sameParts,
}
const rgba: Model<RgbaColor, HsvaColor> = { start: { r: 0, g: 0, b: 0, a: 1 }, into: hsvaOfRgba, out: rgbaOf, same: sameParts }
const rgbString: Model<string, HsvaColor> = {
  start: 'rgb(0, 0, 0)',
  into: rgbaRead,
  out: (color) => {
    const { r, g, b } = rgbaOf(color)
    return `rgb(${r}, ${g}, ${b})`
  },
  same: sameText,
}
const rgbaString: Model<string, HsvaColor> = {
  start: 'rgba(0, 0, 0, 1)',
  into: rgbaRead,
  out: (color) => {
    const { r, g, b, a } = rgbaOf(color)
    return `rgba(${r}, ${g}, ${b}, ${a})`
  },
  same: sameText,
}
const hsl: Model<HslColor, HsvaColor> = {
  start: { h: 0, s: 0, l: 0 },
  into: ({ h, s, l }) => hsvaOfHsla({ h, s, l, a: 1 }),
  out: (color) => {
    const { h, s, l } = hslaOf(color)
    return { h, s, l }
  },
  same: sameParts,
}
const hsla: Model<HslaColor, HsvaColor> = { start: { h: 0, s: 0, l: 0, a: 1 }, into: hsvaOfHsla, out: hslaOf, same: sameParts }
const hslString: Model<string, HsvaColor> = { start: 'hsl(0, 0%, 0%)', into: hslaRead, out: hslText, same: sameText }
const hslaString: Model<string, HsvaColor> = { start: 'hsla(0, 0%, 0%, 1)', into: hslaRead, out: hslaText, same: sameText }
const hsv: Model<HsvColor, HsvaColor> = {
  start: { h: 0, s: 0, v: 0 },
  into: ({ h, s, v }) => ({ h, s, v, a: 1 }),
  out: (color) => {
    const { h, s, v } = roundHsva(color)
    return { h, s, v }
  },
  same: sameParts,
}
const hsva: Model<HsvaColor, HsvaColor> = { start: { h: 0, s: 0, v: 0, a: 1 }, into: (color) => color, out: roundHsva, same: sameParts }
const hsvString: Model<string, HsvaColor> = {
  start: 'hsv(0, 0%, 0%)',
  into: hsvaRead,
  out: (color) => {
    const { h, s, v } = roundHsva(color)
    return `hsv(${h}, ${s}%, ${v}%)`
  },
  same: sameText,
}
const hsvaString: Model<string, HsvaColor> = {
  start: 'hsva(0, 0%, 0%, 1)',
  into: hsvaRead,
  out: (color) => {
    const { h, s, v, a } = roundHsva(color)
    return `hsva(${h}, ${s}%, ${v}%, ${a})`
  },
  same: sameText,
}
const oklch: WideModel<OklchColor> = {
  start: { l: 0, c: 0, h: 0 },
  into: (color, gamut, before) => oklchaIn({ ...color, a: 1 }, gamut, before),
  out: (inside, gamut) => {
    const { l, c, h } = oklchaOut(inside, gamut)
    return { l, c, h }
  },
  same: sameParts,
}
const oklcha: WideModel<OklchaColor> = { start: { l: 0, c: 0, h: 0, a: 1 }, into: oklchaIn, out: oklchaOut, same: sameParts }
const sameOklch = (a: string, b: string) => sameParts(oklchaOf(a), oklchaOf(b))
const oklchString: WideModel<string> = {
  start: 'oklch(0 0 0)',
  into: (text, gamut, before) => oklchaIn({ ...oklchaOf(text), a: 1 }, gamut, before),
  out: (inside, gamut) => {
    const { l, c, h } = oklchaOut(inside, gamut)
    return oklchText(l, c, h)
  },
  same: sameOklch,
}
const oklchaString: WideModel<string> = {
  start: 'oklch(0 0 0 / 1)',
  into: (text, gamut, before) => oklchaIn(oklchaOf(text), gamut, before),
  out: (inside, gamut) => {
    const { l, c, h, a } = oklchaOut(inside, gamut)
    return oklchText(l, c, h, a)
  },
  same: sameOklch,
}
const oklab: WideModel<OklabColor> = {
  start: { l: 0, a: 0, b: 0 },
  into: (color, gamut, before) => oklabaIn({ ...color, alpha: 1 }, gamut, before),
  out: (inside, gamut) => {
    const { l, a, b } = oklabaOut(inside, gamut)
    return { l, a, b }
  },
  same: sameParts,
}
const oklaba: WideModel<OklabaColor> = { start: { l: 0, a: 0, b: 0, alpha: 1 }, into: oklabaIn, out: oklabaOut, same: sameParts }
const sameOklab = (a: string, b: string) => sameParts(oklabaOf(a), oklabaOf(b))
const oklabString: WideModel<string> = {
  start: 'oklab(0 0 0)',
  into: (text, gamut, before) => oklabaIn({ ...oklabaOf(text), alpha: 1 }, gamut, before),
  out: (inside, gamut) => {
    const { l, a, b } = oklabaOut(inside, gamut)
    return oklabText(l, a, b)
  },
  same: sameOklab,
}
const oklabaString: WideModel<string> = {
  start: 'oklab(0 0 0 / 1)',
  into: (text, gamut, before) => oklabaIn(oklabaOf(text), gamut, before),
  out: (inside, gamut) => {
    const { l, a, b, alpha } = oklabaOut(inside, gamut)
    return oklabText(l, a, b, alpha)
  },
  same: sameOklab,
}

export const HexColorPicker: Picker<string> = (props) => usePicker(hex, props, false)
export const HexAlphaColorPicker: Picker<string> = (props) => usePicker(hexAlpha, props, true)
export const RgbColorPicker: Picker<RgbColor> = (props) => usePicker(rgb, props, false)
export const RgbaColorPicker: Picker<RgbaColor> = (props) => usePicker(rgba, props, true)
export const RgbStringColorPicker: Picker<string> = (props) => usePicker(rgbString, props, false)
export const RgbaStringColorPicker: Picker<string> = (props) => usePicker(rgbaString, props, true)
export const HslColorPicker: Picker<HslColor> = (props) => usePicker(hsl, props, false)
export const HslaColorPicker: Picker<HslaColor> = (props) => usePicker(hsla, props, true)
export const HslStringColorPicker: Picker<string> = (props) => usePicker(hslString, props, false)
export const HslaStringColorPicker: Picker<string> = (props) => usePicker(hslaString, props, true)
export const HsvColorPicker: Picker<HsvColor> = (props) => usePicker(hsv, props, false)
export const HsvaColorPicker: Picker<HsvaColor> = (props) => usePicker(hsva, props, true)
export const HsvStringColorPicker: Picker<string> = (props) => usePicker(hsvString, props, false)
export const HsvaStringColorPicker: Picker<string> = (props) => usePicker(hsvaString, props, true)
export const OklchColorPicker: GamutPicker<OklchColor> = (props) => useWidePicker(oklch, props, false)
export const OklchaColorPicker: GamutPicker<OklchaColor> = (props) => useWidePicker(oklcha, props, true)
export const OklchStringColorPicker: GamutPicker<string> = (props) => useWidePicker(oklchString, props, false)
export const OklchaStringColorPicker: GamutPicker<string> = (props) => useWidePicker(oklchaString, props, true)
export const OklabColorPicker: GamutPicker<OklabColor> = (props) => useWidePicker(oklab, props, false)
export const OklabaColorPicker: GamutPicker<OklabaColor> = (props) => useWidePicker(oklaba, props, true)
export const OklabStringColorPicker: GamutPicker<string> = (props) => useWidePicker(oklabString, props, false)
export const OklabaStringColorPicker: GamutPicker<string> = (props) => useWidePicker(oklabaString, props, true)

interface HexColorInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  color?: string
  onChange?: (newColor: string) => void
  /** Shows the # before the color. */
  prefixed?: boolean
  /** Takes #rgba and #rrggbbaa too. */
  alpha?: boolean
}
export const HexColorInput = ({ prefixed, alpha, color = '', onChange, onBlur, ...rest }: HexColorInputProps): ReactElement => {
  const clean = useCallback((text: string) => text.replace(/[^0-9A-F]+/gi, '').slice(0, alpha ? 8 : 6), [alpha])
  const [value, setValue] = useState(() => clean(color))
  // A new list each time: the cursor goes to its place also when the text stays the same.
  const [cursor, setCursor] = useState<[HTMLInputElement, number, number] | null>(null)
  const changed = useSteady(onChange)
  const left = useSteady(onBlur)
  const good = useCallback((text: string) => new RegExp(`^#?(?:[0-9A-F]{3}|[0-9A-F]{6}${alpha ? '|[0-9A-F]{4}|[0-9A-F]{8}' : ''})$`, 'i').test(text), [alpha])
  const change = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.target
      const text = clean(input.value)
      const { selectionStart: start, selectionEnd: end } = input
      const native = event.nativeEvent as InputEvent | undefined
      if (native && !native.isComposing && start != null && end != null) {
        const place = (at: number) => clean(input.value.slice(0, at)).length + (prefixed ? 1 : 0)
        setCursor([input, place(start), place(end)])
      }
      setValue(text)
      if (good(text)) changed(`#${text}`)
    },
    [clean, prefixed, good, changed],
  )
  useLayout(() => {
    cursor?.[0].setSelectionRange(cursor[1], cursor[2])
  }, [cursor])
  const blur = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      if (!good(event.target.value)) setValue(clean(color))
      left(event)
    },
    [color, clean, good, left],
  )
  useEffect(() => setValue(clean(color)), [color, clean])
  return createElement('input', { ...rest, value: prefixed ? `#${value}` : value, spellCheck: 'false', onChange: change, onBlur: blur })
}
