/**
 * An image or a video behind a fixed frame, moved and zoomed with the pointer, the wheel, two fingers or the keys.
 * The names and the behaviour are the ones of `react-easy-crop` 6. The page keeps `crop`, `zoom` and `rotation`.
 */
import { Component, createElement as h, createRef, type CSSProperties, type HTMLAttributes, type ImgHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject, type Touch as ReactTouch, type TouchEvent as ReactTouchEvent, type VideoHTMLAttributes } from 'react'

export type Size = { width: number; height: number }
export type MediaSize = { width: number; height: number; naturalWidth: number; naturalHeight: number }
export type Point = { x: number; y: number }
export type Area = { width: number; height: number; x: number; y: number }
export type VideoSrc = { src: string; type?: string }
export type CropperInteractionSource = 'mouse' | 'touch' | 'wheel' | 'keyboard'
export type CropperInteraction = { source: CropperInteractionSource }
type Fit = 'contain' | 'cover' | 'horizontal-cover' | 'vertical-cover'

export type CropperProps = {
  /** The address of the image. */
  image?: string
  /** The address of the video, or its versions. */
  video?: string | VideoSrc[]
  /** A CSS `transform` in place of the one made here. */
  transform?: string
  crop: Point
  zoom: number
  rotation: number
  aspect: number
  minZoom: number
  maxZoom: number
  cropShape: 'rect' | 'round'
  /** The size of the frame in pixels, in place of `aspect`. */
  cropSize?: Size
  objectFit?: Fit
  showGrid?: boolean
  zoomSpeed: number
  zoomWithScroll?: boolean
  roundCropAreaPixels?: boolean
  onCropChange: (location: Point) => void
  onZoomChange?: (zoom: number) => void
  onRotationChange?: (rotation: number) => void
  /** Called at the end of a change, with the part chosen in percent and in pixels of the file. */
  onCropComplete?: (croppedArea: Area, croppedAreaPixels: Area) => void
  /** The same, during the change. */
  onCropAreaChange?: (croppedArea: Area, croppedAreaPixels: Area) => void
  onCropSizeChange?: (cropSize: Size) => void
  onInteractionStart?: (interaction: CropperInteraction) => void
  onInteractionEnd?: (interaction: CropperInteraction) => void
  onMediaLoaded?: (mediaSize: MediaSize) => void
  style: { containerStyle?: CSSProperties; mediaStyle?: CSSProperties; cropAreaStyle?: CSSProperties }
  classes: { containerClassName?: string; mediaClassName?: string; cropAreaClassName?: string }
  /** Keeps the frame inside the image. */
  restrictPosition: boolean
  mediaProps: ImgHTMLAttributes<HTMLElement> | VideoHTMLAttributes<HTMLElement>
  cropperProps: HTMLAttributes<HTMLDivElement>
  disableAutomaticStylesInjection?: boolean
  initialCroppedAreaPixels?: Area
  initialCroppedAreaPercentages?: Area
  /** Return `false` to leave the fingers to the page. */
  onTouchRequest?: (e: ReactTouchEvent<HTMLDivElement>) => boolean
  /** Return `false` to leave the wheel to the page. */
  onWheelRequest?: (e: WheelEvent) => boolean
  setCropperRef?: (ref: RefObject<HTMLDivElement>) => void
  setImageRef?: (ref: RefObject<HTMLImageElement>) => void
  setVideoRef?: (ref: RefObject<HTMLVideoElement>) => void
  setMediaSize?: (size: MediaSize) => void
  setCropSize?: (size: Size) => void
  nonce?: string
  keyboardStep: number
}
type State = { cropSize: Size | null; hasWheelJustStarted: boolean; mediaObjectFit: Fit | undefined }
type GestureEvent = UIEvent & { rotation: number; scale: number; clientX: number; clientY: number }

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
const names = (...given: unknown[]) => given.filter((name) => typeof name === 'string' && name).join(' ').trim()

