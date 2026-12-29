// A place to sign with the finger or the mouse: what the react-signature-canvas package gives, with the drawing of signature_pad 2.
import { type CanvasHTMLAttributes, createElement, type ReactElement, type Ref, useEffect, useImperativeHandle, useRef } from 'react'
import { throttle } from '../../helpers.js'
import { listen, useBeforePaint, useLast } from './hook-parts.js'

export interface SignaturePoint {
  x: number
  y: number
  time: number
  color: string
}
export interface SignatureOptions {
  /** How much the speed of the last point changes the width. */
  velocityFilterWeight?: number | undefined
  minWidth?: number | undefined
  maxWidth?: number | undefined
  minDistance?: number | undefined
  dotSize?: number | (() => number) | undefined
  penColor?: string | undefined
  backgroundColor?: string | undefined
  throttle?: number | undefined
  onBegin?: ((event: MouseEvent | Touch) => void) | undefined
  onEnd?: ((event: MouseEvent | TouchEvent) => void) | undefined
}
interface Spot {
  x: number
  y: number
  time: number
}
type Curve = readonly [from: Spot, first: Spot, second: Spot, to: Spot]
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y)
const middle = (a: Spot, b: Spot) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const on = ([a, b, c, d]: Curve, side: 'x' | 'y', t: number) => a[side] * (1 - t) ** 3 + 3 * b[side] * (1 - t) ** 2 * t + 3 * c[side] * (1 - t) * t ** 2 + d[side] * t ** 3
/** The two controls near a point, for the curve to pass there without a corner. */
function controls(a: Spot, b: Spot, c: Spot): readonly [Spot, Spot] {
  const [before, after] = [middle(a, b), middle(b, c)]
  const [one, two] = [far(a, b), far(b, c)]
  const part = two / (one + two)
  const move = { x: b.x - (after.x + (before.x - after.x) * part), y: b.y - (after.y + (before.y - after.y) * part) }
  return [
    { x: before.x + move.x, y: before.y + move.y, time: 0 },
    { x: after.x + move.x, y: after.y + move.y, time: 0 },
  ]
}

/** The drawing, without React. */
export class SignaturePad {
  velocityFilterWeight = 0.7
  minWidth = 0.5
  maxWidth = 2.5
  minDistance = 5
  throttle = 16
  dotSize: number | (() => number) = () => (this.minWidth + this.maxWidth) / 2
  penColor = 'black'
  backgroundColor = 'rgba(0,0,0,0)'
  onBegin?: SignatureOptions['onBegin']
  onEnd?: SignatureOptions['onEnd']
  #canvas: HTMLCanvasElement
  #context: CanvasRenderingContext2D
  #groups: SignaturePoint[][] = []
  #points: Spot[] = []
  #speed = 0
  #width = 0
  #empty = true
  #down = false
  #stops: (() => void)[] = []
  #later: ReturnType<typeof throttle<[MouseEvent | Touch], void>>

