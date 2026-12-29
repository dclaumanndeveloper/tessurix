// Paper that flies over the page: what the canvas-confetti package gives. It draws in a worker when the browser can.
export type ConfettiShape = (string & Record<never, never>) | Shape
export interface PathShape {
  type: 'path'
  path: string
  matrix: number[]
}
export interface BitmapShape {
  type: 'bitmap'
  bitmap: ImageBitmap
  matrix: number[]
}
export type Shape = 'square' | 'circle' | 'star' | PathShape | BitmapShape
export interface ConfettiOptions {
  particleCount?: number | undefined
  /** 90 is up. */
  angle?: number | undefined
  spread?: number | undefined
  startVelocity?: number | undefined
  decay?: number | undefined
  gravity?: number | undefined
  drift?: number | undefined
  /** Without the movement in depth. */
  flat?: boolean | undefined
  /** How many drawings each piece lives. */
  ticks?: number | undefined
  origin?: { x?: number | undefined; y?: number | undefined } | undefined
  colors?: string[] | undefined
  shapes?: ConfettiShape[] | undefined
  scalar?: number | undefined
  zIndex?: number | undefined
  disableForReducedMotion?: boolean | undefined
}
export type Options = ConfettiOptions
export type Origin = NonNullable<ConfettiOptions['origin']>
export interface GlobalOptions {
  /** The size of the canvas follows its box. */
  resize?: boolean | undefined
  useWorker?: boolean | undefined
  disableForReducedMotion?: boolean | undefined
}
export interface CreateTypes {
  (options?: ConfettiOptions): Promise<undefined> | null
  reset(): void
}
type Confetti = CreateTypes
interface Size {
  width: number
  height: number
}
type Canvas = HTMLCanvasElement | OffscreenCanvas
interface Stage {
  fire(options: ConfettiOptions): Promise<undefined>
  resize(size: Size): void
  reset(): void
  /** The worker forgets the canvas. */
  free?(): void
}