/** The box around a turned rectangle. */
function turned(width: number, height: number, rotation: number): Size {
  const angle = (rotation * Math.PI) / 180
  return { width: Math.abs(Math.cos(angle) * width) + Math.abs(Math.sin(angle) * height), height: Math.abs(Math.sin(angle) * width) + Math.abs(Math.cos(angle) * height) }
}
/** The largest frame with this ratio. */
function frameFor(media: Size, room: Size, aspect: number, rotation = 0): Size {
  const box = turned(media.width, media.height, rotation)
  const width = Math.min(box.width, room.width)
  const height = Math.min(box.height, room.height)
  return width > height * aspect ? { width: height * aspect, height } : { width, height: width / aspect }
}
/** The nearest place where the frame is inside the image. */
function inside(position: Point, media: Size, frame: Size, zoom: number, rotation = 0): Point {
  const box = turned(media.width, media.height, rotation)
  const limit = (value: number, size: number, own: number) => {
    const most = Math.abs((size * zoom) / 2 - own / 2)
    return clamp(value, -most, most)
  }
  return { x: limit(position.x, box.width, frame.width), y: limit(position.y, box.height, frame.height) }
}
/** The part of the image that is in the frame, in percent and in pixels of the file. */
function chosen(crop: Point, media: MediaSize, frame: Size, aspect: number, zoom: number, rotation: number, restrict: boolean) {
  const limit = restrict ? (max: number, value: number) => Math.min(max, Math.max(0, value)) : (_max: number, value: number) => value
  const box = turned(media.width, media.height, rotation)
  const file = turned(media.naturalWidth, media.naturalHeight, rotation)
  const croppedAreaPercentages = {
    x: limit(100, (((box.width - frame.width / zoom) / 2 - crop.x / zoom) / box.width) * 100),
    y: limit(100, (((box.height - frame.height / zoom) / 2 - crop.y / zoom) / box.height) * 100),
    width: limit(100, ((frame.width / box.width) * 100) / zoom),
    height: limit(100, ((frame.height / box.height) * 100) / zoom),
  }
  // One side comes from the other, for the pixels to have the exact ratio
  let width = Math.round(limit(file.width, (croppedAreaPercentages.width * file.width) / 100))
  let height = Math.round(limit(file.height, (croppedAreaPercentages.height * file.height) / 100))
  if (file.width >= file.height * aspect) width = Math.round(height * aspect)
  else height = Math.round(width / aspect)
  const croppedAreaPixels = {
    width,
    height,
    x: Math.round(limit(file.width - width, (croppedAreaPercentages.x * file.width) / 100)),
    y: Math.round(limit(file.height - height, (croppedAreaPercentages.y * file.height) / 100)),
  }
  return { croppedAreaPercentages, croppedAreaPixels }
}

/** The `crop` and the `zoom` that show a part given in percent. */
export function getInitialCropFromCroppedAreaPercentages(croppedAreaPercentages: Area, mediaSize: MediaSize, rotation: number, cropSize: Size, minZoom: number, maxZoom: number): { crop: Point; zoom: number } {
  const box = turned(mediaSize.width, mediaSize.height, rotation)
  const zoom = clamp((cropSize.width / box.width) * (100 / croppedAreaPercentages.width), minZoom, maxZoom)
  const place = (size: number, frame: number, at: number) => (zoom * size) / 2 - frame / 2 - size * zoom * (at / 100)
  return { crop: { x: place(box.width, cropSize.width, croppedAreaPercentages.x), y: place(box.height, cropSize.height, croppedAreaPercentages.y) }, zoom }
}
/** The `crop` and the `zoom` that show a part given in pixels of the file. */
export function getInitialCropFromCroppedAreaPixels(croppedAreaPixels: Area, mediaSize: MediaSize, rotation = 0, cropSize: Size, minZoom: number, maxZoom: number): { crop: Point; zoom: number } {
  const file = turned(mediaSize.naturalWidth, mediaSize.naturalHeight, rotation)
  const side = cropSize.height > cropSize.width ? 'height' : 'width'
  const shown = mediaSize.width > mediaSize.height ? mediaSize.width / mediaSize.naturalWidth : mediaSize.height / mediaSize.naturalHeight
  const zoom = clamp(cropSize[side] / (croppedAreaPixels[side] * shown), minZoom, maxZoom)
  const scale = cropSize[side] / croppedAreaPixels[side]
  return { crop: { x: ((file.width - croppedAreaPixels.width) / 2 - croppedAreaPixels.x) * scale, y: ((file.height - croppedAreaPixels.height) / 2 - croppedAreaPixels.y) * scale }, zoom }
}

