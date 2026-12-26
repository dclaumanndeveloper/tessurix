// Animations: values that move, springs, states of an element, gestures, scrolling and changes of place.
import { type Child, controlled, effect, type Readable, signal } from './runtime.js'

// biome-ignore lint/suspicious/noExplicitAny: a value may be a number, a color or a text
type Any = any
type Bag = Record<string, Any>
const inBrowser = typeof window !== 'undefined'

// ---- the clock: every frame reads, then writes values, then draws
export interface FrameData {
  delta: number
  timestamp: number
  isProcessing: boolean
}
export type FrameCallback = (data: FrameData) => void
export const frameData: FrameData = { delta: 0, timestamp: 0, isProcessing: false }
const phases = ['read', 'update', 'preRender', 'render', 'postRender'] as const
type Phase = (typeof phases)[number]
const queues = Object.fromEntries(phases.map((phase) => [phase, new Map<FrameCallback, boolean>()])) as Record<Phase, Map<FrameCallback, boolean>>
let asked = false
let at = -1
const nextFrame = (run: (now: number) => void) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : setTimeout(() => run(performance.now()), 16))
function runFrame(now: number) {
  asked = false
  // A page that was in the background goes on from where it was.
  frameData.delta = frameData.timestamp && now - frameData.timestamp < 40 ? Math.max(now - frameData.timestamp, 1) : 1000 / 60
  frameData.timestamp = now
  frameData.isProcessing = true
  try {
    phases.forEach((phase, index) => {
      at = index
      const queue = [...queues[phase]]
      queues[phase].clear()
      for (const [run, keep] of queue) {
        if (cancelled.delete(run)) continue
        if (keep) queues[phase].set(run, true)
        run(frameData)
      }
      cancelled.clear()
    })
  } finally {
    at = -1
    frameData.isProcessing = false
    wake()
  }
}
const cancelled = new Set<FrameCallback>()
function wake() {
  if (asked || !phases.some((phase) => queues[phase].size)) return
  asked = true
  nextFrame(runFrame)
}
type Schedule = (run: FrameCallback, keepAlive?: boolean, immediate?: boolean) => FrameCallback
export const frame = Object.fromEntries(
  phases.map((phase) => [
    phase,
    (run: FrameCallback, keep = false) => {
      cancelled.delete(run)
      queues[phase].set(run, keep)
      if (at < 0) wake()
      return run
    },
  ]),
) as Record<Phase, Schedule>
export function cancelFrame(run: FrameCallback) {
  for (const phase of phases) queues[phase].delete(run)
  if (at >= 0) cancelled.add(run)
}
let instant: number | undefined
/** The same moment for everything that runs together. */
export const time = {
  now(): number {
    if (instant === undefined) {
      instant = frameData.isProcessing ? frameData.timestamp : performance.now()
      queueMicrotask(() => {
        instant = undefined
      })
    }
    return instant
  },
}
/** Runs after some seconds, in the rhythm of the frames. */
export function delay(run: (overshoot: number) => void, seconds: number): () => void {
  const start = time.now()
  const check: FrameCallback = ({ timestamp }) => {
    const passed = timestamp - start
    if (passed < seconds * 1000) return
    cancelFrame(check)
    run(passed / 1000 - seconds)
  }
  frame.read(check, true)
  return () => cancelFrame(check)
}