  constructor(canvas: HTMLCanvasElement, options: SignatureOptions = {}) {
    this.set(options)
    this.#canvas = canvas
    this.#context = canvas.getContext('2d') as CanvasRenderingContext2D
    this.#later = throttle((event: MouseEvent | Touch) => this.#move(event), this.throttle)
    this.clear()
    this.on()
  }
  /** New options, without the ones that are undefined. */
  set(options: SignatureOptions): void {
    for (const [name, value] of Object.entries(options)) if (value !== undefined) Object.assign(this, { [name]: value })
  }
  on = (): void => {
    this.off()
    const canvas = this.#canvas
    canvas.style.touchAction = 'none'
    this.#stops = [
      listen(canvas, 'mousedown', (event: MouseEvent) => {
        if (event.button) return
        this.#down = true
        this.#begin(event)
      }),
      listen(canvas, 'mousemove', (event: MouseEvent) => {
        if (this.#down) this.#later(event)
      }),
      listen(document, 'mouseup', (event: MouseEvent) => {
        if (event.button || !this.#down) return
        this.#down = false
        this.#finish(event)
      }),
      listen(canvas, 'touchstart', (event: TouchEvent) => {
        if (event.targetTouches.length === 1) this.#begin(event.changedTouches[0] as Touch)
      }),
      listen(canvas, 'touchmove', this.#slide, { passive: false }),
      listen(canvas, 'touchend', (event: TouchEvent) => {
        event.preventDefault()
        this.#finish(event)
      }),
    ]
  }
  #slide = (event: TouchEvent): void => {
    event.preventDefault()
    this.#later(event.targetTouches[0] as Touch)
  }
  off = (): void => {
    for (const stop of this.#stops) stop()
    this.#stops = []
    this.#down = false
    this.#later.cancel()
  }
  clear = (): void => {
    const { width, height } = this.#canvas
    this.#context.clearRect(0, 0, width, height)
    this.#context.fillStyle = this.backgroundColor
    this.#context.fillRect(0, 0, width, height)
    this.#groups = []
    this.#empty = true
    this.#restart()
  }
  isEmpty = (): boolean => this.#empty
  toData = (): SignaturePoint[][] => this.#groups
  fromData = (groups: SignaturePoint[][]): void => {
    this.clear()
    this.#replay(
      groups,
      (curve, from, to) => this.#draw(curve, from, to),
      (point) => this.#dot(point),
    )
    this.#groups = groups
  }
  fromDataURL = (address: string, options: { ratio?: number; width?: number; height?: number } = {}): void => {
    const ratio = options.ratio || devicePixelRatio || 1
    const { width = this.#canvas.width / ratio, height = this.#canvas.height / ratio } = options
    const image = new Image()
    this.#restart()
    image.onload = () => this.#context.drawImage(image, 0, 0, width, height)
    image.src = address
    this.#empty = false
  }
  toDataURL = (type?: string, quality?: number): string => (type === 'image/svg+xml' ? `data:image/svg+xml;base64,${btoa(this.#svg())}` : this.#canvas.toDataURL(type, quality))

  #restart(): void {
    this.#points = []
    this.#speed = 0
    this.#width = (this.minWidth + this.maxWidth) / 2
    this.#context.fillStyle = this.penColor
  }
  #begin(event: MouseEvent | Touch): void {
    this.#groups.push([])
    this.#restart()
    this.#move(event)
    this.onBegin?.(event)
  }
  #move({ clientX, clientY }: MouseEvent | Touch): void {
    const { left, top } = this.#canvas.getBoundingClientRect()
    const point = { x: clientX - left, y: clientY - top, time: Date.now() }
    const group = this.#groups[this.#groups.length - 1]
    const last = group?.[group.length - 1]
    if (!group || (last && far(point, last) < this.minDistance)) return
    this.#add(point, (curve, from, to) => this.#draw(curve, from, to))
    group.push({ ...point, color: this.penColor })
  }
  #finish(event: MouseEvent | TouchEvent): void {
    this.#later.flush()
    const [first] = this.#points
    if (first && this.#points.length < 3) this.#dot(first)
    // The data of signature_pad ends with one more point, that \`fromData\` doesn't draw.
    const group = this.#groups[this.#groups.length - 1]
    const last = group?.[group.length - 1]
    if (first && last && (first.x !== last.x || first.y !== last.y || first.time !== last.time)) group.push({ ...first, color: this.penColor })
    this.onEnd?.(event)
  }
  /** With three points there is a curve between the last two known. */
  #add(point: Spot, draw: (curve: Curve, from: number, to: number) => void): void {
    const points = this.#points
    points.push(point)
    if (points.length < 3) return
    if (points.length === 3) points.unshift(points[0] as Spot)
    const [a, b, c, d] = points as [Spot, Spot, Spot, Spot]
    const speed = b.time === c.time ? 1 : far(b, c) / (c.time - b.time)
    const mixed = this.velocityFilterWeight * speed + (1 - this.velocityFilterWeight) * this.#speed
    const width = Math.max(this.maxWidth / (mixed + 1), this.minWidth)
    draw([b, controls(a, b, c)[1], controls(b, c, d)[0], c], this.#width, width)
    this.#speed = mixed
    this.#width = width
    points.shift()
  }
  #fill(spots: Iterable<readonly [x: number, y: number, size: number]>): void {
    const context = this.#context
    context.beginPath()
    for (const [x, y, size] of spots) {
      context.moveTo(x, y)
      context.arc(x, y, size, 0, 2 * Math.PI)
      this.#empty = false
    }
    context.closePath()
    context.fill()
  }
  #draw(curve: Curve, from: number, to: number): void {
    const place = (t: number) => ({ x: on(curve, 'x', t), y: on(curve, 'y', t), time: 0 })
    let length = 0
    for (let i = 1; i <= 10; i++) length += far(place(i / 10), place((i - 1) / 10))
    const steps = Math.floor(length)
    this.#fill(
      Array.from({ length: steps }, (_, i) => {
        const { x, y } = place(i / steps)
        return [x, y, from + (i / steps) ** 3 * (to - from)] as const
      }),
    )
  }
  #dotSize = (): number => (typeof this.dotSize === 'function' ? this.dotSize() : this.dotSize)
  #dot({ x, y }: Spot): void {
    this.#fill([[x, y, this.#dotSize()]])
  }
  #replay(groups: SignaturePoint[][], draw: (curve: Curve, from: number, to: number, color: string) => void, dot: (point: SignaturePoint) => void): void {
    const pen = this.penColor
    for (const group of groups) {
      const [first] = group
      if (!first) continue
      this.penColor = first.color
      this.#restart()
      if (group.length === 1) dot(first)
      else {
        for (const point of group.slice(0, -1)) this.#add(point, (curve, from, to) => draw(curve, from, to, point.color))
        if (this.#points.length < 3) dot(first)
      }
    }
    this.penColor = pen
  }
  #svg(): string {
    const ratio = Math.max(devicePixelRatio || 1, 1)
    const [width, height] = [this.#canvas.width / ratio, this.#canvas.height / ratio]
    const safe = (text: string) => text.replace(/[&"<]/g, (sign) => `&#${sign.charCodeAt(0)};`)
    const at = ({ x, y }: Spot) => `${x.toFixed(3)},${y.toFixed(3)}`
    let body = ''
    this.#replay(
      this.#groups,
      ([a, b, c, d], _, to, color) => {
        if (![b.x, b.y, c.x, c.y].some(Number.isNaN)) body += `<path d="M ${at(a)} C ${at(b)} ${at(c)} ${at(d)}" stroke-width="${(to * 2.25).toFixed(3)}" stroke="${safe(color)}" fill="none" stroke-linecap="round"></path>`
      },
      ({ x, y, color }) => {
        body += `<circle r="${this.#dotSize()}" cx="${x}" cy="${y}" fill="${safe(color)}"></circle>`
      },
    )
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`
  }
}

export interface SignatureCanvasProps extends SignatureOptions {
  canvasProps?: (CanvasHTMLAttributes<HTMLCanvasElement> & { ref?: Ref<HTMLCanvasElement> | undefined }) | undefined
  /** The drawing goes away when the window changes its size. */
  clearOnResize?: boolean | undefined
  ref?: Ref<SignatureCanvasInstance> | undefined
}
export interface SignatureCanvasInstance extends Pick<SignaturePad, 'on' | 'off' | 'clear' | 'isEmpty' | 'toData' | 'fromData' | 'fromDataURL' | 'toDataURL'> {
  getCanvas(): HTMLCanvasElement
  /** A copy without the empty edges. */
  getTrimmedCanvas(): HTMLCanvasElement
  getSignaturePad(): SignaturePad
}
export function trimCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const { width, height } = canvas
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  if (!width || !height) return canvas
  const { data } = context.getImageData(0, 0, width, height)
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue
    const [x, y] = [((i - 3) / 4) % width, Math.floor((i - 3) / 4 / width)]
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = y
  }
  const empty = right < 0
  const kept = empty ? undefined : context.getImageData(left, top, right - left + 1, bottom - top + 1)
  canvas.width = kept?.width ?? 1
  canvas.height = kept?.height ?? 1
  if (kept) context.putImageData(kept, 0, 0)
  return canvas
}

export function SignatureCanvas({ canvasProps = {}, clearOnResize = true, ref, ...options }: SignatureCanvasProps): ReactElement {
  const box = useRef<HTMLCanvasElement>(null)
  const pad = useRef<SignaturePad>(undefined)
  const last = useLast({ canvasProps, clearOnResize, options })
  const own = () => {
    if (!pad.current) throw new Error('react-signature-canvas is currently mounting or unmounting: React refs are null during this phase.')
    return pad.current
  }
  const canvas = () => {
    own()
    return box.current as HTMLCanvasElement
  }
  /** The pixels of the canvas follow its size in the page, unless the page says both sizes. */
  const fit = () => {
    const { width, height } = last.current.canvasProps
    const node = box.current
    if (!node || (width !== undefined && height !== undefined)) return
    const ratio = Math.max(devicePixelRatio || 1, 1)
    if (width === undefined) node.width = node.offsetWidth * ratio
    if (height === undefined) node.height = node.offsetHeight * ratio
    node.getContext('2d')?.scale(ratio, ratio)
    pad.current?.clear()
  }
  const quiet = useRef<() => void>(undefined)
  const start = () => {
    quiet.current?.()
    quiet.current = listen(window, 'resize', () => last.current.clearOnResize && fit())
    pad.current?.on()
  }
  const stop = () => {
    quiet.current?.()
    pad.current?.off()
  }
  useImperativeHandle(ref, () => ({
    getCanvas: canvas,
    getSignaturePad: own,
    getTrimmedCanvas: () => {
      const node = canvas()
      const copy = Object.assign(document.createElement('canvas'), { width: node.width, height: node.height })
      if (node.width && node.height) copy.getContext('2d')?.drawImage(node, 0, 0)
      return trimCanvas(copy)
    },
    on: start,
    off: stop,
    clear: () => own().clear(),
    isEmpty: () => own().isEmpty(),
    toData: () => own().toData(),
    fromData: (groups) => own().fromData(groups),
    fromDataURL: (address, options) => own().fromDataURL(address, options),
    toDataURL: (type, quality) => own().toDataURL(type, quality),
  }))
  useBeforePaint(() => {
    if (!box.current) return
    pad.current = new SignaturePad(box.current, last.current.options)
    fit()
    start()
    return () => {
      stop()
      pad.current = undefined
    }
  }, [])
  useEffect(() => pad.current?.set(options))
  const { ref: outer, ...rest } = canvasProps
  return createElement('canvas', {
    ...rest,
    ref: (node: HTMLCanvasElement | null) => {
      box.current = node
      const after = typeof outer === 'function' ? outer(node) : undefined
      if (outer && typeof outer === 'object') outer.current = node
      return () => {
        box.current = null
        if (typeof after === 'function') after()
        else if (typeof outer === 'function') outer(null)
        else if (outer) outer.current = null
      }
    },
  })
}
/** For useRef<SignatureCanvas>(null), as with the package. */
export type SignatureCanvas = SignatureCanvasInstance
export default SignatureCanvas