const total = (...values: string[]) => values.reduce((sum, value) => sum + Number.parseFloat(value), 0) || 0
/** The size before any CSS `transform`, with the borders. */
function layoutSize(element: Element): Size {
  const style = getComputedStyle(element)
  if (style.boxSizing === 'border-box') return { width: total(style.width), height: total(style.height) }
  return { width: total(style.width, style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth), height: total(style.height, style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth) }
}
/** How many pixels the wheel moved down. Some browsers count lines or pages. */
const wheelPixels = (e: WheelEvent) => e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode ? 800 : 1)
const distance = (a: Point, b: Point) => Math.sqrt((a.y - b.y) ** 2 + (a.x - b.x) ** 2)
const angle = (a: Point, b: Point) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
const ARROWS: Record<string, [number, number] | undefined> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }

// The same text as in `easy-crop.css`
const css = () => `.reactEasyCrop_Container{position:absolute;top:0;left:0;right:0;bottom:0;overflow:hidden;user-select:none;touch-action:none;cursor:move;display:flex;justify-content:center;align-items:center}
.reactEasyCrop_Image,.reactEasyCrop_Video{will-change:transform;max-width:unset}
.reactEasyCrop_Contain{max-width:100%;max-height:100%;margin:auto;position:absolute;top:0;bottom:0;left:0;right:0}
.reactEasyCrop_Cover_Horizontal{width:100%;height:auto}
.reactEasyCrop_Cover_Vertical{width:auto;height:100%}
.reactEasyCrop_CropArea{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border:1px solid rgba(255,255,255,.5);box-sizing:border-box;box-shadow:0 0 0 9999em;color:rgba(0,0,0,.5);overflow:hidden}
.reactEasyCrop_CropAreaRound{border-radius:50%}
.reactEasyCrop_CropAreaGrid::before,.reactEasyCrop_CropAreaGrid::after{content:' ';box-sizing:border-box;position:absolute;border:1px solid rgba(255,255,255,.5)}
.reactEasyCrop_CropAreaGrid::before{top:0;bottom:0;left:33.33%;right:33.33%;border-top:0;border-bottom:0}
.reactEasyCrop_CropAreaGrid::after{top:33.33%;bottom:33.33%;left:0;right:0;border-left:0;border-right:0}`

type Defaults = 'zoom' | 'rotation' | 'aspect' | 'maxZoom' | 'minZoom' | 'cropShape' | 'objectFit' | 'showGrid' | 'style' | 'classes' | 'mediaProps' | 'cropperProps' | 'zoomSpeed' | 'restrictPosition' | 'zoomWithScroll' | 'keyboardStep'
const defaults: Pick<CropperProps, Defaults> = { zoom: 1, rotation: 0, aspect: 4 / 3, maxZoom: 3, minZoom: 1, cropShape: 'rect', objectFit: 'contain', showGrid: true, style: {}, classes: {}, mediaProps: {}, cropperProps: {}, zoomSpeed: 1, restrictPosition: true, zoomWithScroll: true, keyboardStep: 1 }

/** The frame with the image behind. Its parent needs `position: relative` and a size. */
export default class Cropper extends Component<CropperProps, State> {
  static defaultProps: Pick<CropperProps, Defaults> = defaults
  static getMousePoint = (e: { clientX: number; clientY: number }): Point => ({ x: Number(e.clientX), y: Number(e.clientY) })
  static getTouchPoint = (touch: Touch | ReactTouch): Point => ({ x: Number(touch.clientX), y: Number(touch.clientY) })