/** Draws in one canvas. The worker receives the text of this function, so it uses nothing from outside. */
function stage(canvas: Canvas): Stage {
  type Piece = { x: number; y: number; wobble: number; speed: number; velocity: number; angle: number; tilt: number; color: number[]; shape: ConfettiShape; tick: number; ticks: number; decay: number; drift: number; gravity: number; scalar: number; flat: boolean }
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  let pieces: Piece[] = []
  let frame = 0
  let before = 0
  let done: (() => void) | undefined
  let promise: Promise<undefined> | undefined
  const textures = new Map<ImageBitmap, OffscreenCanvas>()
  const { PI, abs, cos, sin, random, floor } = Math
  const frames = typeof requestAnimationFrame === 'function'
  const next = () => {
    frame = frames ? requestAnimationFrame(loop) : (setTimeout(loop, 16, 0) as unknown as number)
  }
  const texture = (bitmap: ImageBitmap) => {
    let made = textures.get(bitmap)
    if (!made) {
      made = new OffscreenCanvas(bitmap.width, bitmap.height)
      made.getContext('2d')?.drawImage(bitmap, 0, 0)
      textures.set(bitmap, made)
    }
    return made
  }
  const draw = (piece: Piece) => {
    const { shape, scalar, flat, color } = piece
    piece.x += cos(piece.angle) * piece.velocity + piece.drift
    piece.y += sin(piece.angle) * piece.velocity + piece.gravity
    piece.velocity *= piece.decay
    const reach = 10 * scalar
    let [depth, across, up, wobbleX, wobbleY] = [1, 0, 0, piece.x + reach, piece.y + reach]
    if (flat) piece.wobble = 0
    else {
      piece.wobble += piece.speed
      piece.tilt += 0.1
      depth = random() + 2
      ;[across, up, wobbleX, wobbleY] = [cos(piece.tilt), sin(piece.tilt), piece.x + reach * cos(piece.wobble), piece.y + reach * sin(piece.wobble)]
    }
    const { x, y } = piece
    const alpha = 1 - piece.tick++ / piece.ticks
    const [x1, y1, x2, y2] = [x + depth * across, y + depth * up, wobbleX + depth * across, wobbleY + depth * up]
    const [wide, high, turn] = [abs(x2 - x1), abs(y2 - y1), (PI / 10) * piece.wobble]
    context.fillStyle = `rgba(${color}, ${alpha})`
    if (typeof shape === 'object') {
      const place = new DOMMatrix([cos(turn) * wide * 0.1, sin(turn) * wide * 0.1, -sin(turn) * high * 0.1, cos(turn) * high * 0.1, x, y]).multiply(new DOMMatrix(shape.matrix))
      if (shape.type === 'path') {
        const path = new Path2D()
        path.addPath(new Path2D(shape.path), place)
        context.fill(path)
      } else {
        const pattern = context.createPattern(texture(shape.bitmap), 'no-repeat') as CanvasPattern
        pattern.setTransform(place)
        const [width, height] = [shape.bitmap.width * scalar, shape.bitmap.height * scalar]
        context.globalAlpha = alpha
        context.fillStyle = pattern
        context.fillRect(x - width / 2, y - height / 2, width, height)
        context.globalAlpha = 1
      }
      return piece.tick < piece.ticks
    }
    context.beginPath()
    if (shape === 'circle') context.ellipse(x, y, wide * 0.6, high * 0.6, turn, 0, 2 * PI)
    else if (shape === 'star')
      for (let i = 0; i < 10; i++) {
        const [far, way] = [(i % 2 ? 4 : 8) * scalar, (PI / 2) * 3 + (PI / 5) * i]
        context.lineTo(x + cos(way) * far, y + sin(way) * far)
      }
    else {
      context.moveTo(floor(x), floor(y))
      context.lineTo(floor(wobbleX), floor(y1))
      context.lineTo(floor(x2), floor(y2))
      context.lineTo(floor(x1), floor(wobbleY))
    }
    context.closePath()
    context.fill()
    return piece.tick < piece.ticks
  }
  const end = () => {
    context.clearRect(0, 0, canvas.width, canvas.height)
    textures.clear()
    const tell = done
    done = promise = undefined
    pieces = []
    tell?.()
  }
  function loop(time: number): void {
    // Fast screens draw at the same speed as the others.
    if (time && time !== before && time - before < 15) {
      next()
      return
    }
    before = time
    context.clearRect(0, 0, canvas.width, canvas.height)
    pieces = pieces.filter(draw)
    if (pieces.length) next()
    else end()
  }
  return {
    fire({ particleCount, angle, spread, startVelocity, decay, gravity, drift, ticks, colors, shapes, scalar, flat, origin }) {
      const pick = (value: unknown, other: number) => Number(value ?? other)
      const inks = (colors ?? ['#26ccff', '#a25afd', '#ff5e7e', '#88ff5a', '#fcff42', '#ffa62d', '#ff36ff']).map((color) => {
        const text = String(color).replace(/[^0-9a-f]/gi, '')
        const full = text.length < 6 ? text.replace(/./g, '$&$&') : text
        return [0, 2, 4].map((at) => Number.parseInt(full.slice(at, at + 2), 16))
      })
      const forms = shapes ?? ['square', 'circle']
      const speed = pick(startVelocity, 45)
      const open = pick(spread, 45) * (PI / 180)
      for (let left = Math.max(0, floor(pick(particleCount, 50))); left--; )
        pieces.push({
          x: canvas.width * pick(origin?.x, 0.5),
          y: canvas.height * pick(origin?.y, 0.5),
          wobble: random() * 10,
          speed: Math.min(0.11, random() * 0.1 + 0.05),
          velocity: speed * 0.5 + random() * speed,
          angle: -pick(angle, 90) * (PI / 180) + (0.5 - random()) * open,
          tilt: (random() * 0.5 + 0.25) * PI,
          color: inks[left % inks.length] as number[],
          shape: forms[floor(random() * forms.length)] as ConfettiShape,
          tick: 0,
          ticks: pick(ticks, 200),
          decay: pick(decay, 0.9),
          drift: pick(drift, 0),
          gravity: pick(gravity, 1) * 3,
          scalar: pick(scalar, 1),
          flat: Boolean(flat),
        })
      if (!promise) {
        promise = new Promise((resolve) => {
          done = () => resolve(undefined)
        })
        next()
      }
      return promise
    },
    resize({ width, height }) {
      canvas.width = width
      canvas.height = height
    },
    reset() {
      if (frames) cancelAnimationFrame(frame)
      else clearTimeout(frame)
      if (promise) end()
    },
  }
}

