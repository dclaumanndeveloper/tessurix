// Animated signs of waiting: the names of the react-spinners package. They need no stylesheet, and move also before the JavaScript arrives.
import { type Context, type CSSProperties, createContext, createElement, type DetailedHTMLProps, type HTMLAttributes, type ReactElement, type ReactNode, useContext } from 'react'

type Length = number | string
interface CommonProps extends DetailedHTMLProps<HTMLAttributes<HTMLSpanElement>, HTMLSpanElement> {
  color?: string | undefined
  loading?: boolean | undefined
  cssOverride?: CSSProperties | undefined
  speedMultiplier?: number | undefined
}
export interface LoaderSizeProps extends CommonProps {
  size?: Length | undefined
}
export interface LoaderSizeMarginProps extends LoaderSizeProps {
  margin?: Length | undefined
}
export interface LoaderHeightWidthProps extends CommonProps {
  height?: Length | undefined
  width?: Length | undefined
}
export interface LoaderHeightWidthRadiusProps extends LoaderHeightWidthProps {
  radius?: Length | undefined
  margin?: Length | undefined
}
type Loader<P> = (props: P) => ReactElement | null
/** The sizes, with the ones that nobody gave already in place. */
type Whole<P> = { [K in keyof P]-?: Exclude<P[K], undefined> }

const Nonce: Context<string | undefined> = /* @__PURE__ */ createContext<string | undefined>(undefined)
/** The nonce of the Content-Security-Policy. */
export const SpinnersProvider = ({ nonce, children }: { nonce?: string; children?: ReactNode }): ReactElement => createElement(Nonce.Provider, { value: nonce }, children)

// ---------- Sizes and colors ----------
const units = /^(cm|mm|in|px|pt|pc|em|ex|ch|rem|vw|vh|vmin|vmax|%)$/
function sizeOf(size: Length): [number, string] {
  if (typeof size === 'number') return [size, 'px']
  const value = Number.parseFloat(/^[0-9.]*/.exec(size)?.[0] ?? '')
  const unit = /[^0-9]*$/.exec(size)?.[0] ?? ''
  if (units.test(unit)) return [value, unit]
  console.warn(`React Spinners: ${size} is not a valid css value. Defaulting to ${value}px.`)
  return [value, 'px']
}
const px = (size: Length) => sizeOf(size).join('')
const named: Record<string, string> = { maroon: '800000', red: 'FF0000', orange: 'FFA500', yellow: 'FFFF00', olive: '808000', green: '008000', purple: '800080', fuchsia: 'FF00FF', lime: '00FF00', teal: '008080', aqua: '00FFFF', blue: '0000FF', navy: '000080', black: '000000', gray: '808080', silver: 'C0C0C0', white: 'FFFFFF' }
function fade(color: string, opacity: number): string {
  if (color.startsWith('rgb')) {
    const parts = color.slice(color.indexOf('(') + 1, -1).trim()
    const count = parts.split(',').length
    if (parts.includes('/') || count === 4) return color.replace('rgb(', 'rgba(')
    return `rgba(${parts}${count === 3 ? ',' : ' /'} ${opacity})`
  }
  let hex = (named[color] ?? color).replace('#', '')
  if (hex.length === 3) hex = hex.replace(/./g, '$&$&')
  return `rgba(${(hex.match(/../g) ?? []).map((part) => Number.parseInt(part, 16)).join(', ')}, ${opacity})`
}

// ---------- The parts of each one ----------
type Style = CSSProperties & Record<`--${string}`, string>
interface Given {
  color: string
  /** Seconds, with the speed that was asked. */
  s: (seconds: number) => string
  speed: number
}
type Drawn = [wrapper: Style, ...parts: (Style | ReactElement)[]]
const frames = (id: string, text: string) => `@keyframes react-spinners-${id}{${text}}`
const spin = '100%{transform:rotate(360deg)}'
/** How the wrapper is in most of them. */
const inherit: Style = { display: 'inherit' }
const relative: Style = { ...inherit, position: 'relative' }
const round = (size: Length): Style => ({ width: px(size), height: px(size), borderRadius: '100%' })
const both: Style = { animationFillMode: 'both' }
const play = (id: string, rest: string) => `react-spinners-${id} ${rest} infinite`