  override state: State = { cropSize: null, hasWheelJustStarted: false, mediaObjectFit: undefined }
  cropperRef = createRef() as RefObject<HTMLDivElement>
  imageRef = createRef() as RefObject<HTMLImageElement>
  videoRef = createRef() as RefObject<HTMLVideoElement>
  containerRef: HTMLDivElement | null = null
  containerPosition: Point = { x: 0, y: 0 }
  containerRect: DOMRect | null = null
  styleRef: HTMLStyleElement | null = null
  mediaSize: MediaSize = { width: 0, height: 0, naturalWidth: 0, naturalHeight: 0 }
  dragStartPosition: Point = { x: 0, y: 0 }
  dragStartCrop: Point = { x: 0, y: 0 }
  gestureZoomStart = 0
  gestureRotationStart = 0
  isTouching = false
  lastPinchDistance = 0
  lastPinchRotation = 0
  rafDragTimeout: number | null = null
  rafPinchTimeout: number | null = null
  wheelTimer: number | null = null
  resizeEmitTimer: number | null = null
  currentDoc: Document | null = typeof document === 'undefined' ? null : document
  currentWindow: Window | null = typeof window === 'undefined' ? null : window
  resizeObserver: ResizeObserver | null = null
  previousCropSize: Size | null = null
  /** The first crop was given: from now on a new size of the frame moves the crop with it. */
  isInitialized = false
  dragInteractionSource: CropperInteractionSource | null = null

  override componentDidMount(): void {
    const { props, containerRef: box } = this
    if (box) {
      // The page can be in a frame or in another window
      this.currentDoc = box.ownerDocument
      this.currentWindow = this.currentDoc.defaultView ?? window
      let first = true
      this.resizeObserver = new ResizeObserver(() => {
        if (first) first = false
        else this.computeSizes({ isResizeTriggered: true })
      })
      this.resizeObserver.observe(box)
      if (props.zoomWithScroll) box.addEventListener('wheel', this.onWheel, { passive: false })
      box.addEventListener('gesturestart', this.onGestureStart as (e: Event) => void)
    }
    const doc = this.currentDoc as Document
    doc.addEventListener('scroll', this.onScroll)
    if (!props.disableAutomaticStylesInjection) {
      const sheet = doc.createElement('style')
      // A page with a Content-Security-Policy accepts only what has the number of its own scripts
      const nonce = props.nonce ?? doc.querySelector<HTMLElement>('script[nonce]')?.nonce
      if (nonce) sheet.setAttribute('nonce', nonce)
      sheet.textContent = css()
      doc.head.appendChild(sheet)
      this.styleRef = sheet
    }
    // An image that was already here does not say that it loaded
    if (this.imageRef.current?.complete) this.onMediaLoad()
    props.setImageRef?.(this.imageRef)
    props.setVideoRef?.(this.videoRef)
    props.setCropperRef?.(this.cropperRef)
  }

  override componentWillUnmount(): void {
    this.resizeObserver?.disconnect()
    if (this.resizeEmitTimer) clearTimeout(this.resizeEmitTimer)
    this.containerRef?.removeEventListener('gesturestart', this.onGestureStart as (e: Event) => void)
    this.styleRef?.remove()
    this.cleanEvents()
    this.currentDoc?.removeEventListener('scroll', this.onScroll)
    this.clearScrollEvent()
  }

  override componentDidUpdate(prevProps: CropperProps): void {
    const { props } = this
    if (prevProps.rotation !== props.rotation) {
      this.computeSizes()
      this.recomputeCropPosition()
    } else if (prevProps.aspect !== props.aspect || prevProps.objectFit !== props.objectFit) this.computeSizes()
    else if (prevProps.zoom !== props.zoom) this.recomputeCropPosition()
    else if (prevProps.cropSize?.height !== props.cropSize?.height || prevProps.cropSize?.width !== props.cropSize?.width) this.computeSizes()
    else if (prevProps.crop?.x !== props.crop?.x || prevProps.crop?.y !== props.crop?.y) this.emitCropAreaChange()
    if (prevProps.zoomWithScroll !== props.zoomWithScroll) {
      if (props.zoomWithScroll) this.containerRef?.addEventListener('wheel', this.onWheel, { passive: false })
      else this.clearScrollEvent()
    }
    if (prevProps.video !== props.video) this.videoRef.current?.load()
    const mediaObjectFit = this.getObjectFit()
    if (mediaObjectFit !== this.state.mediaObjectFit) this.setState({ mediaObjectFit }, this.computeSizes)
  }

