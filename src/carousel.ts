// The carousel of Embla, with the names that its plugins and its React hook know. It moves the container of the slides with a spring, by hand, by keyboard or by code.

/** A number that moves. Another one can be given in place of a plain number. */
export interface Vector1DType {
  get(): number
  set(value: number | Vector1DType): void
  add(value: number | Vector1DType): void
  subtract(value: number | Vector1DType): void
}
export interface LimitType {
  min: number
  max: number
  length: number
  constrain(value: number): number
  reachedAny(value: number): boolean
  reachedMax(value: number): boolean
  reachedMin(value: number): boolean
  removeOffset(value: number): number
}
export interface CounterType {
  get(): number
  set(value: number): CounterType
  add(value: number): CounterType
  clone(): CounterType
}
export interface NodeRectType {
  top: number
  right: number
  bottom: number
  left: number
  width: number
  height: number
}
export interface EventStoreType {
  add(node: EventTarget, type: string, handler: (event: never) => void, options?: boolean | AddEventListenerOptions): EventStoreType
  clear(): void
}
export interface ScrollBodyType {
  direction(): number
  duration(): number
  velocity(): number
  seek(): ScrollBodyType
  settled(): boolean
  useBaseFriction(): ScrollBodyType
  useBaseDuration(): ScrollBodyType
  useFriction(value: number): ScrollBodyType
  useDuration(value: number): ScrollBodyType
}
export interface TranslateType {
  clear(): void
  to(target: number): void
  toggleActive(active: boolean): void
}
export interface LoopPointType {
  index: number
  loopPoint: number
  slideLocation: Vector1DType
  translate: TranslateType
  target(): number
}
interface TargetType {
  index: number
  distance: number
}
type WindowType = Window & typeof globalThis
type Edge = 'top' | 'right' | 'bottom' | 'left'
interface Watcher {
  init(api: EmblaCarouselType): void
  destroy(): void
}

// biome-ignore lint/complexity/noBannedTypes: the plugins say which options they have
export type CreateOptionsType<T extends object = {}> = T & {
  active: boolean
  breakpoints: { [query: string]: Omit<Partial<CreateOptionsType<T>>, 'breakpoints'> }
}
type Watch<E> = boolean | ((api: EmblaCarouselType, event: E) => boolean | void)
interface CarouselOptions {
  align: 'start' | 'center' | 'end' | ((viewSize: number, snapSize: number, index: number) => number)
  axis: 'x' | 'y'
  container: string | HTMLElement | null
  slides: string | HTMLElement[] | NodeListOf<HTMLElement> | null
  containScroll: false | 'trimSnaps' | 'keepSnaps'
  direction: 'ltr' | 'rtl'
  slidesToScroll: 'auto' | number
  dragFree: boolean
  dragThreshold: number
  inViewThreshold: number | number[] | undefined
  loop: boolean
  skipSnaps: boolean
  duration: number
  startIndex: number
  watchDrag: Watch<MouseEvent | TouchEvent>
  watchResize: Watch<ResizeObserverEntry[]>
  watchSlides: Watch<MutationRecord[]>
  watchFocus: Watch<FocusEvent>
}
export type OptionsType = CreateOptionsType<CarouselOptions>
export type EmblaOptionsType = Partial<OptionsType>
type SomeOptions = Partial<CreateOptionsType>
export interface OptionsHandlerType {
  mergeOptions<A extends SomeOptions, B extends SomeOptions>(a: A, b?: B): A
  optionsAtMedia<T extends SomeOptions>(options: T): T
  optionsMediaQueries(list: SomeOptions[]): MediaQueryList[]
}

/** The names of the events. A plugin adds its own to this interface. */
export interface EmblaEventListType {
  init: 'init'
  pointerDown: 'pointerDown'
  pointerUp: 'pointerUp'
  slidesChanged: 'slidesChanged'
  slidesInView: 'slidesInView'
  scroll: 'scroll'
  select: 'select'
  settle: 'settle'
  destroy: 'destroy'
  reInit: 'reInit'
  resize: 'resize'
  slideFocusStart: 'slideFocusStart'
  slideFocus: 'slideFocus'
}
export type EmblaEventType = EmblaEventListType[keyof EmblaEventListType]
type Listener = (api: EmblaCarouselType, event: EmblaEventType) => void
export interface EventHandlerType {
  init(api: EmblaCarouselType): void
  emit(event: EmblaEventType): EventHandlerType
  on(event: EmblaEventType, run: Listener): EventHandlerType
  off(event: EmblaEventType, run: Listener): EventHandlerType
  clear(): void
}

// biome-ignore lint/complexity/noBannedTypes: the plugins say what they have
export type CreatePluginType<T extends object = {}, O extends object = {}> = T & {
  name: string
  options: Partial<CreateOptionsType<O>>
  init(api: EmblaCarouselType, options: OptionsHandlerType): void
  destroy(): void
}
/** The plugins by name. A plugin adds itself to this interface. */
export interface EmblaPluginsType {
  [name: string]: CreatePluginType
}
export type EmblaPluginType = EmblaPluginsType[keyof EmblaPluginsType]

