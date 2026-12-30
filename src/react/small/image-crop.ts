/**
 * A box to choose a part of an image, with the names and the behaviour of `react-image-crop` 12.
 * The page keeps the crop; the look comes from `@tessurix/react/image-crop.css`.
 */
import { createElement as h, memo, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type NamedExoticComponent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

export type XOrds = 'e' | 'w'
export type YOrds = 'n' | 's'
export type XYOrds = 'nw' | 'ne' | 'se' | 'sw'
export type Ords = XOrds | YOrds | XYOrds

export interface Point {
  x: number
  y: number
}
export interface Crop {
  x: number
  y: number
  width: number
  height: number
  unit: 'px' | '%'
}
export interface PixelCrop extends Crop {
  unit: 'px'
}
export interface PercentCrop extends Crop {
  unit: '%'
}
type Given<C extends Crop> = Pick<C, 'unit'> & Partial<Omit<C, 'unit'>>

export const defaultCrop: PixelCrop = { x: 0, y: 0, width: 0, height: 0, unit: 'px' }
export const clamp = (num: number, min: number, max: number): number => Math.min(Math.max(num, min), max)
export const cls = (...args: unknown[]): string => args.filter((arg) => arg && typeof arg === 'string').join(' ')

export const areCropsEqual = (cropA: Partial<Crop>, cropB: Partial<Crop>): boolean =>
  cropA === cropB || (cropA.width === cropB.width && cropA.height === cropB.height && cropA.x === cropB.x && cropA.y === cropB.y && cropA.unit === cropB.unit)

/** The four sizes of a crop with another unit. What is missing is zero. */
const scaled = <U extends Crop['unit']>(crop: Partial<Crop>, unit: U, change: (value: number, side: number) => number, width: number, height: number) => {
  const side = (value: number | undefined, size: number) => (value ? change(value, size) : 0)
  return { unit, x: side(crop.x, width), y: side(crop.y, height), width: side(crop.width, width), height: side(crop.height, height) }
}

export function convertToPercentCrop(crop: Partial<Crop>, containerWidth: number, containerHeight: number): PercentCrop {
  return crop.unit === '%' ? { ...defaultCrop, ...crop, unit: '%' } : scaled(crop, '%', (value, size) => (value / size) * 100, containerWidth, containerHeight)
}
export function convertToPixelCrop(crop: Partial<Crop>, containerWidth: number, containerHeight: number): PixelCrop {
  return crop.unit && crop.unit !== 'px' ? scaled(crop, 'px', (value, size) => (value * size) / 100, containerWidth, containerHeight) : { ...defaultCrop, ...crop, unit: 'px' }
}
const like = (crop: Partial<Crop>, made: PixelCrop, width: number, height: number) => (crop.unit === '%' ? convertToPercentCrop(made, width, height) : made)

/** Gives the crop the ratio `aspect`, without leaving the container. */
export function makeAspectCrop(crop: Given<PercentCrop>, aspect: number, containerWidth: number, containerHeight: number): PercentCrop
export function makeAspectCrop(crop: Given<PixelCrop>, aspect: number, containerWidth: number, containerHeight: number): PixelCrop
export function makeAspectCrop(crop: Partial<Crop>, aspect: number, containerWidth: number, containerHeight: number): Crop {
  const made = convertToPixelCrop(crop, containerWidth, containerHeight)
  if (crop.width) made.height = made.width / aspect
  if (crop.height) made.width = made.height * aspect
  if (made.y + made.height > containerHeight) {
    made.height = containerHeight - made.y
    made.width = made.height * aspect
  }
  if (made.x + made.width > containerWidth) {
    made.width = containerWidth - made.x
    made.height = made.width / aspect
  }
  return like(crop, made, containerWidth, containerHeight)
}

/** Puts the crop in the middle of the container. */
export function centerCrop(crop: Given<PercentCrop>, containerWidth: number, containerHeight: number): PercentCrop
export function centerCrop(crop: Given<PixelCrop>, containerWidth: number, containerHeight: number): PixelCrop
export function centerCrop(crop: Partial<Crop>, containerWidth: number, containerHeight: number): Crop {
  const made = convertToPixelCrop(crop, containerWidth, containerHeight)
  made.x = (containerWidth - made.width) / 2
  made.y = (containerHeight - made.height) / 2
  return like(crop, made, containerWidth, containerHeight)
}

/** The corner that stays where it is while `ord` is dragged. For a side, it is on the other side. */
export function getCropAnchor(crop: PixelCrop, ord: Ords): Point {
  return { x: ord.includes('w') ? crop.x + crop.width : crop.x, y: ord.includes('n') ? crop.y + crop.height : crop.y }
}
/** The corner that moves while `ord` is dragged. For a side, only one of the numbers matters. */
export function getCropHandle(crop: PixelCrop, ord: Ords): Point {
  return { x: ord.includes('w') ? crop.x : crop.x + crop.width, y: ord.includes('n') ? crop.y : crop.y + crop.height }
}

export interface ResizeOptions {
  aspect?: number
  minWidth?: number
  minHeight?: number
  maxWidth?: number
  maxHeight?: number
  /** The crop may turn over when `handle` goes past `anchor`. Never on a side with a least size. */
  allowFlip?: boolean
}

/**
 * The crop from a fixed point to the one that moves, inside the container and with the sizes allowed.
 * Only the two points count, not the way between them: a fast pointer gives the same result.
 * `ord` is the handle in use, or `undefined` for a new crop.
 */
export function resizeCropFromAnchor(anchor: Point, handle: Point, ord: Ords | undefined, crop: PixelCrop, containerWidth: number, containerHeight: number, options: ResizeOptions = {}): PixelCrop {
  const { aspect = 0, minWidth = 0, minHeight = 0, maxWidth = Number.POSITIVE_INFINITY, maxHeight = Number.POSITIVE_INFINITY, allowFlip = true } = options
  let minW = Math.min(minWidth, containerWidth)
  let minH = Math.min(minHeight, containerHeight)
  let maxW = Math.min(maxWidth, containerWidth)
  let maxH = Math.min(maxHeight, containerHeight)
  if (aspect) {
    // The two sides go together: every limit is a limit of the width
    maxW = Math.min(maxW, maxH * aspect)
    minW = Math.min(Math.max(minW, minH * aspect), maxW)
    maxH = maxW / aspect
    minH = minW / aspect
  }

  const dx = handle.x - anchor.x
  const dy = handle.y - anchor.y
  const way = (moved: number, least: number, back: string) => (allowFlip && !(ord && least) && moved ? Math.sign(moved) : ord?.includes(back) ? -1 : 1)
  const dirX = way(dx, minW, 'w')
  const dirY = way(dy, minH, 'n')
  const roomX = dirX > 0 ? containerWidth - anchor.x : anchor.x
  const roomY = dirY > 0 ? containerHeight - anchor.y : anchor.y
  // The least size wins over the room: the crop is then moved to fit
  const fit = (size: number, min: number, max: number, room: number) => clamp(size, min, Math.max(min, Math.min(max, room)))

  const moveX = Boolean(aspect) || (ord !== 'n' && ord !== 's')
  const moveY = Boolean(aspect) || (ord !== 'e' && ord !== 'w')
  let { width, height } = crop
  if (aspect) {
    width = fit(ord === 'n' || ord === 's' ? dy * dirY * aspect : dx * dirX, minW, maxW, Math.min(roomX, roomY * aspect))
    height = width / aspect
  } else {
    if (moveX) width = fit(dx * dirX, minW, maxW, roomX)
    if (moveY) height = fit(dy * dirY, minH, maxH, roomY)
  }
  return {
    unit: 'px',
    x: moveX ? clamp(dirX > 0 ? anchor.x : anchor.x - width, 0, containerWidth - width) : crop.x,
    y: moveY ? clamp(dirY > 0 ? anchor.y : anchor.y - height, 0, containerHeight - height) : crop.y,
    width,
    height,
  }
}

/** Where the handle goes with an arrow key. A side ignores the other direction. */
export function nudgeCropHandle(crop: PixelCrop, key: string, offset: number, ord: Ords, aspect = 0): Point {
  const { x, y } = getCropHandle(crop, ord)
  const dx = key === 'ArrowLeft' ? -offset : key === 'ArrowRight' ? offset : 0
  const dy = key === 'ArrowUp' ? -offset : key === 'ArrowDown' ? offset : 0
  const moveX = ord !== 'n' && ord !== 's'
  const moveY = ord !== 'e' && ord !== 'w'
  // With a ratio, a corner takes its size from x: up and down become left and right
  const across = aspect && moveX && moveY && dy && !dx ? dy * (ord.includes('n') ? -1 : 1) * (ord.includes('w') ? -1 : 1) : moveX ? dx : 0
  return { x: x + across, y: y + (moveY ? dy : 0) }
}

/** Draws the chosen part of the image on a canvas, with the pixels of the file. */
export async function cropToCanvas(image: HTMLImageElement, canvas: HTMLCanvasElement, crop: PixelCrop, scale = 1, rotate = 0): Promise<void> {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No 2d context')
  const { naturalWidth, naturalHeight } = image
  const scaleX = naturalWidth / image.width
  const scaleY = naturalHeight / image.height
  const ratio = window.devicePixelRatio
  canvas.width = Math.floor(crop.width * scaleX * ratio)
  canvas.height = Math.floor(crop.height * scaleY * ratio)
  context.scale(ratio, ratio)
  context.imageSmoothingQuality = 'high'
  const middleX = naturalWidth / 2
  const middleY = naturalHeight / 2
  context.save()
  context.translate(-crop.x * scaleX, -crop.y * scaleY)
  // The image turns and grows around its middle
  context.translate(middleX, middleY)
  context.rotate((rotate * Math.PI) / 180)
  context.scale(scale, scale)
  context.translate(-middleX, -middleY)
  context.drawImage(image, 0, 0, naturalWidth, naturalHeight, 0, 0, naturalWidth, naturalHeight)
  context.restore()
}

let shown = ''
/** An address for `<img src>` with the chosen part. The address given before stops working. */
export async function cropToImg(image: HTMLImageElement, crop: PixelCrop, scale = 1, rotate = 0): Promise<string> {
  const canvas = document.createElement('canvas')
  await cropToCanvas(image, canvas, crop, scale, rotate)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
  if (!blob) {
    console.error('Failed to create blob')
    return ''
  }
  if (shown) URL.revokeObjectURL(shown)
  shown = URL.createObjectURL(blob)
  return shown
}

export interface ReactCropState {
  cropIsActive: boolean
  newCropIsBeingDrawn: boolean
}
export interface ReactCropProps {
  /** The names that a screen reader says, in place of the English ones. */
  ariaLabels?: {
    cropArea: string
    nwDragHandle: string
    nDragHandle: string
    neDragHandle: string
    eDragHandle: string
    seDragHandle: string
    sDragHandle: string
    swDragHandle: string
    wDragHandle: string
  }
  /** Width by height, such as `1` or `16 / 9`. */
  aspect?: number
  className?: string
  /** What is cropped, such as an image or a video. */
  children?: ReactNode
  /** Shows the crop as a circle. */
  circularCrop?: boolean
  /** The crop, kept by the page. Without it there is none. */
  crop?: Crop
  /** Nothing can be changed. */
  disabled?: boolean
  /** The crop can be moved, but not made or resized. */
  locked?: boolean
  /** A click outside does not take the crop away. */
  keepSelection?: boolean
  /** Sizes in pixels. */
  minWidth?: number
  minHeight?: number
  maxWidth?: number
  maxHeight?: number
  /** Called for every change, with the crop in pixels and in percent. */
  onChange: (crop: PixelCrop, percentageCrop: PercentCrop) => void
  /** Called at the end of a change. */
  onComplete?: (crop: PixelCrop, percentageCrop: PercentCrop) => void
  onDragStart?: (e: PointerEvent) => void
  onDragEnd?: (e: PointerEvent) => void
  /** Something of yours inside the crop. */
  renderSelectionAddon?: (state: ReactCropState) => ReactNode
  /** Shows the lines of the rule of thirds. */
  ruleOfThirds?: boolean
  style?: CSSProperties
}

const LISTEN = { capture: true, passive: false }
const SIDES = ['n', 'e', 's', 'w'] as const
const HANDLES = [
  ['nw', 'north west', ''],
  ['n', 'north', 'up and down '],
  ['ne', 'north east', ''],
  ['e', 'east', 'up and down '],
  ['se', 'south east', ''],
  ['s', 'south', 'up and down '],
  ['sw', 'south west', ''],
  ['w', 'west', 'up and down '],
] as const
let made = 0

/** The words of a handle when the page gives none. */
const spoken = (name: string, keys: string) => `Use the ${keys}arrow keys to move the ${name} drag handle to change the crop selection area`

const stepOf = (e: ReactKeyboardEvent) => ((navigator.platform.match('Mac') ? e.metaKey : e.ctrlKey) ? ReactCrop.nudgeStepLarge : e.shiftKey ? ReactCrop.nudgeStepMedium : ReactCrop.nudgeStep)

function ReactCropComponent({ ariaLabels, aspect, children, circularCrop, className, crop, disabled, locked, keepSelection, minWidth, minHeight, maxWidth, maxHeight, onChange, onComplete, onDragStart, onDragEnd, renderSelectionAddon, ruleOfThirds, style }: ReactCropProps) {
  const [state, setState] = useState<ReactCropState>({ cropIsActive: false, newCropIsBeingDrawn: false })
  const [dragging, setDragging] = useState(false)
  const [hole] = useState(() => `hole-rc-${made++}`)
  const root = useRef<HTMLDivElement>(null)
  const media = useRef<HTMLDivElement>(null)
  const unbind = useRef<(() => void) | null>(null)
  const before = useRef(crop)
  /** The drag in progress. Several events can come before the page draws again, so it is not a state. */
  const drag = useRef({ on: false, started: false, anchor: { x: 0, y: 0 }, offset: { x: 0, y: 0 }, resize: true, ord: undefined as Ords | undefined })
  const latest = useRef<{ move: (e: PointerEvent) => void; done: (e: PointerEvent) => void } | null>(null)

  // Read each time, because the page scrolls
  const box = () => media.current?.getBoundingClientRect() ?? { x: 0, y: 0, width: 0, height: 0 }
  const limits = { aspect, minWidth, minHeight, maxWidth, maxHeight } as ResizeOptions
  const tell = (call: ReactCropProps['onChange'] | undefined, next: Crop, { width, height }: { width: number; height: number }) => call?.(convertToPixelCrop(next, width, height), convertToPercentCrop(next, width, height))

  /** Follows the pointer in the whole document, also outside the box. */
  const follow = (e: ReactPointerEvent) => {
    if (e.cancelable) e.preventDefault()
    const element = root.current as HTMLDivElement
    if (!unbind.current) {
      const doc = element.ownerDocument
      const move = (event: PointerEvent) => latest.current?.move(event)
      const done = (event: PointerEvent) => latest.current?.done(event)
      doc.addEventListener('pointermove', move, LISTEN)
      doc.addEventListener('pointerup', done, LISTEN)
      doc.addEventListener('pointercancel', done, LISTEN)
      unbind.current = () => {
        doc.removeEventListener('pointermove', move, LISTEN)
        doc.removeEventListener('pointerup', done, LISTEN)
        doc.removeEventListener('pointercancel', done, LISTEN)
        unbind.current = null
      }
    }
    element.focus({ preventScroll: true })
  }

  const onCropPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!crop || disabled) return
    const { x, y, width, height } = box()
    const now = convertToPixelCrop(crop, width, height)
    follow(e)
    const ord = (e.target as HTMLElement).dataset.ord as Ords | undefined
    const point = ord ? getCropHandle(now, ord) : now
    Object.assign(drag.current, { on: true, resize: Boolean(ord), ord, anchor: ord ? getCropAnchor(now, ord) : { x: 0, y: 0 }, offset: { x: e.clientX - x - point.x, y: e.clientY - y - point.y } })
    setState((old) => ({ ...old, cropIsActive: true }))
  }
  const onMediaPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || locked || (keepSelection && crop)) return
    const area = box()
    follow(e)
    const anchor = { x: e.clientX - area.x, y: e.clientY - area.y }
    Object.assign(drag.current, { on: true, resize: true, ord: undefined, anchor, offset: { x: 0, y: 0 } })
    tell(onChange, { ...anchor, unit: 'px', width: 0, height: 0 }, area)
    setState({ cropIsActive: true, newCropIsBeingDrawn: true })
  }

  const move = (e: PointerEvent) => {
    const now = drag.current
    if (disabled || !crop || !now.on) return
    if (e.cancelable) e.preventDefault()
    const { x, y, width, height } = box()
    if (!now.started) {
      now.started = true
      setDragging(true)
      onDragStart?.(e)
    }
    const point = { x: e.clientX - x - now.offset.x, y: e.clientY - y - now.offset.y }
    const old = convertToPixelCrop({ ...defaultCrop, ...crop }, width, height)
    const next = now.resize ? resizeCropFromAnchor(now.anchor, point, now.ord, old, width, height, limits) : { ...old, x: clamp(point.x, 0, width - old.width), y: clamp(point.y, 0, height - old.height) }
    if (!areCropsEqual(old, next)) tell(onChange, next, { width, height })
  }
  const done = (e: PointerEvent) => {
    unbind.current?.()
    const now = drag.current
    if (disabled || !crop || !now.on) return
    now.on = false
    now.started = false
    const area = box()
    onDragEnd?.(e)
    tell(onComplete, crop, area)
    setDragging(false)
    setState({ cropIsActive: false, newCropIsBeingDrawn: false })
  }

  /** An arrow key on the crop moves it. */
  const onCropKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    // A key in something of the page inside the crop is not for it
    if (disabled || !crop || e.target !== e.currentTarget) return
    const across = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const down = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (!across && !down) return
    if (e.cancelable) e.preventDefault()
    const { width, height } = box(), step = stepOf(e)
    const next = convertToPixelCrop({ ...defaultCrop, ...crop }, width, height)
    next.x = clamp(next.x + across * step, 0, width - next.width)
    next.y = clamp(next.y + down * step, 0, height - next.height)
    tell(onChange, next, { width, height })
    tell(onComplete, next, { width, height })
  }
  /** An arrow key on a handle changes the size. */
  const onHandleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (disabled || !crop || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.stopPropagation()
    e.preventDefault()
    const { width, height } = box(), ord = e.currentTarget.dataset.ord as Ords
    const old = convertToPixelCrop(crop, width, height)
    const next = resizeCropFromAnchor(getCropAnchor(old, ord), nudgeCropHandle(old, e.key, stepOf(e), ord, aspect), ord, old, width, height, { ...limits, allowFlip: false })
    if (areCropsEqual(old, next)) return
    tell(onChange, next, { width, height })
    tell(onComplete, next, { width, height })
  }

  // The listeners of the document live longer than one drawing, so they call the newest functions
  useLayoutEffect(() => {
    latest.current = { move, done }
  })
  useLayoutEffect(() => () => unbind.current?.(), [])
  // A crop that the page puts is told too, for a preview
  useLayoutEffect(() => {
    const added = !before.current && crop
    before.current = crop
    if (!onComplete || !added) return
    const area = box()
    if (area.width && area.height) tell(onComplete, crop, area)
  })

  const { x = 0, y = 0, width = 0, height = 0, unit = 'px' } = crop ?? {}
  return h(
    'div',
    {
      ref: root,
      className: cls(
        'ReactCrop',
        className,
        state.cropIsActive && 'ReactCrop--active',
        disabled && 'ReactCrop--disabled',
        locked && 'ReactCrop--locked',
        state.newCropIsBeingDrawn && 'ReactCrop--new-crop',
        crop && aspect && 'ReactCrop--fixed-aspect',
        crop && circularCrop && 'ReactCrop--circular-crop',
        crop && ruleOfThirds && 'ReactCrop--rule-of-thirds',
        !dragging && crop && !crop.width && !crop.height && 'ReactCrop--invisible-crop',
        circularCrop && 'ReactCrop--no-animate',
      ),
      style,
    },
    h('div', { ref: media, className: 'ReactCrop__child-wrapper', onPointerDown: onMediaPointerDown }, children),
    crop &&
      h(
        'svg',
        { className: 'ReactCrop__crop-mask', width: '100%', height: '100%' },
        h(
          'defs',
          null,
          h(
            'mask',
            { id: hole },
            h('rect', { width: '100%', height: '100%', fill: 'white' }),
            circularCrop
              ? h('ellipse', { cx: `${x + width / 2}${unit}`, cy: `${y + height / 2}${unit}`, rx: `${width / 2}${unit}`, ry: `${height / 2}${unit}`, fill: 'black' })
              : h('rect', { x: `${x}${unit}`, y: `${y}${unit}`, width: `${width}${unit}`, height: `${height}${unit}`, fill: 'black' }),
          ),
        ),
        h('rect', { fill: 'black', fillOpacity: 0.5, width: '100%', height: '100%', mask: `url(#${hole})` }),
      ),
    crop &&
      h(
        'div',
        {
          style: { top: `${y}${unit}`, left: `${x}${unit}`, width: `${width}${unit}`, height: `${height}${unit}` },
          className: 'ReactCrop__crop-selection',
          onPointerDown: onCropPointerDown,
          'aria-label': ariaLabels ? ariaLabels.cropArea : 'Use the arrow keys to move the crop selection area',
          tabIndex: 0,
          onKeyDown: onCropKeyDown,
          role: 'group',
        },
        !disabled &&
          !locked &&
          h(
            'div',
            // The browser scrolls the box to show the handle that has the focus: it goes back
            { className: 'ReactCrop__drag-elements', onFocus: () => root.current?.scrollTo(0, 0) },
            SIDES.map((ord) => h('div', { key: ord, className: `ReactCrop__drag-bar ord-${ord}`, 'data-ord': ord })),
            HANDLES.map(([ord, name, keys]) =>
              h('div', { key: ord, className: `ReactCrop__drag-handle ord-${ord}`, 'data-ord': ord, tabIndex: 0, 'aria-label': ariaLabels ? ariaLabels[`${ord}DragHandle`] : spoken(name, keys), onKeyDown: onHandleKeyDown, role: 'button' }),
            ),
          ),
        renderSelectionAddon && h('div', { className: 'ReactCrop__selection-addon', onPointerDown: (e: ReactPointerEvent) => e.stopPropagation() }, renderSelectionAddon(state)),
        ruleOfThirds && h('div', { className: 'ReactCrop__rule-of-thirds-hz' }),
        ruleOfThirds && h('div', { className: 'ReactCrop__rule-of-thirds-vt' }),
      ),
  )
}
ReactCropComponent.displayName = 'ReactCrop'

/** The box around the image. The steps are how many pixels an arrow key moves: alone, with Shift and with Ctrl (or ⌘). */
export const ReactCrop: NamedExoticComponent<ReactCropProps> & { nudgeStep: number; nudgeStepMedium: number; nudgeStepLarge: number } = /* @__PURE__ */ Object.assign(/* @__PURE__ */ memo(ReactCropComponent), { nudgeStep: 1, nudgeStepMedium: 10, nudgeStepLarge: 100 })