function loader<P extends CommonProps>(name: string, sheets: Record<string, string>, base: object, draw: (given: Given, own: Whole<P>) => Drawn, inside = false): Loader<P> {
  const ids = Object.keys(sheets)
  const css = ids.map((id) => frames(name + '-' + id, sheets[id] as string)).join('')
  const href = ids.map((id) => `react-spinners-${name}-${id}`).join('-')
  const own = Object.keys(base)
  function Spinner({ loading = true, color = '#000000', speedMultiplier: speed = 1, cssOverride, ...given }: P): ReactElement | null {
    const nonce = useContext(Nonce)
    if (!loading) return null
    const rest: Record<string, unknown> = { ...given }
    const mine: Record<string, unknown> = { ...base }
    for (const key of own) {
      if (rest[key] !== undefined) mine[key] = rest[key]
      delete rest[key]
    }
    const [wrapper, ...parts] = draw({ color, speed, s: (seconds) => seconds / speed + 's' }, mine as Whole<P>)
    return createElement(
      'span',
      { style: { ...wrapper, ...cssOverride }, ...rest },
      ...(inside ? [given.children] : parts.map((part) => ('props' in part ? (part as ReactElement) : createElement('span', { style: part as Style })))),
      // One <style> for all of the same kind, in the head. With a nonce, each one has its own.
      nonce ? createElement('style', { nonce, suppressHydrationWarning: true }, css) : createElement('style', { href, precedence: 'react-spinners' }, css),
    )
  }
  Spinner.displayName = name
  return Spinner
}
const times = <T>(count: number, make: (index: number) => T): T[] => Array.from({ length: count }, (_, index) => make(index))
const picture = (props: object, ...children: ReactNode[]) => createElement('svg', { ...props, style: { display: 'block', width: '100%', height: '100%' }, 'aria-hidden': 'true' }, ...children)
const framed = (size: Length, ratio: string): Style => ({ display: 'inline-block', width: px(size), aspectRatio: ratio })