/** What is inside of a carousel, for plugins and for effects while it moves. */
export interface EngineType {
  ownerDocument: Document
  ownerWindow: WindowType
  eventHandler: EventHandlerType
  axis: { scroll: 'x' | 'y'; cross: 'x' | 'y'; startEdge: Edge; endEdge: Edge; measureSize(rect: NodeRectType): number; direction(value: number): number }
  animation: { init(): void; destroy(): void; start(): void; stop(): void; update(): void; render(alpha: number): void }
  scrollBounds: { shouldConstrain(): boolean; constrain(pointerDown: boolean): void; toggleActive(active: boolean): void }
  scrollLooper: { loop(direction: number): void }
  scrollProgress: { get(location: number): number }
  index: CounterType
  indexPrevious: CounterType
  limit: LimitType
  location: Vector1DType
  offsetLocation: Vector1DType
  previousLocation: Vector1DType
  options: OptionsType
  percentOfView: { measure(percent: number): number }
  scrollBody: ScrollBodyType
  dragHandler: Watcher & { pointerDown(): boolean }
  eventStore: EventStoreType
  slideLooper: { canLoop(): boolean; clear(): void; loop(): void; loopPoints: LoopPointType[] }
  slidesInView: { init(): void; destroy(): void; get(inView?: boolean): number[] }
  slidesToScroll: { groupSlides<T>(list: T[]): T[][] }
  target: Vector1DType
  translate: TranslateType
  resizeHandler: Watcher
  slidesHandler: Watcher
  scrollTo: { distance(distance: number, snap: boolean): void; index(index: number, direction: number): void }
  scrollTarget: { byIndex(index: number, direction: number): TargetType; byDistance(distance: number, snap: boolean): TargetType; shortcut(target: number, direction: number): number }
  scrollSnapList: number[]
  scrollSnaps: number[]
  slideIndexes: number[]
  slideFocus: { init(api: EmblaCarouselType): void }
  slideRegistry: number[][]
  containerRect: NodeRectType
  slideRects: NodeRectType[]
}
export interface EmblaCarouselType {
  canScrollNext: () => boolean
  canScrollPrev: () => boolean
  containerNode: () => HTMLElement
  internalEngine: () => EngineType
  destroy: () => void
  off: EventHandlerType['off']
  on: EventHandlerType['on']
  emit: EventHandlerType['emit']
  plugins: () => EmblaPluginsType
  previousScrollSnap: () => number
  reInit: (options?: EmblaOptionsType, plugins?: EmblaPluginType[]) => void
  rootNode: () => HTMLElement
  scrollNext: (jump?: boolean) => void
  scrollPrev: (jump?: boolean) => void
  scrollProgress: () => number
  scrollSnapList: () => number[]
  scrollTo: (index: number, jump?: boolean, direction?: number) => void
  selectedScrollSnap: () => number
  slideNodes: () => HTMLElement[]
  slidesInView: () => number[]
  slidesNotInView: () => number[]
}

// ---------- Numbers ----------
const { abs, sign, ceil, max: most, round } = Math
/** The time between two steps of the spring, in milliseconds. A screen with more frames gets the points between them. */
const STEP = 1000 / 60
const FRICTION = 0.68
/** A finger or a mouse that has not moved for this time throws nothing. */
const FLICK = 170
const last = <T>(list: T[]): T => list[most(0, list.length - 1)] as T
const indexes = (list: unknown[]): number[] => list.map((_, i) => i)
const range = (size: number, from = 0): number[] => Array.from({ length: size }, (_, i) => from + i)
const nearest = (values: number[]): number => [...values].sort((a, b) => abs(a) - abs(b))[0] as number

const vector = (value: number): Vector1DType => {
  const read = (n: number | Vector1DType) => (typeof n === 'number' ? n : n.get())
  return {
    get: () => value,
    set: (n) => void (value = read(n)),
    add: (n) => void (value += read(n)),
    subtract: (n) => void (value -= read(n)),
  }
}
function between(min = 0, max = 0): LimitType {
  const length = abs(min - max)
  const reachedMin = (n: number) => n < min
  const reachedMax = (n: number) => n > max
  return {
    min,
    max,
    length,
    reachedMin,
    reachedMax,
    reachedAny: (n) => reachedMin(n) || reachedMax(n),
    constrain: (n) => (reachedMin(n) ? min : reachedMax(n) ? max : n),
    removeOffset: (n) => (length ? n - length * ceil((n - max) / length) : n),
  }
}
function counter(max: number, start: number, loop: boolean): CounterType {
  const { constrain } = between(0, max)
  const fit = (n: number) => (loop ? abs((max + 1 + n) % (max + 1)) : constrain(n))
  let value = fit(start)
  const self: CounterType = {
    get: () => value,
    set: (n) => {
      value = fit(n)
      return self
    },
    add: (n) => self.clone().set(value + n),
    clone: () => counter(max, value, loop),
  }
  return self
}
function listeners(): EventStoreType {
  let undo: (() => void)[] = []
  const self: EventStoreType = {
    add(node, type, handler, options = { passive: true }) {
      node.addEventListener(type, handler as EventListener, options)
      undo.push(() => node.removeEventListener(type, handler as EventListener, options))
      return self
    },
    clear() {
      for (const run of undo) run()
      undo = []
    },
  }
  return self
}
const measure = ({ offsetTop: top, offsetLeft: left, offsetWidth: width, offsetHeight: height }: HTMLElement): NodeRectType => ({ top, right: left + width, bottom: top + height, left, width, height })