let worker: Promise<Worker | null> | undefined
let workerIds = 0
/** One worker draws all the canvases of the page. A policy of the page without `worker-src blob:` refuses it, and that comes later, as an event. */
const start = () =>
  (worker ??= new Promise((resolve) => {
    try {
      const code = `const make=${stage};const all={};onmessage=({data:{id,canvas,fire,size,reset}})=>{if(canvas)all[id]=make(canvas);const own=all[id];if(!own)return;if(size)own.resize(size);if(reset)own.reset();if(fire)own.fire(fire).then(()=>postMessage(id));if(!canvas&&!fire&&!size&&!reset)delete all[id]};postMessage(0)`
      const own = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
      const refused = () => {
        worker = Promise.resolve(null)
        resolve(null)
      }
      const timer = setTimeout(refused, 2000)
      own.addEventListener('error', refused)
      own.addEventListener(
        'message',
        () => {
          clearTimeout(timer)
          resolve(own)
        },
        { once: true },
      )
    } catch (error) {
      console.warn('Could not load worker', error)
      resolve(null)
    }
  }))
/** A canvas that moves to the worker cannot come back, so it moves only when the worker answers. Without a worker, the page draws. */
function remote(canvas: HTMLCanvasElement): Stage {
  let own: Stage | undefined
  const soon = start().then((found) => (own = found ? moved(found, canvas) : stage(canvas)))
  const later = (run: (stage: Stage) => void) => (own ? run(own) : void soon.then(run))
  return {
    fire: (options) => (own ? own.fire(options) : soon.then((stage) => stage.fire(options))),
    resize: (size) => later((stage) => stage.resize(size)),
    reset: () => later((stage) => stage.reset()),
    free: () => later((stage) => stage.free?.()),
  }
}
function moved(own: Worker, canvas: HTMLCanvasElement): Stage {
  const id = ++workerIds
  const offscreen = canvas.transferControlToOffscreen()
  own.postMessage({ id, canvas: offscreen }, [offscreen])
  let promise: Promise<undefined> | undefined
  return {
    fire(options) {
      own.postMessage({ id, fire: { ...options } })
      promise ??= new Promise((resolve) => {
        const hear = (event: Event) => {
          if (event.type === 'message' && (event as MessageEvent).data !== id) return
          own.removeEventListener('message', hear)
          own.removeEventListener('error', hear)
          promise = undefined
          resolve(undefined)
        }
        own.addEventListener('message', hear)
        own.addEventListener('error', hear)
      })
      return promise
    },
    resize: (size) => own.postMessage({ id, size }),
    reset: () => own.postMessage({ id, reset: true }),
    free: () => own.postMessage({ id }),
  }
}
const canWork = () => typeof Worker === 'function' && typeof OffscreenCanvasRenderingContext2D === 'function' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype
/** A canvas gives its drawing away only once. */
const known = /* @__PURE__ */ new WeakMap<HTMLCanvasElement, Stage>()