// ---- numbers and easings
export const clamp = (min: number, max: number, value: number): number => (value > max ? max : Math.max(value, min))
export const progress = (from: number, to: number, value: number): number => (to === from ? 1 : (value - from) / (to - from))
export const mixNumber = (from: number, to: number, part: number): number => from + (to - from) * part
export const wrap = (min: number, max: number, value: number): number => {
  const size = max - min
  return ((((value - min) % size) + size) % size) + min
}
export const pipe = (...steps: ((value: Any) => Any)[]) => (value: Any): Any => steps.reduce((last, step) => step(last), value)
export const noop = <T>(value: T): T => value
export type EasingFunction = (part: number) => number
export type EasingModifier = (easing: EasingFunction) => EasingFunction
export type BezierDefinition = readonly [number, number, number, number]
export type EasingDefinition = BezierDefinition | 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'circIn' | 'circOut' | 'circInOut' | 'backIn' | 'backOut' | 'backInOut' | 'anticipate'
export type Easing = EasingDefinition | EasingFunction
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): EasingFunction {
  if (x1 === y1 && x2 === y2) return noop
  const curve = (t: number, a: number, b: number) => (((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t + 3 * a) * t
  return (part) => {
    if (part === 0 || part === 1) return part
    let low = 0
    let high = 1
    let t = part
    for (let n = 0; n < 24; n++) {
      const x = curve(t, x1, x2) - part
      if (Math.abs(x) < 1e-7) break
      if (x > 0) high = t
      else low = t
      t = (low + high) / 2
    }
    return curve(t, y1, y2)
  }
}
export const mirrorEasing: EasingModifier = (easing) => (part) => (part <= 0.5 ? easing(2 * part) / 2 : (2 - easing(2 * (1 - part))) / 2)
export const reverseEasing: EasingModifier = (easing) => (part) => 1 - easing(1 - part)
export const easeIn: EasingFunction = /* @__PURE__ */ cubicBezier(0.42, 0, 1, 1)
export const easeOut: EasingFunction = /* @__PURE__ */ cubicBezier(0, 0, 0.58, 1)
export const easeInOut: EasingFunction = /* @__PURE__ */ cubicBezier(0.42, 0, 0.58, 1)
export const circIn: EasingFunction = (part) => 1 - Math.sin(Math.acos(part))
export const circOut: EasingFunction = /* @__PURE__ */ reverseEasing(circIn)
export const circInOut: EasingFunction = /* @__PURE__ */ mirrorEasing(circIn)
export const backOut: EasingFunction = /* @__PURE__ */ cubicBezier(0.33, 1.53, 0.69, 0.99)
export const backIn: EasingFunction = /* @__PURE__ */ reverseEasing(backOut)
export const backInOut: EasingFunction = /* @__PURE__ */ mirrorEasing(backIn)
export const anticipate: EasingFunction = (part) => (part >= 1 ? 1 : part * 2 < 1 ? 0.5 * backIn(part * 2) : 0.5 * (2 - 2 ** (-10 * (part * 2 - 1))))
export const steps = (count: number, direction: 'start' | 'end' = 'end'): EasingFunction => (part) => {
  const place = (direction === 'end' ? Math.min(part, 0.999) : Math.max(part, 0.001)) * count
  return clamp(0, 1, (direction === 'end' ? Math.floor(place) : Math.ceil(place)) / count)
}
const easings: Record<string, EasingFunction> = { linear: noop, easeIn, easeOut, easeInOut, circIn, circOut, circInOut, backIn, backOut, backInOut, anticipate }
export const easingDefinitionToFunction = (easing: Easing): EasingFunction => (typeof easing === 'function' ? easing : typeof easing === 'string' ? (easings[easing] ?? easeOut) : cubicBezier(...(easing as [number, number, number, number])))
const isEasings = (easing: Any): easing is Easing[] => Array.isArray(easing) && typeof easing[0] !== 'number'

// ---- mixing numbers, colors, texts with numbers, lists and objects
type Color = [red: number, green: number, blue: number, alpha: number]
const part = (text: string, whole: number) => (text.endsWith('%') ? (parseFloat(text) / 100) * whole : parseFloat(text))
function parseColor(text: string): Color | undefined {
  if (text[0] === '#') {
    const long = text.length < 6 ? [...text.slice(1)].map((digit) => digit + digit).join('') : text.slice(1)
    const [red = 0, green = 0, blue = 0, alpha = 255] = (long.match(/../g) ?? []).map((pair) => parseInt(pair, 16))
    return [red, green, blue, alpha / 255]
  }
  const found = /^(rgb|hsl)a?\(([^()]*)\)$/i.exec(text)
  if (!found) return
  const [a = '0', b = '0', c = '0', alpha = '1'] = found[2]!.split(/[\s,/]+/).filter(Boolean)
  if (found[1]!.toLowerCase() === 'rgb') return [part(a, 255), part(b, 255), part(c, 255), part(alpha, 1)]
  const hue = parseFloat(a) / 30
  const light = part(c, 1)
  const strength = part(b, 1) * Math.min(light, 1 - light)
  const channel = (n: number) => {
    const k = (n + hue) % 12
    return Math.round(255 * (light - strength * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return [channel(0), channel(8), channel(4), part(alpha, 1)]
}
const colorText = ([red, green, blue, alpha]: Color) => `rgba(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)}, ${Math.round(alpha * 1e5) / 1e5})`
const channel = (from: number, to: number, part: number) => Math.sqrt(Math.max(0, mixNumber(from * from, to * to, part)))
const mixColors = (from: Color, to: Color, part: number): Color => [channel(from[0], to[0], part), channel(from[1], to[1], part), channel(from[2], to[2], part), mixNumber(from[3], to[3], part)]
const pieces = /(#[\da-f]{3,8}\b|(?:rgb|hsl)a?\([^()]*\))|(-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?)/gi
/** The numbers and colors of a text, and what is between them. */
function readText(text: string) {
  const colors: Color[] = []
  const numbers: number[] = []
  const between: string[] = []
  const kinds: ('color' | 'number')[] = []
  let last = 0
  for (const found of text.matchAll(pieces)) {
    between.push(text.slice(last, found.index))
    last = found.index + found[0].length
    const color = found[1] && parseColor(found[1])
    kinds.push(color ? 'color' : 'number')
    if (color) colors.push(color)
    else numbers.push(parseFloat(found[0]))
  }
  between.push(text.slice(last))
  return { colors, numbers, between, kinds }
}
type Mixer<T = Any> = (part: number) => T
const round = (value: number) => Math.round(value * 1e5) / 1e5
function mixTexts(from: string, to: string): Mixer {
  const a = readText(from)
  const b = readText(to)
  if (a.colors.length !== b.colors.length || a.numbers.length < b.numbers.length) return (part) => (part > 0 ? to : from)
  return (part) => {
    let color = 0
    let number = 0
    let text = b.between[0]!
    b.kinds.forEach((kind, i) => {
      text += kind === 'color' ? colorText(mixColors(a.colors[color]!, b.colors[color++]!, part)) : round(mixNumber(a.numbers[number]!, b.numbers[number++]!, part))
      text += b.between[i + 1]
    })
    return text
  }
}
function mixerOf(from: Any, to: Any): Mixer {
  if (typeof from === 'number' && typeof to === 'number') return (part) => mixNumber(from, to, part)
  if (Array.isArray(from) && Array.isArray(to)) {
    const all = from.map((value, i) => mixerOf(value, to[i]))
    return (part) => all.map((mix) => mix(part))
  }
  if (from && to && typeof from === 'object' && typeof to === 'object') {
    const all = Object.keys({ ...from, ...to }).map((key) => [key, key in from && key in to ? mixerOf(from[key], to[key]) : () => from[key] ?? to[key]] as const)
    return (part) => Object.fromEntries(all.map(([key, mix]) => [key, mix(part)]))
  }
  if (typeof from === 'string' && typeof to === 'string') return mixTexts(from, to)
  return (part) => (part > 0 ? to : from)
}
export function mix<T>(from: T, to: T): Mixer<T>
export function mix(from: number, to: number, part: number): number
export function mix(from: Any, to: Any, part?: number): Any {
  return part === undefined ? mixerOf(from, to) : mixNumber(from, to, part)
}
export interface InterpolateOptions<T = Any> {
  clamp?: boolean
  ease?: EasingFunction | EasingFunction[]
  mixer?: (from: T, to: T) => ((part: number) => Any) | undefined
}
export function interpolate<T>(input: readonly number[], output: readonly T[], { clamp: limited = true, ease, mixer }: InterpolateOptions<T> = {}): (value: number) => T {
  if (input.length !== output.length) throw Error('Both input and output ranges must be the same length')
  const count = input.length
  if (count === 1) return () => output[0]!
  if (count === 2 && output[0] === output[1]) return () => output[1]!
  const same = input[0] === input[1]
  const places = input[0]! > input[count - 1]! ? [...input].reverse() : [...input]
  const values = input[0]! > input[count - 1]! ? [...output].reverse() : [...output]
  const mixers = values.slice(1).map((value, i) => {
    const run = (mixer ?? mixerOf)(values[i]!, value) ?? mixerOf(values[i], value)
    const easing = Array.isArray(ease) ? (ease[i] ?? noop) : ease
    return easing ? (part: number) => run(easing(part)) : run
  })
  return (value) => {
    if (same && value < input[0]!) return output[0]!
    const place = limited ? clamp(places[0]!, places[count - 1]!, value) : value
    let i = 0
    while (i < count - 2 && place >= places[i + 1]!) i++
    return mixers[i]!(progress(places[i]!, places[i + 1]!, place))
  }
}
export type TransformOptions<T> = InterpolateOptions<T>
/** The value for a place between others: transform(50, [0, 100], ['#fff', '#000']), or without the first for a function. */
export function transform<T>(value: number, input: readonly number[], output: readonly T[], options?: TransformOptions<T>): T
export function transform<T>(input: readonly number[], output: readonly T[], options?: TransformOptions<T>): (value: number) => T
export function transform(...args: Any[]): Any {
  const now = typeof args[0] === 'number'
  const run = interpolate(args[now ? 1 : 0], args[now ? 2 : 1], args[now ? 3 : 2])
  return now ? run(args[0]) : run
}

// ---- how a value goes from one to another
export interface SpringOptions {
  stiffness?: number
  damping?: number
  mass?: number | 'auto'
  duration?: number
  visualDuration?: number
  bounce?: number
  velocity?: number
  restSpeed?: number
  restDelta?: number
}
export interface InertiaOptions {
  power?: number
  timeConstant?: number
  modifyTarget?: (value: number) => number
  min?: number
  max?: number
  bounceStiffness?: number
  bounceDamping?: number
  velocity?: number
  restDelta?: number
  restSpeed?: number
}
export type RepeatType = 'loop' | 'reverse' | 'mirror'
export interface GeneratorState<T = Any> {
  done: boolean
  value: T
}
export interface KeyframeGenerator<T = Any> {
  /** In milliseconds, or null when it ends by itself. */
  calculatedDuration: number | null
  next: (time: number) => GeneratorState<T>
}
export type GeneratorFactory = (options: Bag) => KeyframeGenerator
export type AnimationGeneratorType = GeneratorFactory | 'decay' | 'spring' | 'keyframes' | 'tween' | 'inertia' | false
export interface ValueTransition extends Omit<SpringOptions, 'velocity'>, Omit<InertiaOptions, 'velocity'> {
  type?: AnimationGeneratorType
  delay?: number
  duration?: number
  velocity?: number
  ease?: Easing | Easing[]
  times?: number[]
  repeat?: number
  repeatType?: RepeatType
  repeatDelay?: number
  from?: Any
  autoplay?: boolean
  /** Joins what the parent transition says. */
  inherit?: boolean
  onUpdate?: (latest: Any) => void
  onPlay?: () => void
  onComplete?: () => void
  onRepeat?: () => void
  onStop?: () => void
}
export type DynamicOption<T> = (index: number, total: number) => T
export type Transition<_V = Any> = ValueTransition & {
  when?: false | 'beforeChildren' | 'afterChildren' | (string & {})
  delayChildren?: number | DynamicOption<number>
  staggerChildren?: number
  staggerDirection?: number
  /** For when the state ends: true uses the same. */
  out?: boolean | Transition
  default?: ValueTransition
  layout?: ValueTransition
  reduceMotion?: boolean
} & { [key: string]: Any }

const visible = (damping: number, critical: number) => {
  // An overdamped spring arrives when the critical one would.
  if (!(damping > 1)) return 1
  const root = Math.sqrt(damping * damping - 1)
  const slow = damping - root
  const fast = damping + root
  const target = 2 * root * Math.exp(-critical) * (1 + critical)
  let low = 0
  let high = 1e4
  for (let n = 0; n < 80; n++) {
    const half = (low + high) / 2
    if (fast * Math.exp(-slow * half) - slow * Math.exp(-fast * half) > target) low = half
    else high = half
  }
  return low / critical
}
const dampingOf = (bounce: number) => (bounce < 0 ? 1 / Math.max(1 + bounce, 0.05) : Math.max(1 - bounce, 0.05))
/** e^-x (x + 1) = 0.001 */
const settled = 9.233413476451586
function physics({ stiffness, damping, mass, duration, visualDuration, bounce }: SpringOptions) {
  const good = (value: Any, zero = false) => (typeof value === 'number' && (zero ? value >= 0 : value > 0) && value < Infinity ? value : undefined)
  const own = [good(stiffness), good(damping, true), good(mass)]
  if (own.some((value) => value !== undefined) || (duration === undefined && bounce === undefined && !visualDuration)) return { stiffness: own[0] ?? 100, damping: own[1] ?? 10, mass: own[2] ?? 1 }
  if (visualDuration) {
    const ratio = dampingOf(bounce ?? 0)
    const root = ((2 * Math.PI) / (visualDuration * 1.2)) * visible(ratio, (2 * Math.PI) / 1.2)
    return { stiffness: root * root, damping: 2 * ratio * root, mass: 1 }
  }
  const ratio = dampingOf(bounce ?? 0.3)
  const seconds = clamp(0.01, 10, (duration ?? 800) / 1000)
  const root = ratio < 1 ? Math.log(ratio / Math.sqrt(1 - ratio * ratio) / 0.001) / (ratio * seconds) : (settled / seconds) * visible(ratio, settled)
  return { stiffness: root * root, damping: 2 * ratio * root, mass: 1, ends: seconds * 1000 }
}
export function spring(options?: (SpringOptions & { keyframes: number[] }) | number, bounce?: number): KeyframeGenerator<number> & { velocity: (time: number) => number; toString: () => string }
export function spring(given: Any = 0.3, bounce = 0.3): Any {
  const options = typeof given === 'object' ? given : { visualDuration: given, bounce, keyframes: [0, 1] }
  const from = options.keyframes[0]
  const target = options.keyframes.at(-1)
  const { stiffness, damping, mass, ends } = physics(options)
  const natural = Math.sqrt(stiffness / mass) / 1000
  const ratio = damping / (2 * Math.sqrt(stiffness * mass))
  const away = target - from
  const start = ends ? 0 : -(options.velocity || 0) / 1000
  const decay = ratio * natural
  const small = Math.abs(away) < 5
  const restSpeed = options.restSpeed || (small ? 0.01 : 2)
  const restDelta = options.restDelta || (small ? 0.005 : 0.5)
  let place: (time: number) => number
  let speed: (time: number) => number
  if (ratio < 1) {
    const wave = natural * Math.sqrt(1 - ratio * ratio)
    const a = (start + decay * away) / wave
    place = (t) => target - Math.exp(-decay * t) * (a * Math.sin(wave * t) + away * Math.cos(wave * t))
    speed = (t) => Math.exp(-decay * t) * ((decay * a + away * wave) * Math.sin(wave * t) + (decay * away - a * wave) * Math.cos(wave * t))
  } else if (ratio === 1) {
    const c = start + natural * away
    place = (t) => target - Math.exp(-natural * t) * (away + c * t)
    speed = (t) => Math.exp(-natural * t) * (natural * c * t - start)
  } else {
    const wave = natural * Math.sqrt(ratio * ratio - 1)
    const p = (start + decay * away) / wave
    const [slow, fast, s, f] = [decay - wave, decay + wave, (away + p) / 2, (away - p) / 2]
    place = (t) => target - s * Math.exp(-slow * t) - f * Math.exp(-fast * t)
    speed = (t) => slow * s * Math.exp(-slow * t) + fast * f * Math.exp(-fast * t)
  }
  const generator = {
    calculatedDuration: ends ?? null,
    velocity: (t: number) => speed(t) * 1000,
    next(t: number) {
      const value = place(t)
      const done = ends ? t >= ends : Math.abs(speed(t) * 1000) <= restSpeed && Math.abs(target - value) <= restDelta
      return { done, value: done ? target : value }
    },
    /** For CSS: transition: `transform ${spring(0.5, 0.2)}`. */
    toString() {
      const total = Math.min(durationOf(generator), 20000)
      const points = Math.max(Math.round(total / 30), 2)
      return `${total}ms linear(${Array.from({ length: points }, (_, i) => Math.round(generator.next((total * i) / (points - 1)).value * 1e4) / 1e4).join(', ')})`
    },
  }
  return generator
}
/** A spring has no fixed time: it ends when it stops moving. */
export function durationOf(generator: KeyframeGenerator): number {
  if (generator.calculatedDuration !== null) return generator.calculatedDuration
  let total = 0
  while (total < 20000 && !generator.next(total).done) total += 50
  return total >= 20000 ? Infinity : total
}
export function inertia({ keyframes, velocity = 0, power = 0.8, timeConstant = 325, modifyTarget, min, max, bounceStiffness = 500, bounceDamping = 10, restDelta = 0.5, restSpeed }: InertiaOptions & { keyframes: number[] }): KeyframeGenerator<number> {
  const from = keyframes[0]!
  const push = power * velocity
  const ideal = from + push
  const target = modifyTarget ? modifyTarget(ideal) : ideal
  const amplitude = target === ideal ? push : target - from
  const left = (t: number) => -amplitude * Math.exp(-t / timeConstant)
  const out = (value: number) => (min !== undefined && value < min) || (max !== undefined && value > max)
  const edge = (value: number) => (min === undefined ? max! : max === undefined ? min : Math.abs(min - value) < Math.abs(max - value) ? min : max)
  let crossed: number | undefined
  let back: KeyframeGenerator<number> | undefined
  const look = (t: number) => {
    const rest = left(t)
    const value = target + rest
    if (back || !out(value)) return { done: Math.abs(rest) <= restDelta, value: Math.abs(rest) <= restDelta ? target : value }
    crossed = t
    back = spring({ keyframes: [value, edge(value)], velocity: (-rest / timeConstant) * 1000, damping: bounceDamping, stiffness: bounceStiffness, restDelta, ...(restSpeed !== undefined && { restSpeed }) })
    return back.next(0)
  }
  look(0)
  return {
    calculatedDuration: null,
    next(t) {
      if (!back) {
        const state = look(t)
        if (!back) return state
      }
      return t >= crossed! ? back!.next(t - crossed!) : { done: false, value: target + left(t) }
    },
  }
}
export function keyframes<T>({ keyframes: values, duration = 300, times, ease = 'easeInOut' }: { keyframes: T[]; duration?: number; times?: number[] | undefined; ease?: Easing | Easing[] | undefined }): KeyframeGenerator<T> {
  const places = (times?.length === values.length ? times : values.map((_, i) => i / (values.length - 1 || 1))).map((place) => place * duration)
  const run = interpolate(places, values, { ease: isEasings(ease) ? ease.map(easingDefinitionToFunction) : values.map(() => easingDefinitionToFunction(ease as Easing)) })
  return { calculatedDuration: duration, next: (t) => ({ done: t >= duration, value: t >= duration ? values.at(-1)! : run(t) }) }
}
const curves: Record<string, GeneratorFactory> = { spring, inertia, decay: inertia, keyframes, tween: keyframes } as Bag

// ---- playing
export type AnimationPlayState = 'idle' | 'running' | 'paused' | 'finished'
export interface AnimationPlaybackControls {
  /** In seconds. */
  time: number
  speed: number
  readonly startTime: number | null
  readonly state: AnimationPlayState
  readonly duration: number
  readonly iterationDuration: number
  play: () => void
  pause: () => void
  /** Stops where it is. */
  stop: () => void
  /** Goes to the end. */
  complete: () => void
  /** Goes back to the start. */
  cancel: () => void
  readonly finished: Promise<Any>
}
export type AnimationPlaybackControlsWithThen = AnimationPlaybackControls & { then: (done: () => void, failed?: () => void) => Promise<void> }
export const MotionGlobalConfig: { skipAnimations?: boolean; instantAnimations?: boolean } = {}
interface PlayOptions extends ValueTransition {
  keyframes: Any[]
}
/** Times inside are in milliseconds. */
export class Player implements AnimationPlaybackControls {
  state: AnimationPlayState = 'idle'
  startTime: number | null = null
  finished!: Promise<void>
  /** Called when it no longer goes on alone. */
  release: (() => void) | undefined
  private generator!: KeyframeGenerator
  private mixed: Mixer | undefined
  private held = 0
  private rate = 1
  private round = 0
  private end!: () => void
  private total: number | undefined
  private started = false
  constructor(private readonly options: PlayOptions) {
    this.renew()
    const { keyframes: values, type } = options
    const numbers = values.every((value) => typeof value === 'number')
    const make = typeof type === 'function' ? type : (curves[type || 'keyframes'] ?? curves.keyframes!)
    const settings = { ...options, ...(options.duration !== undefined && { duration: options.duration * 1000 }) }
    if (make === curves.keyframes || values.length > 2) this.generator = keyframes({ ...settings, keyframes: values })
    else if (numbers) this.generator = make(settings)
    else {
      this.mixed = mixerOf(values[0], values.at(-1))
      this.generator = make({ ...settings, keyframes: [0, 100] })
    }
    if (options.autoplay !== false) this.play()
    else this.pause()
  }
  private renew() {
    this.finished = new Promise((done) => {
      this.end = done
    })
  }
  private get turn() {
    return this.iterationDuration * 1000 + (this.options.repeatDelay ?? 0) * 1000
  }
  /** Seconds before it starts. */
  get wait() {
    return this.options.delay ?? 0
  }
  /** Milliseconds until all is the same again. */
  get loop() {
    return this.turn * ((this.options.repeatType ?? 'loop') === 'loop' ? 1 : 2)
  }
  get iterationDuration() {
    this.total ??= durationOf(this.generator)
    return this.total / 1000
  }
  get duration() {
    const { repeat = 0, repeatDelay = 0 } = this.options
    return this.iterationDuration * (repeat + 1) + repeatDelay * repeat
  }
  /** What it shows at a moment, in milliseconds after the start. */
  at(moment: number): { value: Any; done: boolean; waiting?: boolean; round: number } {
    const { repeat = 0, repeatType = 'loop', delay: wait = 0, keyframes: values } = this.options
    const passed = moment - wait * 1000
    if (passed < 0) return { value: values[0], done: false, waiting: true, round: 0 }
    let inside = passed
    let round = 0
    let generator = this.generator
    if (repeat) {
      const { turn } = this
      const length = this.iterationDuration * 1000
      // At the exact end of a turn it still shows the end.
      round = clamp(0, repeat, Math.ceil(passed / turn) - 1)
      inside = Math.min(passed - round * turn, length)
      if (repeatType !== 'loop' && round % 2) {
        if (repeatType === 'reverse') inside = length - inside
        else generator = this.mirror()
      }
      const over = passed >= this.duration * 1000 - 0.001
      const { value } = generator.next(inside)
      return { value: this.show(value), done: over, round }
    }
    const { value, done } = generator.next(inside)
    return { value: done && this.mixed ? values.at(-1) : this.show(value), done, round }
  }
  private show(value: Any) {
    return this.mixed ? this.mixed(value / 100) : value
  }
  private other: KeyframeGenerator | undefined
  private mirror() {
    const { keyframes: values, type } = this.options
    const make = typeof type === 'function' ? type : (curves[type || 'keyframes'] ?? curves.keyframes!)
    const settings: Bag = { ...this.options, velocity: 0, keyframes: this.mixed ? [100, 0] : [...values].reverse() }
    if (settings.duration !== undefined) settings.duration *= 1000
    this.other ??= make(settings)
    return this.other
  }
  /** Units in a second, now. */
  velocity(): number {
    if (this.mixed || this.state !== 'running') return 0
    const now = this.elapsed()
    const [before, after] = [this.at(Math.max(now - 5, 0)), this.at(now)]
    return typeof after.value === 'number' && now > 0 && !after.waiting ? ((after.value - before.value) / Math.min(now, 5)) * 1000 : 0
  }
  private elapsed(now = time.now()) {
    return this.state === 'running' && this.startTime !== null ? Math.round(now - this.startTime) * this.rate : this.held
  }
  private tick = ({ timestamp }: FrameData) => {
    if (this.startTime === null) this.startTime = timestamp - this.held / this.rate
    this.draw(this.elapsed(Math.max(timestamp, this.startTime)))
  }
  private draw(moment: number) {
    const { onUpdate, onRepeat, delay: wait = 0 } = this.options
    if (this.rate < 0 && moment <= wait * 1000) {
      onUpdate?.(this.at(wait * 1000).value)
      return this.finish()
    }
    const now = this.at(moment)
    if (now.waiting) return onUpdate?.(now.value)
    if (now.round > this.round) onRepeat?.()
    this.round = now.round
    onUpdate?.(now.value)
    if (now.done && this.state === 'running' && this.rate > 0) this.finish()
  }
  private finish() {
    this.held = this.elapsed()
    this.halt('finished')
    this.options.onComplete?.()
    this.end()
  }
  private letGo() {
    const { release } = this
    this.release = undefined
    release?.()
  }
  private halt(state: AnimationPlayState) {
    this.state = state
    cancelFrame(this.tick)
    this.letGo()
  }
  play() {
    if (this.state === 'running') return
    if (this.state === 'finished') {
      this.held = this.rate < 0 ? this.duration * 1000 : 0
      this.renew()
    }
    this.state = 'running'
    this.startTime = time.now() - this.held / this.rate
    if (!this.started) this.options.onPlay?.()
    this.started = true
    frame.update(this.tick, true)
  }
  pause() {
    this.held = this.elapsed()
    this.halt('paused')
  }
  stop() {
    if (this.state === 'finished' || this.state === 'idle') return
    this.held = this.elapsed()
    this.halt('idle')
    this.options.onStop?.()
    this.end()
  }
  complete() {
    if (this.state === 'finished') return
    const { repeat = 0, repeatType, keyframes: values, onUpdate } = this.options
    const last = repeat && repeat !== Infinity && repeatType && repeatType !== 'loop' && repeat % 2 ? values[0] : this.generator.calculatedDuration === null && Number.isFinite(this.iterationDuration) ? this.show(this.generator.next(this.iterationDuration * 1000).value) : values.at(-1)
    onUpdate?.(last)
    this.finish()
  }
  cancel() {
    this.halt('idle')
    this.held = 0
    this.options.onUpdate?.(this.at((this.options.delay ?? 0) * 1000).value)
    this.end()
  }
  get time() {
    return this.elapsed() / 1000
  }
  set time(seconds) {
    this.letGo()
    this.held = seconds * 1000
    if (this.state === 'running') this.startTime = time.now() - this.held / this.rate
    else if (this.state !== 'paused') this.state = 'paused'
    this.started = true
    this.draw(this.held)
  }
  get speed() {
    return this.rate
  }
  set speed(rate) {
    this.letGo()
    const held = this.elapsed()
    this.rate = rate
    this.held = held
    if (this.state === 'running') this.startTime = time.now() - held / rate
  }
}
/** Many animations with the same buttons. */
export class GroupPlayback implements AnimationPlaybackControls {
  constructor(readonly animations: AnimationPlaybackControls[]) {}
  private all(run: (animation: AnimationPlaybackControls) => void) {
    for (const animation of this.animations) run(animation)
  }
  get finished() {
    return Promise.all(this.animations.map(({ finished }) => finished))
  }
  // biome-ignore lint/suspicious/noThenProperty: await animate(…) waits for the end
  then(done: () => void, failed?: () => void): Promise<void> {
    return this.finished.then(() => {}).then(done, failed)
  }
  get state() {
    return this.animations[0]?.state ?? 'finished'
  }
  get startTime() {
    return this.animations[0]?.startTime ?? null
  }
  get duration() {
    return Math.max(0, ...this.animations.map(({ duration }) => duration))
  }
  get iterationDuration() {
    return Math.max(0, ...this.animations.map(({ iterationDuration }) => iterationDuration))
  }
  get time() {
    return this.animations[0]?.time ?? 0
  }
  set time(seconds) {
    this.all((animation) => {
      animation.time = seconds
    })
  }
  get speed() {
    return this.animations[0]?.speed ?? 1
  }
  set speed(rate) {
    this.all((animation) => {
      animation.speed = rate
    })
  }
  play = () => this.all((animation) => animation.play())
  pause = () => this.all((animation) => animation.pause())
  stop = () => this.all((animation) => animation.stop())
  complete = () => this.all((animation) => animation.complete())
  cancel = () => this.all((animation) => animation.cancel())
}

// ---- values that move
export interface MotionValueEventCallbacks<V> {
  animationStart: () => void
  animationComplete: () => void
  animationCancel: () => void
  change: (latest: V) => void
  destroy: () => void
}
type Following<V> = (next: V, now: (value: V) => void) => void
export interface MotionValueOptions {
  owner?: unknown
}
const seen = /* @__PURE__ */ Symbol.for('tessurix.motion-value')
export class MotionValue<V = Any> {
  readonly [seen] = true
  /** What it is doing now. */
  animation: AnimationPlaybackControls | undefined
  hasAnimated = false
  private current: V
  private before: V | undefined
  private previous: V | undefined
  private updated = -Infinity
  private earlier = -Infinity
  private readonly listeners = new Map<string, Set<(latest: Any) => void>>()
  private follow: Following<V> | undefined
  private unfollow: (() => void) | undefined
  constructor(initial: V, _options?: MotionValueOptions) {
    this.current = initial
  }
  get(): V {
    reading?.add(this)
    return this.current
  }
  getPrevious(): V | undefined {
    return this.previous
  }
  /** Units in a second. */
  getVelocity(): number {
    if (this.animation instanceof Player) return this.animation.velocity()
    const [now, before] = [parseFloat(String(this.current)), parseFloat(String(this.before))]
    const passed = Math.min(this.updated - this.earlier, 30)
    return time.now() - this.updated > 30 || !(passed > 0) || Number.isNaN(now - before) ? 0 : ((now - before) / passed) * 1000
  }
  set(value: V): void {
    if (this.follow) this.follow(value, (next) => this.write(next))
    else this.write(value)
  }
  private write(value: V) {
    const now = time.now()
    if (now !== this.updated) {
      this.earlier = this.updated
      this.before = this.current
      this.updated = now
    }
    this.previous = this.current
    this.current = value
    if (this.previous !== value) this.tell('change', value)
  }
  /** Changes without an animation and without a speed. */
  jump(value: V, end = true): void {
    if (end) this.stop()
    this.write(value)
    this.before = value
    this.earlier = -Infinity
    this.updated = -Infinity
  }
  on<E extends keyof MotionValueEventCallbacks<V>>(event: E, run: MotionValueEventCallbacks<V>[E]): () => void {
    let all = this.listeners.get(event)
    if (!all) this.listeners.set(event, (all = new Set()))
    all.add(run)
    return () => void all.delete(run)
  }
  /** @deprecated Use on('change', …). */
  onChange(run: (latest: V) => void): () => void {
    return this.on('change', run)
  }
  private tell(event: keyof MotionValueEventCallbacks<V>, value?: V) {
    for (const run of [...(this.listeners.get(event) ?? [])]) run(value)
  }
  clearListeners(): void {
    this.listeners.clear()
  }
  attach(follow: Following<V>, stop: () => void): void {
    this.unfollow?.()
    this.follow = follow
    this.unfollow = stop
  }
  run(start: (done: () => void) => AnimationPlaybackControls | undefined): Promise<void> {
    this.stop()
    this.hasAnimated = true
    return new Promise((done) => {
      const animation = start(() => {
        if (this.animation === animation) this.animation = undefined
        this.tell('animationComplete')
        done()
      })
      this.animation = animation
      this.tell('animationStart')
    })
  }
  stop(): void {
    const { animation } = this
    if (!animation) return
    this.animation = undefined
    animation.stop()
    this.tell('animationCancel')
  }
  isAnimating(): boolean {
    return !!this.animation
  }
  destroy(): void {
    this.tell('destroy')
    this.clearListeners()
    this.stop()
    this.unfollow?.()
  }
}
let reading: Set<MotionValue> | undefined
/** What a function read, to run it again when something changes. */
export function readsOf<T>(run: () => T): [value: T, values: Set<MotionValue>] {
  const before = reading
  const values = new Set<MotionValue>()
  reading = values
  try {
    return [run(), values]
  } finally {
    reading = before
  }
}
export const motionValue = <V>(initial: V, options?: MotionValueOptions): MotionValue<V> => new MotionValue(initial, options)
export const isMotionValue = (value: unknown): value is MotionValue => !!value && typeof value === 'object' && seen in value
/** A value made from others. The function runs once in a frame. */
export function followValues<T>(value: MotionValue<T>, compute: () => T, sources: Iterable<MotionValue>): () => void {
  const renew = () => value.set(compute())
  const late = () => void frame.preRender(renew)
  const stops = [...sources].map((source) => source.on('change', late))
  return () => {
    for (const stop of stops) stop()
    cancelFrame(renew)
  }
}
/** new values go there with a spring: attachFollow(y, x, { stiffness: 300 }). */
export function attachFollow(value: MotionValue, source: Any, options: ValueTransition = {}): () => void {
  const unit = typeof value.get() === 'string' ? String(value.get()).replace(/[\d.-]/g, '') : ''
  const number = (from: Any) => (typeof from === 'number' ? from : parseFloat(from))
  let player: Player | undefined
  let place = number(value.get())
  const go = (target: Any, write: (next: Any) => void) => {
    const velocity = player?.velocity() ?? 0
    player?.stop()
    if (place === number(target)) return write(target)
    player = new Player({
      type: 'spring',
      restDelta: 0.001,
      restSpeed: 0.01,
      ...options,
      velocity,
      keyframes: [place, number(target)],
      onUpdate(latest: number) {
        place = latest
        write(unit ? latest + unit : latest)
      },
    })
    value.animation = player
  }
  value.attach(go, () => player?.stop())
  const stop = isMotionValue(source) ? source.on('change', (latest) => value.set(latest)) : undefined
  return () => {
    stop?.()
    player?.stop()
  }
}

// ---- what goes to the element
const moves = ['transformPerspective', 'x', 'y', 'z', 'translateX', 'translateY', 'translateZ', 'scale', 'scaleX', 'scaleY', 'scaleZ', 'rotate', 'rotateX', 'rotateY', 'rotateZ', 'skew', 'skewX', 'skewY']
const isMove = /* @__PURE__ */ new Set(moves)
const origins = /^origin[XYZ]$/
/** What a visitor who asks for less motion does not see moving. */
const positional = /* @__PURE__ */ new Set([...moves, 'width', 'height', 'top', 'left', 'right', 'bottom', 'inset'])
const pixels =
  /^(?:x|y|z|translate[XYZ]|perspective|transformPerspective|originZ|(?:min|max)?(?:width|height|inlineSize|blockSize)|top|right|bottom|left|inset\w*|(?:margin|padding|scrollMargin|scrollPadding)\w*|border\w*(?:Width|Radius)|outline(?:Width|Offset)|(?:row|column)?gap|(?:grid)?(?:row|column)gap|fontSize|letterSpacing|wordSpacing|textIndent|strokeWidth|(?:background|mask)Position[XY]|flexBasis|columnWidth)$/i
const unitOf = (key: string) => (pixels.test(key) ? 'px' : /^(?:rotate|skew)/.test(key) ? 'deg' : /^origin[XY]$/.test(key) ? '%' : '')
const withUnit = (key: string, value: Any): string => {
  if (typeof value !== 'number') return String(value)
  if (/^origin[XY]$/.test(key)) return value * 100 + '%'
  if (key === 'strokeWidth') return String(value)
  return round(value) + unitOf(key)
}
const restOf = (key: string) => (key.startsWith('scale') ? 1 : 0)
/** Drawn as attributes, and not with CSS. */
const drawn = /^(?:d|c[xy]|r|r[xy]|f[xy]|[xy][12]|d[xy]|points|viewBox|offset|stdDeviation|baseFrequency|numOctaves|seed|scale|k[1-4]|values|surfaceScale|specular\w+|diffuse\w+|startOffset|textLength|markerWidth|markerHeight|ref[XY]|patternTransform|gradientTransform|result|in2?|radius|azimuth|elevation|attr[XYZ]|attrScale)$/
const strokes = /* @__PURE__ */ new Set(['pathLength', 'pathOffset', 'pathSpacing'])
export type TransformTemplate = (latest: Bag, generated: string) => string
export interface Drawing {
  style: Record<string, string>
  attrs: Record<string, string>
}
/** The style and the attributes for these values. The server uses it too. */
export function drawingOf(values: Bag, svg = false, template?: TransformTemplate): Drawing {
  const style: Record<string, string> = {}
  const attrs: Record<string, string> = {}
  let text = ''
  let moved = false
  for (const key of moves) {
    const value = values[key]
    if (value === undefined || value === null) continue
    moved = true
    if (value === restOf(key) || parseFloat(value) === restOf(key)) continue
    const name = key === 'transformPerspective' ? 'perspective' : key.length === 1 ? 'translate' + key.toUpperCase() : key
    text += `${text && ' '}${name}(${withUnit(key, value)})`
  }
  if (moved || template) style.transform = template ? template(values, text) : text || 'none'
  let origin = false
  for (const key in values) {
    const value = values[key]
    if (value === undefined || value === null || isMove.has(key)) continue
    if (origins.test(key)) origin = true
    else if (strokes.has(key)) continue
    else if (svg && drawn.test(key)) attrs[key.startsWith('attr') ? key.slice(4).toLowerCase() : key] = String(value)
    else style[key] = withUnit(key, value)
  }
  if (origin) style.transformOrigin = `${withUnit('originX', values.originX ?? 0.5)} ${withUnit('originY', values.originY ?? 0.5)} ${withUnit('originZ', values.originZ ?? 0)}`
  if (svg && moved) {
    style.transformBox ??= 'fill-box'
    style.transformOrigin ??= '50% 50%'
  }
  if (values.pathLength !== undefined && svg) {
    attrs.pathLength = '1'
    attrs['stroke-dashoffset'] = String(-(values.pathOffset ?? 0))
    attrs['stroke-dasharray'] = `${round(values.pathLength)} ${round(values.pathSpacing ?? 1 - values.pathLength)}`
  }
  return { style, attrs }
}
function writeStyle(el: Element, key: string, value: string) {
  const { style } = el as HTMLElement
  if (key.startsWith('--')) style.setProperty(key, value)
  else (style as Bag)[key] = value
}

// ---- states of an element
export type Target = { [key: string]: Any }
export type TargetAndTransition = Target & { transition?: Transition; transitionEnd?: Target }
export type TargetResolver = (custom: Any, current: Target, velocity: Target) => TargetAndTransition | string
export type Variant = TargetAndTransition | TargetResolver
export type Variants = { [name: string]: Variant }
export type VariantLabels = string | string[]
export type AnimationDefinition = VariantLabels | TargetAndTransition | TargetResolver
export interface Point {
  x: number
  y: number
}
export interface Edges {
  top: number
  left: number
  bottom: number
  right: number
}
export interface Axis {
  min: number
  max: number
}
export interface Box {
  x: Axis
  y: Axis
}
export interface EventInfo {
  point: Point
}
export type TapInfo = EventInfo
export interface PanInfo {
  point: Point
  delta: Point
  offset: Point
  /** Pixels in a second. */
  velocity: Point
}
type PointerCallback<I = PanInfo> = (event: PointerEvent, info: I) => void
export interface ViewportOptions {
  root?: { current: Element | null }
  once?: boolean
  margin?: string
  amount?: 'some' | 'all' | number
}
export interface MotionOptions {
  initial?: AnimationDefinition | boolean | undefined
  animate?: AnimationDefinition | boolean | AnimationControls | undefined
  exit?: AnimationDefinition | undefined
  variants?: Variants | undefined
  transition?: Transition | undefined
  custom?: Any
  inherit?: boolean | undefined
  whileHover?: AnimationDefinition | undefined
  whileTap?: AnimationDefinition | undefined
  whileFocus?: AnimationDefinition | undefined
  whileInView?: AnimationDefinition | undefined
  whileDrag?: AnimationDefinition | undefined
  viewport?: ViewportOptions | undefined
  onUpdate?: ((latest: Target) => void) | undefined
  onAnimationStart?: ((definition: Any) => void) | undefined
  onAnimationComplete?: ((definition: Any) => void) | undefined
  onHoverStart?: PointerCallback<EventInfo> | undefined
  onHoverEnd?: PointerCallback<EventInfo> | undefined
  onTap?: PointerCallback<TapInfo> | undefined
  onTapStart?: PointerCallback<TapInfo> | undefined
  onTapCancel?: PointerCallback<TapInfo> | undefined
  globalTapTarget?: boolean | undefined
  propagate?: { tap?: boolean } | undefined
  onViewportEnter?: ((entry: IntersectionObserverEntry | null) => void) | undefined
  onViewportLeave?: ((entry: IntersectionObserverEntry | null) => void) | undefined
  onPan?: PointerCallback | undefined
  onPanStart?: PointerCallback | undefined
  onPanEnd?: PointerCallback | undefined
  onPanSessionStart?: PointerCallback<EventInfo> | undefined
  drag?: boolean | 'x' | 'y' | undefined
  dragConstraints?: false | Partial<Edges> | Element | { current: Element | null } | undefined
  dragElastic?: boolean | number | Partial<Edges> | undefined
  dragMomentum?: boolean | undefined
  dragTransition?: InertiaOptions | undefined
  dragDirectionLock?: boolean | undefined
  dragPropagation?: boolean | undefined
  dragSnapToOrigin?: boolean | 'x' | 'y' | undefined
  dragListener?: boolean | undefined
  dragControls?: DragControls | undefined
  onDragStart?: PointerCallback | undefined
  onDrag?: PointerCallback | undefined
  onDragEnd?: PointerCallback | undefined
  onDirectionLock?: ((axis: 'x' | 'y') => void) | undefined
  onDragTransitionEnd?: (() => void) | undefined
  onMeasureDragConstraints?: ((constraints: Edges) => Edges | undefined) | undefined
  layout?: boolean | 'position' | 'size' | 'preserve-aspect' | 'x' | 'y' | undefined
  layoutId?: string | undefined
  layoutDependency?: Any
  layoutScroll?: boolean | undefined
  layoutRoot?: boolean | undefined
  onLayoutAnimationStart?: (() => void) | undefined
  onLayoutAnimationComplete?: (() => void) | undefined
  onBeforeLayoutMeasure?: ((box: Box) => void) | undefined
  onLayoutMeasure?: ((box: Box, before: Box) => void) | undefined
  transformTemplate?: TransformTemplate | undefined
  style?: Bag | undefined
}
/** The names above, which do not go to the HTML. */
export const motionProps: ReadonlySet<string> = /* @__PURE__ */ new Set(
  'initial animate exit variants transition custom inherit whileHover whileTap whileFocus whileInView whileDrag viewport onUpdate onAnimationStart onAnimationComplete onHoverStart onHoverEnd onTap onTapStart onTapCancel globalTapTarget propagate onViewportEnter onViewportLeave onPan onPanStart onPanEnd onPanSessionStart drag dragConstraints dragElastic dragMomentum dragTransition dragDirectionLock dragPropagation dragSnapToOrigin dragListener dragControls onDragStart onDrag onDragEnd onDirectionLock onDragTransitionEnd onMeasureDragConstraints layout layoutId layoutDependency layoutScroll layoutRoot layoutCrossfade layoutAnchor onLayoutAnimationStart onLayoutAnimationComplete onBeforeLayoutMeasure onLayoutMeasure transformTemplate values ignoreStrict'.split(
    ' ',
  ),
)
export type ReducedMotionConfig = 'always' | 'never' | 'user'
export interface MotionSettings {
  transition?: Transition | undefined
  reducedMotion?: ReducedMotionConfig | undefined
  skipAnimations?: boolean | undefined
}
const types = ['animate', 'whileInView', 'whileFocus', 'whileHover', 'whileTap', 'whileDrag', 'exit'] as const
export type AnimationType = (typeof types)[number]
type Definition = string | TargetAndTransition | TargetResolver
const listOf = (definition: Any): Definition[] => (Array.isArray(definition) ? definition : [definition])
const isLabel = (value: Any): value is VariantLabels => typeof value === 'string' || Array.isArray(value)
const isControls = (value: Any): value is AnimationControls => !!value && typeof value === 'object' && typeof value.start === 'function'
const same = (a: Any, b: Any): boolean => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, i) => value === b[i]))
const lessMotion = () => inBrowser && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
interface Want {
  value: Any
  type: AnimationType
  definition: Definition
  transition: Transition | undefined
  /** Only in transitionEnd. */
  late: boolean
}
interface SyncOptions {
  delay?: number
  still?: boolean
  force?: Set<string> | undefined
  /** The elements inside go again too. */
  all?: boolean
  override?: Transition | undefined
}
const nodes = /* @__PURE__ */ new WeakMap<Element, MotionNode>()
const settingOf = (transition: Transition | undefined, key: string): Transition | undefined => {
  const own = transition?.[key] ?? transition?.default
  return own ? (own.inherit ? { ...transition, ...own } : own) : transition
}
const orchestration = /* @__PURE__ */ new Set(['when', 'delay', 'delayChildren', 'staggerChildren', 'staggerDirection', 'repeat', 'repeatType', 'repeatDelay', 'from', 'elapsed', 'out', 'default', 'layout', 'inherit', 'velocity', 'autoplay', 'onUpdate', 'onPlay', 'onComplete', 'onRepeat', 'onStop', 'reduceMotion'])
const tells = (transition: Transition) => Object.keys(transition).some((key) => !orchestration.has(key) && !(transition[key] && typeof transition[key] === 'object' && !Array.isArray(transition[key])))
/** What it does when the transition does not say. */
function usual(key: string, frames: Any[]): ValueTransition {
  if (frames.length > 2) return { type: 'keyframes', duration: 0.8 }
  if (!isMove.has(key)) return { type: 'keyframes', ease: [0.25, 0.1, 0.35, 1], duration: 0.3 }
  return key.startsWith('scale') ? { type: 'spring', stiffness: 550, damping: frames[1] === 0 ? 2 * Math.sqrt(550) : 30, restSpeed: 10 } : { type: 'spring', stiffness: 500, damping: 25, restSpeed: 10 }
}
const measured = /^(?:width|height|top|left|right|bottom|(?:min|max)(?:Width|Height)|(?:margin|padding)\w*|flexBasis|(?:row|column)?gap)$/i
let canvas: CanvasRenderingContext2D | null | undefined
/** Any color of CSS as numbers. */
function plainColor(text: string): string {
  canvas ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!canvas) return text
  canvas.clearRect(0, 0, 1, 1)
  canvas.fillStyle = '#000'
  canvas.fillStyle = text
  canvas.fillRect(0, 0, 1, 1)
  const [red, green, blue, alpha] = canvas.getImageData(0, 0, 1, 1).data as unknown as Color
  return `rgba(${red}, ${green}, ${blue}, ${Math.round((alpha / 255) * 1e3) / 1e3})`
}
const readable = /^-?[\d.]+[a-z%]*$|^#|^(?:rgb|hsl)a?\([^()]*\)$/i
/** 'none' with the shape of the other, to go from nothing to a shadow or a filter. */
const emptyOf = (text: string) => text.replace(/(brightness|contrast|saturate|opacity)\([^()]*\)/g, '$1(1)').replace(pieces, (found, color, _number, place: number, all: string) => (color ? colorText([...(parseColor(color) ?? [0, 0, 0, 1]).slice(0, 3), 0] as unknown as Color) : /(?:brightness|contrast|saturate|opacity)\($/.test(all.slice(0, place)) ? found : '0'))

/** An element that moves. */
export class MotionNode {
  readonly values = new Map<string, MotionValue>()
  readonly children = new Set<MotionNode>()
  readonly base: Bag = {}
  props: MotionOptions
  settings: MotionSettings
  parent: MotionNode | undefined
  el: HTMLElement | SVGElement | undefined
  svg: boolean
  /** Set by AnimatePresence. */
  presence: { initial?: boolean | undefined; isPresent: boolean; custom?: Any } | undefined
  layout: LayoutState | undefined
  started = false
  /** A drag goes on from the new place. */
  shift: ((by: Point) => void) | undefined
  private readonly on = new Set<AnimationType>(['animate'])
  private want = new Map<string, Want>()
  private labels: Partial<Record<AnimationType, string>> = {}
  private controlled: { labels: string[]; target: TargetAndTransition; named: boolean } | undefined
  private readonly watched = new Map<string, () => void>()
  private readonly cleanups: (() => void)[] = []
  private readonly features = new Map<string, () => void>()
  private readonly held = new Map<string, { keys: Set<string>; animation: Animation }>()
  private drawnNow: Drawing = { style: {}, attrs: {} }
  private run = 0
  constructor(props: MotionOptions, { parent, svg = false, settings = {}, presence }: { parent?: MotionNode | undefined; svg?: boolean; settings?: MotionSettings; presence?: MotionNode['presence'] } = {}) {
    this.props = props
    this.parent = parent
    this.svg = svg
    this.settings = settings
    this.presence = presence
    this.takeStyle()
    const first = this.firstTarget()
    for (const key in first) this.setValue(key, first[key])
  }
  // ---- values
  latest(): Target {
    return Object.fromEntries([...this.values].map(([key, value]) => [key, value.get()]))
  }
  private speeds(): Target {
    return Object.fromEntries([...this.values].map(([key, value]) => [key, value.getVelocity()]))
  }
  /** A style with values that move, and the short names of transform. */
  private takeStyle(before: Bag = {}) {
    const style = this.props.style ?? {}
    for (const key in style) {
      const value = style[key]
      if (isMotionValue(value)) {
        if (this.values.get(key) !== value) this.bind(key, value)
      } else if (isMove.has(key) || origins.test(key) || strokes.has(key) || key in this.base) {
        if (before[key] === value) continue
        this.base[key] = value
        if (!this.want.has(key)) this.setValue(key, value)
      }
    }
    for (const key in before)
      if (!(key in style) && this.values.has(key)) {
        if (isMotionValue(before[key]) || !this.want.has(key)) this.drop(key)
        delete this.base[key]
      }
  }
  private drop(key: string) {
    this.watched.get(key)?.()
    this.watched.delete(key)
    this.values.delete(key)
    this.schedule()
  }
  bind(key: string, value: MotionValue) {
    this.watched.get(key)?.()
    this.values.set(key, value)
    // A component that is drawn and never enters the page does not listen.
    if (this.el) this.watched.set(key, value.on('change', () => this.changed(key)))
    this.schedule()
  }
  getValue(key: string): MotionValue {
    let value = this.values.get(key)
    if (!value) {
      const now = this.read(key)
      if (this.base[key] === undefined) this.base[key] = this.props.style?.[key] ?? now
      this.bind(key, (value = new MotionValue(now)))
    }
    return value
  }
  setValue(key: string, given: Any) {
    const value = Array.isArray(given) ? given.at(-1) : given
    if (isMotionValue(value)) return this.bind(key, value)
    const now = this.values.get(key)
    if (now) now.jump(value)
    else this.bind(key, new MotionValue(value))
  }
  /** What the element shows when nobody gave the value. */
  private read(key: string): Any {
    const { el } = this
    if (!el) return isMove.has(key) ? restOf(key) : undefined
    if (isMove.has(key)) return this.readMove(key)
    if (origins.test(key)) return key === 'originZ' ? 0 : 0.5
    if (key === 'pathLength') return 1
    if (strokes.has(key)) return key === 'pathSpacing' ? 1 : 0
    if (this.svg && drawn.test(key)) {
      const text = el.getAttribute(key.startsWith('attr') ? key.slice(4).toLowerCase() : key)
      return text !== null && /^-?[\d.]+$/.test(text) ? Number(text) : (text ?? 0)
    }
    const all = getComputedStyle(el)
    const text = key.startsWith('--') ? all.getPropertyValue(key).trim() : ((all as Bag)[key] ?? '')
    return /^-?[\d.]+(?:px)?$/.test(text) && (text.endsWith('px') ? unitOf(key) === 'px' : true) ? parseFloat(text) : text
  }
  private readMove(key: string): number {
    // Only the first time: after that the transform is ours.
    if ([...this.values.keys()].some((name) => isMove.has(name)) || this.layout?.moving) return restOf(key)
    const text = getComputedStyle(this.el!).transform
    if (!text || text === 'none') return restOf(key)
    const m = new DOMMatrixReadOnly(text)
    const found: Bag = { x: m.m41, y: m.m42, z: m.m43, scale: (Math.hypot(m.a, m.b) + Math.hypot(m.c, m.d)) / 2, scaleX: Math.hypot(m.a, m.b), scaleY: Math.hypot(m.c, m.d), rotate: (Math.atan2(m.b, m.a) * 180) / Math.PI }
    return found[key] ?? restOf(key)
  }
  // ---- which state gives each value
  private get controls() {
    return types.some((type) => isLabel(this.props[type])) || this.props.initial !== undefined && isLabel(this.props.initial) || isControls(this.props.animate)
  }
  private get above(): MotionNode | undefined {
    return this.props.inherit === false ? undefined : this.parent
  }
  private definitions(type: AnimationType): Definition[] {
    const own = this.props[type] as Any
    if (type === 'animate' && isControls(own)) {
      const { labels, target, named } = this.controlled ?? { labels: [], target: {}, named: false }
      return named ? [target, ...labels] : [...labels, target]
    }
    if (own === undefined || own === null) return this.above?.labelsFor(type) ?? []
    return typeof own === 'boolean' || !this.on.has(type) ? [] : listOf(own)
  }
  /** The names that the elements inside receive. */
  labelsFor(type: AnimationType): string[] {
    const own = this.props[type] as Any
    if (type === 'animate' && isControls(own)) return this.controlled?.labels ?? []
    if (isLabel(own)) return this.on.has(type) ? listOf(own).filter((name) => typeof name === 'string') : []
    return this.controls || own === false ? [] : (this.above?.labelsFor(type) ?? [])
  }
  private givenFirst(): Any {
    const { initial } = this.props
    if (this.controls) return initial === false || isLabel(initial) ? initial : undefined
    return this.props.inherit === false ? undefined : this.parent?.givenFirst()
  }
  private firstLabels(): Any {
    const { initial } = this.props
    if (initial !== undefined) return initial
    return this.controls ? undefined : this.above?.givenFirst()
  }
  resolve(definition: Definition | undefined, type?: AnimationType): TargetAndTransition | undefined {
    let found: Any = typeof definition === 'string' ? this.props.variants?.[definition] : definition
    if (typeof found === 'function') found = found((type === 'exit' ? this.presence?.custom : undefined) ?? this.props.custom ?? this.presence?.custom, this.latest(), this.speeds())
    return typeof found === 'string' ? this.resolve(found, type) : (found ?? undefined)
  }
  private targetOf(definitions: Definition[]): Bag {
    const all: Bag = {}
    for (const definition of definitions) {
      const { transition: _, transitionEnd, ...target } = this.resolve(definition) ?? {}
      Object.assign(all, target, transitionEnd)
    }
    return all
  }
  get still(): boolean {
    return this.firstLabels() === false || this.presence?.initial === false
  }
  /** What the first drawing shows, in the server too. */
  private firstTarget(): Bag {
    const first = this.firstLabels()
    const own = this.presence?.initial === false || first === false ? this.definitions('animate') : first === undefined || first === true ? [] : listOf(first)
    const target = this.targetOf(own)
    for (const key in target) if (Array.isArray(target[key])) target[key] = this.still ? target[key].at(-1) : target[key][0]
    for (const key in target) if (target[key] === null || target[key] === undefined) delete target[key]
    return target
  }
  private wanted(): Map<string, Want> {
    const all = new Map<string, Want>()
    for (const type of types)
      for (const definition of this.definitions(type)) {
        const { transition, transitionEnd, ...target } = this.resolve(definition, type) ?? {}
        for (const [key, value] of Object.entries({ ...transitionEnd, ...target })) if (value !== undefined && value !== null) all.set(key, { value, type, definition, transition: transition ?? undefined, late: !(key in target) })
      }
    return all
  }
  private get usualTransition(): Transition | undefined {
    const { transition } = this.props
    return transition?.inherit ? { ...this.settings.transition, ...transition } : (transition ?? this.settings.transition)
  }
  private joined(transition: Transition | undefined): Transition | undefined {
    return transition?.inherit ? { ...this.usualTransition, ...transition } : (transition ?? this.usualTransition)
  }
  /** Goes to what the states ask for now. Only what changed moves. */
  sync({ delay: wait = 0, still = false, force, override, all: again = false }: SyncOptions = {}): Promise<unknown> {
    const run = ++this.run
    const next = this.wanted()
    const before = this.want
    const names: Partial<Record<AnimationType, string>> = {}
    const renamed = new Set<AnimationType>()
    for (const type of types) {
      names[type] = this.definitions(type).filter((definition) => typeof definition === 'string').join()
      if (names[type] !== (this.labels[type] ?? '')) renamed.add(type)
    }
    const groups = new Map<Definition | undefined, { type: AnimationType; target: Bag; transition: Transition | undefined }>()
    const first = this.firstLabels()
    const start = first && typeof first !== 'boolean' ? this.resolve(listOf(first)[0]) : undefined
    const leaving = (key: string) => {
      const old = before.get(key)
      const out = old?.transition?.out
      return out === true ? old!.transition : out || undefined
    }
    const add = (key: string, value: Any, want: Want | undefined, transition: Transition | undefined) => {
      let group = groups.get(want?.definition)
      if (!group) groups.set(want?.definition, (group = { type: want?.type ?? 'animate', target: {}, transition }))
      if (!want?.late) group.target[key] = value
      const out = leaving(key)
      if (out && before.get(key)!.type !== want?.type) group.transition = { ...group.transition, [key]: out }
    }
    for (const [key, want] of next) {
      const old = before.get(key)
      if (!force?.has(key) && old && same(old.value, want.value) && !(Array.isArray(want.value) && old.type === want.type && renamed.has(want.type))) continue
      add(key, want.value, want, want.transition)
    }
    for (const key of before.keys())
      if (!next.has(key)) {
        const back = start?.[key] ?? this.base[key]
        if (back !== undefined && back !== null) add(key, back, undefined, start?.transition)
      }
    this.want = next
    this.labels = names
    const inside = renamed.size || !this.started ? this.variantChildren() : []
    // The change of highest priority orders the elements inside.
    const main = [...renamed].at(-1)
    const orders = main && this.definitions(main).map((definition) => this.resolve(definition, main)?.transition).find(Boolean)
    const order = override ?? this.joined(orders ?? undefined) ?? {}
    const own = (): Promise<unknown> => {
      if (run !== this.run) return Promise.resolve()
      if (still) {
        for (const [definition, { type, target }] of groups) {
          for (const key in target) this.setValue(key, target[key])
          const end = this.resolve(definition, type)?.transitionEnd ?? {}
          for (const key in end) this.setValue(key, end[key])
        }
        return Promise.resolve()
      }
      const all: Promise<unknown>[] = []
      for (const [definition, { type, target, transition }] of groups) all.push(this.go(target, this.joined(override ?? transition), wait, definition ? this.resolve(definition, type)?.transitionEnd : undefined))
      return Promise.all(all)
    }
    const children = (wait: number) => {
      const { delayChildren = 0, staggerChildren = 0, staggerDirection = 1 } = order
      return Promise.all(
        inside.map((child, index) => {
          const late = typeof delayChildren === 'function' ? delayChildren(index, inside.length) : delayChildren + (staggerDirection === 1 ? index : inside.length - 1 - index) * staggerChildren
          return child.sync({ delay: wait + late, still: still || (!child.started && child.still), all: again, ...(again && { force: new Set(child.wanted().keys()) }) })
        }),
      )
    }
    this.started = true
    const told = new Set<Any>()
    if (!still) {
      for (const [definition, { type }] of groups) if (definition !== undefined) told.add(isLabel(this.props[type]) ? this.props[type] : definition)
      for (const type of renamed) if (names[type]) told.add(isLabel(this.props[type]) ? this.props[type] : names[type])
    }
    for (const definition of told) this.props.onAnimationStart?.(definition)
    const all: Promise<unknown> = still || !order.when ? Promise.all([own(), children(wait)]) : order.when === 'beforeChildren' ? own().then(() => (run === this.run ? children(0) : [])) : children(wait).then(own)
    return all.then(() => {
      if (run === this.run) for (const definition of told) this.props.onAnimationComplete?.(definition)
    })
  }
  private variantChildren(): MotionNode[] {
    const all: MotionNode[] = []
    const look = (node: MotionNode) => {
      for (const child of node.children) {
        if (child.props.inherit === false || !child.el) continue
        if (child.props.variants && !child.controls) all.push(child)
        else if (!child.controls) look(child)
      }
    }
    look(this)
    return all.sort((a, b) => (a.el!.compareDocumentPosition(b.el!) & 2 ? 1 : -1))
  }
  /** Animates values, for any reason. */
  go(target: Bag, transition: Transition | undefined, wait = 0, end?: Target): Promise<unknown> {
    const players = new Map<string, AnimationPlaybackControls>()
    const all: Promise<void>[] = []
    for (const key in target) {
      const own = settingOf(transition, key) ?? {}
      const value = this.getValue(key)
      all.push(value.run((done) => this.start(key, value, target[key], { ...own, delay: (own.delay ?? transition?.delay ?? 0) + wait }, done)))
      if (value.animation) players.set(key, value.animation)
    }
    hold(this, players)
    return Promise.all(all).then(() => {
      for (const key in end) if (this.want.has(key)) this.setValue(key, end[key])
    })
  }
  start(key: string, value: MotionValue, target: Any, transition: Transition, done: () => void): AnimationPlaybackControls | undefined {
    const skips = MotionGlobalConfig.skipAnimations || MotionGlobalConfig.instantAnimations || this.settings.skipAnimations
    const { frames, last } = this.ready(key, value.get(), Array.isArray(target) ? target : [null, target], transition.from)
    const settings = tells(transition) || transition.type === false ? transition : { ...transition, ...usual(key, frames) }
    const reduced = transition.reduceMotion ?? (this.settings.reducedMotion === 'always' || (this.settings.reducedMotion === 'user' && lessMotion()))
    const finish = () => {
      transition.onComplete?.()
      done()
    }
    if (skips || (reduced && positional.has(key)) || ((settings.type === false || (settings.duration === 0 && !settings.repeatDelay)) && !settings.delay)) {
      value.jump(last, false)
      transition.onUpdate?.(last)
      queueMicrotask(finish)
      return
    }
    if (frames.length === 2 && same(frames[0], frames[1]) && !(settings.velocity || value.getVelocity())) {
      if (value.get() !== last) value.jump(last, false)
      queueMicrotask(finish)
      return
    }
    const duration = settings.type === false ? 0 : settings.duration
    return new Player({
      ease: 'easeOut',
      velocity: value.getVelocity(),
      ...settings,
      ...(duration !== undefined && { duration }),
      type: settings.type === false ? 'keyframes' : (settings.type ?? 'keyframes'),
      keyframes: frames,
      onUpdate(latest: Any) {
        value.set(latest)
        transition.onUpdate?.(latest)
      },
      onComplete() {
        if (!same(frames.at(-1), last)) value.set(last)
        finish()
      },
    })
  }
  /** The same unit in all, colors as numbers, and auto and variables as they are now. */
  private ready(key: string, now: Any, given: Any[], from: Any): { frames: Any[]; last: Any } {
    const frames = [...given]
    if (from !== undefined) frames[0] = from
    if (frames[0] === null) frames[0] = now ?? frames[1]
    for (let i = 1; i < frames.length; i++) frames[i] ??= frames[i - 1]
    const last = frames.at(-1)
    if (frames.every((frame) => typeof frame === 'number')) return { frames, last }
    const usualUnit = unitOf(key)
    const unit = (frame: Any) => (typeof frame === 'number' ? (frame === 0 ? undefined : usualUnit) : /^-?[\d.]+([a-z%]*)$/i.exec(frame)?.[1])
    const units = new Set(frames.map(unit).filter((one) => one !== undefined))
    const simple = frames.every((frame) => typeof frame === 'number' || /^-?[\d.]+[a-z%]*$/i.test(String(frame)))
    if (simple && units.size <= 1) {
      const [one = usualUnit] = units
      const numbers = frames.map((frame) => parseFloat(frame))
      return one === usualUnit && key !== 'originX' && key !== 'originY' ? { frames: numbers, last } : { frames: numbers.map((number) => number + one), last }
    }
    const { el } = this
    if (!el || !inBrowser) return { frames, last }
    if (simple || measured.test(key) || isMove.has(key)) return { frames: frames.map((frame) => this.pixels(key, frame)), last }
    // Names, variables and new color spaces: the browser says what they are.
    const asks = frames.some((frame) => frame !== 'none' && !readable.test(frame) && /var\(|calc\(|color|(?:lab|lch|hwb)\(|(?:^|\s)(?!inset\b)[a-z]+(?:\s|$)/i.test(frame))
    const plain = frames.map((frame) => {
      const text = String(frame)
      return asks && text !== 'none' ? this.asShown(key, text) : text
    })
    const full = plain.find((text) => text !== 'none')
    return { frames: full ? plain.map((text) => (text === 'none' ? emptyOf(full) : text)) : plain, last }
  }
  private pixels(key: string, value: Any): number {
    if (typeof value === 'number') return value
    const el = this.el as HTMLElement
    const { style } = el
    if (isMove.has(key)) {
      if (/^-?[\d.]+%$/.test(value)) return (parseFloat(value) / 100) * (/y/i.test(key) ? el.offsetHeight : el.offsetWidth)
      const before = style.transform
      style.transform = `${/^(?:rotate|skew)/.test(key) ? 'rotate' : /^scale/.test(key) ? 'scaleX' : 'translateX'}(${value})`
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform)
      style.transform = before
      return /^(?:rotate|skew)/.test(key) ? (Math.atan2(m.b, m.a) * 180) / Math.PI : /^scale/.test(key) ? m.a : m.m41
    }
    return parseFloat(this.asShown(key, value)) || 0
  }
  private asShown(key: string, value: Any): string {
    const el = this.el as HTMLElement
    const before = key.startsWith('--') ? el.style.getPropertyValue(key) : (el.style as Bag)[key]
    writeStyle(el, key, withUnit(key, value))
    const all = getComputedStyle(el)
    const text = key.startsWith('--') ? all.getPropertyValue(key).trim() : (all as Bag)[key]
    writeStyle(el, key, before)
    return /^(?:rgb|hsl|#)/.test(text) || !/^(?:color|ok|lab|lch|hwb|[a-z]+$)/i.test(text) || text === 'none' ? text : plainColor(text)
  }
  // ---- the element
  mount(el: HTMLElement | SVGElement) {
    this.el = el
    this.svg = el instanceof SVGElement && el.tagName !== 'svg'
    nodes.set(el, this)
    this.parent?.children.add(this)
    this.revive()
    this.draw()
    this.listen()
    const { animate } = this.props
    if (isControls(animate)) this.cleanups.push(animate.subscribe(this))
    // A parent that is not here yet orders its elements when it comes.
    const orders = !this.controls && this.leader()
    if (orders && !orders.started) return
    const late = orders ? orders.order().delayChildren : undefined
    this.sync({ still: this.still, delay: typeof late === 'function' ? late(orders ? orders.variantChildren().indexOf(this) : 0, orders ? orders.variantChildren().length : 1) : 0 })
  }
  private order(): Transition {
    return this.definitions('animate').map((definition) => this.resolve(definition)?.transition).find(Boolean) ?? this.usualTransition ?? {}
  }
  /** Who gives names to this element. */
  private leader(): MotionNode | undefined {
    let node = this.above
    while (node && !node.controls) node = node.above
    return node && this.props.variants ? node : undefined
  }
  unmount() {
    this.run++
    for (const value of this.values.values()) if (!this.isBound(value)) value.stop()
    for (const stop of [...this.watched.values(), ...this.cleanups.splice(0), ...this.features.values()]) stop()
    this.watched.clear()
    this.features.clear()
    cancelFrame(this.render)
    this.parent?.children.delete(this)
    this.started = false
  }
  /** A strict React also takes the element away and gives it back. */
  private revive() {
    for (const [key, value] of this.values) if (!this.watched.has(key)) this.watched.set(key, value.on('change', () => this.changed(key)))
    this.want = new Map()
    this.labels = {}
    this.drawnNow = { style: {}, attrs: {} }
  }
  private isBound = (value: MotionValue) => Object.values(this.props.style ?? {}).includes(value)
  update(props: MotionOptions, settings = this.settings, presence = this.presence) {
    const before = this.props
    this.props = props
    this.settings = settings
    const left = this.presence?.isPresent !== false && presence?.isPresent === false
    const came = this.presence?.isPresent === false && presence?.isPresent !== false
    this.presence = presence
    this.takeStyle(before.style)
    this.listen()
    if (left) return this.leave()
    if (came) this.on.delete('exit')
    if (this.started) this.sync()
    this.draw()
    return Promise.resolve()
  }
  /** Runs the exit, here and inside. */
  leave(): Promise<unknown> {
    this.on.add('exit')
    const { layout } = this
    // The one that was there before takes the place back.
    if (layout) layout.lead = layout.id === undefined ? undefined : [...placed].reverse().find((one) => one !== layout && one.id === layout.id && one.node.presence?.isPresent !== false && one.node.el?.isConnected)
    return Promise.all([this.props.exit === undefined && !this.above?.labelsFor('exit').length ? undefined : this.sync(), layout?.gone()])
  }
  setActive(type: AnimationType, active: boolean) {
    if (active === this.on.has(type)) return
    if (active) this.on.add(type)
    else this.on.delete(type)
    this.sync()
  }
  isActive = (type: AnimationType) => this.on.has(type)
  /** controls.start(…) */
  command(definition: AnimationDefinition, override?: Transition): Promise<unknown> {
    const labels = isLabel(definition) ? listOf(definition).filter((name): name is string => typeof name === 'string') : []
    const { transition, transitionEnd, ...target } = isLabel(definition) ? {} : (this.resolve(definition) ?? {})
    const { controlled } = this
    this.controlled = {
      labels: labels.length ? labels : (controlled?.labels ?? []),
      target: { ...controlled?.target, ...target, ...(transition && { transition }), ...(transitionEnd && { transitionEnd }) },
      named: labels.length > 0,
    }
    if (labels.length) this.labels = {}
    return this.sync({ override, force: new Set(Object.keys(labels.length ? this.targetOf(labels) : target)), all: labels.length > 0 })
  }
  /** controls.set(…) */
  place(definition: AnimationDefinition) {
    const target = this.targetOf(listOf(definition))
    for (const key in target) this.setValue(key, target[key])
    for (const child of isLabel(definition) ? this.variantChildren() : []) child.place(definition)
  }
  stop() {
    for (const value of this.values.values()) value.stop()
  }
  hold(kind: string, keys: Set<string>, animation: Animation) {
    this.release(kind)
    this.held.set(kind, { keys, animation })
  }
  /** The browser gives the property back. */
  release(kind: string) {
    const held = this.held.get(kind)
    if (!held) return
    this.held.delete(kind)
    this.draw(true)
    held.animation.cancel()
  }
  private changed(key: string) {
    // Another value of the same transform started to change.
    const held = isMove.has(key) && this.held.get('transform')
    if (held && !held.keys.has(key)) this.release('transform')
    this.schedule()
  }
  schedule = () => void (this.el && frame.render(this.render))
  private render = () => {
    this.draw()
    this.props.onUpdate?.(this.latest())
  }
  get firstDrawing(): Drawing {
    return drawingOf(this.latest(), this.svg, this.props.transformTemplate)
  }
  /** Writes what is different from the last time, or all. */
  draw(all = false) {
    const { el, layout } = this
    if (!el) return
    const now = drawingOf(this.latest(), this.svg, this.props.transformTemplate)
    const moved = layout?.transform()
    if (moved) now.style.transform = `${moved} ${now.style.transform && now.style.transform !== 'none' ? now.style.transform : ''}`.trim()
    if (moved) now.style.transformOrigin = '50% 50% 0'
    Object.assign(now.style, layout?.corrections(this.values))
    const { style, attrs } = this.drawnNow
    for (const key in now.style) if (all || (style[key] !== now.style[key] && !this.held.has(key))) writeStyle(el, key, now.style[key]!)
    const own = { ...this.props.style, ...this.latest() }
    for (const key in style) if (!(key in now.style)) writeStyle(el, key, withUnit(key, own[key] ?? (key.endsWith('Radius') ? own.borderRadius : undefined) ?? ''))
    for (const key in now.attrs) if (all || attrs[key] !== now.attrs[key]) el.setAttribute(key, now.attrs[key]!)
    this.drawnNow = now
  }
  private feature(name: string, wants: boolean, start: () => () => void) {
    if (wants === this.features.has(name)) return
    if (wants) this.features.set(name, start())
    else {
      this.features.get(name)!()
      this.features.delete(name)
    }
  }
  /** Only what the element uses. */
  private listen() {
    const { el, props } = this
    if (!el) return
    this.feature('press', !!(props.whileTap || props.onTap || props.onTapStart || props.onTapCancel), () =>
      press(
        el,
        (_, event) => {
          this.setActive('whileTap', true)
          this.props.onTapStart?.(event, infoOf(event))
          return (event, { success }) => {
            this.setActive('whileTap', false)
            if (success) this.props.onTap?.(event, infoOf(event))
            else this.props.onTapCancel?.(event, infoOf(event))
          }
        },
        { useGlobalTarget: !!props.globalTapTarget, stopPropagation: props.propagate?.tap === false },
      ),
    )
    this.feature('hover', !!(props.whileHover || props.onHoverStart || props.onHoverEnd), () =>
      hover(el, (_, event) => {
        this.setActive('whileHover', true)
        this.props.onHoverStart?.(event, infoOf(event))
        return (event) => {
          this.setActive('whileHover', false)
          this.props.onHoverEnd?.(event, infoOf(event))
        }
      }),
    )
    this.feature('focus', !!props.whileFocus, () => {
      const focus = () => el.matches(':focus-visible') && this.setActive('whileFocus', true)
      const blur = () => this.setActive('whileFocus', false)
      el.addEventListener('focus', focus)
      el.addEventListener('blur', blur)
      return () => {
        el.removeEventListener('focus', focus)
        el.removeEventListener('blur', blur)
      }
    })
    const { viewport = {} } = props
    this.feature('view', !!(props.whileInView || props.onViewportEnter || props.onViewportLeave), () =>
      inView(
        el,
        (_, entry) => {
          this.setActive('whileInView', true)
          this.props.onViewportEnter?.(entry)
          if (viewport.once) return
          return (entry) => {
            this.setActive('whileInView', false)
            this.props.onViewportLeave?.(entry)
          }
        },
        { ...(viewport.root?.current && { root: viewport.root.current }), ...(viewport.margin && { margin: viewport.margin }), ...(viewport.amount !== undefined && { amount: viewport.amount }) },
      ),
    )
    this.feature('pan', !!(props.onPan || props.onPanStart || props.onPanEnd || props.onPanSessionStart), () =>
      pan(el, {
        begin: (event, info) => this.props.onPanSessionStart?.(event, info),
        start: (event, info) => this.props.onPanStart?.(event, info),
        move: (event, info) => this.props.onPan?.(event, info),
        end: (event, info) => this.props.onPanEnd?.(event, info),
      }),
    )
    this.feature('drag', !!props.drag, () => makeDrag(this))
    if (props.layout || props.layoutId !== undefined) {
      this.layout ??= new LayoutState(this)
      this.feature('layout', true, () => this.layout!.enter())
    }
  }
}

const outside = ['transform', 'opacity', 'filter'] as const
/** Where it can, the browser runs the animation outside the main thread, and heavy code does not stop it. */
function hold(node: MotionNode, players: Map<string, AnimationPlaybackControls>) {
  const { el } = node
  if (!el || typeof el.animate !== 'function' || node.svg || document.hidden || node.props.onUpdate) return
  for (const kind of outside) {
    const all = [...players].filter((one): one is [string, Player] => (kind === 'transform' ? isMove.has(one[0]) : one[0] === kind) && one[1] instanceof Player && one[1].state === 'running')
    if (!all.length || (kind === 'transform' && node.layout)) continue
    const [, first] = all[0]!
    const endless = first.duration === Infinity
    // Different rhythms that never end have no common turn.
    if (all.some(([, player]) => (endless ? player.loop !== first.loop || player.wait !== first.wait : player.duration === Infinity))) continue
    const wait = endless ? first.wait * 1000 : 0
    const total = endless ? first.loop : Math.max(...all.map(([, player]) => player.duration + player.wait)) * 1000
    if (!(total > 50 && total < 20000)) continue
    const count = Math.min(Math.max(Math.ceil(total / 16), 2), 300)
    const latest = node.latest()
    const frames = Array.from({ length: count + 1 }, (_, i) => {
      for (const [key, player] of all) latest[key] = player.at(wait + (total * i) / count).value
      return { [kind]: drawingOf(latest, false, node.props.transformTemplate).style[kind]! }
    })
    if (new Set(frames.map((frame) => frame[kind])).size < 2) continue
    const animation = el.animate(frames, { duration: total, delay: wait, ...(endless ? { iterations: Infinity } : { fill: 'forwards' as const }) })
    animation.startTime = first.startTime
    node.hold(kind, new Set(all.map(([key]) => key)), animation)
    for (const [, player] of all) player.release = () => node.release(kind)
  }
}

// ---- controls that start animations from outside
export interface AnimationControls {
  subscribe: (node: MotionNode) => () => void
  start: (definition: AnimationDefinition, override?: Transition) => Promise<unknown>
  set: (definition: AnimationDefinition) => void
  stop: () => void
  mount: () => () => void
}
export function animationControls(): AnimationControls {
  const all = new Set<MotionNode>()
  return {
    subscribe(node) {
      all.add(node)
      return () => void all.delete(node)
    },
    start: (definition, override) => Promise.all([...all].map((node) => node.command(definition, override))).then(() => {}),
    set(definition) {
      for (const node of all) node.place(definition)
    },
    stop() {
      for (const node of all) node.stop()
    },
    mount: () => () => {
      for (const node of all) node.stop()
    },
  }
}

// ---- gestures
const infoOf = (event: PointerEvent | MouseEvent | TouchEvent): EventInfo => ({ point: { x: (event as MouseEvent).pageX ?? 0, y: (event as MouseEvent).pageY ?? 0 } })
export type ElementOrSelector = Element | Iterable<Element> | string
export function resolveElements(which: ElementOrSelector, scope?: { current: Element | null }): Element[] {
  if (typeof which === 'string') return [...(scope?.current ?? document).querySelectorAll(which)]
  return which instanceof Element ? [which] : [...which]
}
let dragging: { x?: MotionNode; y?: MotionNode } = {}
export const isDragActive = (): boolean => !!(dragging.x || dragging.y)
export interface EventOptions {
  passive?: boolean
  once?: boolean
}
export function hover(which: ElementOrSelector, start: (el: Element, event: PointerEvent) => void | ((event: PointerEvent) => void), { passive = true, once = false }: EventOptions = {}): () => void {
  const stops = resolveElements(which).map((el) => {
    let end: void | ((event: PointerEvent) => void)
    let pressed = false
    let left = false
    const up = (event: PointerEvent) => {
      pressed = false
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      if (left) finish(event)
    }
    const down = () => {
      pressed = true
      addEventListener('pointerup', up)
      addEventListener('pointercancel', up)
    }
    const finish = (event: PointerEvent) => {
      const run = end
      end = undefined
      left = false
      run?.(event)
    }
    const enter = (event: Event) => {
      if ((event as PointerEvent).pointerType === 'touch' || isDragActive()) return
      // It came back before the button was let go.
      if (left) {
        left = false
        return
      }
      end = start(el, event as PointerEvent)
      if (once) el.removeEventListener('pointerenter', enter)
    }
    const leave = (event: Event) => {
      if ((event as PointerEvent).pointerType === 'touch' || !end) return
      // While the button is down the mouse is still on it.
      if (pressed) left = true
      else finish(event as PointerEvent)
    }
    el.addEventListener('pointerenter', enter, { passive })
    el.addEventListener('pointerleave', leave, { passive })
    el.addEventListener('pointerdown', down, { passive })
    return () => {
      el.removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
    }
  })
  return () => stops.forEach((stop) => stop())
}
export interface PressOptions extends EventOptions {
  useGlobalTarget?: boolean
  stopPropagation?: boolean
}
const owned = /* @__PURE__ */ new WeakSet<Event>()
const writes = (target: EventTarget | null) => target instanceof HTMLElement && (/^(?:INPUT|SELECT|TEXTAREA)$/.test(target.tagName) || target.isContentEditable)
/** A press with the main button, the finger or Enter. */
export function press(which: ElementOrSelector, start: (el: Element, event: PointerEvent) => void | ((event: PointerEvent, info: { success: boolean }) => void), { useGlobalTarget = false, stopPropagation = false, once = false }: PressOptions = {}): () => void {
  const stops = resolveElements(which).map((el) => {
    const place: EventTarget = useGlobalTarget ? window : el
    let letGo: (() => void) | undefined
    const begin = (event: Event) => {
      const pointer = event as PointerEvent
      if (pointer.button > 0 || pointer.isPrimary === false || isDragActive() || owned.has(event)) return
      if (stopPropagation) owned.add(event)
      const end = start(el, pointer)
      if (once) place.removeEventListener('pointerdown', begin)
      const finish = (event: PointerEvent, success: boolean) => {
        letGo?.()
        if (typeof end === 'function') end(event, { success: success && !isDragActive() })
      }
      const up = (event: PointerEvent) => event.pointerId === pointer.pointerId && finish(event, useGlobalTarget || el.contains(event.target as Node))
      const cancel = (event: PointerEvent) => event.pointerId === pointer.pointerId && finish(event, false)
      addEventListener('pointerup', up)
      addEventListener('pointercancel', cancel)
      letGo = () => {
        removeEventListener('pointerup', up)
        removeEventListener('pointercancel', cancel)
        letGo = undefined
      }
    }
    // With the keyboard, Enter presses.
    const key = (event: Event) => {
      const { key, repeat, target } = event as KeyboardEvent
      if (key !== 'Enter' || repeat || target !== el || writes(target)) return
      const send = (name: string) => el.dispatchEvent(new PointerEvent('pointer' + name, { isPrimary: true, bubbles: true, pointerId: -1 }))
      const up = (event: Event) => (event as KeyboardEvent).key === 'Enter' && (off(), send('up'))
      const blur = () => (off(), send('cancel'))
      const off = () => {
        el.removeEventListener('keyup', up)
        el.removeEventListener('blur', blur)
      }
      el.addEventListener('keyup', up)
      el.addEventListener('blur', blur)
      send('down')
    }
    place.addEventListener('pointerdown', begin)
    el.addEventListener('keydown', key)
    if (el instanceof HTMLElement && !/^(?:BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(el.tagName) && !el.isContentEditable && !el.hasAttribute('tabindex')) el.tabIndex = 0
    return () => {
      place.removeEventListener('pointerdown', begin)
      el.removeEventListener('keydown', key)
      letGo?.()
    }
  })
  return () => stops.forEach((stop) => stop())
}
export interface InViewOptions {
  root?: Element | Document
  margin?: string
  amount?: 'some' | 'all' | number
}
export function inView(which: ElementOrSelector, start: (el: Element, entry: IntersectionObserverEntry) => void | ((entry: IntersectionObserverEntry) => void), { root, margin, amount = 'some' }: InViewOptions = {}): () => void {
  const ends = new Map<Element, (entry: IntersectionObserverEntry) => void>()
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const end = ends.get(entry.target)
        if (entry.isIntersecting === !!end) continue
        if (entry.isIntersecting) {
          const next = start(entry.target, entry)
          if (typeof next === 'function') ends.set(entry.target, next)
          else observer.unobserve(entry.target)
        } else {
          end!(entry)
          ends.delete(entry.target)
        }
      }
    },
    { ...(root && { root }), ...(margin && { rootMargin: margin }), threshold: typeof amount === 'number' ? amount : amount === 'all' ? 1 : 0 },
  )
  for (const el of resolveElements(which)) observer.observe(el)
  return () => observer.disconnect()
}
interface PanHandlers {
  /** False does not start. */
  begin?: (event: PointerEvent, info: PanInfo) => void
  start?: (event: PointerEvent, info: PanInfo) => void
  move?: (event: PointerEvent, info: PanInfo) => void
  end?: (event: PointerEvent, info: PanInfo) => void
  /** Every end, also of a press that did not move. */
  close?: (event: PointerEvent, info: PanInfo) => void
}
interface Track extends Point {
  time: number
}
function speedOf(track: Track[]): Point {
  const last = track.at(-1)!
  // The movement of the last tenth of a second.
  let first = last
  for (let i = track.length - 1; i >= 0; i--) {
    first = track[i]!
    if (last.time - first.time > 100) break
  }
  // Holding still before the movement does not make it slower.
  if (first === track[0] && track.length > 2 && last.time - first.time > 200) first = track[1]!
  const passed = (last.time - first.time) / 1000
  return passed ? { x: (last.x - first.x) / passed || 0, y: (last.y - first.y) / passed || 0 } : { x: 0, y: 0 }
}
/** Follows a pointer from a press until it is let go. */
function panSession(first: PointerEvent, { begin, start, move, end, close }: PanHandlers, threshold = 3): () => void {
  const origin = infoOf(first).point
  const track: Track[] = [{ ...origin, time: time.now() }]
  let last = first
  let started = false
  const info = (event: PointerEvent): PanInfo => {
    const { point } = infoOf(event)
    const before = track.at(-1)!
    return { point, delta: { x: point.x - before.x, y: point.y - before.y }, offset: { x: point.x - origin.x, y: point.y - origin.y }, velocity: speedOf(track) }
  }
  const step = () => {
    const { point } = infoOf(last)
    if (!started && Math.hypot(point.x - origin.x, point.y - origin.y) < threshold) return
    const now = info(last)
    track.push({ ...point, time: time.now() })
    if (!started) {
      started = true
      start?.(last, now)
    }
    move?.(last, now)
  }
  const moved = (event: PointerEvent) => {
    if (event.pointerId !== first.pointerId) return
    last = event
    frame.update(step)
  }
  const up = (event: PointerEvent) => {
    if (event.pointerId !== first.pointerId) return
    if (queues.update.has(step)) {
      cancelFrame(step)
      step()
    }
    stop()
    const now = info(event.type === 'pointercancel' ? last : event)
    if (started) end?.(event, now)
    close?.(event, now)
  }
  const stop = () => {
    cancelFrame(step)
    removeEventListener('pointermove', moved)
    removeEventListener('pointerup', up)
    removeEventListener('pointercancel', up)
  }
  addEventListener('pointermove', moved)
  addEventListener('pointerup', up)
  addEventListener('pointercancel', up)
  begin?.(first, info(first))
  return stop
}
function pan(el: Element, handlers: PanHandlers): () => void {
  let stop: (() => void) | undefined
  const down = (event: Event) => {
    if ((event as PointerEvent).button > 0 || !(event as PointerEvent).isPrimary) return
    stop = panSession(event as PointerEvent, handlers)
  }
  el.addEventListener('pointerdown', down)
  return () => {
    stop?.()
    el.removeEventListener('pointerdown', down)
  }
}
export interface DragOptions {
  snapToCursor?: boolean
  distanceThreshold?: number
}
type Dragger = { start: (event: PointerEvent, options?: DragOptions) => void; stop: () => void; cancel: () => void }
/** Starts the drag of an element from another one. */
export class DragControls {
  private readonly all = new Set<Dragger>()
  subscribe(dragger: Dragger): () => void {
    this.all.add(dragger)
    return () => void this.all.delete(dragger)
  }
  start(event: PointerEvent | { nativeEvent: Any }, options?: DragOptions): void {
    for (const dragger of this.all) dragger.start('nativeEvent' in event ? event.nativeEvent : event, options)
  }
  stop(): void {
    for (const dragger of this.all) dragger.stop()
  }
  cancel(): void {
    for (const dragger of this.all) dragger.cancel()
  }
}
const elastic = 0.35
function makeDrag(node: MotionNode): () => void {
  const el = node.el as HTMLElement
  const props = () => node.props
  const axes = ['x', 'y'] as const
  const goes = (axis: 'x' | 'y') => props().drag === true || props().drag === axis
  let stop: (() => void) | undefined
  let from: Point = { x: 0, y: 0 }
  let limits: Partial<Edges> | false = false
  let locked: 'x' | 'y' | undefined
  let active = false
  let resting: (() => void) | undefined
  const place = (axis: 'x' | 'y') => Number(node.getValue(axis).get()) || 0
  const measure = () => {
    const { dragConstraints: given, onMeasureDragConstraints } = props()
    const inside = given && (given instanceof Element ? given : 'current' in given ? given.current : undefined)
    if (!inside) return given && !('current' in given) && !(given instanceof Element) ? given : false
    const [own, box] = [el.getBoundingClientRect(), inside.getBoundingClientRect()]
    const found = { left: place('x') + box.left - own.left, right: place('x') + box.right - own.right, top: place('y') + box.top - own.top, bottom: place('y') + box.bottom - own.bottom }
    // An element larger than its place moves until each edge.
    if (found.left > found.right) [found.left, found.right] = [found.right, found.left]
    if (found.top > found.bottom) [found.top, found.bottom] = [found.bottom, found.top]
    return onMeasureDragConstraints?.(found) ?? found
  }
  const range = (axis: 'x' | 'y') => (limits ? (axis === 'x' ? { min: limits.left, max: limits.right } : { min: limits.top, max: limits.bottom }) : {})
  const give = (edge: keyof Edges) => {
    const { dragElastic: given = elastic } = props()
    return given === true ? elastic : given === false ? 0 : typeof given === 'number' ? given : (given[edge] ?? 0)
  }
  const held = (axis: 'x' | 'y', value: number) => {
    const { min, max } = range(axis)
    if (min !== undefined && value < min) return mixNumber(min, value, give(axis === 'x' ? 'left' : 'top'))
    if (max !== undefined && value > max) return mixNumber(max, value, give(axis === 'x' ? 'right' : 'bottom'))
    return value
  }
  const release = () => {
    if (!active) return
    active = false
    node.shift = undefined
    dragging = {}
    node.setActive('whileDrag', false)
  }
  const glide = (velocity: Point) => {
    const { dragMomentum = true, dragTransition, dragSnapToOrigin: home } = props()
    const all = axes.filter((axis) => goes(axis) && (!locked || locked === axis)).map((axis) => {
      const back = home === true || home === axis
      const { min, max } = range(axis)
      // Without elastic it does not pass the edge, and with it the edge is a spring.
      const edge = give(axis === 'x' ? 'left' : 'top') || give(axis === 'x' ? 'right' : 'bottom')
      const settings: Transition = {
        type: 'inertia',
        velocity: dragMomentum ? velocity[axis] : 0,
        bounceStiffness: edge ? 200 : 1e6,
        bounceDamping: edge ? 40 : 1e7,
        timeConstant: 750,
        restDelta: 1,
        restSpeed: 10,
        ...dragTransition,
        ...(back ? { min: 0, max: 0 } : { ...(min !== undefined && { min }), ...(max !== undefined && { max }) }),
      }
      const value = node.getValue(axis)
      return value.run((done) => new Player({ ...settings, keyframes: [place(axis)], onUpdate: (latest: number) => value.set(latest), onComplete: done }))
    })
    void Promise.all(all).then(() => props().onDragTransitionEnd?.())
  }
  const finish = (event: PointerEvent, info: PanInfo) => {
    const was = active
    release()
    if (!was) return
    glide(info.velocity)
    props().onDragEnd?.(event, info)
  }
  const start = (event: PointerEvent, { snapToCursor = false, distanceThreshold }: DragOptions = {}) => {
    stop?.()
    resting?.()
    stop = panSession(
      event,
      {
        begin: () => {
          for (const axis of axes) if (goes(axis)) node.getValue(axis).stop()
          if (snapToCursor) {
            const box = el.getBoundingClientRect()
            if (goes('x')) node.getValue('x').set(place('x') + event.clientX - box.left - box.width / 2)
            if (goes('y')) node.getValue('y').set(place('y') + event.clientY - box.top - box.height / 2)
          }
        },
        start: (event, info) => {
          const { dragPropagation } = props()
          if (!dragPropagation && ((goes('x') && dragging.x) || (goes('y') && dragging.y))) return
          if (goes('x')) dragging.x = node
          if (goes('y')) dragging.y = node
          active = true
          node.shift = (by) => {
            for (const axis of axes) {
              if (!goes(axis)) continue
              from[axis] += by[axis]
              node.getValue(axis).set(place(axis) + by[axis])
            }
            if (limits) limits = measure()
          }
          locked = undefined
          limits = measure()
          from = { x: place('x'), y: place('y') }
          props().onDragStart?.(event, info)
          node.setActive('whileDrag', true)
        },
        move: (event, info) => {
          if (!active) return
          if (props().dragDirectionLock && !locked) {
            const { x, y } = info.offset
            locked = Math.abs(y) > 10 ? 'y' : Math.abs(x) > 10 ? 'x' : undefined
            if (locked) props().onDirectionLock?.(locked)
            else return
          }
          for (const axis of axes) if (goes(axis) && (!locked || locked === axis)) node.getValue(axis).set(held(axis, from[axis] + info.offset[axis]))
          node.draw()
          props().onDrag?.(event, info)
        },
        end: finish,
        close: () => release(),
      },
      distanceThreshold,
    )
  }
  const down = (event: Event) => {
    const pointer = event as PointerEvent
    if (props().dragListener === false || pointer.button > 0 || !pointer.isPrimary) return
    if (event.target !== el && writes(event.target)) return
    start(pointer)
  }
  const keep = (event: Event) => event.preventDefault()
  el.addEventListener('pointerdown', down)
  el.addEventListener('dragstart', keep)
  const image = el.tagName === 'IMG'
  if (image) el.draggable = false
  const touch = props().drag === true ? 'none' : `pan-${props().drag === 'x' ? 'y' : 'x'}`
  if (props().dragListener !== false) {
    el.style.touchAction = touch
    el.style.userSelect = 'none'
    el.style.setProperty('-webkit-user-select', 'none')
  }
  // The place that holds it may change its size.
  const resize = () => {
    if (active || !limits) return
    limits = measure()
    for (const axis of axes) if (goes(axis)) node.getValue(axis).jump(clamp(range(axis).min ?? -Infinity, range(axis).max ?? Infinity, place(axis)))
  }
  addEventListener('resize', resize)
  const off = props().dragControls?.subscribe({
    start,
    stop: () => stop?.(),
    cancel: () => {
      stop?.()
      release()
    },
  })
  return () => {
    stop?.()
    off?.()
    release()
    el.removeEventListener('pointerdown', down)
    el.removeEventListener('dragstart', keep)
    removeEventListener('resize', resize)
  }
}

// ---- changes of place
const boxOf = ({ left, right, top, bottom }: DOMRect): Box => ({ x: { min: left, max: right }, y: { min: top, max: bottom } })
const sizeOf = ({ min, max }: Axis) => max - min
const middle = ({ min, max }: Axis) => (min + max) / 2
const mixBox = (from: Box, to: Box, part: number): Box => ({ x: { min: mixNumber(from.x.min, to.x.min, part), max: mixNumber(from.x.max, to.x.max, part) }, y: { min: mixNumber(from.y.min, to.y.min, part), max: mixNumber(from.y.max, to.y.max, part) } })
const near = (a: Box, b: Box) => Math.max(Math.abs(a.x.min - b.x.min), Math.abs(a.x.max - b.x.max), Math.abs(a.y.min - b.y.min), Math.abs(a.y.max - b.y.max)) < 0.5
const placed = /* @__PURE__ */ new Set<LayoutState>()
/** The last place of each layoutId, while the page changes. */
let snapshot: Map<LayoutState, Box> | undefined
let early = false
let fromIds: Map<string, { box: Box; state: LayoutState }> | undefined
const corners = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'] as const
/** Where an element is, and where it goes, when the page changes around it. */
export class LayoutState {
  /** Without any transform. */
  place: Box | undefined
  from: Box | undefined
  part = 1
  moving = false
  group = ''
  private player: Player | undefined
  /** Who takes its place, when it leaves. */
  lead: LayoutState | undefined
  private wait: (() => void) | undefined
  private radius: number[] = []
  private shadow = ''
  private fade: number | undefined
  constructor(readonly node: MotionNode) {}
  get id() {
    const { layoutId } = this.node.props
    return layoutId === undefined ? undefined : this.group + layoutId
  }
  enter(): () => void {
    placed.add(this)
    settle()
    return () => {
      takePlaces('late')
      settle()
      this.player?.stop()
      placed.delete(this)
    }
  }
  /** The visual place now. */
  private shown(): Box {
    return this.moving && this.from && this.place ? mixBox(this.from, this.place, this.part) : this.place!
  }
  private above(): LayoutState | undefined {
    let node = this.node.parent
    while (node && !node.layout) node = node.parent
    return node?.layout
  }
  /** How the ones above change a point of the page. */
  private carried(): { scale: Point; move: (point: Point) => Point } {
    const above = this.above()
    if (!above) return { scale: { x: 1, y: 1 }, move: (point) => point }
    const outer = above.carried()
    if (!above.moving || !above.place) return outer
    const [now, to] = [above.shown(), above.place]
    const scale = { x: sizeOf(now.x) / (sizeOf(to.x) || 1), y: sizeOf(now.y) / (sizeOf(to.y) || 1) }
    return { scale, move: ({ x, y }) => ({ x: now.x.min + (x - to.x.min) * scale.x, y: now.y.min + (y - to.y.min) * scale.y }) }
  }
  private scales(): Point {
    if (!this.moving || !this.place) return { x: 1, y: 1 }
    const now = this.shown()
    const { layout } = this.node.props
    if (layout === 'position') return { x: 1, y: 1 }
    return { x: sizeOf(now.x) / (sizeOf(this.place.x) || 1), y: sizeOf(now.y) / (sizeOf(this.place.y) || 1) }
  }
  transform(): string {
    if (!this.place || !(this.moving || this.carries())) return ''
    const { scale, move } = this.carried()
    const now = this.shown()
    const at = move({ x: middle(this.place.x), y: middle(this.place.y) })
    const own = this.scales()
    const x = (middle(now.x) - at.x) / (scale.x || 1)
    const y = (middle(now.y) - at.y) / (scale.y || 1)
    const [sx, sy] = [own.x / (scale.x || 1), own.y / (scale.y || 1)]
    return `translate3d(${round(x)}px, ${round(y)}px, 0)${round(sx) === 1 && round(sy) === 1 ? '' : ` scale(${round(sx)}, ${round(sy)})`}`
  }
  private carries(): boolean {
    const above = this.above()
    return !!above && (above.moving || above.carries())
  }
  /** Rounded corners and shadows keep their form while the element is stretched. */
  corrections(values: Map<string, MotionValue>): Record<string, string> {
    const style: Record<string, string> = {}
    if (this.moving && this.place) {
      const { x, y } = this.scales()
      const [width, height] = [sizeOf(this.place.x) * x, sizeOf(this.place.y) * y]
      if (width && height && (x !== 1 || y !== 1)) {
        corners.forEach((corner, i) => {
          const own = values.get(corner)?.get() ?? values.get('borderRadius')?.get()
          const radius = typeof own === 'number' ? own : (this.radius[i] ?? 0)
          if (radius) style[corner] = `${round((radius / width) * 100)}% ${round((radius / height) * 100)}%`
        })
        if (this.shadow) style.boxShadow = this.shadow.replace(/(-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px/g, (_, a, b, blur, spread) => `${round(a / x)}px ${round(b / y)}px ${round(blur / ((x + y) / 2))}px ${round(spread / ((x + y) / 2))}px`)
      }
    }
    if (this.fade !== undefined) style.opacity = String(round(this.fade))
    return style
  }
  /** After the page changed: goes from where it was. */
  settle(before: Box | undefined, other: LayoutState | undefined, old?: Box) {
    // It is on its way to the same place.
    if (this.moving && this.player && !other && old && near(old, this.place!)) return
    const { layout, onLayoutMeasure, transition } = this.node.props
    const to = this.place!
    onLayoutMeasure?.(to, before ?? to)
    if (!before) return
    if (this.node.shift) return this.node.shift({ x: before.x.min - to.x.min, y: before.y.min - to.y.min })
    let from = before
    if (layout === 'position') from = { x: { min: before.x.min, max: before.x.min + sizeOf(to.x) }, y: { min: before.y.min, max: before.y.min + sizeOf(to.y) } }
    if (layout === 'size') from = { x: { min: to.x.min, max: to.x.min + sizeOf(before.x) }, y: { min: to.y.min, max: to.y.min + sizeOf(before.y) } }
    if (layout === 'x') from = { x: before.x, y: to.y }
    if (layout === 'y') from = { x: to.x, y: before.y }
    if (layout === 'preserve-aspect' && Math.abs(sizeOf(before.x) / sizeOf(before.y) - sizeOf(to.x) / sizeOf(to.y)) > 0.2) from = { x: { min: before.x.min, max: before.x.min + sizeOf(to.x) }, y: { min: before.y.min, max: before.y.min + sizeOf(to.y) } }
    if (near(from, to)) {
      // Nothing to do, unless it stopped in the middle of the way.
      if (this.moving && !this.player) this.arrive()
      return
    }
    const all = transition ?? this.node.settings.transition
    const settings = (all?.layout ?? all?.default ?? all ?? { duration: 0.45, ease: [0.4, 0, 0.1, 1] }) as Transition
    const reduced = this.node.settings.reducedMotion === 'always' || (this.node.settings.reducedMotion === 'user' && lessMotion())
    this.player?.stop()
    if (settings.type === false || reduced || instantly || MotionGlobalConfig.skipAnimations || (settings.duration === 0 && !settings.delay)) return this.arrive()
    const fades = other && other !== this && other.node.el?.isConnected ? other : undefined
    if (!this.moving) {
      const style = getComputedStyle(this.node.el!)
      this.radius = corners.map((corner) => parseFloat(style[corner]) || 0)
      this.shadow = style.boxShadow === 'none' ? '' : style.boxShadow
    }
    this.from = from
    this.part = 0
    this.moving = true
    this.node.props.onLayoutAnimationStart?.()
    const player = new Player({
      ease: [0.4, 0, 0.1, 1],
      ...(tells(settings) ? {} : { duration: 0.45 }),
      ...settings,
      velocity: 0,
      restDelta: 0.001,
      restSpeed: 0.01,
      keyframes: [0, 1],
      onUpdate: (part: number) => {
        this.part = part
        if (fades) {
          this.fade = circOut(clamp(0, 1, part * 2))
          fades.follow(this)
        }
        this.redraw()
      },
      onComplete: () => this.arrive(),
    })
    this.player = player
  }
  /** The old element with the same layoutId goes along with the new one while it leaves. */
  private follow(lead: LayoutState) {
    if (!this.place) return
    this.from = this.place = { ...this.place }
    this.moving = true
    this.from = lead.shown()
    this.part = 0
    this.fade = 1 - clamp(0, 1, progress(0.5, 0.95, lead.part))
    this.node.draw()
  }
  /** The end of the way of the one that takes its place. */
  gone(): Promise<void> {
    return this.lead ? new Promise((done) => (this.wait = done)) : Promise.resolve()
  }
  private arrive() {
    const was = this.moving
    for (const state of placed) {
      if (state.lead !== this) continue
      state.lead = undefined
      state.wait?.()
    }
    this.player = undefined
    this.moving = false
    this.from = undefined
    this.part = 1
    this.fade = undefined
    this.redraw()
    if (was) this.node.props.onLayoutAnimationComplete?.()
  }
  redraw() {
    this.node.draw()
    const inside = (node: MotionNode) => {
      for (const child of node.children) {
        if (child.layout) child.draw()
        inside(child)
      }
    }
    inside(this.node)
  }
}
/** Before the page changes. Only the first call of a change counts, and one during a drawing gives way to it. */
export function takePlaces(when: 'drawing' | 'before' | 'late' = 'before'): void {
  if (!placed.size || !inBrowser || (snapshot && !(early && when !== 'late'))) return
  early = when === 'drawing'
  snapshot = new Map()
  fromIds = new Map()
  for (const state of placed) {
    const { el } = state.node
    if (!el?.isConnected) continue
    // Its own x, y and scale are not a place of the page.
    const own = [...state.node.values].some(([key, value]) => isMove.has(key) && parseFloat(value.get()) !== restOf(key))
    const drawn = el.style.transform
    if (own) el.style.transform = state.transform() || 'none'
    const box = boxOf(el.getBoundingClientRect())
    if (own) el.style.transform = drawn
    snapshot.set(state, box)
    if (state.id !== undefined && state.node.presence?.isPresent !== false) fromIds.set(state.id, { box, state })
  }
}
let waiting = false
let instantly = false
/** After the page changed: finds the new places and goes to them. */
export function settle(): void {
  instantly ||= !!MotionGlobalConfig.instantAnimations
  if (waiting) return
  waiting = true
  queueMicrotask(() => {
    waiting = false
    const [before, ids] = [snapshot, fromIds]
    snapshot = fromIds = undefined
    const states = [...placed].filter(({ node }) => node.el?.isConnected)
    // All go to their places without transforms, all are measured, and only then drawn.
    for (const { node } of states) node.el!.style.transform = 'none'
    const olds = new Map(states.map((state) => [state, state.place]))
    for (const state of states) {
      state.node.props.onBeforeLayoutMeasure?.(state.place ?? boxOf(state.node.el!.getBoundingClientRect()))
      state.place = boxOf(state.node.el!.getBoundingClientRect())
    }
    for (const state of states) {
      const shared = state.id === undefined ? undefined : ids?.get(state.id)
      const leaves = state.node.presence?.isPresent === false
      const came = !before?.has(state)
      const other = [...states].reverse().find((one) => one.id !== undefined && one.id === state.id && one !== state && one.node.presence?.isPresent !== false)
      if (leaves && other) continue
      const left = states.find((one) => one.lead === state && shared?.state === one)
      if (left) state.settle(shared!.box, left)
      else if (came) state.settle(shared && shared.state !== state ? shared.box : undefined, shared?.state)
      // The one that stays receives the place of the one that left.
      else state.settle(shared && shared.state !== state && !placed.has(shared.state) ? shared.box : before!.get(state), undefined, olds.get(state))
    }
    for (const { node } of states) node.draw(true)
    instantly = false
  })
}
/** Changes the page, and what has layout goes to its new place: animateLayout(() => open.set(true)). */
export function animateLayout(change: () => void): void {
  takePlaces()
  change()
  settle()
}

// ---- animate()
export type AnimationOptions = Omit<Transition, 'delay'> & { delay?: number | DynamicOption<number> }
export interface ObjectTargetOptions {
  [key: string]: Any
}
export type StaggerOrigin = 'first' | 'last' | 'center' | 'edges' | 'random' | number
export interface StaggerOptions {
  startDelay?: number
  from?: StaggerOrigin
  ease?: Easing
}
export const stagger =
  (duration = 0.1, { startDelay = 0, from = 'first', ease }: StaggerOptions = {}): DynamicOption<number> =>
  (index, total) => {
    const last = total - 1
    const origin = typeof from === 'number' ? from : from === 'first' ? 0 : from === 'last' ? last : last / 2
    const away = from === 'random' ? Math.random() * last : from === 'edges' ? last / 2 - Math.abs(origin - index) : Math.abs(origin - index)
    let wait = duration * away
    if (ease) {
      const most = total * duration
      wait = easingDefinitionToFunction(ease)(wait / most) * most
    }
    return startDelay + wait
  }
export type At = number | '<' | `+${number}` | `-${number}` | `<${string}` | (string & {})
export type SequenceSegment = string | { name: string; at: At } | readonly [Any, ...Any[]]
export type AnimationSequence = SequenceSegment[]
export interface SequenceOptions extends Omit<ValueTransition, 'delay'> {
  delay?: number
  defaultTransition?: Transition
}
/** The node of an element that is not a component. */
export function nodeOf(el: Element): MotionNode {
  let node = nodes.get(el)
  if (!node) {
    node = new MotionNode({}, { svg: el instanceof SVGElement && el.tagName !== 'svg' })
    node.el = el as HTMLElement
    node.started = true
    nodes.set(el, node)
  }
  return node
}
type Subject = Any
const isList = (subject: Subject): subject is AnimationSequence => Array.isArray(subject) && subject.some((one) => Array.isArray(one) || typeof one === 'string')
function animateOne(subject: MotionValue, target: Any, transition: Transition, node?: MotionNode, key = ''): AnimationPlaybackControls {
  const owner = node ?? new MotionNode({})
  let animation: AnimationPlaybackControls | undefined
  const finished = subject.run((done) => (animation = owner.start(key, subject, target, transition, done)))
  return animation ?? { finished, time: 0, speed: 1, startTime: null, state: 'finished', duration: 0, iterationDuration: 0, play() {}, pause() {}, stop() {}, complete() {}, cancel() {} }
}
function animateSubject(subject: Subject, target: Any, { delay: wait, ...options }: AnimationOptions = {}, scope?: { current: Element | null; animations?: Any[] }): AnimationPlaybackControls[] {
  const late = (index: number, total: number) => (typeof wait === 'function' ? wait(index, total) : wait)
  const settings = (index = 0, total = 1): Transition => ({ ...options, ...(wait !== undefined && { delay: late(index, total)! }) })
  if (isMotionValue(subject)) return [animateOne(subject, target, settings())]
  if (typeof subject === 'number' || (typeof subject === 'string' && !(target && typeof target === 'object' && !Array.isArray(target)))) return [animateOne(new MotionValue<Any>(subject), target, settings())]
  if (typeof subject === 'string' || subject instanceof Element || subject instanceof NodeList || (Array.isArray(subject) && subject[0] instanceof Element)) {
    const all = resolveElements(subject as ElementOrSelector, scope)
    return all.flatMap((el, index) => {
      const node = nodeOf(el)
      const { transition, transitionEnd: _, ...values } = target
      const base = { ...settings(index, all.length), ...transition }
      const players = Object.keys(values).map((key) => {
        const own = settingOf(base, key) ?? {}
        const value = node.getValue(key)
        return animateOne(value, values[key], { ...own, delay: own.delay ?? base.delay ?? 0 }, node, key)
      })
      hold(node, new Map(players.map((player, i) => [Object.keys(values)[i]!, player])))
      return players
    })
  }
  // Any object: animate(camera.position, { x: 10 }).
  return Object.keys(target).map((key) => {
    const value = new MotionValue(subject[key])
    value.on('change', (latest) => {
      subject[key] = latest
    })
    return animateOne(value, target[key], settingOf(settings(), key) ?? {})
  })
}
function animateSequence(list: AnimationSequence, { defaultTransition = {}, ...options }: SequenceOptions = {}, scope?: { current: Element | null }): AnimationPlaybackControls[] {
  const labels = new Map<string, number>()
  const tracks: { player: Player; start: number; write: (value: Any) => void; first: boolean }[] = []
  const lasts = new Map<MotionValue, Any>()
  let now = 0
  let before = 0
  let total = 0
  const moment = (at: At | undefined): number => {
    if (at === undefined) return now
    if (typeof at === 'number') return at
    if (/^[+-]/.test(at)) return Math.max(0, now + parseFloat(at))
    if (at.startsWith('<')) return Math.max(0, before + (parseFloat(at.slice(1)) || 0))
    return labels.get(at) ?? now
  }
  for (const segment of list) {
    if (typeof segment === 'string') {
      labels.set(segment, now)
      continue
    }
    if (!Array.isArray(segment)) {
      const { name, at } = segment as { name: string; at: At }
      labels.set(name, moment(at))
      continue
    }
    const run = typeof segment[0] === 'function'
    const [subject, target, given = {}] = run ? [segment[0], [0, 1], segment[1]] : (segment as [Any, Any, Any?])
    const start = moment(given.at)
    let longest = 0
    const add = (value: MotionValue, frames: Any, transition: Transition, node: MotionNode | undefined, key: string, index: number, count: number, write: (value: Any) => void) => {
      const wait = typeof transition.delay === 'function' ? (transition.delay as DynamicOption<number>)(index, count) : (transition.delay ?? 0)
      const list = Array.isArray(frames) ? [...frames] : [null, frames]
      const owner = node ?? new MotionNode({})
      list[0] ??= lasts.has(value) ? lasts.get(value) : value.get()
      const ready = (owner as Any).ready(key, value.get(), list, undefined) as { frames: Any[]; last: Any }
      const player = new Player({ ease: 'easeOut', duration: 0.3, ...defaultTransition, ...transition, type: transition.type ?? defaultTransition.type ?? 'keyframes', delay: 0, keyframes: ready.frames, autoplay: false })
      const begins = start + wait
      tracks.push({ player, start: begins, write, first: !lasts.has(value) })
      lasts.set(value, list.at(-1))
      longest = Math.max(longest, wait + player.duration)
    }
    if (run) add(new MotionValue(0), target, given, undefined, '', 0, 1, subject)
    else if (isMotionValue(subject)) add(subject, target, given, undefined, '', 0, 1, (value) => subject.set(value))
    else if (typeof subject === 'string' || subject instanceof Element || (subject && typeof subject !== 'function' && typeof (subject as Any)[Symbol.iterator] === 'function')) {
      const all = resolveElements(subject as ElementOrSelector, scope)
      all.forEach((el, index) => {
        const node = nodeOf(el)
        for (const key in target) {
          const value = node.getValue(key)
          value.stop()
          add(value, target[key], { ...given, ...given[key] }, node, key, index, all.length, (latest) => value.set(latest))
        }
      })
    } else
      for (const key in target) {
        let value = kept.get(subject)?.[key]
        if (!value) kept.set(subject, { ...kept.get(subject), [key]: (value = new MotionValue(subject[key])) })
        add(value, target[key], { ...given, ...given[key] }, undefined, key, 0, 1, (latest) => {
          subject[key] = latest
        })
      }
    before = start
    now = start + longest
    total = Math.max(total, now)
  }
  const show = (seconds: number) => {
    for (const { player, start, write, first } of tracks) if (first || seconds >= start) write(player.at(Math.max(0, seconds - start) * 1000).value)
  }
  const user = options.onUpdate
  return [
    new Player({
      ...options,
      type: () => ({ calculatedDuration: total * 1000, next: (t) => ({ done: t >= total * 1000, value: t }) }),
      keyframes: [0, total * 1000],
      onUpdate(moment: number) {
        show(moment / 1000)
        user?.(moment / 1000 / (total || 1))
      },
    }),
  ]
}
const kept = /* @__PURE__ */ new WeakMap<object, Record<string, MotionValue>>()
export interface Animate {
  (sequence: AnimationSequence, options?: SequenceOptions): GroupPlayback
  (value: string | MotionValue<string>, target: string | (string | null)[], options?: AnimationOptions): GroupPlayback
  (value: number | MotionValue<number>, target: number | (number | null)[], options?: AnimationOptions): GroupPlayback
  <V extends string | number>(value: V | MotionValue<V>, target: V | (V | null)[], options?: AnimationOptions): GroupPlayback
  (elements: ElementOrSelector, target: Target, options?: AnimationOptions): GroupPlayback
  <O extends object>(object: O | O[], target: Bag, options?: AnimationOptions): GroupPlayback
}
export interface AnimationScope<T = Any> {
  readonly current: T
  animations: AnimationPlaybackControls[]
}
export function createScopedAnimate({ scope }: { scope?: AnimationScope | { current: Element | null } } = {}): Animate {
  return ((subject: Any, ...rest: Any[]) => {
    const group = new GroupPlayback(isList(subject) ? animateSequence(subject, rest[0], scope as Any) : animateSubject(subject, rest[0], rest[1], scope as Any))
    if (scope && 'animations' in scope) {
      scope.animations.push(group)
      void group.finished.then(() => {
        const place = scope.animations.indexOf(group)
        if (place >= 0) scope.animations.splice(place, 1)
      })
    }
    return group
  }) as Animate
}
/** Animates elements, values, numbers, objects or a sequence of them. */
export const animate: Animate = /* @__PURE__ */ createScopedAnimate()

// ---- scrolling
export type ScrollEdge = number | 'start' | 'end' | 'center' | (string & {})
export type ScrollOffset = (ScrollEdge | [number, number])[]
export interface ScrollInfoOptions {
  container?: Element
  target?: Element
  axis?: 'x' | 'y'
  offset?: ScrollOffset
  trackContentSize?: boolean
}
export type ScrollOptions = ScrollInfoOptions
export interface AxisScrollInfo {
  current: number
  offset: number[]
  progress: number
  scrollLength: number
  velocity: number
  targetOffset: number
  targetLength: number
  containerLength: number
}
export interface ScrollInfo {
  time: number
  x: AxisScrollInfo
  y: AxisScrollInfo
}
const edgePlaces: Record<string, number> = { start: 0, center: 0.5, end: 1 }
function edgeOf(edge: ScrollEdge, length: number): number {
  if (typeof edge === 'number') return edge * length
  if (edge in edgePlaces) return edgePlaces[edge]! * length
  const number = parseFloat(edge)
  return edge.endsWith('px') ? number : edge.endsWith('vw') ? (number / 100) * innerWidth : edge.endsWith('vh') ? (number / 100) * innerHeight : edge.endsWith('%') ? (number / 100) * length : number * length
}
/** Tells where the scrolling is, in every frame in which it changed. */
export function scrollInfo(run: (info: ScrollInfo) => void, { container = document.scrollingElement!, target = container, axis: _, offset = ['start start', 'end end'], trackContentSize = false }: ScrollInfoOptions = {}): () => void {
  const page = container === document.scrollingElement
  const fresh = (): AxisScrollInfo => ({ current: 0, offset: [], progress: 0, scrollLength: 0, velocity: 0, targetOffset: 0, targetLength: 0, containerLength: 0 })
  const info: ScrollInfo = { time: 0, x: fresh(), y: fresh() }
  const inset = (axis: 'x' | 'y') => {
    let [node, sum] = [target as HTMLElement | null, 0]
    while (node && node !== container) {
      if (node instanceof HTMLElement) {
        sum += axis === 'x' ? node.offsetLeft : node.offsetTop
        node = node.offsetParent as HTMLElement | null
      } else {
        const [own, box] = [(node as Element).getBoundingClientRect(), container.getBoundingClientRect()]
        return axis === 'x' ? own.left - (page ? 0 : box.left) + container.scrollLeft : own.top - (page ? 0 : box.top) + container.scrollTop
      }
    }
    return sum
  }
  const measure = ({ timestamp }: Pick<FrameData, 'timestamp'>) => {
    const passed = timestamp - info.time
    info.time = timestamp
    for (const axis of ['x', 'y'] as const) {
      const own = info[axis]
      const [place, whole, seen] = axis === 'x' ? [container.scrollLeft, container.scrollWidth, container.clientWidth] : [container.scrollTop, container.scrollHeight, container.clientHeight]
      const before = own.current
      own.current = Math.abs(place)
      own.scrollLength = whole - seen
      own.containerLength = seen
      own.velocity = passed > 50 || !passed ? 0 : ((own.current - before) / passed) * 1000
      if (target === container) {
        own.targetOffset = 0
        own.targetLength = whole
      } else {
        own.targetOffset = inset(axis)
        const { width, height } = target.getBoundingClientRect()
        own.targetLength = axis === 'x' ? ((target as HTMLElement).offsetWidth ?? width) : ((target as HTMLElement).offsetHeight ?? height)
      }
      own.offset = offset.map((one) => {
        const [mine, its] = Array.isArray(one) ? one : typeof one === 'string' ? ((parts) => [parts[0]!, parts[1] ?? parts[0]!])(one.trim().split(/\s+/)) : [one, one]
        return own.targetOffset + edgeOf(mine, own.targetLength) - edgeOf(its, seen)
      })
      const parts = own.offset.map((_, i) => i / (own.offset.length - 1 || 1))
      own.progress = own.offset.length > 1 && own.offset[0] !== own.offset.at(-1) ? clamp(0, 1, interpolate(own.offset, parts)(own.current)) : own.scrollLength > 0 ? clamp(0, 1, own.current / own.scrollLength) : 1
    }
    run(info)
  }
  const late = () => void frame.read(measure)
  const place: EventTarget = page ? window : container
  place.addEventListener('scroll', late, { passive: true })
  addEventListener('resize', late)
  const sizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(late)
  for (const el of new Set([container, target, ...(trackContentSize ? container.children : [])])) sizes?.observe(el)
  late()
  return () => {
    place.removeEventListener('scroll', late)
    removeEventListener('resize', late)
    sizes?.disconnect()
    cancelFrame(measure)
  }
}
/** scroll((progress) => …), or scroll(animate(…)) for an animation that follows the scrolling. */
export function scroll(run: ((progress: number, info: ScrollInfo) => void) | AnimationPlaybackControls, { axis = 'y', ...options }: ScrollOptions = {}): () => void {
  if (typeof run === 'function') return scrollInfo((info) => run(info[axis].progress, info), options)
  run.pause()
  return scrollInfo((info) => {
    run.time = run.iterationDuration * info[axis].progress
  }, options)
}
export interface ResizeInfo {
  width: number
  height: number
}
/** resize((size) => …) for the window, or resize(element, (element, size) => …). */
export function resize(which: ElementOrSelector | ((size: ResizeInfo) => void), run?: (el: Element, size: ResizeInfo) => void): () => void {
  if (typeof which === 'function') {
    const tell = () => which({ width: innerWidth, height: innerHeight })
    addEventListener('resize', tell)
    return () => removeEventListener('resize', tell)
  }
  const observer = new ResizeObserver((entries) => {
    for (const { target, borderBoxSize } of entries) run!(target, { width: borderBoxSize[0]!.inlineSize, height: borderBoxSize[0]!.blockSize })
  })
  for (const el of resolveElements(which)) observer.observe(el)
  return () => observer.disconnect()
}
export const distance = (a: number, b: number): number => Math.abs(a - b)
export const distance2D = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)
/** A value that goes after another one, or after what set() gives. */
export function followValue<T extends string | number>(source: T | MotionValue<T>, options: ValueTransition = {}): MotionValue<T> {
  const value = motionValue((isMotionValue(source) ? source.get() : source) as T)
  attachFollow(value, source, options)
  return value
}
export const springValue = <T extends string | number>(source: T | MotionValue<T>, options?: ValueTransition): MotionValue<T> => followValue(source, { type: 'spring', ...options })
export type ResolvedValues = Record<string, string | number>
export type DOMKeyframesDefinition = Target
export type ObjectTarget<O> = { [K in keyof O]?: O[K] | (O[K] | null)[] }

// ---- with signals
type PresenceState = NonNullable<MotionNode['presence']>
/** What <Presence> is drawing now. */
let within: { state: PresenceState; nodes: Set<MotionNode> } | undefined
const owners = /* @__PURE__ */ new WeakMap<object, MotionNode>()
export interface MotionAttrs {
  ref: (el: HTMLElement) => () => void
  style: Record<string, string>
}
export interface UseMotionOptions extends MotionSettings {
  /** The one around it, which gives it the names of the variants. */
  in?: MotionAttrs | undefined
  /** An element inside <svg>. */
  svg?: boolean
}
const isReadable = (value: object): value is Readable<MotionOptions> => 'bind' in value && typeof value.bind === 'function'
/** <div {...useMotion({ initial: { opacity: 0 }, animate: { opacity: 1 } })}>. With a signal, it goes to each new state. */
export function useMotion(options: MotionOptions | Readable<MotionOptions>, { in: outer, svg = false, ...settings }: UseMotionOptions = {}): MotionAttrs {
  const source = isReadable(options) ? options : undefined
  const place = within
  const node = new MotionNode(source ? source.get() : (options as MotionOptions), { parent: outer && owners.get(outer), svg, settings: { reducedMotion: 'user', ...settings }, presence: place?.state })
  const { style, attrs: drawn } = node.firstDrawing
  /** What of the style never moves. */
  const still = ({ style = {} }: MotionOptions): Record<string, string> => Object.fromEntries(Object.entries(style).flatMap(([key, value]) => (node.values.has(key) || value === undefined || value === null ? [] : [[key, withUnit(key, value)]])))
  let written = still(node.props)
  const attrs: MotionAttrs = {
    ...drawn,
    style: { ...written, ...style },
    ref(el) {
      place?.nodes.add(node)
      let here = true
      let stop: (() => void) | undefined
      // The ones around it enter the page after it.
      queueMicrotask(() => {
        if (!here) return
        node.mount(el)
        let first = true
        stop = source?.subscribe((next) => {
          if (!first) {
            const wanted = still(next)
            for (const key in { ...written, ...wanted }) if (written[key] !== wanted[key]) writeStyle(el, key, wanted[key] ?? '')
            written = wanted
            void node.update(next)
          }
          first = false
        })
      })
      return () => {
        here = false
        stop?.()
        place?.nodes.delete(node)
        if (node.el) node.unmount()
      }
    },
  }
  owners.set(attrs, node)
  return attrs
}
export interface PresenceProps<T> {
  /** What is on the page. With false, null or undefined there is nothing. */
  of: Readable<T>
  /** false: what is there from the start does not enter. */
  initial?: boolean
  /** For the variants that are functions. */
  custom?: Any
  onExitComplete?: () => void
  children: ((value: Exclude<T, false | null | undefined>) => Child) | readonly ((value: Exclude<T, false | null | undefined>) => Child)[]
}
const absent = (value: unknown) => value === false || value === null || value === undefined
/** Waits for the exit before it takes the old one away: <Presence of={open}>{() => <div {...useMotion({ exit: { opacity: 0 } })} />}</Presence>. */
export function Presence<T>({ of, initial = true, custom, onExitComplete, children }: PresenceProps<T>): HTMLElement {
  const view = [children].flat()[0] as (value: Exclude<T, false | null | undefined>) => Child
  const shown = signal<T>(of.get())
  let state: PresenceState = { isPresent: true, initial: initial ? undefined : false, custom }
  const nodes = new Set<MotionNode>()
  const tell = (isPresent: boolean) => {
    const next = { ...state, isPresent, custom: typeof custom === 'function' ? custom() : custom }
    state = next
    return Promise.all([...nodes].map((node) => node.update(node.props, node.settings, next)))
  }
  effect(() => {
    const wanted = of.get()
    const now = shown.get()
    if (wanted === now) {
      if (!state.isPresent) void tell(true)
      return
    }
    if (absent(now)) return shown.set(wanted)
    let going = true
    void tell(false).then(() => {
      if (!going) return
      onExitComplete?.()
      shown.set(wanted)
    })
    return () => {
      going = false
    }
  })
  return controlled(shown, (value) => {
    if (absent(value)) return null
    state = { isPresent: true, initial: state.initial, custom: typeof custom === 'function' ? custom() : custom }
    const before = within
    within = { state, nodes }
    state = { ...state, initial: undefined }
    try {
      return view(value as Exclude<T, false | null | undefined>)
    } finally {
      within = before
    }
  })
}
/** A signal with what a value has now: <p>{asSignal(x).bind(Math.round)}</p>. */
export function asSignal<T>(value: MotionValue<T>): Readable<T> {
  const now = signal(value.get())
  effect(() => {
    now.set(value.get())
    return value.on('change', (next) => now.set(next))
  })
  return now
}

// ---- lists that animate alone
export interface AutoAnimateOptions {
  /** In milliseconds. Default: 250. */
  duration: number
  easing: string
  /** Animates also for a visitor who asks for less motion. */
  disrespectUserMotionPreference?: boolean
}
export interface AnimationController {
  readonly parent: Element
  enable: () => void
  disable: () => void
  isEnabled: () => boolean
  destroy: () => void
}
interface Spot {
  left: number
  top: number
  width: number
  height: number
}
/** The elements inside that enter, leave or change of place do it with an animation. */
export function autoAnimate(parent: HTMLElement, { duration = 250, easing = 'ease-in-out', disrespectUserMotionPreference = false }: Partial<AutoAnimateOptions> = {}): AnimationController {
  const spots = new Map<Element, Spot>()
  const leaving = new Set<Element>()
  let enabled = true
  const moves = () => enabled && typeof parent.animate === 'function' && (disrespectUserMotionPreference || !lessMotion())
  const spotOf = (el: Element): Spot => {
    const [own, box] = [el.getBoundingClientRect(), parent.getBoundingClientRect()]
    return { left: own.left - box.left + parent.scrollLeft, top: own.top - box.top + parent.scrollTop, width: own.width, height: own.height }
  }
  const run = (el: Element, frames: Keyframe[], time = duration) => el.animate(frames, { duration: time, easing })
  const inside = () => [...parent.children].filter((el) => !leaving.has(el))
  const remember = () => {
    for (const el of spots.keys()) if (el.parentElement !== parent) spots.delete(el)
    for (const el of inside()) spots.set(el, spotOf(el))
  }
  const leave = (el: HTMLElement, spot: Spot, next: Node | null) => {
    // It is already out of the page: it comes back only to be seen going away.
    const before = el.getAttribute('style')
    leaving.add(el)
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative'
    const { clientLeft, clientTop } = parent
    Object.assign(el.style, { position: 'absolute', left: spot.left - clientLeft + 'px', top: spot.top - clientTop + 'px', width: spot.width + 'px', height: spot.height + 'px', margin: '0', pointerEvents: 'none', transformOrigin: 'center', zIndex: '100' })
    el.setAttribute('aria-hidden', 'true')
    parent.insertBefore(el, next?.parentNode === parent ? next : null)
    const end = () => {
      if (!leaving.delete(el)) return
      el.remove()
      el.removeAttribute('aria-hidden')
      if (before === null) el.removeAttribute('style')
      else el.setAttribute('style', before)
      changes.takeRecords()
    }
    run(el, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0.98)', opacity: 0 }]).finished.then(end, end)
  }
  const changes = new MutationObserver((records) => {
    const gone = new Map<HTMLElement, Node | null>()
    for (const { removedNodes, nextSibling } of records) for (const node of removedNodes) if (node instanceof HTMLElement && spots.has(node) && !leaving.has(node)) gone.set(node, nextSibling)
    if (moves()) {
      for (const el of inside()) {
        const before = spots.get(el)
        for (const old of el.getAnimations()) if (!before) old.cancel()
        const now = spotOf(el)
        if (!before) run(el, [{ transform: 'scale(.98)', opacity: 0 }, { transform: 'scale(0.98)', opacity: 0, offset: 0.5 }, { transform: 'scale(1)', opacity: 1 }], duration * 1.5)
        else if (before.left !== now.left || before.top !== now.top || before.width !== now.width || before.height !== now.height) {
          const sized = before.width !== now.width || before.height !== now.height
          run(el, [{ transform: `translate(${before.left - now.left}px, ${before.top - now.top}px)`, ...(sized && { width: before.width + 'px', height: before.height + 'px' }) }, { transform: 'translate(0, 0)', ...(sized && { width: now.width + 'px', height: now.height + 'px' }) }])
        }
      }
      for (const [el, next] of gone) if (!el.isConnected) leave(el, spots.get(el)!, next)
    }
    changes.takeRecords()
    // The places without the animations that have just started.
    for (const el of inside()) for (const animation of el.getAnimations()) animation.pause()
    const running = inside().flatMap((el) => el.getAnimations().map((animation) => [animation, animation.currentTime] as const))
    for (const [animation] of running) animation.currentTime = Number(animation.effect!.getComputedTiming().endTime) - 0.01
    remember()
    for (const [animation, moment] of running) {
      animation.currentTime = moment
      animation.play()
    }
  })
  remember()
  changes.observe(parent, { childList: true })
  const sizes = new ResizeObserver(() => !inside().some((el) => el.getAnimations().length) && remember())
  sizes.observe(parent)
  return {
    parent,
    enable: () => void (enabled = true),
    disable: () => void (enabled = false),
    isEnabled: () => enabled,
    destroy() {
      changes.disconnect()
      sizes.disconnect()
      for (const el of leaving) el.remove()
    },
  }
}
// The names of the original.
export type { AnimationControls as LegacyAnimationControls, MotionOptions as DraggableProps, MotionOptions as MotionNodeOptions }
export type MotionStyle = NonNullable<MotionOptions['style']>
export type PresenceContextProps = PresenceState