/** Moves an element along the axis, and writes in it only when the place changes. */
function mover(vertical: boolean, direction: (n: number) => number, { style }: HTMLElement, node: HTMLElement): TranslateType {
  let before: number | undefined
  let active = true
  return {
    to(target) {
      if (!active) return
      const n = round(direction(target) * 100) / 100
      if (n === before) return
      before = n
      style.transform = vertical ? `translate3d(0px,${n}px,0px)` : `translate3d(${n}px,0px,0px)`
    },
    toggleActive: (is) => void (active = is),
    clear() {
      if (!active) return
      style.transform = ''
      if (!node.getAttribute('style')) node.removeAttribute('style')
    },
  }
}

// ---------- Engine ----------
function createEngine(root: HTMLElement, container: HTMLElement, slides: HTMLElement[], options: OptionsType, eventHandler: EventHandlerType): EngineType {
  const { align, axis: way, loop, containScroll, dragFree, slidesToScroll: group, watchDrag, watchFocus, watchResize, watchSlides } = options
  const { emit } = eventHandler
  const ownerDocument = root.ownerDocument
  const ownerWindow = ownerDocument.defaultView as WindowType
  const vertical = way === 'y'
  const rtl = options.direction === 'rtl'
  const [startEdge, endEdge]: [Edge, Edge] = vertical ? ['top', 'bottom'] : rtl ? ['right', 'left'] : ['left', 'right']
  const direction = (n: number) => (!vertical && rtl ? -n : n)
  const measureSize = (rect: NodeRectType) => (vertical ? rect.height : rect.width)
  const isMouse = (event: Event): event is MouseEvent => typeof ownerWindow.MouseEvent !== 'undefined' && event instanceof ownerWindow.MouseEvent

  // ----- Sizes -----
  const containerRect = measure(container)
  const slideRects = slides.map(measure)
  const viewSize = measureSize(containerRect)
  const share = (percent: number) => viewSize * (percent / 100)
  const from = containerRect[startEdge]
  const contained = !loop && !!containScroll
  const withGaps = slideRects[0] && (loop || containScroll)
  const startGap = withGaps ? abs(from - (slideRects[0] as NodeRectType)[startEdge]) : 0
  const endGap = withGaps ? Number.parseFloat(ownerWindow.getComputedStyle(last(slides)).getPropertyValue('margin-' + endEdge)) : 0
  const sizes = slideRects.map(measureSize)
  const sizesWithGaps = slideRects.map((rect, i) => {
    if (!i) return abs((sizes[i] as number) + startGap)
    const next = slideRects[i + 1]
    return abs(next ? next[startEdge] - rect[startEdge] : (sizes[i] as number) + endGap)
  })

  /** The slides that move together: a fixed number of them, or as many as fit. */
  function groupSlides<T>(list: T[]): T[][] {
    if (typeof group === 'number') return indexes(list).flatMap((i) => (i % group ? [] : [list.slice(i, i + group)]))
    const cuts: number[] = []
    for (const i of indexes(list)) {
      const first = last(cuts) || 0
      const isLast = i === list.length - 1
      const a = from - (slideRects[first] as NodeRectType)[startEdge] + (!loop && !first ? direction(startGap) : 0)
      const b = from - (slideRects[i] as NodeRectType)[endEdge] - (!loop && isLast ? direction(endGap) : 0)
      if (i && abs(b - a) > viewSize + 2) cuts.push(i)
      if (isLast) cuts.push(list.length)
    }
    return cuts.map((cut, i) => list.slice(cuts[i - 1] || 0, cut))
  }

  // ----- Stops -----
  const place = (size: number, i: number) => (typeof align === 'function' ? align(viewSize, size, i) : align === 'start' ? 0 : (viewSize - size) / (align === 'center' ? 2 : 1))
  const alignments = groupSlides(slideRects).map((rects, i) => place(abs(last(rects)[endEdge] - (rects[0] as NodeRectType)[startEdge]), i))
  const snaps = slideRects.map((rect) => -abs(from - rect[startEdge]))
  const aligned = groupSlides(snaps).map((list, i) => (list[0] as number) + (alignments[i] as number))
  const contentSize = -last(snaps) + last(sizesWithGaps)
  const bounds = between(viewSize - contentSize, 0)
  // At the ends there is no empty space, so the first and the last stops may be of more than one slide.
  const bounded = aligned.map((snap, i) => {
    const inside = bounds.constrain(snap)
    const at = !i ? bounds.max : i === aligned.length - 1 || abs(bounds.min - inside) <= 1 ? bounds.min : abs(bounds.max - inside) <= 1 ? bounds.max : inside
    return Number.parseFloat(at.toFixed(3))
  })
  const firstCut = bounded.lastIndexOf(bounded[0] as number)
  const lastCut = bounded.indexOf(last(bounded)) + 1
  const scrollSnaps = !contained ? aligned : contentSize <= viewSize + 2 ? [bounds.max] : containScroll === 'keepSnaps' ? bounded : bounded.slice(firstCut, lastCut)
  const limit = between(loop ? (scrollSnaps[0] as number) - contentSize : last(scrollSnaps), scrollSnaps[0])
  const slideIndexes = indexes(slides)
  function registry(): number[][] {
    if (scrollSnaps.length === 1) return [slideIndexes]
    const groups = groupSlides(slideIndexes)
    if (!contained || containScroll === 'keepSnaps') return groups
    const kept = groups.slice(firstCut, lastCut)
    return kept.map((list, i) => {
      if (!i) return range(last(list) + 1)
      if (i < kept.length - 1) return list
      return range(slides.length - (list[0] as number), list[0])
    })
  }
  const slideRegistry = registry()

  // ----- Movement -----
  const index = counter(most(0, scrollSnaps.length - 1), options.startIndex, loop)
  const indexPrevious = index.clone()
  const begin = scrollSnaps[index.get()] as number
  const [location, previousLocation, offsetLocation, target] = [vector(begin), vector(begin), vector(begin), vector(begin)] as const
  const eventStore = listeners()

  let velocity = 0
  let heading = 0
  let duration = options.duration
  let friction = FRICTION
  let raw = begin
  let rawBefore = 0
  const scrollBody: ScrollBodyType = {
    direction: () => heading,
    duration: () => duration,
    velocity: () => velocity,
    seek() {
      const distance = target.get() - location.get()
      let moved = distance
      if (duration) {
        previousLocation.set(location)
        velocity = (velocity + distance / duration) * friction
        raw += velocity
        location.add(velocity)
        moved = raw - rawBefore
      } else {
        velocity = 0
        previousLocation.set(target)
        location.set(target)
      }
      heading = sign(moved)
      rawBefore = raw
      return scrollBody
    },
    settled: () => abs(target.get() - offsetLocation.get()) < 0.001,
    useBaseFriction: () => scrollBody.useFriction(FRICTION),
    useBaseDuration: () => scrollBody.useDuration(options.duration),
    useFriction(n) {
      friction = n
      return scrollBody
    },
    useDuration(n) {
      duration = n
      return scrollBody
    },
  }

  // Beyond the ends, the farther it goes the more it holds. Close to them, it comes back.
  let holds = true
  const holding = between(0.1, 0.99)
  const scrollBounds: EngineType['scrollBounds'] = {
    shouldConstrain: () => holds && limit.reachedAny(target.get()) && limit.reachedAny(offsetLocation.get()),
    constrain(pointerDown) {
      if (!scrollBounds.shouldConstrain()) return
      const at = offsetLocation.get()
      const toTarget = target.get() - at
      target.subtract(toTarget * holding.constrain(abs(limit[limit.reachedMin(at) ? 'min' : 'max'] - at) / share(50)))
      if (pointerDown || abs(toTarget) >= share(10)) return
      target.set(limit.constrain(target.get()))
      scrollBody.useDuration(25).useBaseFriction()
    },
    toggleActive: (active) => void (holds = active),
  }

  const joint = between(limit.min + 0.1, limit.max + 0.1)
  const scrollLooper: EngineType['scrollLooper'] = {
    loop(heading) {
      const at = offsetLocation.get()
      if (heading === 1 ? !joint.reachedMax(at) : heading !== -1 || !joint.reachedMin(at)) return
      for (const one of [location, offsetLocation, previousLocation, target]) one.add(-contentSize * heading)
    },
  }

  /** The slides that fill the space of a side while the others go around. */
  function pointsOf(order: number[], gap: number, offset: number, atEnd: boolean): LoopPointType[] {
    const points: LoopPointType[] = []
    let left = gap
    for (const i of order) {
      if (left <= 0) continue
      left -= sizesWithGaps[i] as number
      const snap = (snaps[i] as number) + offset
      const loopPoint = atEnd ? snap + viewSize - 0.5 : snap - (sizes[i] as number) + 0.5
      const slide = slides[i] as HTMLElement
      points.push({
        index: i,
        loopPoint,
        slideLocation: vector(-1),
        translate: mover(vertical, direction, slide, slide),
        target: () => (offsetLocation.get() > loopPoint ? (atEnd ? 0 : -contentSize) : atEnd ? contentSize : 0),
      })
    }
    return points
  }
  const loopPoints = [
    ...pointsOf([...slideIndexes].reverse(), scrollSnaps[0] as number, contentSize, false),
    ...pointsOf(slideIndexes, viewSize - (scrollSnaps[0] as number) - 1, -contentSize, true),
  ]
  const slideLooper: EngineType['slideLooper'] = {
    loopPoints,
    canLoop: () => loopPoints.every(({ index }) => sizesWithGaps.reduce((left, size, i) => (i === index ? left : left - size), viewSize) <= 0.1),
    loop() {
      for (const { target, translate, slideLocation } of loopPoints) {
        const shift = target()
        if (shift === slideLocation.get()) continue
        translate.to(shift)
        slideLocation.set(shift)
      }
    },
    clear() {
      for (const { translate } of loopPoints) translate.clear()
    },
  }

  const translate = mover(vertical, direction, container, container)
  const shown = listeners()
  let frame = 0
  let time: number | null = null
  let owed = 0
  const forget = () => {
    time = null
    owed = 0
  }
  // The parts are read from the engine at each step, because a plugin may put its own in their place.
  const animation: EngineType['animation'] = {
    init: () => void shown.add(ownerDocument, 'visibilitychange', () => ownerDocument.hidden && forget()),
    destroy() {
      animation.stop()
      shown.clear()
    },
    start() {
      frame ||= ownerWindow.requestAnimationFrame(tick)
    },
    stop() {
      ownerWindow.cancelAnimationFrame(frame)
      forget()
      frame = 0
    },
    update() {
      const { scrollBounds, scrollBody, dragHandler } = engine
      if (!loop) scrollBounds.constrain(dragHandler.pointerDown())
      scrollBody.seek()
    },
    render(alpha) {
      const { scrollBody, scrollBounds, dragHandler, translate, scrollLooper, slideLooper } = engine
      const settled = scrollBody.settled() && (loop || !scrollBounds.shouldConstrain())
      const idle = settled && !dragHandler.pointerDown()
      if (idle) engine.animation.stop()
      offsetLocation.set(location.get() * alpha + previousLocation.get() * (1 - alpha))
      if (loop) {
        scrollLooper.loop(scrollBody.direction())
        slideLooper.loop()
      }
      translate.to(offsetLocation.get())
      if (idle) emit('settle')
      if (!settled) emit('scroll')
    },
  }
  function tick(now: number) {
    if (!frame) return
    if (!time) {
      time = now
      animation.update()
      animation.update()
    }
    owed += now - time
    time = now
    while (owed >= STEP) {
      animation.update()
      owed -= STEP
    }
    animation.render(owed / STEP)
    if (frame) frame = ownerWindow.requestAnimationFrame(tick)
  }

  // ----- Targets -----
  function shortcut(target: number, heading: number): number {
    if (!loop) return target
    const ways = [target, target + contentSize, target - contentSize]
    if (!heading) return nearest(ways)
    const same = ways.filter((way) => sign(way) === heading)
    return same.length ? nearest(same) : last(ways) - contentSize
  }
  const scrollTarget: EngineType['scrollTarget'] = {
    shortcut,
    byIndex: (index, heading) => ({ index, distance: shortcut((scrollSnaps[index] as number) - target.get(), heading) }),
    byDistance(distance, snap) {
      const to = target.get() + distance
      const at = loop ? limit.removeOffset(to) : limit.constrain(to)
      let index = 0
      let gap = Number.POSITIVE_INFINITY
      scrollSnaps.forEach((snap, i) => {
        const size = abs(shortcut(snap - at, 0))
        if (size < gap) [gap, index] = [size, i]
      })
      if (!snap || (!loop && limit.reachedAny(to))) return { index, distance }
      return { index, distance: distance + shortcut((scrollSnaps[index] as number) - at, 0) }
    },
  }
  function go(to: TargetType) {
    const changes = to.index !== index.get()
    target.add(to.distance)
    if (to.distance) {
      if (scrollBody.duration()) animation.start()
      else {
        animation.update()
        animation.render(1)
        animation.update()
      }
    }
    if (!changes) return
    indexPrevious.set(index.get())
    index.set(to.index)
    emit('select')
  }
  const scrollTo: EngineType['scrollTo'] = {
    distance: (distance, snap) => go(scrollTarget.byDistance(distance, snap)),
    index: (n, heading) => go(scrollTarget.byIndex(index.clone().set(n).get(), heading)),
  }

  // ----- Hand -----
  type Pointer = MouseEvent | TouchEvent
  const point = (event: Pointer, across = false) => (isMouse(event) ? event : (event.touches[0] as Touch))[vertical !== across ? 'clientY' : 'clientX']
  const onNode = listeners()
  const onDrag = listeners()
  const nextAfter = between(50, 225).constrain(share(20))
  let moving = false
  let startAt = 0
  let startAcross = 0
  let isDown = false
  let ours = false
  let stopClick = false
  let byMouse = false
  let trackStart: Pointer
  let trackEnd: Pointer
  function down(event: Pointer) {
    byMouse = isMouse(event)
    stopClick = dragFree && isMouse(event) && !event.buttons && moving
    moving = abs(target.get() - location.get()) >= 2
    if (isMouse(event) && event.button !== 0) return
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes((event.target as Element).nodeName)) return
    isDown = true
    trackStart = trackEnd = event
    scrollBody.useFriction(0).useDuration(0)
    target.set(location)
    onDrag
      .add(byMouse ? ownerDocument : root, 'touchmove', move, { passive: false })
      .add(byMouse ? ownerDocument : root, 'touchend', up)
      .add(byMouse ? ownerDocument : root, 'mousemove', move, { passive: false })
      .add(byMouse ? ownerDocument : root, 'mouseup', up)
    startAt = point(event)
    startAcross = point(event, true)
    emit('pointerDown')
  }
  function move(event: Pointer) {
    if (!isMouse(event) && event.touches.length >= 2) return up(event)
    const at = point(event)
    const moved = abs(at - startAt)
    // A finger that goes across the axis scrolls the page.
    if (!ours && !byMouse) {
      ours = event.cancelable && moved > abs(point(event, true) - startAcross)
      if (!ours) return up(event)
    }
    const step = at - point(trackEnd)
    const old = event.timeStamp - trackStart.timeStamp > FLICK
    trackEnd = event
    if (old) trackStart = event
    if (moved > options.dragThreshold) stopClick = true
    scrollBody.useFriction(0.3).useDuration(0.75)
    animation.start()
    target.add(direction(step))
    event.preventDefault()
  }
  function throwOf(event: Event): number {
    if (!trackStart) return 0
    const time = event.timeStamp - trackStart.timeStamp
    const force = (point(trackEnd) - point(trackStart)) / time
    return time && event.timeStamp - trackEnd.timeStamp <= FLICK && abs(force) > 0.1 ? force : 0
  }
  function up(event: Event) {
    const changed = scrollTarget.byDistance(0, false).index !== index.get()
    const raw = throwOf(event) * ((dragFree ? 500 : 300) + (byMouse ? 0 : 100))
    const wish = direction(raw)
    let force = scrollTarget.byDistance(wish, !dragFree).distance
    if (!dragFree && abs(wish) >= nextAfter) force = options.skipSnaps && changed ? force * 0.5 : scrollTarget.byIndex(index.add(-sign(wish)).get(), 0).distance
    const factor = raw && force && abs(raw) > abs(force) ? abs((abs(raw) - abs(force)) / raw) : 0
    ours = false
    isDown = false
    onDrag.clear()
    scrollBody.useDuration((dragFree ? 43 : 25) - 10 * factor).useFriction(FRICTION + factor / 50)
    scrollTo.distance(force, !dragFree)
    byMouse = false
    emit('pointerUp')
  }
  const dragHandler: EngineType['dragHandler'] = {
    pointerDown: () => isDown,
    init(api) {
      if (!watchDrag) return
      const start = (event: Pointer) => {
        if (watchDrag === true || watchDrag(api, event)) down(event)
      }
      onNode
        .add(root, 'dragstart', (event: Event) => event.preventDefault(), { passive: false })
        // Safari only lets the listeners of a drag stop the page when there is one from the start.
        .add(root, 'touchmove', () => undefined, { passive: false })
        .add(root, 'touchend', () => undefined)
        .add(root, 'touchstart', start)
        .add(root, 'mousedown', start)
        .add(root, 'touchcancel', up)
        .add(root, 'contextmenu', up)
        .add(
          root,
          'click',
          (event: Event) => {
            if (!stopClick) return
            event.stopPropagation()
            event.preventDefault()
            stopClick = false
          },
          true,
        )
    },
    destroy() {
      onNode.clear()
      onDrag.clear()
    },
  }

  // ----- What changes in the page -----
  let resizes: ResizeObserver | undefined
  let mutations: MutationObserver | undefined
  let views: IntersectionObserver | undefined
  const resizeHandler: Watcher = {
    init(api) {
      if (!watchResize) return
      const nodes = [container, ...slides]
      const size = (node: HTMLElement) => measureSize(measure(node))
      const before = nodes.map(size)
      const observer = new ResizeObserver((entries) => {
        if (!resizes || (watchResize !== true && !watchResize(api, entries))) return
        if (!entries.some(({ target }) => abs(size(target as HTMLElement) - (before[nodes.indexOf(target as HTMLElement)] as number)) >= 0.5)) return
        api.reInit()
        emit('resize')
      })
      resizes = observer
      ownerWindow.requestAnimationFrame(() => {
        if (resizes) for (const node of nodes) observer.observe(node)
      })
    },
    destroy() {
      resizes?.disconnect()
      resizes = undefined
    },
  }
  const slidesHandler: Watcher = {
    init(api) {
      if (!watchSlides) return
      mutations = new MutationObserver((records) => {
        if (!mutations || (watchSlides !== true && !watchSlides(api, records))) return
        api.reInit()
        emit('slidesChanged')
      })
      mutations.observe(container, { childList: true })
    },
    destroy() {
      mutations?.disconnect()
      mutations = undefined
    },
  }
  const seen = new Map<number, boolean>()
  let lists: [number[]?, number[]?] = []
  const slidesInView: EngineType['slidesInView'] = {
    init() {
      const observer = new IntersectionObserver(
        (entries) => {
          if (!views) return
          for (const { target, isIntersecting } of entries) seen.set(slides.indexOf(target as HTMLElement), isIntersecting)
          lists = []
          emit('slidesInView')
        },
        { root: container.parentElement, threshold: options.inViewThreshold ?? 0 },
      )
      views = observer
      for (const slide of slides) observer.observe(slide)
    },
    destroy() {
      views?.disconnect()
      views = undefined
    },
    get(inView = true) {
      lists[inView ? 0 : 1] ??= [...seen].flatMap(([i, is]) => (is === inView ? [i] : [])).sort((a, b) => a - b)
      return lists[inView ? 0 : 1] as number[]
    },
  }
  const slideFocus: EngineType['slideFocus'] = {
    init(api) {
      if (!watchFocus) return
      let tab = 0
      eventStore.add(ownerDocument, 'keydown', (event: KeyboardEvent) => event.code === 'Tab' && (tab = Date.now()), false)
      slides.forEach((slide, i) => {
        const focus = (event: FocusEvent) => {
          if ((watchFocus !== true && !watchFocus(api, event)) || Date.now() - tab > 10) return
          emit('slideFocusStart')
          root.scrollLeft = 0
          scrollBody.useDuration(0)
          scrollTo.index(
            slideRegistry.findIndex((list) => list.includes(i)),
            0,
          )
          emit('slideFocus')
        }
        eventStore.add(slide, 'focus', focus, { passive: true, capture: true })
      })
    },
  }

  const progress = (n: number) => (limit.length ? (n - limit.max) / -limit.length : 0)
  const engine: EngineType = {
    ownerDocument,
    ownerWindow,
    eventHandler,
    containerRect,
    slideRects,
    animation,
    axis: { scroll: vertical ? 'y' : 'x', cross: vertical ? 'x' : 'y', startEdge, endEdge, measureSize, direction },
    dragHandler,
    eventStore,
    percentOfView: { measure: share },
    index,
    indexPrevious,
    limit,
    location,
    offsetLocation,
    previousLocation,
    options,
    resizeHandler,
    scrollBody,
    scrollBounds,
    scrollLooper,
    scrollProgress: { get: progress },
    scrollSnapList: scrollSnaps.map(progress),
    scrollSnaps,
    scrollTarget,
    scrollTo,
    slideLooper,
    slideFocus,
    slidesHandler,
    slidesInView,
    slideIndexes,
    slideRegistry,
    slidesToScroll: { groupSlides },
    target,
    translate,
  }
  return engine
}