  /** Forgets the listeners of a drag. */
  cleanEvents = (): void => {
    const doc = this.currentDoc
    if (!doc) return
    doc.removeEventListener('mousemove', this.onMouseMove)
    doc.removeEventListener('mouseup', this.onDragStopped)
    doc.removeEventListener('touchmove', this.onTouchMove)
    doc.removeEventListener('touchend', this.onDragStopped)
    doc.removeEventListener('gesturechange', this.onGestureChange as (e: Event) => void)
    doc.removeEventListener('gestureend', this.onGestureEnd)
  }
  clearScrollEvent = (): void => {
    this.containerRef?.removeEventListener('wheel', this.onWheel)
    if (this.wheelTimer) clearTimeout(this.wheelTimer)
  }

  onMediaLoad = (): void => {
    const cropSize = this.computeSizes()
    if (cropSize) {
      this.previousCropSize = cropSize
      this.emitCropData()
      this.setInitialCrop(cropSize)
      this.isInitialized = true
    }
    this.props.onMediaLoaded?.(this.mediaSize)
  }
  setInitialCrop = (cropSize: Size): void => {
    const { initialCroppedAreaPercentages: percent, initialCroppedAreaPixels: pixels, rotation, minZoom, maxZoom, onCropChange, onZoomChange } = this.props
    const start = percent ? getInitialCropFromCroppedAreaPercentages(percent, this.mediaSize, rotation, cropSize, minZoom, maxZoom) : pixels && getInitialCropFromCroppedAreaPixels(pixels, this.mediaSize, rotation, cropSize, minZoom, maxZoom)
    if (!start) return
    onCropChange(start.crop)
    onZoomChange?.(start.zoom)
  }

  getAspect(): number {
    const { cropSize, aspect } = this.props
    return cropSize ? cropSize.width / cropSize.height : aspect
  }
  /** The size of the file. */
  _natural(): Size {
    const { current: image } = this.imageRef, { current: video } = this.videoRef
    return { width: image?.naturalWidth || video?.videoWidth || 0, height: image?.naturalHeight || video?.videoHeight || 0 }
  }
  getObjectFit(): Exclude<Fit, 'cover'> | undefined {
    const { objectFit } = this.props
    if (objectFit !== 'cover') return objectFit
    if (!this.containerRef || !(this.imageRef.current || this.videoRef.current)) return 'horizontal-cover'
    this.containerRect = this.containerRef.getBoundingClientRect()
    const room = layoutSize(this.containerRef), file = this._natural()
    return file.width / file.height < room.width / room.height ? 'horizontal-cover' : 'vertical-cover'
  }

  computeSizes = ({ isResizeTriggered = false }: { isResizeTriggered?: boolean } = {}): Size | undefined => {
    const media = this.imageRef.current || this.videoRef.current
    if (!media || !this.containerRef) return
    this.saveContainerPosition()
    const { props } = this
    const room = layoutSize(this.containerRef), file = this._natural(), ratio = file.width / file.height
    let size: Size = { width: media.offsetWidth, height: media.offsetHeight }
    if (size.width < file.width || size.height < file.height) {
      // Smaller than the file: the exact size comes from the room, because `offsetWidth` is a whole number
      const fit = this.state.mediaObjectFit ?? this.getObjectFit()
      const tall = fit === 'vertical-cover' || (fit !== 'horizontal-cover' && room.width / room.height > ratio)
      size = tall ? { width: room.height * ratio, height: room.height } : { width: room.width, height: room.width / ratio }
    }
    this.mediaSize = { ...size, naturalWidth: file.width, naturalHeight: file.height }
    props.setMediaSize?.(this.mediaSize)
    const cropSize = props.cropSize || frameFor(size, room, props.aspect, props.rotation), old = this.state.cropSize
    if (old?.height !== cropSize.height || old?.width !== cropSize.width) props.onCropSizeChange?.(cropSize)
    this.setState({ cropSize }, () => this.recomputeCropPosition({ isResizeTriggered }))
    props.setCropSize?.(cropSize)
    return cropSize
  }
  saveContainerPosition = (): void => {
    if (!this.containerRef) return
    this.containerRect = this.containerRef.getBoundingClientRect()
    this.containerPosition = { x: this.containerRect.left, y: this.containerRect.top }
  }
  _allowed(position: Point, zoom = this.props.zoom): Point {
    return this.props.restrictPosition ? inside(position, this.mediaSize, this.state.cropSize as Size, zoom, this.props.rotation) : position
  }