export const BarLoader: Loader<LoaderHeightWidthProps> = /* @__PURE__ */ loader('BarLoader', { long: '0%{left:-35%;right:100%}60%,100%{left:100%;right:-90%}', short: '0%{left:-200%;right:100%}60%,100%{left:107%;right:-8%}' }, { height: 4, width: 100 }, ({ color, s }, { height, width }) => {
  const bar = (animation: string): Style => ({ position: 'absolute', height: px(height), overflow: 'hidden', backgroundColor: color, backgroundClip: 'padding-box', display: 'block', borderRadius: 2, willChange: 'left, right', animationFillMode: 'forwards', animation })
  return [
    { ...relative, width: px(width), height: px(height), overflow: 'hidden', backgroundColor: fade(color, 0.2), backgroundClip: 'padding-box' },
    bar(play('BarLoader-long', `${s(2.1)} cubic-bezier(0.65, 0.815, 0.735, 0.395)`)),
    bar(play('BarLoader-short', `${s(2.1)} ${s(1.15)} cubic-bezier(0.165, 0.84, 0.44, 1)`)),
  ]
})
export const BeatLoader: Loader<LoaderSizeMarginProps> = /* @__PURE__ */ loader('BeatLoader', { beat: '50%{transform:scale(0.75);opacity:0.2}100%{transform:scale(1);opacity:1}' }, { size: 15, margin: 2 }, ({ color, s }, { size, margin }) => [
  inherit,
  ...times(3, (i): Style => ({ ...round(size), display: 'inline-block', backgroundColor: color, margin: px(margin), animation: play('BeatLoader-beat', `${s(0.7)} ${i % 2 ? s(0.35) : '0s'} linear`), ...both })),
])
export const BounceLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('BounceLoader', { bounce: '0%,100%{transform:scale(0)}50%{transform:scale(1)}' }, { size: 60 }, ({ color, s }, { size }) => [
  { ...relative, width: px(size), height: px(size) },
  ...times(2, (i): Style => ({ ...round(size), position: 'absolute', backgroundColor: color, opacity: 0.6, top: 0, left: 0, animation: play('BounceLoader-bounce', `${s(2.1)} ${i ? '0s' : s(1)} ease-in-out both`) })),
])
export const BouncingBallLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader(
  'BouncingBallLoader',
  { bounce: '85%{transform:translateY(44px)}100%{transform:translateY(49px) scale(1.35,0.65)}', shadow: '0%{transform:scale(0.4);opacity:0.15}100%{transform:scale(1);opacity:0.4}' },
  { size: 60 },
  ({ color, s }, { size }) => {
    const move = (id: string) => play('BouncingBallLoader-' + id, s(0.5) + ' cubic-bezier(0.5, 0.05, 1, 0.5)') + ' alternate'
    return [
      framed(size, '1'),
      picture(
        { viewBox: '0 0 80 80', fill: color },
        createElement('ellipse', { cx: 40, cy: 76, rx: 20, ry: 3, style: { transformOrigin: '40px 76px', animation: move('shadow') } }),
        createElement('circle', { cx: 40, cy: 16, r: 14, style: { transformOrigin: '40px 16px', animation: move('bounce') } }),
      ),
    ]
  },
)
export const CircleLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('CircleLoader', { circle: spin }, { size: 50 }, ({ color, s }, { size }) => {
  const [value, unit] = sizeOf(size)
  const line = `1px solid ${color}`
  return [
    { ...relative, width: px(size), height: px(size) },
    ...times(5, (i): Style => ({ ...round(value * (1 - i / 10) + unit), position: 'absolute', borderTop: line, borderBottom: 'none', borderLeft: line, borderRight: 'none', transition: '2s', top: i * 0.7 * 2.5 + '%', left: i * 0.35 * 2.5 + '%', animation: play('CircleLoader-circle', `${s(1)} ${s(i * 0.2)} linear`) })),
  ]
})
/** Where the box is, in em, and how much it turned. */
const climb = /* @__PURE__ */ [[0, 0, 1, -45], [5, 0, 1, -50], [20, 1, 2, 47], [25, 1, 2, 45], [30, 1, 2, 40], [45, 2, 3, 137], [50, 2, 3, 135], [55, 2, 3, 130], [70, 3, 4, 217], [75, 3, 4, 220], [100, 0, 1, -225]].map(([at, x, y, turn]) => `${at}%{transform:translate(${x}em,-${y}em) rotate(${turn}deg)}`).join('')
export const ClimbingBoxLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('ClimbingBoxLoader', { climbingBox: climb }, { size: 15 }, ({ color, s }, { size }) => {
  const line = `0.25em solid ${color}`
  return [
    { ...relative, width: '7.1em', height: '7.1em' },
    createElement(
      'span',
      { style: { position: 'absolute', top: '50%', left: '50%', marginTop: '-2.7em', marginLeft: '-2.7em', width: '5.4em', height: '5.4em', fontSize: px(size) } },
      createElement('span', { style: { position: 'absolute', left: 0, bottom: '-0.1em', height: '1em', width: '1em', backgroundColor: 'transparent', borderRadius: '15%', border: line, transform: 'translate(0, -1em) rotate(-45deg)', animation: play('ClimbingBoxLoader-climbingBox', s(2.5) + ' cubic-bezier(0.79, 0, 0.47, 0.97)'), ...both } }),
      createElement('span', { style: { position: 'absolute', width: '7.1em', height: '7.1em', top: '1.7em', left: '1.7em', borderLeft: line, transform: 'rotate(45deg)' } }),
    ),
  ]
})
export const ClipLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader(
  'ClipLoader',
  { clip: '0%{transform:rotate(0deg) scale(1)}50%{transform:rotate(180deg) scale(0.8)}100%{transform:rotate(360deg) scale(1)}' },
  { size: 35 },
  ({ color, s }, { size }) => [{ ...round(size), background: 'transparent', border: '2px solid', borderTopColor: color, borderBottomColor: 'transparent', borderLeftColor: color, borderRightColor: color, display: 'inline-block', animation: play('ClipLoader-clip', s(0.75) + ' 0s linear'), ...both }],
  true,
)
export const ClockLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('ClockLoader', { rotate: spin }, { size: 50 }, ({ color, s }, { size }) => {
  const [value, unit] = sizeOf(size)
  const center = value / 2 - 1 + 'px'
  return [
    { ...relative, width: value + unit, height: value + unit, backgroundColor: 'transparent', boxShadow: `inset 0px 0px 0px 2px ${color}`, borderRadius: '50%' },
    ...([[2.4, 2], [3, 8]] as const).map(([part, seconds]): Style => ({ position: 'absolute', backgroundColor: color, width: value / part + 'px', height: '2px', top: center, left: center, transformOrigin: '1px 1px', animation: play('ClockLoader-rotate', s(seconds) + ' linear') })),
  ]
})
export const CradleLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader(
  'CradleLoader',
  {
    left: '0%,100%{transform:rotate(30deg);animation-timing-function:ease-in}25%,75%{transform:rotate(0deg);animation-timing-function:ease-out}',
    right: '0%,25%,75%,100%{transform:rotate(0deg);animation-timing-function:ease-out}50%{transform:rotate(-30deg);animation-timing-function:ease-in}',
  },
  { size: 100 },
  ({ color, s }, { size }) => [
    framed(size, '2'),
    picture(
      { viewBox: '-14 2 128 64', fill: color, stroke: color, strokeWidth: 1.5, strokeLinecap: 'round' },
      ...[20, 35, 50, 65, 80].map((x) => {
        const side = x === 20 ? 'left' : x === 80 ? 'right' : ''
        return createElement('g', { key: x, style: side ? { transformOrigin: x + 'px 4px', animation: play('CradleLoader-' + side, s(1.2)) } : undefined }, createElement('path', { d: `M${x} 4V50` }), createElement('circle', { cx: x, cy: 56, r: 7 }))
      }),
    ),
  ],
)
export const DotLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('DotLoader', { rotate: spin, bounce: '0%,100%{transform:scale(0)}50%{transform:scale(1)}' }, { size: 60 }, ({ color, s }, { size }) => {
  const [value, unit] = sizeOf(size)
  return [
    { ...relative, width: px(size), height: px(size), animation: play('DotLoader-rotate', s(2) + ' 0s linear'), animationFillMode: 'forwards' },
    ...times(2, (i): Style => ({ ...round(value / 2 + unit), position: 'absolute', top: i ? 'auto' : 0, bottom: i ? 0 : 'auto', backgroundColor: color, animation: play('DotLoader-bounce', `${s(2)} ${i ? '1s' : '0s'} linear`), animationFillMode: 'forwards' })),
  ]
})
export const FadeLoader: Loader<LoaderHeightWidthRadiusProps & { size?: Length | undefined }> = /* @__PURE__ */ loader('FadeLoader', { fade: '50%{opacity:0.3}100%{opacity:1}' }, { size: 60, height: undefined, width: undefined, radius: undefined, margin: undefined }, ({ color, s }, { size, height, width, radius, margin }) => {
  const [value, unit] = sizeOf(size)
  const scale = value / 60
  const space = (margin as Length | undefined) ?? 2 * scale + unit
  const far = sizeOf(space)[0] + 18 * scale
  const near = far / 2 + far / 5.5
  // Around the center, from the bottom.
  const turns = [0, -45, 90, 45, 0, -45, 90, 45]
  const spots = [[1, 0], [near / far, near / far], [0, 1], [-near / far, near / far], [-1, 0], [-near / far, -near / far], [0, -1], [near / far, -near / far]] as const
  return [
    { ...relative, fontSize: 0, top: far + unit, left: far + unit, width: far * 3 + unit, height: far * 3 + unit },
    ...spots.map(([down, right], i): Style => ({
      position: 'absolute',
      width: px((width as Length | undefined) ?? 5 * scale + unit),
      height: px((height as Length | undefined) ?? 15 * scale + unit),
      margin: px(space),
      backgroundColor: color,
      borderRadius: px((radius as Length | undefined) ?? 2 * scale + unit),
      transition: '2s',
      animation: play('FadeLoader-fade', `${s(1.2)} ${(i + 1) * 0.12}s ease-in-out`),
      ...both,
      top: down ? down * far + unit : 0,
      left: right ? right * far + unit : 0,
      ...(turns[i] && { transform: `rotate(${turns[i]}deg)` }),
    })),
  ]
})
export const GridLoader: Loader<LoaderSizeMarginProps> = /* @__PURE__ */ loader('GridLoader', { grid: '0%{transform:scale(1)}50%{transform:scale(0.5);opacity:0.7}100%{transform:scale(1);opacity:1}' }, { size: 15, margin: 2 }, ({ color, s }, { size, margin }) => {
  const [value, unit] = sizeOf(size)
  return [
    { width: value * 3 + sizeOf(margin)[0] * 6 + unit, fontSize: 0, display: 'inline-block' },
    // The same ones in the server and in the browser.
    ...[0.36, 0.07, 0.82, 0.51, 0.93, 0.18, 0.65, 0.26, 0.74].map((late): Style => ({ ...round(size), display: 'inline-block', backgroundColor: color, margin: px(margin), animation: play('GridLoader-grid', `${s(late + 0.6)} ${late - 0.2}s ease`), ...both })),
  ]
})
const hash = (size: 'width' | 'height') => {
  const [far, lat] = ['var(--hash-offset)', 'var(--hash-lat)']
  const not = (value: string) => `calc(-1 * ${value})`
  const at = (a: string, b: string) => (size === 'width' ? `${b} ${a}` : `${a} ${b}`)
  const shadows = (side: string, other: string) => `box-shadow:${size === 'width' ? at(not(far), side) : at(far, side)} currentColor,${size === 'width' ? at(far, other) : at(not(far), other)} currentColor`
  return `0%{${size}:var(--hash-thickness);${shadows(lat, not(lat))}}35%{${size}:var(--hash-size);${shadows('0', '0')}}70%{${size}:var(--hash-thickness);${shadows(not(lat), lat)}}100%{${shadows(lat, not(lat))}}`
}
export const HashLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('HashLoader', /* @__PURE__ */ (() => ({ before: hash('width'), after: hash('height') }))(), { size: 50 }, ({ color, s }, { size }) => {
  const [value, unit] = sizeOf(size)
  const thin = value / 5
  const lat = (value - thin) / 2
  return [
    { ...relative, width: px(size), height: px(size), transform: 'rotate(165deg)' },
    ...['before', 'after'].map((id): Style => ({
      '--hash-size': px(size),
      '--hash-thickness': thin + 'px',
      '--hash-lat': lat + 'px',
      '--hash-offset': lat - thin + 'px',
      color: id === 'before' ? fade(color, 0.75) : color,
      position: 'absolute',
      top: '50%',
      left: '50%',
      display: 'block',
      width: thin + unit,
      height: thin + unit,
      borderRadius: value / 10 + unit,
      transform: 'translate(-50%, -50%)',
      animation: play('HashLoader-' + id, s(2)),
      animationFillMode: 'none',
    })),
  ]
})
export const HeartbeatLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('HeartbeatLoader', { travel: '0%{stroke-dashoffset:30}100%{stroke-dashoffset:-102}' }, { size: 100 }, ({ color, s }, { size }) => {
  const d = 'M2 29H28L36 15L48 49L60 7L68 29H98'
  return [
    framed(size, '2'),
    picture(
      { viewBox: '-2 2 104 52', fill: 'none', stroke: color, strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
      createElement('path', { d, opacity: 0.2 }),
      createElement('path', { d, pathLength: 100, strokeDasharray: '28 172', style: { animation: play('HeartbeatLoader-travel', s(1.5) + ' linear') } }),
    ),
  ]
})
/** The sand falls, and then the glass turns. */
export const HourglassLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader(
  'HourglassLoader',
  { flip: '0%,75%{transform:rotate(0deg)}100%{transform:rotate(180deg)}', drain: '0%{transform:scale(1)}70%,100%{transform:scale(0)}', fill: '0%{transform:scale(0)}70%,100%{transform:scale(1)}' },
  { size: 60 },
  ({ color, s }, { size }) => {
    const move = (id: string, timing: string, origin = '30px 40px') => ({ transformOrigin: origin, animation: play('HourglassLoader-' + id, `${s(2.4)} ${timing}`) })
    return [
      framed(size, '1'),
      picture(
        { viewBox: '-12 -2 84 84' },
        createElement(
          'g',
          { style: move('flip', 'ease-in-out') },
          createElement('path', { d: 'M16 7H44C43 28 30 32 30 40C30 32 17 28 16 7Z', fill: color, style: move('drain', 'linear') }),
          createElement('path', { d: 'M16 73H44C43 52 30 48 30 40C30 48 17 52 16 73Z', fill: color, style: move('fill', 'linear', '30px 73px') }),
          createElement('path', { d: 'M10 5H50M10 75H50M15 5C15 28 30 32 30 40C30 48 15 52 15 75M45 5C45 28 30 32 30 40C30 48 45 52 45 75', fill: 'none', stroke: color, strokeWidth: 4, strokeLinecap: 'round' }),
        ),
      ),
    ]
  },
)
export const MoonLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('MoonLoader', { moon: spin }, { size: 60 }, ({ color, s }, { size }) => {
  const [value, unit] = sizeOf(size)
  const moon = Math.round(value / 7)
  const turning: Style = { animation: play('MoonLoader-moon', s(0.6) + ' 0s linear'), animationFillMode: 'forwards' }
  return [
    { ...relative, width: value + moon * 2 + unit, height: value + moon * 2 + unit, ...turning },
    { ...round(moon), backgroundColor: color, opacity: 0.8, position: 'absolute', top: value / 2 - moon / 2 + unit, ...turning },
    { ...round(value), border: `${moon}px solid ${color}`, opacity: 0.1, boxSizing: 'content-box', position: 'absolute' },
  ]
})
export const PacmanLoader: Loader<LoaderSizeMarginProps> = /* @__PURE__ */ loader(
  'PacmanLoader',
  { 'pacman-1': '0%{transform:rotate(0deg)}50%{transform:rotate(-44deg)}', 'pacman-2': '0%{transform:rotate(0deg)}50%{transform:rotate(44deg)}', ball: '75%{opacity:0.7}100%{transform:translate(var(--pacman-ball-x),var(--pacman-ball-y))}' },
  { size: 25, margin: 2 },
  ({ color, s, speed }, { size, margin }) => {
    const [value, unit] = sizeOf(size)
    const clear = px(size) + ' solid transparent'
    const full = `${px(size)} solid ${color}`
    return [
      { ...relative, ...(!/^(em|ex|ch)$/.test(unit) && { fontSize: 0 }), height: value * 2 + unit, width: value * 2 + unit },
      ...times(2, (i): Style => ({ width: 0, height: 0, borderRight: clear, borderTop: i ? full : clear, borderLeft: full, borderBottom: i ? clear : full, borderRadius: px(size), position: 'absolute', animation: play(`PacmanLoader-pacman-${i + 1}`, s(0.8) + ' ease-in-out'), ...both })),
      ...times(4, (i): Style => ({
        '--pacman-ball-x': -4 * value + unit,
        '--pacman-ball-y': -value / 4 + unit,
        ...round(value / 3 + unit),
        backgroundColor: color,
        margin: px(margin),
        transform: `translate(0, ${-value / 4 + unit})`,
        position: 'absolute',
        top: value + unit,
        left: value * 4 + unit,
        animation: play('PacmanLoader-ball', `${s(1)} ${-i / speed / 4}s linear`),
        ...both,
      })),
    ]
  },
)
/** Three dots go to each side, each one a little farther. */
const spread = () =>
  Object.fromEntries(
    times(6, (i) => {
      const side = i < 3 ? '-' : ''
      const reach = i < 3 ? 2 - i : i - 3
      const at = ([1, 3, 5] as const).map((far, step) => `translateX(${side}${far}rem) scale(${[0.75, 0.6, 0.5][step]})`)
      return ['propogate-' + i, [25, 50, 75].map((time, step) => `${time}%{transform:${at[Math.min(step, reach)]}}`).join('') + '95%{transform:translateX(0rem) scale(1)}']
    }),
  )
export const PropagateLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('PropagateLoader', /* @__PURE__ */ spread(), { size: 15 }, ({ color, s }, { size }) => {
  const [value, unit] = sizeOf(size)
  return [relative, ...times(6, (i): Style => ({ position: 'absolute', fontSize: value / 3 + unit, width: value + unit, height: value + unit, background: color, borderRadius: '50%', animation: play('PropagateLoader-propogate-' + i, s(1.5)), animationFillMode: 'forwards' }))]
})
export const PuffLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('PuffLoader', { 'puff-1': '0%{transform:scale(0)}100%{transform:scale(1)}', 'puff-2': '0%{opacity:1}100%{opacity:0}' }, { size: 60 }, ({ color, s }, { size }) => [
  { ...relative, width: px(size), height: px(size) },
  ...times(2, (i): Style => {
    const late = i ? '0s' : '-1s'
    return { position: 'absolute', height: px(size), width: px(size), border: `thick solid ${color}`, borderRadius: '50%', opacity: 1, top: 0, left: 0, animation: `${play('PuffLoader-puff-1', `${s(2)} ${late} cubic-bezier(0.165, 0.84, 0.44, 1) both`)}, ${play('PuffLoader-puff-2', `${s(2)} ${late} cubic-bezier(0.3, 0.61, 0.355, 1) both`)}` }
  }),
])
export const PulseLoader: Loader<LoaderSizeMarginProps> = /* @__PURE__ */ loader('PulseLoader', { pulse: '0%{transform:scale(1);opacity:1}45%{transform:scale(0.1);opacity:0.7}80%{transform:scale(1);opacity:1}' }, { size: 15, margin: 2 }, ({ color, s }, { size, margin }) => [
  inherit,
  ...times(3, (i): Style => ({ ...round(size), backgroundColor: color, margin: px(margin), display: 'inline-block', animation: play('PulseLoader-pulse', `${s(0.75)} ${s((i + 1) * 0.12)} cubic-bezier(0.2, 0.68, 0.18, 1.08)`), ...both })),
])
export const RingLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader(
  'RingLoader',
  { right: '0%{transform:rotateX(0deg) rotateY(0deg) rotateZ(0deg)}100%{transform:rotateX(180deg) rotateY(360deg) rotateZ(360deg)}', left: '0%{transform:rotateX(0deg) rotateY(0deg) rotateZ(0deg)}100%{transform:rotateX(360deg) rotateY(180deg) rotateZ(360deg)}' },
  { size: 60 },
  ({ color, s }, { size }) => {
    const [value, unit] = sizeOf(size)
    return [
      { ...relative, width: px(size), height: px(size) },
      ...['right', 'left'].map((id): Style => ({ ...round(value + unit), position: 'absolute', top: 0, left: 0, border: `${value / 10}${unit} solid ${color}`, opacity: 0.4, perspective: '800px', animation: play('RingLoader-' + id, s(2) + ' 0s linear'), animationFillMode: 'forwards' })),
    ]
  },
)
export const RiseLoader: Loader<LoaderSizeMarginProps> = /* @__PURE__ */ loader(
  'RiseLoader',
  {
    even: '0%{transform:scale(1.1)}25%{transform:translateY(calc(-1 * var(--rise-distance)))}50%{transform:scale(0.4)}75%{transform:translateY(var(--rise-distance))}100%{transform:translateY(0) scale(1)}',
    odd: '0%{transform:scale(0.4)}25%{transform:translateY(var(--rise-distance))}50%{transform:scale(1.1)}75%{transform:translateY(calc(-1 * var(--rise-distance)))}100%{transform:translateY(0) scale(0.75)}',
  },
  { size: 15, margin: 2 },
  ({ color, s }, { size, margin }) => [inherit, ...times(5, (i): Style => ({ '--rise-distance': px(size), ...round(size), backgroundColor: color, margin: px(margin), display: 'inline-block', animation: play(`RiseLoader-${i % 2 ? 'even' : 'odd'}`, s(1) + ' 0s cubic-bezier(0.15, 0.46, 0.9, 0.6)'), ...both }))],
)
export const RotateLoader: Loader<LoaderSizeMarginProps> = /* @__PURE__ */ loader('RotateLoader', { rotate: '0%{transform:rotate(0deg)}50%{transform:rotate(180deg)}100%{transform:rotate(360deg)}' }, { size: 15, margin: 2 }, ({ color, s }, { size, margin }) => {
  const [value, unit] = sizeOf(margin)
  const ball: Style = { ...round(size), backgroundColor: color }
  return [
    { ...ball, display: 'inline-block', position: 'relative', animation: play('RotateLoader-rotate', s(1) + ' 0s cubic-bezier(0.7, -0.13, 0.22, 0.86)'), ...both },
    ...[-1, 1].map((side): Style => ({ ...ball, opacity: 0.8, position: 'absolute', top: 0, left: side * (26 + value) + unit })),
  ]
})
export const ScaleLoader: Loader<LoaderHeightWidthRadiusProps & { barCount?: number | undefined }> = /* @__PURE__ */ loader('ScaleLoader', { scale: '0%,100%{transform:scaley(1)}50%{transform:scaley(0.4)}' }, { height: 35, width: 4, radius: 2, margin: 2, barCount: 5 }, ({ color, s }, { height, width, radius, margin, barCount }) => [
  inherit,
  ...times(barCount, (i): Style => ({ backgroundColor: color, width: px(width), height: px(height), margin: px(margin), borderRadius: px(radius), display: 'inline-block', animation: play('ScaleLoader-scale', `${s(1)} ${(i + 1) * 0.1}s cubic-bezier(0.2, 0.68, 0.18, 1.08)`), ...both })),
])
const corners = (before: string) => [[25, 180, '0'], [50, 180, '180deg'], [75, 0, '180deg'], [100, 0, '0']].map(([at, x, y]) => `${at}%{transform:${before}rotateX(${x ? x + 'deg' : 0}) rotateY(${y})}`).join('')
export const SkewLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader(
  'SkewLoader',
  /* @__PURE__ */ (() => ({ skew: corners('perspective(100px) ') }))(),
  { size: 20 },
  ({ color, s }, { size }) => [{ width: 0, height: 0, borderLeft: px(size) + ' solid transparent', borderRight: px(size) + ' solid transparent', borderBottom: `${px(size)} solid ${color}`, display: 'inline-block', animation: play('SkewLoader-skew', s(3) + ' 0s cubic-bezier(0.09, 0.57, 0.49, 0.9)'), ...both }],
  true,
)
/** Each square goes from place to place, [step, column, row], in 12 steps. */
const slides = () =>
  Object.fromEntries(
    ['000101c01', '001102212311a11b10c00', '011211310420521821922a12b11c11', '021421522632731c31', '031631730820921c21'].map((path, i) => [
      'slide-' + i,
      (path.match(/.../g) ?? []).map((spot) => `${(Number.parseInt(spot.charAt(0), 16) / 12) * 100}%{transform:translate(${spot.charAt(1)}00%,${spot.charAt(2)}00%) scale(0.86)}`).join(''),
    ]),
  )
export const SlidingSquaresLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader('SlidingSquaresLoader', /* @__PURE__ */ slides(), { size: 80 }, ({ color, s }, { size }) => [
  { ...framed(size, '4 / 3'), position: 'relative' },
  ...times(5, (i): Style => ({ position: 'absolute', top: 0, left: 0, width: '25%', aspectRatio: '1', borderRadius: '8%', backgroundColor: color, animation: play('SlidingSquaresLoader-slide-' + i, s(2.4) + ' ease-in-out') })),
])
export const SquareLoader: Loader<LoaderSizeProps> = /* @__PURE__ */ loader(
  'SquareLoader',
  /* @__PURE__ */ (() => ({ square: corners('') }))(),
  { size: 50 },
  ({ color, s }, { size }) => [{ backgroundColor: color, width: px(size), height: px(size), display: 'inline-block', animation: play('SquareLoader-square', s(3) + ' 0s cubic-bezier(0.09, 0.57, 0.49, 0.9)'), ...both }],
  true,
)
export const SyncLoader: Loader<LoaderSizeMarginProps> = /* @__PURE__ */ loader('SyncLoader', { sync: '33%{transform:translateY(10px)}66%{transform:translateY(-10px)}100%{transform:translateY(0)}' }, { size: 15, margin: 2 }, ({ color, s }, { size, margin }) => [
  inherit,
  ...times(3, (i): Style => ({ ...round(size), backgroundColor: color, margin: px(margin), display: 'inline-block', animation: play('SyncLoader-sync', `${s(0.6)} ${(i + 1) * 0.07}s ease-in-out`), ...both })),
])