/** Gives the function that throws the paper in one canvas; without a canvas, one over the page that leaves at the end. */
export function create(canvas?: HTMLCanvasElement | null, { resize = false, useWorker = false, disableForReducedMotion = false }: GlobalOptions = {}): CreateTypes {
  let place = canvas ?? undefined
  let own: Stage | undefined
  let promise: Promise<undefined> | undefined
  const fit = () => {
    if (!place) return
    const { width, height } = canvas ? canvas.getBoundingClientRect() : { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }
    if (own) own.resize({ width, height })
    else Object.assign(place, { width, height })
  }
  const fire = (options: ConfettiOptions = {}) => {
    if ((disableForReducedMotion || options.disableForReducedMotion) && matchMedia('(prefers-reduced-motion)').matches) return Promise.resolve(undefined)
    if (!place) {
      place = document.createElement('canvas')
      Object.assign(place.style, { position: 'fixed', top: '0px', left: '0px', pointerEvents: 'none', zIndex: String(options.zIndex ?? 100) })
      document.body.append(place)
    }
    if (!own) {
      own = known.get(place)
      if (resize) fit()
      if (!own) {
        own = useWorker && canWork() ? remote(place) : stage(place)
        if (canvas) known.set(place, own)
      }
    }
    const running = own.fire(options)
    if (promise) return promise
    if (resize) addEventListener('resize', fit)
    promise = running.then(() => {
      promise = undefined
      removeEventListener('resize', fit)
      if (canvas) return undefined
      place?.remove()
      own?.free?.()
      place = own = undefined
      return undefined
    })
    return promise
  }
  return Object.assign(fire, { reset: () => own?.reset() })
}

/** Finds the size of a path, and puts it in the size of the other pieces. */
export function shapeFromPath(data: string | { path: string; matrix?: number[] | undefined }): PathShape {
  const { path, matrix } = typeof data === 'string' ? { path: data, matrix: undefined } : data
  if (matrix) return { type: 'path', path, matrix }
  const context = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D
  const shape = new Path2D(path)
  let [left, top, right, bottom] = [1000, 1000, 0, 0]
  for (let x = 0; x < 1000; x += 2)
    for (let y = 0; y < 1000; y += 2)
      if (context.isPointInPath(shape, x, y, 'nonzero')) {
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
      }
  const [width, height] = [right - left, bottom - top]
  const scale = Math.min(10 / width, 10 / height)
  return { type: 'path', path, matrix: [scale, 0, 0, scale, -Math.round(width / 2 + left) * scale, -Math.round(height / 2 + top) * scale] }
}
/** Draws a text, for example an emoji, to be a piece. */
export function shapeFromText(data: string | { text: string; scalar?: number | undefined; color?: string | undefined; fontFamily?: string | undefined }): BitmapShape {
  const { text, scalar = 1, color = '#000000', fontFamily = '"Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji", "EmojiOne Color", "Android Emoji", "Twemoji Mozilla", "system emoji", sans-serif' } = typeof data === 'string' ? { text: data } : data
  const size = 10 * scalar
  const font = `${size}px ${fontFamily}`
  const start = (width: number, height: number) => {
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D
    context.font = font
    return { canvas, context }
  }
  const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = start(size, size).context.measureText(text)
  const [width, height] = [Math.ceil(right + left) + 4, Math.ceil(up + down) + 4]
  const { canvas, context } = start(width, height)
  context.fillStyle = color
  context.fillText(text, left + 2, up + 2)
  const scale = 1 / scalar
  return { type: 'bitmap', bitmap: canvas.transferToImageBitmap(), matrix: [scale, 0, 0, scale, (-width * scale) / 2, (-height * scale) / 2] }
}

let page: CreateTypes | undefined
const overPage = () => (page ??= create(null, { useWorker: true, resize: true }))
const confetti = (options?: ConfettiOptions): Promise<undefined> | null => overPage()(options)
confetti.reset = (): void => overPage().reset()
confetti.create = create
confetti.shapeFromPath = shapeFromPath
confetti.shapeFromText = shapeFromText
type AllShapes = Shape
type AllOptions = GlobalOptions
type Place = Origin
type Paths = PathShape
type Bitmaps = BitmapShape
/** The types with the names of the package: confetti.Options. */
declare namespace confetti {
  export type Options = ConfettiOptions
  export type Shape = AllShapes
  export type PathShape = Paths
  export type BitmapShape = Bitmaps
  export type GlobalOptions = AllOptions
  export type Origin = Place
  export type CreateTypes = Confetti
}
export default confetti