  onMouseDown = (e: ReactMouseEvent<HTMLDivElement, MouseEvent>): void => {
    e.preventDefault()
    this.currentDoc?.addEventListener('mousemove', this.onMouseMove)
    this.currentDoc?.addEventListener('mouseup', this.onDragStopped)
    this.saveContainerPosition()
    this.onDragStart(Cropper.getMousePoint(e), 'mouse')
  }
  onMouseMove = (e: MouseEvent): void => this.onDrag(Cropper.getMousePoint(e))
  onScroll = (): void => this.saveContainerPosition()
  onTouchStart = (e: ReactTouchEvent<HTMLDivElement>): void => {
    this.isTouching = true
    const { onTouchRequest } = this.props
    if (onTouchRequest && !onTouchRequest(e)) return
    this.currentDoc?.addEventListener('touchmove', this.onTouchMove, { passive: false })
    this.currentDoc?.addEventListener('touchend', this.onDragStopped)
    this.saveContainerPosition()
    if (e.touches.length === 2) this.onPinchStart(e)
    else if (e.touches.length === 1) this.onDragStart(Cropper.getTouchPoint(e.touches[0] as ReactTouch), 'touch')
  }
  onTouchMove = (e: TouchEvent): void => {
    e.preventDefault()
    if (e.touches.length === 2) this.onPinchMove(e)
    else if (e.touches.length === 1) this.onDrag(Cropper.getTouchPoint(e.touches[0] as Touch))
  }
  // Two fingers on the touchpad, in Safari
  onGestureStart = (e: GestureEvent): void => {
    e.preventDefault()
    this.currentDoc?.addEventListener('gesturechange', this.onGestureChange as (e: Event) => void)
    this.currentDoc?.addEventListener('gestureend', this.onGestureEnd)
    this.gestureZoomStart = this.props.zoom
    this.gestureRotationStart = this.props.rotation
  }
  onGestureChange = (e: GestureEvent): void => {
    e.preventDefault()
    if (this.isTouching) return
    this.setNewZoom(this.gestureZoomStart - 1 + e.scale, Cropper.getMousePoint(e), { shouldUpdatePosition: true })
    this.props.onRotationChange?.(this.gestureRotationStart + e.rotation)
  }
  onGestureEnd = (): void => this.cleanEvents()

  onDragStart = ({ x, y }: Point, source: CropperInteractionSource): void => {
    this.dragStartPosition = { x, y }
    this.dragStartCrop = { ...this.props.crop }
    this.dragInteractionSource = source
    this.props.onInteractionStart?.({ source })
  }
  onDrag = ({ x, y }: Point): void => {
    const view = this.currentWindow
    if (!view) return
    // One change for each picture of the screen
    if (this.rafDragTimeout) view.cancelAnimationFrame(this.rafDragTimeout)
    this.rafDragTimeout = view.requestAnimationFrame(() => {
      if (!this.state.cropSize) return
      this.props.onCropChange(this._allowed({ x: this.dragStartCrop.x + (x - this.dragStartPosition.x), y: this.dragStartCrop.y + (y - this.dragStartPosition.y) }))
    })
  }
  onDragStopped = (): void => {
    this.isTouching = false
    this.cleanEvents()
    this.emitCropData()
    this.props.onInteractionEnd?.({ source: this.dragInteractionSource ?? 'mouse' })
    this.dragInteractionSource = null
  }
  onPinchStart(e: ReactTouchEvent<HTMLDivElement>): void {
    const a = Cropper.getTouchPoint(e.touches[0] as ReactTouch), b = Cropper.getTouchPoint(e.touches[1] as ReactTouch)
    this.lastPinchDistance = distance(a, b)
    this.lastPinchRotation = angle(a, b)
    this.onDragStart({ x: (b.x + a.x) / 2, y: (b.y + a.y) / 2 }, 'touch')
  }
  onPinchMove(e: TouchEvent): void {
    const view = this.currentWindow
    if (!view) return
    const a = Cropper.getTouchPoint(e.touches[0] as Touch), b = Cropper.getTouchPoint(e.touches[1] as Touch)
    const center = { x: (b.x + a.x) / 2, y: (b.y + a.y) / 2 }
    this.onDrag(center)
    if (this.rafPinchTimeout) view.cancelAnimationFrame(this.rafPinchTimeout)
    this.rafPinchTimeout = view.requestAnimationFrame(() => {
      const far = distance(a, b), rotation = angle(a, b)
      this.setNewZoom(this.props.zoom * (far / this.lastPinchDistance), center, { shouldUpdatePosition: false })
      this.lastPinchDistance = far
      this.props.onRotationChange?.(this.props.rotation + (rotation - this.lastPinchRotation))
      this.lastPinchRotation = rotation
    })
  }