// ---------- Options ----------
const defaults: OptionsType = {
  align: 'center',
  axis: 'x',
  container: null,
  slides: null,
  containScroll: 'trimSnaps',
  direction: 'ltr',
  slidesToScroll: 1,
  inViewThreshold: 0,
  breakpoints: {},
  dragFree: false,
  dragThreshold: 10,
  loop: false,
  skipSnaps: false,
  duration: 25,
  startIndex: 0,
  active: true,
  watchDrag: true,
  watchResize: true,
  watchSlides: true,
  watchFocus: true,
}
type Bag = Record<string, unknown>
const isBag = (value: unknown): value is Bag => Object.prototype.toString.call(value) === '[object Object]'
/** The second one wins. Objects inside of them are put together too. */
function join(...all: (object | undefined)[]): Bag {
  const joined: Bag = {}
  for (const one of all)
    for (const [name, value] of Object.entries(one ?? {})) {
      const before = joined[name]
      joined[name] = isBag(before) && isBag(value) ? join(before, value) : value
    }
  return joined
}

/** Makes a carousel of the first element inside of the root. Its children are the slides. */
function EmblaCarousel(root: HTMLElement, userOptions?: EmblaOptionsType, userPlugins?: EmblaPluginType[]): EmblaCarouselType {
  const ownerWindow = root.ownerDocument.defaultView as WindowType
  const mergeOptions = join as OptionsHandlerType['mergeOptions']
  const handler: OptionsHandlerType = {
    mergeOptions,
    optionsAtMedia: (options) => mergeOptions(options, join(...Object.entries(options.breakpoints ?? {}).map(([query, more]) => (ownerWindow.matchMedia(query).matches ? more : undefined)))),
    optionsMediaQueries: (list) => list.flatMap((options) => Object.keys(options.breakpoints ?? {}).map((query) => ownerWindow.matchMedia(query))),
  }
  const media = listeners()

  let calls: { [event: string]: Listener[] } = {}
  let given: EmblaCarouselType
  const events: EventHandlerType = {
    init: (api) => void (given = api),
    emit(event) {
      for (const run of calls[event] ?? []) run(given, event)
      return events
    },
    on(event, run) {
      calls[event] = [...(calls[event] ?? []), run]
      return events
    },
    off(event, run) {
      calls[event] = (calls[event] ?? []).filter((one) => one !== run)
      return events
    },
    clear: () => void (calls = {}),
  }

  let destroyed = false
  let engine: EngineType
  let base = mergeOptions(defaults, EmblaCarousel.globalOptions)
  let options = base
  let list: EmblaPluginType[] = []
  let active: EmblaPluginType[] = []
  let plugins: EmblaPluginsType
  let container: HTMLElement
  let slides: HTMLElement[]

  function activate(withOptions?: EmblaOptionsType, withPlugins?: EmblaPluginType[]) {
    if (destroyed) return
    base = mergeOptions(base, withOptions)
    options = handler.optionsAtMedia(base)
    list = withPlugins ?? list
    container = (typeof options.container === 'string' ? root.querySelector<HTMLElement>(options.container) : options.container) ?? (root.children[0] as HTMLElement)
    slides = [...((typeof options.slides === 'string' ? container.querySelectorAll<HTMLElement>(options.slides) : options.slides) ?? (container.children as HTMLCollectionOf<HTMLElement>))]
    engine = createEngine(root, container, slides, options, events)
    // With too few slides to fill the view while one goes around, it has ends.
    if (options.loop && !engine.slideLooper.canLoop()) engine = createEngine(root, container, slides, { ...options, loop: false }, events)
    for (const query of handler.optionsMediaQueries([base, ...list.map((plugin) => plugin.options)])) media.add(query, 'change', () => reInit())
    if (!options.active) return
    engine.translate.to(engine.location.get())
    engine.animation.init()
    engine.slidesInView.init()
    engine.slideFocus.init(api)
    events.init(api)
    engine.resizeHandler.init(api)
    engine.slidesHandler.init(api)
    if (engine.options.loop) engine.slideLooper.loop()
    if (container.offsetParent && slides.length) engine.dragHandler.init(api)
    active = list.filter((plugin) => handler.optionsAtMedia(plugin.options).active !== false)
    for (const plugin of active) plugin.init(api, handler)
    plugins = Object.fromEntries(list.map((plugin) => [plugin.name, plugin])) as EmblaPluginsType
  }
  function deactivate() {
    engine.dragHandler.destroy()
    engine.eventStore.clear()
    engine.translate.clear()
    engine.slideLooper.clear()
    engine.resizeHandler.destroy()
    engine.slidesHandler.destroy()
    engine.slidesInView.destroy()
    engine.animation.destroy()
    for (const plugin of active) plugin.destroy()
    active = []
    media.clear()
  }
  function reInit(withOptions?: EmblaOptionsType, withPlugins?: EmblaPluginType[]) {
    const startIndex = api.selectedScrollSnap()
    deactivate()
    activate({ startIndex, ...withOptions }, withPlugins)
    events.emit('reInit')
  }
  const near = (step: number) => engine.index.add(step).get()

  const api: EmblaCarouselType = {
    canScrollNext: () => near(1) !== engine.index.get(),
    canScrollPrev: () => near(-1) !== engine.index.get(),
    containerNode: () => container,
    internalEngine: () => engine,
    destroy() {
      if (destroyed) return
      destroyed = true
      deactivate()
      events.emit('destroy')
      events.clear()
    },
    off: events.off,
    on: events.on,
    emit: events.emit,
    plugins: () => plugins,
    previousScrollSnap: () => engine.indexPrevious.get(),
    reInit,
    rootNode: () => root,
    scrollNext: (jump) => api.scrollTo(near(1), jump, -1),
    scrollPrev: (jump) => api.scrollTo(near(-1), jump, 1),
    scrollProgress: () => engine.scrollProgress.get(engine.offsetLocation.get()),
    scrollSnapList: () => engine.scrollSnapList,
    scrollTo(index, jump, direction) {
      if (!options.active || destroyed) return
      engine.scrollBody.useBaseFriction().useDuration(jump === true ? 0 : options.duration)
      engine.scrollTo.index(index, direction || 0)
    },
    selectedScrollSnap: () => engine.index.get(),
    slideNodes: () => slides,
    slidesInView: () => engine.slidesInView.get(),
    slidesNotInView: () => engine.slidesInView.get(false),
  }
  activate(userOptions, userPlugins)
  setTimeout(() => events.emit('init'), 0)
  return api
}
/** The options of every carousel that is made from now on. */
EmblaCarousel.globalOptions = undefined as EmblaOptionsType | undefined
export { EmblaCarousel }

// ---------- Changes ----------
const isRecord = (value: unknown): value is Bag => isBag(value) || Array.isArray(value)
/** Whether two lists of options say the same. Functions are the same when their text is. */
export function areOptionsEqual(a: object, b: object): boolean {
  const names = Object.keys(a)
  return (
    names.length === Object.keys(b).length &&
    names.every((name) => {
      const [one, other] = [(a as Bag)[name], (b as Bag)[name]]
      if (typeof one === 'function') return `${one}` === `${other}`
      return isRecord(one) && isRecord(other) ? areOptionsEqual(one, other) : one === other
    })
  )
}
export function arePluginsEqual(a: EmblaPluginType[], b: EmblaPluginType[]): boolean {
  const sorted = (list: EmblaPluginType[]) => [...list].sort((one, other) => (one.name > other.name ? 1 : -1)).map((plugin) => plugin.options)
  const others = sorted(b)
  return a.length === b.length && sorted(a).every((options, i) => areOptionsEqual(options, others[i] as object))
}