  onWheel = (e: WheelEvent): void => {
    const { props } = this, view = this.currentWindow
    if (!view || (props.onWheelRequest && !props.onWheelRequest(e))) return
    e.preventDefault()
    this.setNewZoom(props.zoom - (wheelPixels(e) * props.zoomSpeed) / 200, Cropper.getMousePoint(e), { shouldUpdatePosition: true })
    if (!this.state.hasWheelJustStarted) this.setState({ hasWheelJustStarted: true }, () => this.props.onInteractionStart?.({ source: 'wheel' }))
    if (this.wheelTimer) clearTimeout(this.wheelTimer)
    this.wheelTimer = view.setTimeout(() => this.setState({ hasWheelJustStarted: false }, () => this.props.onInteractionEnd?.({ source: 'wheel' })), 250)
  }
  getPointOnContainer = ({ x, y }: Point, containerTopLeft: Point): Point => {
    if (!this.containerRect) throw new Error('The Cropper is not mounted')
    return { x: this.containerRect.width / 2 - (x - containerTopLeft.x), y: this.containerRect.height / 2 - (y - containerTopLeft.y) }
  }
  getPointOnMedia = ({ x, y }: Point): Point => {
    const { crop, zoom } = this.props
    return { x: (x + crop.x) / zoom, y: (y + crop.y) / zoom }
  }
  /** Changes the zoom. The part of the image under `point` stays there. */
  setNewZoom = (zoom: number, point: Point, { shouldUpdatePosition = true }: { shouldUpdatePosition?: boolean } = {}): void => {
    const { onZoomChange, minZoom, maxZoom, onCropChange } = this.props
    if (!this.state.cropSize || !onZoomChange) return
    const next = clamp(zoom, minZoom, maxZoom)
    if (shouldUpdatePosition) {
      const at = this.getPointOnContainer(point, this.containerPosition), target = this.getPointOnMedia(at)
      onCropChange(this._allowed({ x: target.x * next - at.x, y: target.y * next - at.y }, next))
    }
    onZoomChange(next)
  }

  getCropData = (): { croppedAreaPercentages: Area; croppedAreaPixels: Area } | null => {
    const { cropSize } = this.state, { crop, zoom, rotation, restrictPosition } = this.props
    return cropSize && chosen(this._allowed(crop), this.mediaSize, cropSize, this.getAspect(), zoom, rotation, restrictPosition)
  }
  emitCropData = (): void => {
    if (this.resizeEmitTimer) {
      clearTimeout(this.resizeEmitTimer)
      this.resizeEmitTimer = null
    }
    const data = this.getCropData()
    if (!data) return
    this.props.onCropComplete?.(data.croppedAreaPercentages, data.croppedAreaPixels)
    this.props.onCropAreaChange?.(data.croppedAreaPercentages, data.croppedAreaPixels)
  }
  emitCropAreaChange = (): void => {
    const data = this.getCropData()
    if (data) this.props.onCropAreaChange?.(data.croppedAreaPercentages, data.croppedAreaPixels)
  }
  recomputeCropPosition = ({ isResizeTriggered = false }: { isResizeTriggered?: boolean } = {}): void => {
    const { cropSize } = this.state, old = this.previousCropSize
    if (!cropSize) return
    let { crop } = this.props
    // The same part of the image stays in a frame that changed its size
    if (this.isInitialized && old?.width && old.height && (Math.abs(old.width - cropSize.width) > 1e-6 || Math.abs(old.height - cropSize.height) > 1e-6)) crop = { x: crop.x * (cropSize.width / old.width), y: crop.y * (cropSize.height / old.height) }
    const position = this._allowed(crop)
    this.previousCropSize = cropSize
    this.props.onCropChange(position)
    if (isResizeTriggered) this.debouncedEmitCropData()
    else this.emitCropData()
  }
  debouncedEmitCropData = (): void => {
    if (!this.currentWindow) return
    if (this.resizeEmitTimer) clearTimeout(this.resizeEmitTimer)
    this.resizeEmitTimer = this.currentWindow.setTimeout(this.emitCropData, 250)
  }

  onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const { crop, onCropChange, keyboardStep, onInteractionStart } = this.props, way = ARROWS[event.key]
    if (!this.state.cropSize || !way) return
    event.preventDefault()
    const step = event.shiftKey ? keyboardStep * 0.2 : keyboardStep
    const next = this._allowed({ x: crop.x + way[0] * step, y: crop.y + way[1] * step })
    if (!event.repeat) onInteractionStart?.({ source: 'keyboard' })
    onCropChange(next)
  }
  onKeyUp = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (!ARROWS[event.key]) return
    event.preventDefault()
    this.emitCropData()
    this.props.onInteractionEnd?.({ source: 'keyboard' })
  }

  override render(): ReactNode {
    const { image, video, mediaProps, cropperProps, transform, crop, rotation, zoom, cropShape, showGrid, roundCropAreaPixels, style, classes } = this.props
    const { cropSize } = this.state, fit = this.state.mediaObjectFit ?? this.getObjectFit()
    const media = (kind: string) => ({
      className: names(`reactEasyCrop_${kind}`, fit === 'contain' && 'reactEasyCrop_Contain', fit === 'horizontal-cover' && 'reactEasyCrop_Cover_Horizontal', fit === 'vertical-cover' && 'reactEasyCrop_Cover_Vertical', classes.mediaClassName),
      ...mediaProps,
    })
    const look = { ...style.mediaStyle, transform: transform || `translate(${crop.x}px, ${crop.y}px) rotate(${rotation}deg) scale(${zoom})` }
    const side = (value: number) => (roundCropAreaPixels ? Math.round(value) : value)
    return h(
      'div',
      {
        onMouseDown: this.onMouseDown,
        onTouchStart: this.onTouchStart,
        ref: (element: HTMLDivElement | null) => {
          this.containerRef = element
        },
        'data-testid': 'container',
        style: style.containerStyle,
        className: names('reactEasyCrop_Container', classes.containerClassName),
      },
      image
        ? h('img', { alt: '', ...(media('Image') as object), src: image, ref: this.imageRef, style: look, onLoad: this.onMediaLoad })
        : video &&
            h(
              'video',
              { autoPlay: true, playsInline: true, loop: true, muted: true, ...(media('Video') as object), ref: this.videoRef, onLoadedMetadata: this.onMediaLoad, style: look, controls: false },
              (Array.isArray(video) ? video : [{ src: video }]).map((item) => h('source', { key: item.src, ...item })),
            ),
      cropSize &&
        h('div', {
          ref: this.cropperRef,
          style: { ...style.cropAreaStyle, width: side(cropSize.width), height: side(cropSize.height) },
          tabIndex: 0,
          onKeyDown: this.onKeyDown,
          onKeyUp: this.onKeyUp,
          'data-testid': 'cropper',
          className: names('reactEasyCrop_CropArea', cropShape === 'round' && 'reactEasyCrop_CropAreaRound', showGrid && 'reactEasyCrop_CropAreaGrid', classes.cropAreaClassName),
          ...cropperProps,
        }),
    )
  }
}
